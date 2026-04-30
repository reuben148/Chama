import { AbiCoder, keccak256 } from "ethers";

const UINT64_MASK = (1n << 64n) - 1n;

/// JS twin of Chama._isFisherYates. Must stay byte-identical to the Solidity
/// algorithm — the contract re-runs this exact shuffle from the same seed and
/// rejects revealRotation if the submitted permutation doesn't match.
export function fisherYatesFromSeed(seed: bigint, n: number): number[] {
  const perm = Array.from({ length: n }, (_, i) => i);
  let s = seed & UINT64_MASK;
  for (let i = n - 1; i > 0; i--) {
    const encoded = AbiCoder.defaultAbiCoder().encode(["uint64"], [s]);
    const hash = keccak256(encoded);
    s = BigInt(hash) & UINT64_MASK;
    const j = Number(s % BigInt(i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm;
}
