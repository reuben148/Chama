"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Contract,
  type BrowserProvider,
  type JsonRpcProvider,
} from "ethers";
import { Chama, ChamaCash, GroupState } from "./contracts";

type ReadProvider = BrowserProvider | JsonRpcProvider;

export type GroupInfo = {
  groupId: bigint;
  name: string;
  organizer: string;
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

/// Returns true if the user already has the chama contract authorized as
/// operator on the chamacash token.
export async function isOperatorAuthorized(
  provider: BrowserProvider,
  user: string
): Promise<boolean> {
  const cash = new Contract(ChamaCash.address, ChamaCash.abi, provider);
  return await cash.isOperator(user, Chama.address);
}

/// Authorize the chama contract as ERC-7984 operator on the cash token.
export async function setOperator(
  provider: BrowserProvider,
  expirySeconds: number
): Promise<string> {
  const signer = await provider.getSigner();
  const cash = new Contract(ChamaCash.address, ChamaCash.abi, signer);
  const tx = await cash.setOperator(Chama.address, expirySeconds);
  await tx.wait();
  return tx.hash;
}

/// Claim from the public faucet. Reverts during cooldown.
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
