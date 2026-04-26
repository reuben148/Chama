"use client";

import type { BrowserProvider } from "ethers";
import type { FhevmInstance } from "@zama-fhe/relayer-sdk/web";

const STORAGE_KEY = "chama.decryptSession.v1";
const DURATION_DAYS = 7;

export type DecryptSession = {
  userAddress: string;
  contractAddresses: string[]; // lowercased, sorted
  publicKey: string;
  privateKey: string;
  signature: string;
  startTimestamp: number;
  durationDays: number;
};

function normalizeAddresses(addrs: string[]): string[] {
  return [...new Set(addrs.map((a) => a.toLowerCase()))].sort();
}

function loadSession(
  userAddress: string,
  contractAddresses: string[]
): DecryptSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s: DecryptSession = JSON.parse(raw);
    if (s.userAddress.toLowerCase() !== userAddress.toLowerCase()) return null;
    const want = normalizeAddresses(contractAddresses);
    const have = normalizeAddresses(s.contractAddresses);
    if (!want.every((a) => have.includes(a))) return null;
    const expiresAt = s.startTimestamp + s.durationDays * 24 * 60 * 60;
    if (Math.floor(Date.now() / 1000) >= expiresAt - 60) return null;
    return s;
  } catch {
    return null;
  }
}

function saveSession(s: DecryptSession) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
}

/// Get or create an EIP-712 session that can decrypt handles from any of the
/// supplied contract addresses. Sessions are cached for `DURATION_DAYS` so
/// users sign once and decrypt many times.
export async function getOrCreateDecryptSession(
  instance: FhevmInstance,
  provider: BrowserProvider,
  addresses: string[]
): Promise<DecryptSession> {
  const signer = await provider.getSigner();
  const userAddress = await signer.getAddress();

  const cached = loadSession(userAddress, addresses);
  if (cached) return cached;

  const normalized = normalizeAddresses(addresses);
  const keypair = instance.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const eip712 = instance.createEIP712(
    keypair.publicKey,
    normalized,
    startTimestamp,
    DURATION_DAYS
  );

  const signature = await signer.signTypedData(
    eip712.domain,
    {
      UserDecryptRequestVerification: [
        ...eip712.types.UserDecryptRequestVerification,
      ],
    },
    eip712.message
  );

  const session: DecryptSession = {
    userAddress,
    contractAddresses: normalized,
    publicKey: keypair.publicKey,
    privateKey: keypair.privateKey,
    signature: signature.replace("0x", ""),
    startTimestamp,
    durationDays: DURATION_DAYS,
  };
  saveSession(session);
  return session;
}

/// Decrypt one or more handles from a single contract address. The contract
/// address must be one of the addresses covered by the session.
export async function userDecryptHandles(
  instance: FhevmInstance,
  session: DecryptSession,
  contractAddress: string,
  handles: string[]
): Promise<Record<string, bigint | boolean | string>> {
  const normalized = contractAddress as `0x${string}`;
  const pairs = handles.map((h) => ({
    handle: h as `0x${string}`,
    contractAddress: normalized,
  }));
  const result = await instance.userDecrypt(
    pairs,
    session.privateKey,
    session.publicKey,
    session.signature,
    session.contractAddresses,
    session.userAddress,
    session.startTimestamp,
    session.durationDays
  );
  return result as unknown as Record<string, bigint | boolean | string>;
}
