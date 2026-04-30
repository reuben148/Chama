import chamaAbi from "./ChamaABI.json";
import chamaCashAbi from "./ChamaCashABI.json";

export const SEPOLIA_CHAIN_ID = 11155111;

// Addresses are written by the deploy script. Until first deploy, these are
// placeholders — `npm run deploy:sepolia` in /contracts updates this file.
export const Chama = {
  address: (process.env.NEXT_PUBLIC_CHAMA_ADDRESS ??
    "0x0000000000000000000000000000000000000000") as `0x${string}`,
  abi: chamaAbi,
} as const;

export const ChamaCash = {
  address: (process.env.NEXT_PUBLIC_CHAMA_CASH_ADDRESS ??
    "0x0000000000000000000000000000000000000000") as `0x${string}`,
  abi: chamaCashAbi,
  decimals: 6,
  symbol: "CHAMA",
  name: "ChamaCash",
} as const;

export const GroupState = {
  Recruiting: 0,
  Sealing: 1,
  Active: 2,
  Complete: 3,
} as const;
export type GroupStateValue = (typeof GroupState)[keyof typeof GroupState];

// Contribution helpers (6 decimals, 1 CHAMA = 1_000_000 base units)
export function formatChama(units: bigint, fractionDigits = 2): string {
  const whole = units / 1_000_000n;
  const frac = units % 1_000_000n;
  if (fractionDigits === 0) return whole.toString();
  const fracStr = frac.toString().padStart(6, "0").slice(0, fractionDigits);
  return `${whole}.${fracStr}`;
}

export function chamaToDisplay(units: bigint): string {
  const fd = units % 1_000_000n === 0n ? 0 : 2;
  return `${formatChama(units, fd)} CHAMA`;
}

export function parseChama(input: string): bigint {
  const [whole = "0", frac = ""] = input.replace(/,/g, "").split(".");
  const fracPadded = (frac + "000000").slice(0, 6);
  return BigInt(whole) * 1_000_000n + BigInt(fracPadded || "0");
}

export const CYCLE_PRESETS: { label: string; seconds: number }[] = [
  { label: "Daily (demo)", seconds: 24 * 3600 },
  { label: "Weekly", seconds: 7 * 24 * 3600 },
  { label: "Bi-weekly", seconds: 14 * 24 * 3600 },
  { label: "Monthly", seconds: 30 * 24 * 3600 },
];

/// One-century operator approval — set once per user per ERC-7984 per chama
/// contract, so subsequent contributions need no popup.
export const OPERATOR_EXPIRY_SECONDS =
  Math.floor(Date.now() / 1000) + 100 * 365 * 24 * 3600;
