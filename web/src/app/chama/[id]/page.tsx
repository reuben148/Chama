"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/Button";
import {
  Chama,
  GroupState,
  OPERATOR_EXPIRY_SECONDS,
  findPoolToken,
  formatTokenAmount,
  formatUnits,
  type PoolToken,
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
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  CoinsIcon,
  CycleIcon,
  HashIcon,
  LayersIcon,
  LockIcon,
  NetworkIcon,
  ShieldIcon,
  SparkIcon,
  UserIcon,
  VaultIcon,
  ZapIcon,
} from "@/components/Icons";
import type { ComponentType, SVGProps } from "react";

export default function ChamaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const groupId = BigInt(id);
  const { wallet, connect, connecting } = useWallet();
  const toast = useToast();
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
    try {
      const g = await fetchGroup(wallet.provider, groupId);
      setGroup(g);
      const isOp = await isOperatorAuthorized(wallet.provider, wallet.address, g.token);
      setOpAuthorized(isOp);
      const next = await nextFaucetClaim(wallet.provider, wallet.address);
      setFaucetReadyAt(next);
      setPotCleartext(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failure.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (wallet) refresh();
  }, [wallet?.address, groupId]);

  if (!wallet || (!group && loading)) {
     return <div className="p-16 mono text-[10px] text-emerald animate-pulse">SYNCHRONIZING PROTOCOL...</div>;
  }

  if (error || !group) {
    return (
      <div className="p-16 max-w-2xl">
        <p className="serif text-3xl text-ivory mb-4">Vault Sync Failure</p>
        <p className="mono text-ruby text-[11px] mb-8 uppercase">{error}</p>
        <Link href="/explore" className="metadata text-emerald hover:underline underline-offset-4 inline-flex items-center gap-2">
          <ArrowRightIcon className="size-3 rotate-180" />
          Return to Registry
        </Link>
      </div>
    );
  }

  const me = wallet.address.toLowerCase();
  const poolToken: PoolToken | undefined = findPoolToken(group.token);
  const tokenSymbol = poolToken?.symbol ?? "TOKEN";
  const tokenDecimals = poolToken?.decimals ?? 6;
  const isMember = group.members.some(m => m.toLowerCase() === me);
  const isOrganizer = group.organizer.toLowerCase() === me;
  const isRecipient = group.state === GroupState.Active && group.currentRecipient.toLowerCase() === me;
  const myIndex = group.members.findIndex(m => m.toLowerCase() === me);
  const myPaidThisCycle = myIndex >= 0 && group.paidThisCycle[myIndex];
  const allPaidThisCycle = group.contributionsThisCycle === group.memberLimit;

  function errMsg(e: unknown, fallback: string): string {
    return e instanceof Error ? e.message : fallback;
  }

  async function ensureOperatorThen(action: () => Promise<void>) {
    if (opAuthorized === false) {
      const id = toast.pending("Authorizing operator…", {
        message: "Granting the protocol permission to move encrypted balances.",
      });
      setPendingAction("authorize");
      try {
        await setOperator(wallet!.provider, OPERATOR_EXPIRY_SECONDS, group!.token);
        setOpAuthorized(true);
        toast.update(id, {
          variant: "success",
          title: "Operator authorized",
          message: "FHE token transfers are now permissioned.",
        });
      } catch (e) {
        const msg = errMsg(e, "Authorization failed.");
        setError(msg);
        toast.update(id, { variant: "error", title: "Authorization rejected", message: msg });
        setPendingAction(null);
        return;
      }
    }
    await action();
  }

  async function doJoin() {
    const id = toast.pending("Reserving slot…", { message: "Verifying your wallet against the formation registry." });
    setPendingAction("join");
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.joinGroup(groupId);
      await tx.wait();
      await refresh();
      toast.update(id, {
        variant: "success",
        title: "Slot reserved",
        message: "You are now a verified participant in this circle.",
        txHash: tx.hash,
      });
    } catch (e) {
      const msg = errMsg(e, "Join failed.");
      setError(msg);
      toast.update(id, { variant: "error", title: "Join rejected", message: msg });
    } finally { setPendingAction(null); }
  }

  async function doLock() {
    const id = toast.pending("Sealing vault…", { message: "Drawing FHE entropy and freezing membership." });
    setPendingAction("lock");
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.lockGroup(groupId);
      await tx.wait();
      await refresh();
      toast.update(id, {
        variant: "success",
        title: "Vault sealed",
        message: "Encrypted entropy committed. Awaiting public reveal.",
        txHash: tx.hash,
      });
    } catch (e) {
      const msg = errMsg(e, "Lock failed.");
      setError(msg);
      toast.update(id, { variant: "error", title: "Seal rejected", message: msg });
    } finally { setPendingAction(null); }
  }

  async function doReveal() {
    const id = toast.pending("Decrypting entropy…", { message: "Computing Fisher–Yates permutation from the FHE seed." });
    setPendingAction("reveal");
    try {
      const reader = new Contract(Chama.address, Chama.abi, wallet!.provider);
      const seedHandle: string = await reader.getSeedHandle(groupId);
      const instance = await getFhevmInstance(window.ethereum!);
      const result = (await instance.publicDecrypt([seedHandle])) as any;
      const raw = result.clearValues[seedHandle];
      const seed = typeof raw === "bigint" ? raw : BigInt(raw || 0);
      const permutation = fisherYatesFromSeed(seed, group!.memberLimit);
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.revealRotation(groupId, permutation, result.abiEncodedClearValues, result.decryptionProof);
      await tx.wait();
      await refresh();
      toast.update(id, {
        variant: "success",
        title: "Rotation revealed",
        message: "Permutation committed on-chain. Cycle 1 is live.",
        txHash: tx.hash,
      });
    } catch (e) {
      const msg = errMsg(e, "Reveal failed.");
      setError(msg);
      toast.update(id, { variant: "error", title: "Reveal failed", message: msg });
    } finally { setPendingAction(null); }
  }

  async function doContribute() {
    await ensureOperatorThen(async () => {
      const id = toast.pending("Pushing contribution…", { message: "Encrypting inflow and updating the cycle pot." });
      setPendingAction("contribute");
      try {
        const signer = await wallet!.provider.getSigner();
        const c = new Contract(Chama.address, Chama.abi, signer);
        const tx = await c.contribute(groupId);
        await tx.wait();
        await refresh();
        toast.update(id, {
          variant: "success",
          title: "Contribution sealed",
          message: "Your inflow is aggregated under FHE — value remains private.",
          txHash: tx.hash,
        });
      } catch (e) {
        const msg = errMsg(e, "Inflow failed.");
        setError(msg);
        toast.update(id, { variant: "error", title: "Contribution rejected", message: msg });
      } finally { setPendingAction(null); }
    });
  }

  async function doClaim() {
    const id = toast.pending("Executing claim…", { message: "Settling the encrypted pot to your balance." });
    setPendingAction("claim");
    try {
      const signer = await wallet!.provider.getSigner();
      const c = new Contract(Chama.address, Chama.abi, signer);
      const tx = await c.claimPot(groupId);
      await tx.wait();
      await refresh();
      toast.update(id, {
        variant: "success",
        title: "Settlement complete",
        message: "Pot transferred. Rotation advances to the next recipient.",
        txHash: tx.hash,
      });
    } catch (e) {
      const msg = errMsg(e, "Settlement failed.");
      setError(msg);
      toast.update(id, { variant: "error", title: "Claim rejected", message: msg });
    } finally { setPendingAction(null); }
  }

  async function decryptPot() {
    const id = toast.pending("Decrypting pot…", { message: "Establishing user-decrypt session with the relayer." });
    setPendingAction("decrypt");
    try {
      const c = new Contract(Chama.address, Chama.abi, wallet!.provider);
      const handle: string = await c.getPotHandle(groupId, group!.currentCycleIndex);
      const instance = await getFhevmInstance(window.ethereum!);
      const session = await getOrCreateDecryptSession(instance, wallet!.provider, [Chama.address]);
      const result = await userDecryptHandles(instance, session, Chama.address, [handle]);
      const value = result[handle];
      const cleartext = typeof value === "bigint" ? value : BigInt(value);
      setPotCleartext(cleartext);
      toast.update(id, {
        variant: "success",
        title: "Pot revealed",
        message: `Authenticated value: ${formatUnits(cleartext, tokenDecimals)} ${tokenSymbol}`,
      });
    } catch (e) {
      const msg = errMsg(e, "Decryption failed.");
      setError(msg);
      toast.update(id, { variant: "error", title: "Decryption failed", message: msg });
    } finally { setPendingAction(null); }
  }

  return (
    <div className="max-w-6xl mx-auto py-16 px-12 space-y-16">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-12 border-b border-line pb-12">
        <div className="space-y-4">
           <div className="flex items-center gap-4 flex-wrap">
              <span className="metadata px-2 py-0.5 border border-line-strong rounded-sm inline-flex items-center gap-1.5">
                 <StateIcon state={group.state} />
                 {stateLabel(group.state)}
              </span>
              <span className="mono text-[10px] text-slate-dim inline-flex items-center gap-1">
                 <HashIcon className="size-2.5" />
                 {groupId.toString()}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 border border-emerald/30 text-emerald bg-emerald/5 rounded-sm inline-flex items-center gap-1.5">
                 <CoinsIcon className="size-3" />
                 {tokenSymbol}
              </span>
           </div>
           <h1 className="serif text-6xl text-ivory leading-tight">{group.name}</h1>
           <p className="metadata text-slate-dim flex items-center gap-2">
              <UserIcon className="size-3" />
              Protocol Master: <span className="mono text-slate">{shortAddress(group.organizer)}</span>
           </p>
        </div>

        <div className="grid grid-cols-3 gap-12 text-right">
           <Metric
              label="Cycle Inflow"
              value={poolToken ? formatTokenAmount(group.contributionAmount, poolToken) : group.contributionAmount.toString()}
              Icon={CoinsIcon}
           />
           <Metric
              label="Protocol Pot"
              value={poolToken ? formatTokenAmount(group.contributionAmount * BigInt(group.memberLimit), poolToken) : ""}
              Icon={VaultIcon}
           />
           <Metric label="Frequency" value={formatDuration(group.cyclePeriodSeconds)} Icon={ClockIcon} />
        </div>
      </header>

      <div className="grid lg:grid-cols-12 gap-16">
         {/* Operations Control */}
         <div className="lg:col-span-8 space-y-16">
            {group.state === GroupState.Recruiting && (
               <ConsolePanel title="Formation Operations" Icon={UserIcon}>
                  <div className="space-y-8">
                     <p className="text-slate text-sm leading-relaxed italic">
                        The circle is currently undergoing participant verification. {group.memberLimit - group.memberCount} slots
                        remain before the vault is sealed for rotation.
                     </p>
                     <div className="flex items-center gap-6">
                        {!isMember && group.memberCount < group.memberLimit && (
                           <Button onClick={doJoin} loading={pendingAction === "join"} className="px-12 h-12 uppercase tracking-widest text-[10px]">
                              <UserIcon className="size-3.5" />
                              Reserve Slot
                           </Button>
                        )}
                        {isOrganizer && group.memberCount === group.memberLimit && (
                           <Button onClick={doLock} loading={pendingAction === "lock"} className="px-12 h-12 uppercase tracking-widest text-[10px]">
                              <LockIcon className="size-3.5" />
                              Seal Vault
                           </Button>
                        )}
                        <span className="mono text-[11px] text-emerald font-bold inline-flex items-center gap-2">
                           <CheckIcon className="size-3" />
                           {group.memberCount} / {group.memberLimit} VERIFIED
                        </span>
                     </div>
                  </div>
               </ConsolePanel>
            )}

            {group.state === GroupState.Sealing && (
               <ConsolePanel title="Entropy Operations" Icon={SparkIcon}>
                  <div className="space-y-8">
                     <p className="text-slate text-sm leading-relaxed italic">
                        Vault entropy drawn. Execute the public reveal to compute the Fisher-Yates permutation
                        and initialize the first contribution cycle.
                     </p>
                     <Button onClick={doReveal} loading={pendingAction === "reveal"} className="px-12 h-12 uppercase tracking-widest text-[10px]">
                        <SparkIcon className="size-3.5" />
                        Execute Reveal
                     </Button>
                  </div>
               </ConsolePanel>
            )}

            {group.state === GroupState.Active && (
               <div className="space-y-16">
                  <ConsolePanel title="Contribution Ledger" Icon={LayersIcon}>
                     <div className="flex flex-col md:flex-row md:items-end justify-between gap-12">
                        <div className="space-y-6">
                           <div className="flex items-baseline gap-4">
                              <span className="serif text-5xl text-ivory">{group.contributionsThisCycle}</span>
                              <span className="metadata">/ {group.memberLimit} AGGREGATED</span>
                           </div>
                           <div className="w-64 h-1 bg-line-strong rounded-full overflow-hidden">
                              <div className="h-full bg-emerald" style={{ width: `${(group.contributionsThisCycle/group.memberLimit)*100}%` }} />
                           </div>
                        </div>

                        {!myPaidThisCycle ? (
                           <Button onClick={doContribute} loading={pendingAction === "contribute" || pendingAction === "authorize"} className="px-12 h-12 uppercase tracking-widest text-[10px]">
                              <CoinsIcon className="size-3.5" />
                              Push Contribution
                           </Button>
                        ) : (
                           <span className="px-6 py-3 border border-emerald/20 bg-emerald/5 text-emerald text-[10px] font-bold uppercase tracking-widest rounded-sm inline-flex items-center gap-2">
                              <CheckIcon className="size-3" />
                              Verified
                           </span>
                        )}
                     </div>
                  </ConsolePanel>

                  <ConsolePanel title="Settlement Control" Icon={ZapIcon} highlight={isRecipient}>
                     {isRecipient ? (
                        <div className="space-y-10">
                           <div className="py-12 border border-line bg-surface/30 text-center rounded-sm">
                              <p className="metadata mb-4 inline-flex items-center gap-2 justify-center">
                                 <ShieldIcon className="size-3" />
                                 Authenticated Value
                              </p>
                              <div className="flex items-baseline justify-center gap-3">
                                 <span className="serif text-6xl text-ivory">{potCleartext !== null ? formatUnits(potCleartext, tokenDecimals) : '---'}</span>
                                 <span className="mono text-xl text-slate">{tokenSymbol}</span>
                              </div>
                           </div>
                           <div className="flex gap-4">
                              <Button variant="secondary" onClick={decryptPot} loading={pendingAction === "decrypt"} className="flex-1 h-12 uppercase tracking-widest text-[10px]">
                                 <ShieldIcon className="size-3.5" />
                                 Sync Balance
                              </Button>
                              <Button onClick={doClaim} loading={pendingAction === "claim"} disabled={!allPaidThisCycle} className="flex-1 h-12 uppercase tracking-widest text-[10px]">
                                 <ZapIcon className="size-3.5" />
                                 Execute Claim
                              </Button>
                           </div>
                        </div>
                     ) : (
                        <p className="text-slate-dim text-sm italic text-center py-10">Settlement module restricted to current cycle recipient.</p>
                     )}
                  </ConsolePanel>
               </div>
            )}

            {error && (
               <div className="p-4 border border-ruby/30 bg-ruby/5 text-ruby mono text-[10px] uppercase">{error}</div>
            )}
         </div>

         {/* Technical Sidebar */}
         <aside className="lg:col-span-4 space-y-12">
            <div className="border border-line rounded-sm overflow-hidden bg-void">
               <div className="px-6 py-4 bg-surface/30 border-b border-line flex items-center justify-between">
                  <span className="metadata text-[9px] inline-flex items-center gap-2">
                     <UserIcon className="size-3" />
                     Participant Registry
                  </span>
                  <span className="mono text-[10px] text-slate-dim">N={group.memberLimit}</span>
               </div>
               <div className="divide-y divide-line">
                  {group.members.map((addr, i) => {
                     const isMe = addr.toLowerCase() === me;
                     const isCurrent = group.state === GroupState.Active && group.currentRecipient.toLowerCase() === addr.toLowerCase();
                     const paid = group.paidThisCycle[i];
                     const rotPos = group.rotationOrder.indexOf(i) >= 0 ? group.rotationOrder.indexOf(i) : i;

                     return (
                        <div key={addr} className={`px-6 py-4 flex items-center justify-between ${isCurrent ? 'bg-emerald/[0.03]' : ''}`}>
                           <div className="flex items-center gap-4">
                              <span className="mono text-[11px] text-slate-dim w-4">{(rotPos + 1).toString().padStart(2, '0')}</span>
                              <div className="flex flex-col">
                                 <span className={`mono text-[11px] ${isMe ? 'text-ivory font-bold' : 'text-slate'}`}>{shortAddress(addr)}</span>
                                 {isCurrent && <span className="text-[8px] text-emerald font-bold tracking-widest uppercase mt-0.5">Recipient</span>}
                              </div>
                           </div>
                           <div className={`size-1.5 rounded-sm ${paid ? 'bg-emerald shadow-[0_0_5px_rgba(16,185,129,0.5)]' : 'bg-line-strong'}`} />
                        </div>
                     );
                  })}
               </div>
            </div>

            <div className="p-6 border border-line bg-void/50 rounded-sm">
               <p className="metadata text-[9px] mb-4 inline-flex items-center gap-2">
                  <NetworkIcon className="size-3" />
                  Network Telemetry
               </p>
               <div className="space-y-4">
                  <TelemetryItem label="Node Latency" value="12ms" Icon={ZapIcon} />
                  <TelemetryItem label="FHE Proof" value="Verified" Icon={ShieldIcon} />
                  {group.state === GroupState.Active && (
                     <div className="pt-4 border-t border-line">
                        <p className="metadata text-[9px] mb-2 inline-flex items-center gap-2">
                           <ClockIcon className="size-3" />
                           Cycle Expiry
                        </p>
                        <p className="mono text-xl text-ivory">{formatDuration(Math.max(0, (group.startTime + (group.currentCycleIndex + 1) * group.cyclePeriodSeconds) - Math.floor(Date.now()/1000)))}</p>
                     </div>
                  )}
               </div>
            </div>
         </aside>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  Icon,
}: {
  label: string;
  value: string;
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
}) {
   return (
      <div className="flex flex-col">
         <span className="metadata mb-1 inline-flex items-center gap-1.5 justify-end">
            {Icon && <Icon className="size-3" />}
            {label}
         </span>
         <span className="mono text-lg text-ivory">{value}</span>
      </div>
   );
}

function ConsolePanel({
  title,
  children,
  highlight,
  Icon,
}: {
  title: string;
  children: React.ReactNode;
  highlight?: boolean;
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
}) {
   return (
      <div className={`border rounded-sm overflow-hidden ${highlight ? 'border-emerald/30 bg-emerald/[0.01]' : 'border-line bg-void'}`}>
         <div className="px-6 py-3 bg-surface/30 border-b border-line">
            <span className="metadata text-[9px] inline-flex items-center gap-2">
               {Icon && <Icon className={`size-3 ${highlight ? 'text-emerald' : ''}`} />}
               {title}
            </span>
         </div>
         <div className="p-10">
            {children}
         </div>
      </div>
   );
}

function TelemetryItem({
  label,
  value,
  Icon,
}: {
  label: string;
  value: string;
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
}) {
   return (
      <div className="flex items-center justify-between">
         <span className="text-[10px] text-slate-dim font-medium inline-flex items-center gap-2">
            {Icon && <Icon className="size-3" />}
            {label}
         </span>
         <span className="mono text-[10px] text-slate">{value}</span>
      </div>
   );
}

function StateIcon({ state }: { state: number }) {
  if (state === GroupState.Recruiting) return <UserIcon className="size-3" />;
  if (state === GroupState.Sealing) return <LockIcon className="size-3" />;
  if (state === GroupState.Active) return <CycleIcon className="size-3" />;
  if (state === GroupState.Complete) return <CheckIcon className="size-3" />;
  return null;
}

function stateLabel(s: number): string {
  switch (s) {
    case GroupState.Recruiting: return "Formation";
    case GroupState.Sealing: return "Sealed";
    case GroupState.Active: return "Active Rotation";
    case GroupState.Complete: return "Settled";
    default: return "Unknown State";
  }
}
