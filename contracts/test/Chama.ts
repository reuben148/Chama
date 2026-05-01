import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import {
  Chama,
  Chama__factory,
  ChamaCash,
  ChamaCash__factory,
  ChamaConfidentialUSDC,
  ChamaConfidentialUSDC__factory,
  MockUSDC,
  MockUSDC__factory,
} from "../types";

const CONTRIBUTION: bigint = 50_000_000n; // 50 CHAMA (6 decimals)
const CYCLE_PERIOD: number = 7 * 24 * 3600; // 1 week
const MEMBER_LIMIT = 5;
const FAR_FUTURE = Math.floor(Date.now() / 1000) + 100 * 365 * 24 * 3600;

enum GroupState {
  Recruiting = 0,
  Sealing = 1,
  Active = 2,
  Complete = 3,
}

const UINT64_MASK = (1n << 64n) - 1n;

/// JS twin of Chama._isFisherYates. Must stay byte-identical to the Solidity
/// algorithm — both must produce the same permutation from the same seed.
function fisherYates(seed: bigint, n: number): number[] {
  const perm = Array.from({ length: n }, (_, i) => i);
  let s = seed & UINT64_MASK;
  for (let i = n - 1; i > 0; i--) {
    const encoded = ethers.AbiCoder.defaultAbiCoder().encode(["uint64"], [s]);
    const hash = ethers.keccak256(encoded);
    s = BigInt(hash) & UINT64_MASK;
    const j = Number(s % BigInt(i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm;
}

async function deployFixture() {
  const [deployer, alice, bob, carol, dan, eve, frank] = await ethers.getSigners();

  const cashFactory = (await ethers.getContractFactory(
    "ChamaCash"
  )) as ChamaCash__factory;
  const cash = (await cashFactory.deploy(deployer.address)) as ChamaCash;
  const cashAddress = await cash.getAddress();

  const usdcFactory = (await ethers.getContractFactory(
    "MockUSDC"
  )) as MockUSDC__factory;
  const usdc = (await usdcFactory.deploy()) as MockUSDC;
  const usdcAddress = await usdc.getAddress();

  const cusdcFactory = (await ethers.getContractFactory(
    "ChamaConfidentialUSDC"
  )) as ChamaConfidentialUSDC__factory;
  const cusdc = (await cusdcFactory.deploy(usdcAddress)) as ChamaConfidentialUSDC;
  const cusdcAddress = await cusdc.getAddress();

  const chamaFactory = (await ethers.getContractFactory(
    "Chama"
  )) as Chama__factory;
  const chama = (await chamaFactory.deploy([
    cashAddress,
    cusdcAddress,
  ])) as Chama;
  const chamaAddress = await chama.getAddress();

  return {
    chama,
    chamaAddress,
    cash,
    cashAddress,
    usdc,
    usdcAddress,
    cusdc,
    cusdcAddress,
    deployer,
    alice,
    bob,
    carol,
    dan,
    eve,
    frank,
  };
}

async function fundAndAuthorize(
  cash: ChamaCash,
  chamaAddress: string,
  signer: HardhatEthersSigner
) {
  await cash.connect(signer).claim();
  await cash.connect(signer).setOperator(chamaAddress, FAR_FUTURE);
}

async function fundCusdcAndAuthorize(
  usdc: MockUSDC,
  cusdc: ChamaConfidentialUSDC,
  cusdcAddress: string,
  chamaAddress: string,
  signer: HardhatEthersSigner,
  underlyingAmount: bigint
) {
  // Mint test USDC to the member, approve the wrapper to pull, wrap to cUSDC,
  // and authorize Chama as ERC-7984 operator on the wrapper. After this, the
  // member's confidential cUSDC balance is `underlyingAmount` (at rate 1).
  await usdc.connect(signer).mint(signer.address, underlyingAmount);
  await usdc.connect(signer).approve(cusdcAddress, underlyingAmount);
  await cusdc.connect(signer).wrap(signer.address, underlyingAmount);
  await cusdc.connect(signer).setOperator(chamaAddress, FAR_FUTURE);
}

/// Run the two-step lock: draws the FHE seed, decrypts it, computes the
/// Fisher-Yates permutation in JS, submits revealRotation. Returns the
/// resulting plaintext rotation order.
async function lockAndReveal(
  chama: Chama,
  organizer: HardhatEthersSigner,
  groupId: number,
  memberLimit: number
): Promise<{ seed: bigint; permutation: number[] }> {
  await chama.connect(organizer).lockGroup(groupId);

  const seedHandle = await chama.getSeedHandle(groupId);
  const instance = await fhevm.createInstance();
  const decRes = (await instance.publicDecrypt([seedHandle])) as {
    clearValues: Record<string, bigint | boolean>;
    abiEncodedClearValues: string;
    decryptionProof: string;
  };
  const seed = BigInt(decRes.clearValues[seedHandle] as bigint) & UINT64_MASK;
  const permutation = fisherYates(seed, memberLimit);

  await chama
    .connect(organizer)
    .revealRotation(
      groupId,
      permutation,
      decRes.abiEncodedClearValues,
      decRes.decryptionProof
    );
  return { seed, permutation };
}

describe("Chama (V1)", function () {
  let signers: {
    deployer: HardhatEthersSigner;
    alice: HardhatEthersSigner;
    bob: HardhatEthersSigner;
    carol: HardhatEthersSigner;
    dan: HardhatEthersSigner;
    eve: HardhatEthersSigner;
  };

  before(async function () {
    const [deployer, alice, bob, carol, dan, eve] = await ethers.getSigners();
    signers = { deployer, alice, bob, carol, dan, eve };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("Skipping local test suite — not running on mock FHEVM");
      this.skip();
    }
  });

  describe("creation + recruitment", function () {
    it("createGroup auto-joins the organizer as member 0", async function () {
      const { chama, cashAddress, alice } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "Family Savings", MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);

      const info = await chama.getGroupInfo(0);
      expect(info.name).to.equal("Family Savings");
      expect(info.organizer).to.equal(alice.address);
      expect(info.memberLimit).to.equal(MEMBER_LIMIT);
      expect(info.contributionAmount).to.equal(CONTRIBUTION);
      expect(info.state).to.equal(BigInt(GroupState.Recruiting));
      expect(info.memberCount).to.equal(1n);

      const members = await chama.getMembers(0);
      expect(members[0]).to.equal(alice.address);
    });

    it("rejects bad parameters at creation", async function () {
      const { chama, cashAddress, alice } = await deployFixture();
      await expect(
        chama.connect(alice).createGroup(cashAddress, "X",1, CONTRIBUTION, CYCLE_PERIOD)
      ).to.be.revertedWith("bad member limit");
      await expect(
        chama.connect(alice).createGroup(cashAddress, "X",21, CONTRIBUTION, CYCLE_PERIOD)
      ).to.be.revertedWith("bad member limit");
      await expect(
        chama.connect(alice).createGroup(cashAddress, "X",MEMBER_LIMIT, 0, CYCLE_PERIOD)
      ).to.be.revertedWith("bad contribution");
      await expect(
        chama.connect(alice).createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, 0)
      ).to.be.revertedWith("bad period");
    });

    it("members can join up to the limit, then joinGroup reverts", async function () {
      const { chama, cashAddress, alice, bob, carol, dan, eve, frank } =
        await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);

      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      const info = await chama.getGroupInfo(0);
      expect(info.memberCount).to.equal(5n);

      // 6th attempt fails — group is full.
      await expect(chama.connect(frank).joinGroup(0)).to.be.revertedWith("full");
    });

    it("rejects duplicate joins", async function () {
      const { chama, cashAddress, alice, bob } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await expect(chama.connect(bob).joinGroup(0)).to.be.revertedWith(
        "already member"
      );
    });
  });

  describe("locking + sealing", function () {
    it("only organizer can lock, only when full; lock transitions to Sealing", async function () {
      const { chama, cashAddress, alice, bob, carol, dan, eve } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);

      await expect(chama.connect(alice).lockGroup(0)).to.be.revertedWith(
        "not full"
      );

      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      await expect(chama.connect(bob).lockGroup(0)).to.be.revertedWith(
        "not organizer"
      );

      await chama.connect(alice).lockGroup(0);
      const info = await chama.getGroupInfo(0);
      expect(info.state).to.equal(BigInt(GroupState.Sealing));
      expect(info.startTime).to.equal(0n); // not started until reveal

      // Seed handle exists and is publicly decryptable.
      const seedHandle = await chama.getSeedHandle(0);
      const instance = await fhevm.createInstance();
      const dec = (await instance.publicDecrypt([seedHandle])) as {
        clearValues: Record<string, bigint | boolean>;
      };
      expect(typeof dec.clearValues[seedHandle]).to.equal("bigint");
    });

    it("revealRotation transitions Sealing → Active and stores a valid permutation", async function () {
      const { chama, cashAddress, alice, bob, carol, dan, eve } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      const { permutation } = await lockAndReveal(chama, alice, 0, MEMBER_LIMIT);

      const info = await chama.getGroupInfo(0);
      expect(info.state).to.equal(BigInt(GroupState.Active));
      expect(info.startTime).to.be.gt(0n);

      const order = await chama.getRotationOrder(0);
      expect(order.length).to.equal(MEMBER_LIMIT);

      // Sanity: it's a valid permutation of [0..n-1].
      const seen = new Set<number>();
      for (let i = 0; i < order.length; i++) {
        const v = Number(order[i]);
        expect(v).to.be.gte(0).and.lt(MEMBER_LIMIT);
        seen.add(v);
        expect(Number(order[i])).to.equal(permutation[i]);
      }
      expect(seen.size).to.equal(MEMBER_LIMIT);
    });

    it("revealRotation rejects a wrong permutation", async function () {
      const { chama, cashAddress, alice, bob, carol, dan, eve } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      await chama.connect(alice).lockGroup(0);

      const seedHandle = await chama.getSeedHandle(0);
      const instance = await fhevm.createInstance();
      const decRes = (await instance.publicDecrypt([seedHandle])) as {
        clearValues: Record<string, bigint | boolean>;
        abiEncodedClearValues: string;
        decryptionProof: string;
      };

      const wrong = [0, 1, 2, 3, 4]; // identity — almost certainly wrong
      const seed =
        BigInt(decRes.clearValues[seedHandle] as bigint) & UINT64_MASK;
      const real = fisherYates(seed, MEMBER_LIMIT);
      const isAccidentallyIdentity = real.every((v, i) => v === i);

      if (isAccidentallyIdentity) {
        // Cosmic-ray case (1 in 5! = 1/120): swap two entries to force mismatch.
        await expect(
          chama
            .connect(alice)
            .revealRotation(
              0,
              [1, 0, 2, 3, 4],
              decRes.abiEncodedClearValues,
              decRes.decryptionProof
            )
        ).to.be.revertedWith("permutation mismatch");
      } else {
        await expect(
          chama
            .connect(alice)
            .revealRotation(
              0,
              wrong,
              decRes.abiEncodedClearValues,
              decRes.decryptionProof
            )
        ).to.be.revertedWith("permutation mismatch");
      }
    });

    it("rejects revealRotation outside Sealing state", async function () {
      const { chama, cashAddress, alice } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await expect(
        chama.connect(alice).revealRotation(0, [0, 1, 2, 3, 4], "0x", "0x")
      ).to.be.revertedWith("not sealing");
    });
  });

  describe("contribute + claim — full happy path (5 cycles)", function () {
    it("each member receives the pot exactly once across 5 cycles, in random order", async function () {
      const ctx = await deployFixture();
      const { chama, chamaAddress, cash, cashAddress, alice, bob, carol, dan, eve } = ctx;

      await chama
        .connect(alice)
        .createGroup(cashAddress, "Family", MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      const members = [alice, bob, carol, dan, eve];
      for (const m of members) {
        await fundAndAuthorize(cash, chamaAddress, m);
      }

      const { permutation } = await lockAndReveal(
        chama,
        alice,
        0,
        MEMBER_LIMIT
      );

      const recipientsSeen = new Set<string>();

      for (let cycle = 0; cycle < MEMBER_LIMIT; cycle++) {
        for (const m of members) {
          await chama.connect(m).contribute(0);
          expect(await chama.hasContributed(0, cycle, m.address)).to.be.true;
        }

        const recipient = members[permutation[cycle]];
        recipientsSeen.add(recipient.address);

        const balanceBefore = await cash.confidentialBalanceOf(recipient.address);
        const balBefore = await fhevm.userDecryptEuint(
          FhevmType.euint64,
          balanceBefore,
          cashAddress,
          recipient
        );

        await chama.connect(recipient).claimPot(0);
        expect(await chama.isPotClaimed(0, cycle)).to.be.true;

        const balanceAfter = await cash.confidentialBalanceOf(recipient.address);
        const balAfter = await fhevm.userDecryptEuint(
          FhevmType.euint64,
          balanceAfter,
          cashAddress,
          recipient
        );

        const expectedGain = BigInt(MEMBER_LIMIT) * CONTRIBUTION;
        expect(balAfter - balBefore).to.equal(expectedGain);
      }

      // Every member received exactly once.
      expect(recipientsSeen.size).to.equal(MEMBER_LIMIT);

      const info = await chama.getGroupInfo(0);
      expect(info.state).to.equal(BigInt(GroupState.Complete));
    });
  });

  describe("contribute / claim guards", function () {
    async function activeFixture() {
      const ctx = await deployFixture();
      const { chama, chamaAddress, cash, cashAddress, alice, bob, carol, dan, eve } = ctx;
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);
      for (const m of [alice, bob, carol, dan, eve]) {
        await fundAndAuthorize(cash, chamaAddress, m);
      }
      const { permutation } = await lockAndReveal(
        chama,
        alice,
        0,
        MEMBER_LIMIT
      );
      const memberSigners = [alice, bob, carol, dan, eve];
      const cycle0Recipient = memberSigners[permutation[0]];
      // Pick any non-recipient for guards that need one.
      const nonRecipient = memberSigners.find(
        (m) => m.address !== cycle0Recipient.address
      )!;
      return { ...ctx, permutation, cycle0Recipient, nonRecipient };
    }

    it("rejects contribute before lock", async function () {
      const { chama, cashAddress, alice } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await expect(chama.connect(alice).contribute(0)).to.be.revertedWith(
        "not active"
      );
    });

    it("rejects contribute during Sealing", async function () {
      const { chama, cashAddress, alice, bob, carol, dan, eve } = await deployFixture();
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);
      await chama.connect(alice).lockGroup(0); // Sealing — not yet revealed
      await expect(chama.connect(alice).contribute(0)).to.be.revertedWith(
        "not active"
      );
    });

    it("rejects contribute by non-member", async function () {
      const ctx = await activeFixture();
      const { chama, frank } = ctx;
      await expect(chama.connect(frank).contribute(0)).to.be.revertedWith(
        "not member"
      );
    });

    it("rejects double contribute in the same cycle", async function () {
      const ctx = await activeFixture();
      const { chama, alice } = ctx;
      await chama.connect(alice).contribute(0);
      await expect(chama.connect(alice).contribute(0)).to.be.revertedWith(
        "already contributed"
      );
    });

    it("rejects claim by non-recipient", async function () {
      const ctx = await activeFixture();
      const { chama, alice, bob, carol, dan, eve, nonRecipient } = ctx;
      for (const m of [alice, bob, carol, dan, eve]) {
        await chama.connect(m).contribute(0);
      }
      await expect(chama.connect(nonRecipient).claimPot(0)).to.be.revertedWith(
        "not recipient"
      );
    });

    it("rejects claim before all members contributed", async function () {
      const ctx = await activeFixture();
      const { chama, alice, bob, carol, dan, cycle0Recipient } = ctx;
      // 4 of 5 contribute (eve is late).
      for (const m of [alice, bob, carol, dan]) {
        await chama.connect(m).contribute(0);
      }
      await expect(
        chama.connect(cycle0Recipient).claimPot(0)
      ).to.be.revertedWith("cycle not complete");
    });

    it("rejects double claim of the same cycle", async function () {
      const ctx = await activeFixture();
      const { chama, alice, bob, carol, dan, eve, cycle0Recipient } = ctx;
      for (const m of [alice, bob, carol, dan, eve]) {
        await chama.connect(m).contribute(0);
      }
      await chama.connect(cycle0Recipient).claimPot(0);
      // After claim, currentCycleIndex advances; cycle0Recipient is no longer
      // recipient (unless they happen to be cycle 1's recipient too — unlikely
      // but possible). Either way, the invariant we care about is that cycle 0
      // can't be drained again, so we expect a revert.
      await expect(
        chama.connect(cycle0Recipient).claimPot(0)
      ).to.be.reverted;
    });
  });

  describe("recipient pot decryption", function () {
    it("recipient can user-decrypt the running pot after each contribution", async function () {
      const ctx = await deployFixture();
      const { chama, chamaAddress, cash, cashAddress, alice, bob, carol, dan, eve } = ctx;
      await chama
        .connect(alice)
        .createGroup(cashAddress, "X",MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);
      for (const m of [alice, bob, carol, dan, eve]) {
        await fundAndAuthorize(cash, chamaAddress, m);
      }

      const { permutation } = await lockAndReveal(
        chama,
        alice,
        0,
        MEMBER_LIMIT
      );

      const memberSigners = [alice, bob, carol, dan, eve];
      const cycle0Recipient = memberSigners[permutation[0]];
      const chamaAddr = await chama.getAddress();

      for (let i = 0; i < memberSigners.length; i++) {
        await chama.connect(memberSigners[i]).contribute(0);
        const handle = await chama.getPotHandle(0, 0);
        const value = await fhevm.userDecryptEuint(
          FhevmType.euint64,
          handle,
          chamaAddr,
          cycle0Recipient
        );
        expect(value).to.equal(BigInt(i + 1) * CONTRIBUTION);
      }
    });
  });

  describe("token allowlist", function () {
    it("rejects createGroup with an unapproved token", async function () {
      const { chama, alice } = await deployFixture();
      // ZeroAddress is never registered.
      await expect(
        chama
          .connect(alice)
          .createGroup(
            ethers.ZeroAddress,
            "X",
            MEMBER_LIMIT,
            CONTRIBUTION,
            CYCLE_PERIOD
          )
      ).to.be.revertedWith("token not approved");
    });

    it("createGroup records the chosen token and exposes it via getGroupToken", async function () {
      const { chama, cashAddress, cusdcAddress, alice } = await deployFixture();

      await chama
        .connect(alice)
        .createGroup(cashAddress, "Cash Pool", MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama
        .connect(alice)
        .createGroup(cusdcAddress, "USDC Pool", MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);

      expect(await chama.getGroupToken(0)).to.equal(cashAddress);
      expect(await chama.getGroupToken(1)).to.equal(cusdcAddress);
    });
  });

  describe("USDC pool — full cycle through cUSDC wrapper", function () {
    it("members wrap USDC, contribute via cUSDC, recipient claims an encrypted pot", async function () {
      const ctx = await deployFixture();
      const {
        chama,
        chamaAddress,
        usdc,
        cusdc,
        cusdcAddress,
        alice,
        bob,
        carol,
        dan,
        eve,
      } = ctx;

      await chama
        .connect(alice)
        .createGroup(cusdcAddress, "USDC Family", MEMBER_LIMIT, CONTRIBUTION, CYCLE_PERIOD);
      await chama.connect(bob).joinGroup(0);
      await chama.connect(carol).joinGroup(0);
      await chama.connect(dan).joinGroup(0);
      await chama.connect(eve).joinGroup(0);

      const members = [alice, bob, carol, dan, eve];
      const fundEach = CONTRIBUTION * BigInt(MEMBER_LIMIT);
      for (const m of members) {
        await fundCusdcAndAuthorize(usdc, cusdc, cusdcAddress, chamaAddress, m, fundEach);
      }

      const { permutation } = await lockAndReveal(chama, alice, 0, MEMBER_LIMIT);
      const recipient = members[permutation[0]];

      // Snapshot recipient's confidential cUSDC balance before claim.
      const balBefore = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        await cusdc.confidentialBalanceOf(recipient.address),
        cusdcAddress,
        recipient
      );

      for (const m of members) {
        await chama.connect(m).contribute(0);
      }
      await chama.connect(recipient).claimPot(0);

      const balAfter = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        await cusdc.confidentialBalanceOf(recipient.address),
        cusdcAddress,
        recipient
      );

      // Recipient paid one CONTRIBUTION and received MEMBER_LIMIT * CONTRIBUTION.
      const expectedGain = BigInt(MEMBER_LIMIT - 1) * CONTRIBUTION;
      expect(balAfter - balBefore).to.equal(expectedGain);
      expect(await chama.isPotClaimed(0, 0)).to.be.true;
    });
  });
});
