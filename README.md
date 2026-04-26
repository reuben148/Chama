# Chama — Confidential Group Savings Circles on Zama Protocol

A rotating savings circle (ROSCA) on-chain where each member's contribution stays encrypted under FHE, but the pot rotation and total are publicly verifiable.

See [`SPEC.md`](./SPEC.md) for the full brief.

## Layout

- `contracts/` — Hardhat + FHEVM Solidity contracts (`ChamaCash` ERC-7984 token, `Chama` core)
- `web/` — Next.js 16 frontend (Tailwind 4, ethers v6, `@zama-fhe/relayer-sdk`)

## Quickstart

```bash
# Contracts
cd contracts
npm install
npx hardhat vars set MNEMONIC                 # 12-word seed
npx hardhat vars set ALCHEMY_API_KEY_SEPOLIA  # or INFURA_API_KEY
npx hardhat vars set ETHERSCAN_API_KEY        # for verification
npm run compile
npm run test
npm run deploy:sepolia

# Frontend (after contracts are deployed)
cd ../web
npm install
npm run dev
```

## Stack

- Solidity 0.8.27, `@fhevm/solidity` 0.11.x, `@openzeppelin/confidential-contracts` 0.4.x, viaIR
- Hardhat + `@fhevm/hardhat-plugin` (real FHE pipeline, no mocks)
- Next.js 16 (App Router, **webpack prod build — Turbopack hangs on the Zama WASM**)
- ethers v6, `@zama-fhe/relayer-sdk` 0.4.x

## Status

Hackathon build, Zama Season 2. Started 2026-04-26.
