# Chama — Confidential Group Savings Circles on Zama Protocol

> A rotating savings circle (ROSCA) on-chain where wallet balances are encrypted at the token layer and the rotation order is drawn by the FHE coprocessor — so no observer can read your savings and no organizer can rig who gets paid first.

Submitted to **Zama Season 2**. Built on Zama Protocol (FHEVM) with `@fhevm/solidity` and OpenZeppelin's ERC-7984 confidential contracts.

---

## The product older than banks

In Kenya it's called **chama**. In Mexico, **tanda**. In Ghana, **susu**. In Nigeria, **esusu**. In the Philippines, **paluwagan**. In China, **hui**. In South Africa, **stokvel**.

Five to twenty people, equal monthly contributions, rotating payout. Member 1 receives the pot in month 1, member 2 in month 2, and so on until everyone has received exactly once.

It is the most-used informal financial product on the planet — roughly **$50B+ flowing through informal ROSCAs every year**, serving hundreds of millions of people the formal banking system never reached. It works because it sits on top of two ingredients at once: **trust** (the structure is public — who's in, when you're paid) and **privacy** (the numbers are not — your neighbor doesn't know what you earn or what you've saved). Take either away and the product breaks.

## Why every previous on-chain attempt failed

You can put a ROSCA on any EVM chain. People have. But a transparent ledger destroys the second ingredient:

- Your neighbor can index your wallet and watch your balance grow
- The organizer can dox every member's savings history
- Tax authorities can pull the whole group with one query
- Whoever controls join order can rig the rotation so favored members go first

You end up with a worse spreadsheet. That's why on-chain savings circles have never gotten traction outside crypto-native circles, even though every Web3 dev has built one.

## How Zama FHE solves it

Two properties, both load-bearing:

### 1. Balance privacy at the token layer (ERC-7984 cUSDC)

Members deposit public USDC into `ChamaConfidentialUSDC` and receive `cUSDC` — an OpenZeppelin ERC-7984 wrapper where balances are stored as encrypted ciphertexts. Pots are paid out in cUSDC. After you receive your pot, **no observer — neighbor, organizer, indexer, tax authority — can read your balance**. Your savings are private the way they were on paper.

### 2. Unriggable rotation via FHE-native randomness

When the organizer locks the group, the contract calls `FHE.randEuint64()` — a uint64 seed generated **inside the FHE coprocessor**. Not the organizer, not a member, not a miner can predict or influence it. The seed is then made publicly decryptable so anyone can run an off-chain Fisher-Yates shuffle and submit the resulting permutation; the contract re-derives the same shuffle from the seed and rejects any permutation that doesn't match.

This closes a real attack vector that always existed in informal ROSCAs: the organizer's cousin somehow goes first.

### What's confidential vs what's public

We're deliberate about scope. Membership and structure are public on purpose — that's how ROSCAs work.

| Property | V1 | Why |
|---|---|---|
| Wallet cUSDC balance | **Encrypted** | ERC-7984 ciphertext; only holder has decrypt ACL |
| Rotation seed | **Encrypted then publicly decryptable** | Drawn by coprocessor so no human picks it |
| Pot ciphertext per cycle | **Encrypted** (FHE-aggregated) | `euint64` + `FHE.add`; primitive ready for V2 variable amounts |
| Membership list | Public | Structure was never the secret |
| Contribution amount | Public group config | Equal contributions are part of ROSCA semantics |
| `hasContributed[cycle][member]` | Public bool | Required for the cycle-complete check in V1 |

We say it plainly: **with fixed contributions in V1, the per-cycle pot total is publicly derivable** (`pot = contributionsThisCycle × contributionAmount`). The encrypted aggregation is wired in today so V2 variable-amount chamas are a parameter change, not a contract rewrite. See [V2 roadmap](#v2-roadmap) below.

---

## Lifecycle

A chama walks through four states:

```
Recruiting ──join──▶ Recruiting ──lockGroup──▶ Sealing ──revealRotation──▶ Active ──claimPot×N──▶ Complete
```

1. **Recruiting** — `createGroup(token, name, memberLimit, contributionAmount, cyclePeriodSeconds)` opens a circle. Organizer is auto-joined as member 0. Others call `joinGroup(id)` first-come-first-serve until full.
2. **Sealing** — Organizer calls `lockGroup(id)`. Contract draws `FHE.randEuint64()`, marks the seed publicly decryptable.
3. **Active** — Anyone calls `revealRotation(id, permutation, cleartexts, proof)` with the off-chain Fisher-Yates result. Contract verifies and locks the rotation.
4. **Contribute / Claim** — Each cycle, every member calls `contribute(id)`; the recipient (whoever's slot is current) calls `claimPot(id)` once all `memberLimit` contributions are in. Cycle advances. After the final cycle, state moves to **Complete**.

Members must authorize `Chama` as an ERC-7984 operator on the pool's token before contributing — standard ERC-7984 flow.

---

## Repo layout

```
chama/
├── contracts/                  # Hardhat + FHEVM
│   ├── contracts/
│   │   ├── Chama.sol                     # Core ROSCA logic (state machine, FHE pot, rotation)
│   │   ├── ChamaCash.sol                 # Native ERC-7984 token with faucet (demo only)
│   │   ├── ChamaConfidentialUSDC.sol     # ERC-7984 wrapper around USDC
│   │   └── MockUSDC.sol                  # 6-decimal ERC-20 for local tests
│   ├── deploy/deploy.ts                  # hardhat-deploy script (writes web/.env.local)
│   ├── test/Chama.ts                     # Full lifecycle test (real FHE pipeline)
│   └── tasks/                            # Hardhat CLI tasks
├── web/                        # Next.js 16 frontend
│   ├── src/app/
│   │   ├── page.tsx                      # Landing
│   │   ├── create/                       # Create a chama
│   │   ├── explore/                      # Browse open chamas
│   │   ├── dashboard/                    # Your chamas + activity
│   │   ├── chama/[id]/                   # Group detail (contribute / claim / lock / reveal)
│   │   └── wrap/                         # Mint mock USDC, wrap → cUSDC, unwrap
│   └── src/lib/                          # ABIs, contract addresses, hooks
└── SPEC.md                     # Full project brief (read this for deeper context)
```

## Quickstart

### Contracts

```bash
cd contracts
npm install

# One-time: set Hardhat vars
npx hardhat vars set MNEMONIC                  # 12-word seed
npx hardhat vars set ALCHEMY_API_KEY_SEPOLIA   # or INFURA_API_KEY
npx hardhat vars set ETHERSCAN_API_KEY         # for verification

# Compile + run the full FHE test suite
npm run compile
npm run test

# Deploy to Sepolia (writes web/.env.local automatically)
npm run deploy:sepolia
```

The deploy script sets up four contracts: `ChamaCash` (native confidential token w/ faucet), `MockUSDC` (only on chains without canonical USDC), `ChamaConfidentialUSDC` (the cUSDC wrapper), and `Chama` (the ROSCA contract, configured to accept both `ChamaCash` and `cUSDC`). Pool creators choose which token a given chama is denominated in.

### Frontend

```bash
cd ../web
npm install
npm run dev
```

> **Note:** Production builds use **webpack** (`next build --webpack`) — Turbopack hangs on the Zama relayer's WASM. Dev mode is fine either way.

Visit `http://localhost:3000`, connect MetaMask on Sepolia, and you're in.

## Demo walkthrough

Run the full flow end-to-end:

1. **`/wrap`** — Claim mock USDC from the faucet, then wrap it into encrypted `cUSDC`. Your USDC balance is public; your cUSDC balance is ciphertext that only you can decrypt.
2. **`/create`** — Create a 5-member chama denominated in cUSDC. You become member 0.
3. **`/explore`** — Open in another wallet, browse open chamas, join.
4. **`/chama/[id]`** — Once full, the organizer calls **Lock**. The seed is drawn by the coprocessor (no human picks it). Anyone clicks **Reveal Rotation** to commit the verified permutation. Group goes Active.
5. Each member clicks **Contribute** for the current cycle. After all `memberLimit` contributions are in, the cycle's recipient clicks **Claim Pot**. The encrypted pot is `confidentialTransfer`'d to them; only they can decrypt the running balance.
6. Repeat until the chama enters **Complete**.

## V2 roadmap

The encryption primitive is wired in for V1 even where it doesn't yet hide anything. Each item below flips on additional privacy without an architectural rewrite:

- **Variable contributions within `[min, max]`** — encrypted per-member amounts; `FHE.le` / `FHE.ge` enforce bounds; `FHE.add` aggregates. The per-cycle pot total becomes genuinely hidden.
- **Async cycle-complete check** — encrypt `contributionsThisCycle`, gate `claimPot` on a relayer decryption proof. Hides per-cycle progress from observers.
- **Late / default handling** — slashing, grace windows, partial-pot redistribution.
- **Time-enforced cycles** — currently `cyclePeriodSeconds` is UI metadata; V2 enforces it on-chain (or via a keeper).
- **Group discovery / reputation** — opt-in public organizer history, encrypted member reputation.

## Stack

- **Solidity 0.8.27** with `viaIR`, `@fhevm/solidity` 0.11.x, `@openzeppelin/confidential-contracts` 0.4.x
- **Hardhat** + `@fhevm/hardhat-plugin` — full FHE pipeline in tests, no mocks
- **Next.js 16** (App Router) — webpack builds (Turbopack hangs on Zama WASM)
- **ethers v6** + `@zama-fhe/relayer-sdk` 0.4.x for client-side encryption + decryption proofs
- **Tailwind 4** for the UI

## Status

Hackathon build for Zama Season 2. Build started 2026-04-26. Same team shipped Cipher21 in Season 1 — Chama deliberately reuses Cipher21's Next.js 16 + webpack + relayer-sdk integration patterns.

## Further reading

- [`SPEC.md`](./SPEC.md) — full project brief with contract surface, frontend page-by-page breakdown, and risk register
- [Zama Protocol docs](https://docs.zama.ai/protocol)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)

## License

BSD-3-Clause-Clear
