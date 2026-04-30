"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { Button } from "@/components/Button";
import {
  Chama,
  ChamaCash,
  GroupState,
  OPERATOR_EXPIRY_SECONDS,
  chamaToDisplay,
  formatChama,
} from "@/lib/contracts";
import {
  fetchGroup,
  isOperatorAuthorized,
  setOperator,
  claimFaucet,
  nextFaucetClaim,
  type GroupInfo,
} from "@/lib/chama-hooks";
import { getFhevmInstance } from "@/lib/fhevm";
import {
  getOrCreateDecryptSession,
  userDecryptHandles,
} from "@/lib/fhevm-session";
import { fisherYatesFromSeed } from "@/lib/rotation";
import { shortAddress } from "@/lib/wallet";
import { formatDuration } from "@/lib/utils";

export default function ChamaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const groupId = BigInt(id);
  const { wallet, connect, connecting } = useWallet();
  const router = useRouter();

  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [potCleartext, setPotCleartext] = useState<bigint | null>(null);
  const [opAuthorized, setOpAuthorized] = useState<boolean | null>(null);
  const [faucetReadyAt, setFaucetReadyAt] = useState<number | null>(null);

  async function refresh() {
    if (!wallet) return;
    setLoading(true);
    setError(null);
    try {
      const g = await fetchGroup(wallet.provider, groupId);
      setGroup(g);
      const isOp = await isOperatorAuthorized(wallet.provider, wallet.address);
      setOpAuthorized(isOp);
      const next = await nextFaucetClaim(wallet.provider, wallet.address);
      setFaucetReadyAt(next);
      // Clear stale pot decryption — the cycle / handle may have advanced.
      setPotCleartext(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load chama");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (wallet) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, groupId]);

  if (!wallet) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <p className="serif text-3xl mb-4">Connect to view this chama.</p>
        <p className="text-ink-muted mb-8">
          Group activity, contributions, and your slot all need a wallet.
        </p>
        <Button onClick={connect} loading={connecting} size="lg">
          Connect wallet
        </Button>
      </div>
    );
  }

  if (loading && !group) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center text-ink-muted">
        Loading chama…
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <p className="serif text-2xl mb-4">Couldn&rsquo;t load this chama.</p>
        <p className="text-oxblood text-sm mono">{error}</p>
        <Link href="/explore" className="text-emerald mt-6 inline-block">
          ← Back to explore
        </Link>
      </div>
    );
  }

  const me = wallet.address.toLowerCase();
  const isMember = group.members
    .map((m) => m.toLowerCase())
    .includes(me);
  const isOrganizer = group.organizer.toLowerCase() === me;
  const isRecipient =
    group.state === GroupState.Active &&
    group.currentRecipient.toLowerCase() === me;
  const myIndex = group.members.findIndex((m) => m.toLowerCase() === me);
  const myPaidThisCycle = myIndex >= 0 && group.paidThisCycle[myIndex];
  const allPaidThisCycle = group.contributionsThisCycle === group.memberLimit;

  async function ensureOperatorThen(action: () => Promise<void>) {
    if (opAuthorized === false) {
      setPendingAction("authorize");
      try {
        await setOperator(wallet!.provider, OPERATOR_EXPIRY_SECONDS);
        setOpAuthorized(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to authorize");
        setPendingAction(null);
        return;
      }
    }
    await action();
  }

  async function doJoin() {
    setPendingAction("join");
    setError(null);
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.joinGroup(groupId);
      await tx.wait();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to join");
    } finally {
      setPendingAction(null);
    }
  }

  async function doLock() {
    setPendingAction("lock");
    setError(null);
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.lockGroup(groupId);
      await tx.wait();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to lock");
    } finally {
      setPendingAction(null);
    }
  }

  async function doReveal() {
    setPendingAction("reveal");
    setError(null);
    try {
      const reader = new Contract(Chama.address, Chama.abi, wallet!.provider);
      const seedHandle: string = await reader.getSeedHandle(groupId);

      // Public-decrypt the FHE-drawn seed via the relayer.
      const instance = await getFhevmInstance(window.ethereum!);
      const result = (await instance.publicDecrypt([seedHandle])) as {
        clearValues: Record<string, bigint | boolean>;
        abiEncodedClearValues: string;
        decryptionProof: string;
      };
      const raw = result.clearValues[seedHandle];
      const seed =
        typeof raw === "bigint"
          ? raw
          : typeof raw === "string"
            ? BigInt(raw)
            : BigInt(0);

      const permutation = fisherYatesFromSeed(seed, group!.memberLimit);

      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.revealRotation(
        groupId,
        permutation,
        result.abiEncodedClearValues,
        result.decryptionProof
      );
      await tx.wait();
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to reveal rotation"
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function doContribute() {
    await ensureOperatorThen(async () => {
      setPendingAction("contribute");
      setError(null);
      try {
        const signer = await wallet!.provider.getSigner();
        const c = new Contract(Chama.address, Chama.abi, signer);
        const tx = await c.contribute(groupId);
        await tx.wait();
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Contribution failed");
      } finally {
        setPendingAction(null);
      }
    });
  }

  async function doClaim() {
    setPendingAction("claim");
    setError(null);
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.claimPot(groupId);
      await tx.wait();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Claim failed");
    } finally {
      setPendingAction(null);
    }
  }

  async function doFaucet() {
    setPendingAction("faucet");
    setError(null);
    try {
      await claimFaucet(wallet!.provider);
      const next = await nextFaucetClaim(wallet!.provider, wallet!.address);
      setFaucetReadyAt(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Faucet claim failed");
    } finally {
      setPendingAction(null);
    }
  }

  async function decryptPot() {
    setPendingAction("decrypt");
    setError(null);
    try {
      const c = new Contract(Chama.address, Chama.abi, wallet!.provider);
      const handle: string = await c.getPotHandle(
        groupId,
        group!.currentCycleIndex
      );
      const instance = await getFhevmInstance(window.ethereum!);
      const session = await getOrCreateDecryptSession(
        instance,
        wallet!.provider,
        [Chama.address]
      );
      const result = await userDecryptHandles(
        instance,
        session,
        Chama.address,
        [handle]
      );
      const value = result[handle];
      if (typeof value === "bigint") setPotCleartext(value);
      else if (typeof value === "string") setPotCleartext(BigInt(value));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to decrypt pot"
      );
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-12">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="tracked text-xs text-emerald mb-2">
            ◆ {stateLabel(group.state)}
          </p>
          <h1 className="serif text-4xl mb-2">{group.name}</h1>
          <p className="text-ink-muted text-sm">
            Organized by{" "}
            <span className="mono text-ink">
              {shortAddress(group.organizer)}
            </span>{" "}
            · Group #{groupId.toString()}
          </p>
        </div>
        {group.state === GroupState.Active && (
          <CycleClock group={group} />
        )}
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        <Stat label="Contribution" value={chamaToDisplay(group.contributionAmount)} />
        <Stat
          label="Cycle pot"
          value={chamaToDisplay(
            group.contributionAmount * BigInt(group.memberLimit)
          )}
        />
        <Stat
          label="Members"
          value={`${group.memberCount} / ${group.memberLimit}`}
        />
        <Stat label="Cycle period" value={formatDuration(group.cyclePeriodSeconds)} />
      </div>

      {/* State-specific action panel */}
      {group.state === GroupState.Recruiting && (
        <RecruitingPanel
          group={group}
          isMember={isMember}
          isOrganizer={isOrganizer}
          pendingAction={pendingAction}
          onJoin={doJoin}
          onLock={doLock}
        />
      )}

      {group.state === GroupState.Sealing && (
        <SealingPanel
          isMember={isMember}
          pendingAction={pendingAction}
          onReveal={doReveal}
        />
      )}

      {group.state === GroupState.Active && (
        <ActivePanel
          group={group}
          isMember={isMember}
          isRecipient={isRecipient}
          myPaidThisCycle={myPaidThisCycle}
          allPaidThisCycle={allPaidThisCycle}
          pendingAction={pendingAction}
          potCleartext={potCleartext}
          opAuthorized={opAuthorized}
          faucetReadyAt={faucetReadyAt}
          onContribute={doContribute}
          onClaim={doClaim}
          onDecryptPot={decryptPot}
          onFaucet={doFaucet}
        />
      )}

      {group.state === GroupState.Complete && (
        <div className="bg-emerald-tint border border-emerald/30 rounded-lg p-6 text-center">
          <p className="serif text-3xl text-emerald-deep mb-2">
            Chama complete
          </p>
          <p className="text-emerald-deep/70 text-sm">
            All {group.memberLimit} cycles settled. Every member received the
            pot once.
          </p>
        </div>
      )}

      {error && (
        <div className="mt-6 bg-oxblood/10 border border-oxblood/20 text-oxblood text-sm rounded-md p-3">
          {error}
        </div>
      )}

      {/* Members table */}
      <section className="mt-12">
        <p className="tracked text-xs text-ink-muted mb-4">
          ◆ Members &amp; rotation
        </p>
        <div className="bg-card border border-line rounded-lg overflow-hidden">
          {group.members.map((addr, i) => {
            const isMe = addr.toLowerCase() === me;
            const isOrg = addr.toLowerCase() === group.organizer.toLowerCase();
            const isCurrent =
              group.state === GroupState.Active &&
              group.currentRecipient.toLowerCase() === addr.toLowerCase();
            const paid = group.paidThisCycle[i];
            const slotInRotation =
              group.rotationOrder.indexOf(i) >= 0
                ? group.rotationOrder.indexOf(i)
                : i;
            return (
              <div
                key={addr}
                className={
                  "flex items-center justify-between px-5 py-3 border-b border-line last:border-0 " +
                  (isCurrent ? "bg-emerald-tint" : "")
                }
              >
                <div className="flex items-center gap-3">
                  <span className="mono text-xs text-ink-dim w-8">
                    {String(slotInRotation + 1).padStart(2, "0")}
                  </span>
                  <span className="mono text-sm">
                    {shortAddress(addr)}
                  </span>
                  {isMe && (
                    <span className="text-[10px] tracked text-emerald-deep bg-emerald-tint px-2 py-0.5 rounded-pill">
                      You
                    </span>
                  )}
                  {isOrg && (
                    <span className="text-[10px] tracked text-brass">
                      Organizer
                    </span>
                  )}
                  {isCurrent && (
                    <span className="text-[10px] tracked text-emerald-deep font-semibold">
                      Current recipient
                    </span>
                  )}
                </div>
                {group.state === GroupState.Active && (
                  <span
                    className={
                      "text-xs " +
                      (paid ? "text-emerald" : "text-ink-dim")
                    }
                  >
                    {paid ? "● contributed" : "○ pending"}
                  </span>
                )}
              </div>
            );
          })}
          {group.state === GroupState.Recruiting &&
            Array.from({
              length: group.memberLimit - group.memberCount,
            }).map((_, i) => (
              <div
                key={"empty-" + i}
                className="flex items-center px-5 py-3 border-b border-line last:border-0 text-ink-dim"
              >
                <span className="mono text-xs w-8">
                  {String(group.memberCount + i + 1).padStart(2, "0")}
                </span>
                <span className="text-sm italic">empty slot</span>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}

function stateLabel(s: number): string {
  switch (s) {
    case GroupState.Recruiting:
      return "Recruiting members";
    case GroupState.Sealing:
      return "Drawing rotation order";
    case GroupState.Active:
      return "Active";
    case GroupState.Complete:
      return "Complete";
    default:
      return "Unknown";
  }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card border border-line rounded-lg p-4">
      <p className="text-xs text-ink-muted mb-1 tracked">{label}</p>
      <p className="serif text-xl">{value}</p>
    </div>
  );
}

function CycleClock({ group }: { group: GroupInfo }) {
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 5000);
    return () => clearInterval(t);
  }, []);
  const cycleEnd =
    group.startTime +
    (group.currentCycleIndex + 1) * group.cyclePeriodSeconds;
  const remaining = Math.max(0, cycleEnd - now);
  return (
    <div className="text-right">
      <p className="tracked text-xs text-ink-muted">
        Cycle {group.currentCycleIndex + 1} of {group.memberLimit}
      </p>
      <p className="serif text-2xl mono">
        {remaining > 0 ? formatDuration(remaining) : "ended"}
      </p>
      <p className="text-xs text-ink-dim">remaining</p>
    </div>
  );
}

function RecruitingPanel({
  group,
  isMember,
  isOrganizer,
  pendingAction,
  onJoin,
  onLock,
}: {
  group: GroupInfo;
  isMember: boolean;
  isOrganizer: boolean;
  pendingAction: string | null;
  onJoin: () => Promise<void>;
  onLock: () => Promise<void>;
}) {
  const isFull = group.memberCount === group.memberLimit;
  return (
    <div className="bg-card border border-line rounded-lg p-6">
      <p className="tracked text-xs text-ink-muted mb-4">
        ◆ Recruitment
      </p>
      {isFull ? (
        <p className="text-ink mb-4">
          Group is full. Waiting for the organizer to lock and start cycle 1.
        </p>
      ) : (
        <p className="text-ink-muted mb-4">
          {group.memberLimit - group.memberCount} slot
          {group.memberLimit - group.memberCount === 1 ? "" : "s"} remaining.
          Once full, the organizer locks the chama and contributions begin.
        </p>
      )}
      <div className="flex items-center gap-3">
        {!isMember && !isFull && (
          <Button
            onClick={onJoin}
            loading={pendingAction === "join"}
            size="lg"
          >
            Claim a slot
          </Button>
        )}
        {isOrganizer && isFull && (
          <Button
            onClick={onLock}
            loading={pendingAction === "lock"}
            size="lg"
          >
            Lock chama &amp; draw rotation
          </Button>
        )}
        {isMember && !isFull && (
          <p className="text-emerald text-sm">
            ◆ You&rsquo;re in. Share the link to fill remaining slots.
          </p>
        )}
        {!isOrganizer && isFull && (
          <p className="text-ink-muted text-sm italic">
            Waiting for organizer to lock…
          </p>
        )}
      </div>
    </div>
  );
}

function SealingPanel({
  isMember,
  pendingAction,
  onReveal,
}: {
  isMember: boolean;
  pendingAction: string | null;
  onReveal: () => Promise<void>;
}) {
  return (
    <div className="bg-card border border-line rounded-lg p-6">
      <p className="tracked text-xs text-emerald mb-3">
        ◆ Sealed — awaiting reveal
      </p>
      <h3 className="serif text-2xl mb-3">A random seed has been drawn.</h3>
      <p className="text-ink-muted text-sm leading-relaxed mb-5">
        The chama is locked and an{" "}
        <span className="text-ink font-medium">FHE-random uint64 seed</span>{" "}
        has been drawn on-chain — no one (not even the organizer) could
        predict it. Reveal it now to compute the rotation order via Fisher-Yates;
        the contract verifies the result before cycle 1 begins.
      </p>
      <div className="flex items-center gap-3">
        <Button
          onClick={onReveal}
          loading={pendingAction === "reveal"}
          size="lg"
        >
          Reveal rotation order
        </Button>
        {!isMember && (
          <p className="text-xs text-ink-dim italic">
            Anyone can submit the reveal — it just decodes a public seed.
          </p>
        )}
      </div>
    </div>
  );
}

function ActivePanel({
  group,
  isMember,
  isRecipient,
  myPaidThisCycle,
  allPaidThisCycle,
  pendingAction,
  potCleartext,
  opAuthorized,
  faucetReadyAt,
  onContribute,
  onClaim,
  onDecryptPot,
  onFaucet,
}: {
  group: GroupInfo;
  isMember: boolean;
  isRecipient: boolean;
  myPaidThisCycle: boolean;
  allPaidThisCycle: boolean;
  pendingAction: string | null;
  potCleartext: bigint | null;
  opAuthorized: boolean | null;
  faucetReadyAt: number | null;
  onContribute: () => Promise<void>;
  onClaim: () => Promise<void>;
  onDecryptPot: () => Promise<void>;
  onFaucet: () => Promise<void>;
}) {
  const cyclePot = group.contributionAmount * BigInt(group.memberLimit);
  const faucetReady = !faucetReadyAt || faucetReadyAt === 0;

  if (!isMember) {
    return (
      <div className="bg-card border border-line rounded-lg p-6 text-center">
        <p className="text-ink-muted">Members-only chama.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-card border border-line rounded-lg p-6">
        <p className="tracked text-xs text-ink-muted mb-4">
          ◆ Cycle {group.currentCycleIndex + 1} progress
        </p>
        <div className="flex items-baseline justify-between mb-3">
          <span className="text-ink-muted text-sm">Contributions in</span>
          <span className="mono text-lg">
            {group.contributionsThisCycle} / {group.memberLimit}
          </span>
        </div>
        <div className="h-2 bg-line rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald transition-all"
            style={{
              width: `${
                (group.contributionsThisCycle / group.memberLimit) * 100
              }%`,
            }}
          />
        </div>

        <div className="mt-6 flex items-center gap-3">
          {!myPaidThisCycle && (
            <Button
              onClick={onContribute}
              loading={
                pendingAction === "contribute" ||
                pendingAction === "authorize"
              }
              size="lg"
            >
              {opAuthorized === false
                ? `Authorize & contribute ${formatChama(group.contributionAmount)} CHAMA`
                : `Contribute ${formatChama(group.contributionAmount)} CHAMA`}
            </Button>
          )}
          {myPaidThisCycle && (
            <p className="text-emerald font-medium">
              ◆ Your contribution is in.
            </p>
          )}
          {faucetReady && (
            <Button
              variant="secondary"
              onClick={onFaucet}
              loading={pendingAction === "faucet"}
            >
              Claim faucet (1,000 CHAMA)
            </Button>
          )}
        </div>
      </div>

      {isRecipient && (
        <div className="bg-emerald-tint border border-emerald/30 rounded-lg p-6">
          <p className="tracked text-xs text-emerald-deep mb-2">
            ◆ It&rsquo;s your turn
          </p>
          <h2 className="serif text-2xl text-emerald-deep mb-3">
            You&rsquo;re receiving this cycle&rsquo;s pot.
          </h2>
          <p className="text-emerald-deep/80 text-sm mb-5">
            The pot is encrypted on-chain. Decrypt to see the running total,
            then claim once all members have contributed.
          </p>

          <div className="bg-white rounded-md p-4 mb-4 flex items-baseline justify-between">
            <span className="text-emerald-deep/70 text-sm">Cycle pot</span>
            <span className="serif text-3xl text-emerald-deep">
              {potCleartext !== null
                ? `${formatChama(potCleartext)} CHAMA`
                : `≤ ${formatChama(cyclePot)} CHAMA`}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={onDecryptPot}
              loading={pendingAction === "decrypt"}
            >
              {potCleartext !== null ? "Re-decrypt" : "Decrypt running pot"}
            </Button>
            <Button
              onClick={onClaim}
              loading={pendingAction === "claim"}
              disabled={!allPaidThisCycle}
              title={
                !allPaidThisCycle
                  ? "Wait for all members to contribute"
                  : undefined
              }
            >
              {allPaidThisCycle
                ? "Claim pot"
                : `Waiting on ${
                    group.memberLimit - group.contributionsThisCycle
                  } member(s)`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
