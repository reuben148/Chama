"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Contract,
  type BrowserProvider,
  type JsonRpcProvider,
} from "ethers";
import {
  Chama,
  ChamaCash,
  ChamaUSDC,
  GroupState,
  USDC,
} from "./contracts";

type ReadProvider = BrowserProvider | JsonRpcProvider;

export type GroupInfo = {
  groupId: bigint;
  name: string;
  organizer: string;
  token: string;
  memberLimit: number;
  contributionAmount: bigint;
  cyclePeriodSeconds: number;
  startTime: number;
  currentCycleIndex: number;
  contributionsThisCycle: number;
  state: number;
  memberCount: number;
  members: string[];
  rotationOrder: number[];
  currentRecipient: string;
  // who paid in the current cycle, parallel to `members`
  paidThisCycle: boolean[];
};

export async function fetchGroup(
  provider: ReadProvider,
  groupId: bigint
): Promise<GroupInfo> {
  const chama = new Contract(Chama.address, Chama.abi, provider);
  const info = await chama.getGroupInfo(groupId);
  const token: string = await chama.getGroupToken(groupId);
  const members: string[] = await chama.getMembers(groupId);
  const rotationOrderRaw: bigint[] =
    info.state === BigInt(GroupState.Recruiting)
      ? []
      : await chama.getRotationOrder(groupId);
  const rotationOrder = rotationOrderRaw.map((b) => Number(b));
  const currentRecipient: string =
    info.state === BigInt(GroupState.Active)
      ? await chama.getCurrentRecipient(groupId)
      : "0x0000000000000000000000000000000000000000";

  const cycle = Number(info.currentCycleIndex);
  const paidThisCycle: boolean[] = await Promise.all(
    members.map((m) => chama.hasContributed(groupId, cycle, m))
  );

  return {
    groupId,
    name: info.name,
    organizer: info.organizer,
    token,
    memberLimit: Number(info.memberLimit),
    contributionAmount: BigInt(info.contributionAmount),
    cyclePeriodSeconds: Number(info.cyclePeriodSeconds),
    startTime: Number(info.startTime),
    currentCycleIndex: cycle,
    contributionsThisCycle: Number(info.contributionsThisCycle),
    state: Number(info.state),
    memberCount: Number(info.memberCount),
    members,
    rotationOrder,
    currentRecipient,
    paidThisCycle,
  };
}

export function useGroup(
  provider: BrowserProvider | null,
  groupId: bigint | null
) {
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!provider || groupId === null) return;
    setLoading(true);
    setError(null);
    try {
      setGroup(await fetchGroup(provider, groupId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load group");
    } finally {
      setLoading(false);
    }
  }, [provider, groupId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { group, loading, error, refresh };
}

const ERC7984_OPERATOR_ABI = [
  "function isOperator(address holder, address spender) view returns (bool)",
  "function setOperator(address operator, uint48 until) external",
];

/// Returns true if the user already has the chama contract authorized as
/// operator on the given ERC-7984 token.
export async function isOperatorAuthorized(
  provider: BrowserProvider,
  user: string,
  tokenAddress: string = ChamaCash.address
): Promise<boolean> {
  const t = new Contract(tokenAddress, ERC7984_OPERATOR_ABI, provider);
  return await t.isOperator(user, Chama.address);
}

/// Authorize the chama contract as ERC-7984 operator on a given token.
export async function setOperator(
  provider: BrowserProvider,
  expirySeconds: number,
  tokenAddress: string = ChamaCash.address
): Promise<string> {
  const signer = await provider.getSigner();
  const t = new Contract(tokenAddress, ERC7984_OPERATOR_ABI, signer);
  const tx = await t.setOperator(Chama.address, expirySeconds);
  await tx.wait();
  return tx.hash;
}

/// Claim from the public ChamaCash faucet. Reverts during cooldown.
export async function claimFaucet(provider: BrowserProvider): Promise<string> {
  const signer = await provider.getSigner();
  const cash = new Contract(ChamaCash.address, ChamaCash.abi, signer);
  const tx = await cash.claim();
  await tx.wait();
  return tx.hash;
}

export async function fetchGroups(
  provider: ReadProvider
): Promise<GroupInfo[]> {
  const chama = new Contract(Chama.address, Chama.abi, provider);
  const nextId: bigint = await chama.nextGroupId();
  const count = Number(nextId);

  const groups = await Promise.all(
    Array.from({ length: count }).map(async (_, i) => {
      try {
        return await fetchGroup(provider, BigInt(i));
      } catch {
        return null;
      }
    })
  );

  return groups.filter((g): g is GroupInfo => g !== null);
}

export async function nextFaucetClaim(
  provider: BrowserProvider,
  user: string
): Promise<number> {
  const cash = new Contract(ChamaCash.address, ChamaCash.abi, provider);
  return Number(await cash.nextClaimAvailable(user));
}

// =============================================================================
// USDC ↔ cUSDC wrap/unwrap helpers
// =============================================================================

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function mint(address to, uint256 amount)", // MockUSDC only — reverts on real USDC
];

export async function fetchUsdcBalance(
  provider: ReadProvider,
  user: string
): Promise<bigint> {
  const usdc = new Contract(USDC.address, ERC20_ABI, provider);
  return BigInt(await usdc.balanceOf(user));
}

/// Read the encrypted cUSDC balance handle for a holder. The handle is a
/// `bytes32` ciphertext reference — pass it through the relayer-sdk's
/// `userDecrypt` flow to recover the cleartext value.
export async function fetchCusdcHandle(
  provider: ReadProvider,
  user: string
): Promise<string> {
  const c = new Contract(ChamaUSDC.address, ChamaUSDC.abi, provider);
  return await c.confidentialBalanceOf(user);
}

export async function fetchUsdcAllowance(
  provider: ReadProvider,
  owner: string
): Promise<bigint> {
  const usdc = new Contract(USDC.address, ERC20_ABI, provider);
  return BigInt(await usdc.allowance(owner, ChamaUSDC.address));
}

export async function approveUsdcForWrap(
  provider: BrowserProvider,
  amount: bigint
): Promise<string> {
  const signer = await provider.getSigner();
  const usdc = new Contract(USDC.address, ERC20_ABI, signer);
  const tx = await usdc.approve(ChamaUSDC.address, amount);
  await tx.wait();
  return tx.hash;
}

export async function mintMockUsdc(
  provider: BrowserProvider,
  amount: bigint
): Promise<string> {
  const signer = await provider.getSigner();
  const addr = await signer.getAddress();
  const usdc = new Contract(USDC.address, ERC20_ABI, signer);
  const tx = await usdc.mint(addr, amount);
  await tx.wait();
  return tx.hash;
}

export async function wrapUsdc(
  provider: BrowserProvider,
  amount: bigint
): Promise<string> {
  const signer = await provider.getSigner();
  const addr = await signer.getAddress();
  const cusdc = new Contract(ChamaUSDC.address, ChamaUSDC.abi, signer);
  const tx = await cusdc.wrap(addr, amount);
  await tx.wait();
  return tx.hash;
}
