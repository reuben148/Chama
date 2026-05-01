import chamaAbi from "./ChamaABI.json";
import chamaCashAbi from "./ChamaCashABI.json";
import chamaUsdcAbi from "./ChamaConfidentialUSDCABI.json";
import mockUsdcAbi from "./MockUSDCABI.json";

export const SEPOLIA_CHAIN_ID = 11155111;

const ZERO = "0x0000000000000000000000000000000000000000";

// Addresses are written by the deploy script. Until first deploy, these are
// placeholders — `npm run deploy:sepolia` in /contracts updates this file.
export const Chama = {
  address: (process.env.NEXT_PUBLIC_CHAMA_ADDRESS ?? ZERO) as `0x${string}`,
  abi: chamaAbi,
} as const;

export const ChamaCash = {
  address: (process.env.NEXT_PUBLIC_CHAMA_CASH_ADDRESS ?? ZERO) as `0x${string}`,
  abi: chamaCashAbi,
  decimals: 6,
  symbol: "CHAMA",
  name: "ChamaCash",
} as const;

export const ChamaUSDC = {
  address: (process.env.NEXT_PUBLIC_CHAMA_USDC_ADDRESS ?? ZERO) as `0x${string}`,
  abi: chamaUsdcAbi,
  decimals: 6,
  symbol: "cUSDC",
  name: "Confidential USDC",
} as const;

export const USDC = {
  address: (process.env.NEXT_PUBLIC_USDC_ADDRESS ?? ZERO) as `0x${string}`,
  abi: mockUsdcAbi,
  decimals: 6,
  symbol: "USDC",
  name: "USD Coin",
} as const;

export type PoolToken = {
  address: `0x${string}`;
  symbol: string;
  name: string;
  decimals: number;
  description: string;
  underlying?: { address: `0x${string}`; symbol: string; name: string };
};

export const POOL_TOKENS: PoolToken[] = [
  {
    address: ChamaCash.address,
    symbol: ChamaCash.symbol,
    name: ChamaCash.name,
    decimals: ChamaCash.decimals,
    description:
      "Native confidential token. Free public faucet — instant onboarding for demos.",
  },
  {
    address: ChamaUSDC.address,
    symbol: ChamaUSDC.symbol,
    name: ChamaUSDC.name,
    decimals: ChamaUSDC.decimals,
    description:
      "Wraps real USDC into encrypted balances. Real-asset pools with FHE-private contributions.",
    underlying: {
      address: USDC.address,
      symbol: USDC.symbol,
      name: USDC.name,
    },
  },
];

export function findPoolToken(address: string): PoolToken | undefined {
  const a = address.toLowerCase();
  return POOL_TOKENS.find((t) => t.address.toLowerCase() === a);
}

export const GroupState = {
  Recruiting: 0,
  Sealing: 1,
  Active: 2,
  Complete: 3,
} as const;
export type GroupStateValue = (typeof GroupState)[keyof typeof GroupState];

// 6-decimal formatting (CHAMA, cUSDC, USDC all share decimals = 6).
export function formatUnits(units: bigint, decimals = 6, fractionDigits = 2): string {
  const base = 10n ** BigInt(decimals);
  const whole = units / base;
  const frac = units % base;
  if (fractionDigits === 0) return whole.toString();
  const fracStr = frac
    .toString()
    .padStart(decimals, "0")
    .slice(0, fractionDigits);
  return `${whole}.${fracStr}`;
}

export function parseUnits(input: string, decimals = 6): bigint {
  const [whole = "0", frac = ""] = input.replace(/,/g, "").split(".");
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fracPadded || "0");
}

export function formatTokenAmount(units: bigint, token: { decimals: number; symbol: string }): string {
  const base = 10n ** BigInt(token.decimals);
  const fd = units % base === 0n ? 0 : 2;
  return `${formatUnits(units, token.decimals, fd)} ${token.symbol}`;
}

// Backward-compat aliases (CHAMA-flavored), still used in a few places.
export function formatChama(units: bigint, fractionDigits = 2): string {
  return formatUnits(units, 6, fractionDigits);
}
export function chamaToDisplay(units: bigint): string {
  return `${formatChama(units, units % 1_000_000n === 0n ? 0 : 2)} CHAMA`;
}
export function parseChama(input: string): bigint {
  return parseUnits(input, 6);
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
