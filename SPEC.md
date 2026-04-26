# Chama — Confidential Group Savings Circles on Zama Protocol

> **A rotating savings circle (ROSCA) on-chain where each member's individual contribution stays encrypted under FHE, but the pot rotation and total are publicly verifiable.**

---

## What this document is

A complete project brief, written for a fresh AI coding agent (or developer) to read cold and start building. Includes background context, the product, smart contract surface, frontend pages, tech stack, MVP scope, risks, and milestones.

If you're picking this up later, **read top-to-bottom once before writing any code.**

---

## The name — "Chama"

**Chama** (Swahili: "group" or "council") is the East African name for a Rotating Savings and Credit Association (ROSCA). Real institution, used by ~70% of adults in some African economies. Choosing this name signals authentic respect for the financial tradition we're bringing on-chain.

Alternatives if Chama feels too niche:
- **Tonti** — references the historical "tontine" (1653, Lorenzo de Tonti)
- **Pacto** — Spanish/Latin "pact"; emphasizes the group commitment

Working name: **Chama.**

Suggested domains: `chama.app`, `chama.fi`, `chama.xyz`

---

## Background — what's a ROSCA?

If you're unfamiliar: a **Rotating Savings and Credit Association** is a savings-and-credit pact between N people. Every cycle (week / month), each member contributes a fixed amount. One member receives the entire pot that cycle. Rotation continues until everyone has received exactly once.

**Example:** 10 friends each contribute $100/month. Each month, one person gets $1,000. After 10 months, everyone is even — but each person got a $1,000 lump-sum at one point during the year, when they needed it.

Why people use ROSCAs:
- **Forced savings discipline** (peer pressure beats willpower)
- **Lump-sum access** (for school fees, capital purchases, medical) without a bank loan
- **No interest, no credit score required** (peer trust replaces banks)
- **Financial inclusion** for the unbanked — works without any institutional infrastructure

**Market size:**
- ~$50B+ flowing through informal ROSCAs globally each year
- Nearly universal in West/East Africa, Latin America, Asian diaspora communities
- Names: Chama (Kenya), Susu (Ghana), Esusu (Nigeria), Tanda (Mexico), Cundina (Mexican-American), Hui (China), Stokvel (South Africa), Paluwagan (Philippines), Kommittee (India), Cağ (Turkey)

---

## The problem ROSCAs have today

| Pain | Where it bites |
|---|---|
| **Trust the organizer** | The "treasurer" can run off with the pot |
| **Manual coordination** | Tracking who paid when via WhatsApp / paper |
| **No record of default** | If someone disappears mid-cycle, no recourse |
| **Income visibility** | Group members see each other's contribution levels — culturally sensitive |
| **Cross-border** | Can't easily run a chama with diaspora family abroad |
| **Banking gap** | Underbanked users have no formal alternative |

## The problem on-chain alternatives have

You could put a chama on a regular smart contract today (some have). But:
- All contribution amounts visible on-chain → **defeats the privacy reason ROSCAs exist**
- Members can see who's contributing what to the same pot → social pressure / shame
- Treasury balance public → exposes group wealth to anyone

## Why FHE solves this

Three things have to be simultaneously true:
1. **The contract must verify each member contributed the right amount** (else default detection breaks)
2. **Other members must NOT see individual contribution amounts**
3. **The pot total must be calculable** (so the recipient can claim it)

ZK can prove "I contributed ≥ X" but can't aggregate across N members under encryption.
Off-chain trust defeats the point.
Public ledger violates (2).

**Only FHE can give you all three:**
- Each contribution is an encrypted `euint64`
- Contract calls `FHE.add` to aggregate the encrypted pot
- Recipient gets `confidentialTransfer` of the encrypted pot total
- Other members see only that "X contributed" (boolean), not how much

---

## The product

### One-screen explainer for normies

> *"You and 9 friends each agree to contribute $100/month for 10 months. Every month, one of you gets the full $1,000 pot. After 10 months, everyone got their lump sum. Chama runs the math, holds the funds, and rotates the pot — but no one (not even Chama) ever sees what anyone individually contributed."*

### User personas

1. **Organizer** — Creates a chama, sets parameters, invites members. Often a community elder, family matriarch, or trusted friend.
2. **Member** — Joins a chama, contributes monthly, receives pot once during the cycle. Most users.
3. **Recipient (per cycle)** — Whichever member is up to receive the pot this cycle. Rotates.

### Core flows

**Flow 1 — Create a Chama**
- Organizer fills out form: name, member count (e.g. 5), contribution amount (e.g. 50 C-USDC), cycle period (e.g. weekly/monthly), rotation order (sequential / lottery)
- Deploys a new chama via `createGroup()`
- Gets shareable invite link

**Flow 2 — Join a Chama**
- Member opens invite link
- Sees group details (name, contribution amount, period, current member count, organizer)
- Connects wallet, claims a slot
- Authorizes the chama contract as operator on the chips token (one-time)

**Flow 3 — Lock & Start**
- Once member quota hit, organizer locks the chama
- Rotation order is determined (sequential or via on-chain randomness)
- First cycle begins

**Flow 4 — Contribute (each cycle)**
- Member opens chama page, sees: *"Cycle 3 of 10 · Alice receives this round · 4 days remaining"*
- Clicks Contribute
- Confidential transfer happens via operator pull
- UI confirms: contribution registered

**Flow 5 — Receive Pot**
- When it's your turn, UI says: *"It's your round! Pot ready: ~500 C-USDC"*
- Click Claim
- Encrypted pot transfers to your wallet via `confidentialTransfer`

**Flow 6 — Default Handling (V1: minimal)**
- If a member misses contribution before deadline:
  - V1: status shows "Member X is late" — others can still see the round complete
  - V2: pot reduced proportionally OR collateral slashed OR replacement member auto-assigned

---

## Smart contract surface

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, euint64, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
import { ERC7984 } from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

contract Chama is ZamaEthereumConfig {
    enum State { Recruiting, Active, Complete }

    struct Group {
        string name;
        address organizer;
        uint8 memberLimit;
        uint64 contributionAmount;     // public per-group config
        uint32 cyclePeriodSeconds;
        uint32 startTime;              // 0 until locked
        uint8 currentCycleIndex;       // 0..memberLimit-1
        address[] members;             // public; ordered by join time
        uint8[] rotationOrder;         // public; index into members[]
        mapping(uint8 => mapping(address => ebool)) hasContributed; // encrypted ack flag
        mapping(uint8 => euint64) potBalance;                       // encrypted aggregate per cycle
        mapping(uint8 => bool) potClaimed;                          // public claim status
        State state;
    }

    ERC7984 public immutable token;

    mapping(uint256 => Group) private _groups;
    uint256 public nextGroupId;

    event GroupCreated(uint256 indexed groupId, address indexed organizer, uint8 memberLimit, uint64 contributionAmount);
    event MemberJoined(uint256 indexed groupId, address indexed member, uint8 slot);
    event GroupLocked(uint256 indexed groupId, uint32 startTime);
    event ContributionMade(uint256 indexed groupId, address indexed member, uint8 cycle);
    event PotClaimed(uint256 indexed groupId, address indexed recipient, uint8 cycle);

    constructor(ERC7984 token_) {
        token = token_;
    }

    function createGroup(string calldata name, uint8 memberLimit, uint64 contributionAmount, uint32 cyclePeriodSeconds) external returns (uint256 groupId);

    function joinGroup(uint256 groupId) external;

    function lockGroup(uint256 groupId) external;  // only organizer; randomizes rotation

    function contribute(uint256 groupId) external; // pulls fixed amount via operator pattern

    function claimPot(uint256 groupId) external;   // current-cycle recipient calls

    // Views
    function getGroupInfo(uint256 groupId) external view returns (...);
    function getMyStatus(uint256 groupId, address member) external view returns (...);
}
```

### FHE primitives in play

| Primitive | Used for |
|---|---|
| `FHE.asEuint64(amount)` | Wrap fixed contribution amount as ciphertext for pool addition |
| `FHE.add(potBalance[c], contribution)` | Encrypted aggregation of the pot |
| `FHE.allowThis(potBalance[c])` | Persist pot ciphertext between contribution txs |
| `FHE.allow(potBalance[c], recipient)` | Let the recipient decrypt their pot when claiming |
| `confidentialTransferFrom` (ERC-7984) | Pull encrypted contribution from member's chip balance |
| `confidentialTransfer` (ERC-7984) | Pay out the encrypted pot to recipient |
| Operator pattern (`setOperator`) | Members authorize the chama once; subsequent contributions need no popup |

---

## Frontend pages

| Path | Purpose |
|---|---|
| `/` | Landing — explain chamas + privacy story |
| `/create` | Wizard for creating a new chama |
| `/explore` | Browse public chamas accepting members |
| `/chama/[id]` | Group page — status, members, contribute/claim actions |
| `/dashboard` | Logged-in view — your active chamas + status |
| `/how-it-works` | Educational page (great for video B-roll) |

### Visual design

- Less Vegas/casino than Cipher21
- More "trust + financial product" — clean, calm, professional
- Color palette: muted earth tones + emerald accent (privacy)
- Typography: serif for trust, mono for technical bits
- Reference: Wise, Mercury, Nayms — "competent fintech" feel

---

## Tech stack

| Layer | Stack |
|---|---|
| Smart contracts | Solidity 0.8.27, `@fhevm/solidity` 0.11.x, `@openzeppelin/confidential-contracts` 0.4.x, `viaIR` |
| Tests | Hardhat + `@fhevm/hardhat-plugin` (real FHE pipeline, no mocks) |
| Frontend | Next.js 16 (App Router, **webpack prod build — not Turbopack**), Tailwind 4, ethers v6, `@zama-fhe/relayer-sdk` 0.4.x |
| Token | ERC-7984 — either Zama's cUSDT (if address available) or a custom "ChamaCash" with a free claim faucet |
| Deployment | Sepolia for v1; Vercel for frontend |

---

## MVP scope (Season 2 entry)

**Ship in 4-5 weeks. Cut everything else for v2.**

### V1 includes

- Single template: 5-member groups, monthly cycles, fixed contribution
- Sequential rotation only (join order = receive order)
- Manual cycle advancement (organizer triggers each cycle)
- Default handling: shows "X is late" but no slashing
- Custom ChamaCash token with free claim faucet (à la Cipher21 Chips)
- Frontend: create + join + contribute + claim flows
- Hands-off educational landing page
- 3-min video pitch (real-person)
- README + how-it-works in-app docs

### V2 deferred

- Variable group sizes + cycle periods
- Random rotation (encrypted lottery via `FHE.randEuint8`)
- Default management with collateralization or slashing
- Reputation scores for on-time contributors
- Multi-token support (cUSDT, USDC, custom)
- Mobile-first redesign for diaspora users
- Notification system (email/push when contribution due)
- Group chat or attached comms

---

## Risks & open questions

| Risk | Mitigation for V1 |
|---|---|
| **Default scenarios** complex (sybil, no-show, partial pay) | V1: just track "late"; document for V2 |
| **Cold start** — need 5 committed users per group | Demo seed by you running test groups across multiple wallets |
| **Regulatory** — informal lending/banking in some jurisdictions | Frame as "savings circle"; add jurisdiction selector + disclaimer |
| **Pot recipient must be online** to claim | Auto-claim option: contract pushes pot to recipient's chips wallet at cycle end |
| **Can't undo a join** | V1: members can leave only before lockGroup |
| **Encrypted pot decrypt cost** for recipient | One user-decrypt per claim; same cost as Cipher21 settlement |
| **What's stopping organizer running off with their own contribution before lockGroup?** | All contribution flow happens AFTER lockGroup; pre-lock = no funds movement |

### Open design decisions

1. **Auto-rotation vs. manual cycles?** Auto is cleaner (cron-style on chain) but needs reliable trigger.
2. **Encrypted vs. plaintext rotation order?** Plaintext is fine — rotation isn't the secret, contribution amounts are.
3. **Variable contribution amounts per member?** V1: no, all members contribute equally. V2: maybe (income-weighted chamas).
4. **Public vs. invite-only chamas?** V1: support both — visibility flag on creation.

---

## Build phases (4-5 weeks total)

### Phase 1 — Contracts (1.5 weeks)
- ChamaCash ERC-7984 token (~80 lines, faucet)
- Chama core contract (state machine, contribute, claim)
- 6-8 Hardhat tests covering: create → join → lock → contribute (3 cycles) → claim → complete
- Deploy + verify on Sepolia
- Seed test groups for demo data

### Phase 2 — Frontend core (1.5 weeks)
- Next.js scaffold + design system from Cipher21 patterns
- /create wizard
- /chama/[id] dashboard
- /dashboard for logged-in users
- ChamaCash claim + operator authorize flows
- Cached EIP-712 multi-contract session

### Phase 3 — Polish (1 week)
- /explore page with public chamas feed
- /how-it-works page
- Empty / loading / error states
- Mobile pass
- Confetti on pot claim

### Phase 4 — Submit (1 week)
- 3-min video pitch
- README finalization
- Vercel deploy
- Seed 3-4 active demo chamas
- Twitter teaser + submission

---

## Glossary

- **Chama** — Swahili for "group/council"; East African name for a ROSCA
- **ROSCA** — Rotating Savings and Credit Association
- **Susu / Esusu / Tanda / Tontine** — regional names for the same concept
- **Cycle** — one period (week/month) of the chama
- **Pot** — the accumulated contributions paid to one member per cycle
- **Rotation** — the order in which members receive the pot
- **Default** — when a member fails to contribute on time
- **ERC-7984** — confidential token standard (encrypted balances + transfers)
- **FHE** — Fully Homomorphic Encryption
- **FHEVM** — Zama's FHE-enabled EVM
- **Operator (ERC-7984)** — address authorized to spend tokens on holder's behalf
- **Relayer** — Zama's off-chain decryption service
- **publicDecrypt / userDecrypt** — flows for revealing encrypted state to public / single user

---

## Reference: lessons from Cipher21 (the previous build by same builder)

These are battle-tested patterns to reuse:

1. **Use webpack for Next.js 16 prod builds** — `next build --webpack` in `package.json`. Turbopack hangs indefinitely on the Zama SDK's WASM bundles.
2. **`serverExternalPackages: ["@zama-fhe/relayer-sdk"]`** in `next.config.ts` to skip bundling the WASM blobs.
3. **Cached EIP-712 session covers MULTIPLE contracts** — sign once, decrypt from N contract addresses.
4. **Stack-too-deep on Solidity?** Enable `viaIR: true` in hardhat config.
5. **`abiEncodedClearValues` from publicDecrypt** is the canonical cleartext format for `FHE.checkSignatures`. Don't try to hand-roll `abi.encode(uint8, bool, ...)` — KMS uses uint256 per handle.
6. **`FHE.allowTransient(amount, address(token))`** before calling `confidentialTransferFrom` — the token contract needs ACL to operate on the amount you computed.
7. **Vercel monorepo deploy** — set Root Directory to `web` (or wherever the Next.js app lives).
8. **Zama relayer occasionally 500s** — implement retry on the publicDecrypt flow; on-chain state is safe in either case.
9. **First-time popup soup is brutal** — use cached EIP-712 + ERC-7984 operator pattern to reduce to one popup per session.
10. **Pre-render placeholder facedown cards** before tx confirms — fills dead time during 12s Sepolia block waits.

The Cipher21 codebase at `/Users/mano.dev/localrepos/hackathons/zama_hack/` has working examples of all of these.

---

## Why this wins Season 2

| Season 2 theme | How Chama hits it |
|---|---|
| **Onchain finance** | ✅ Real money flows, ERC-7984 settlement, structured savings product |
| **RWA** | ✅ Real-world informal market ($50B+ ROSCAs globally) brought on-chain |
| **Compliance-native** | ✅ KYC-gated chamas trivial to add; jurisdiction selectors; encrypted contribution data is GDPR-perfect |
| **Tooling** | ✅ The "encrypted aggregation pool" primitive is reusable for any group-pooling app |

**Pitch in one sentence to a Zama judge:** *"Chama brings the world's most popular informal financial product — rotating savings circles — on-chain with full contribution privacy under FHE. It's a $50B existing market that can't go on-chain without confidentiality."*

---

## Out of scope (don't build these)

- DAO governance over chama parameters
- Liquidity provision / yield on idle pot funds
- Token-gated invite-only chamas
- NFT receipts of completed chamas
- Cross-chain support
- Mobile native app

All of the above are V3+ stretches. The MVP wins by being a clean, focused, *working* implementation of a real cultural-financial primitive.

---

## Status

- **Spec written:** 2026-04-26
- **Builder:** same as Cipher21
- **Build start:** TBD (post Cipher21 submission, after May 10 2026)
- **Target submission:** Zama Season 2 (date TBD by Zama)
