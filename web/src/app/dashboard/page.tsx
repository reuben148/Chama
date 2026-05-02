"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useWallet } from "@/components/WalletContext";
import { useToast } from "@/components/Toast";
import {
  ChamaUSDC,
  GroupState,
  USDC,
  findPoolToken,
  formatTokenAmount,
  formatUnits,
} from "@/lib/contracts";
import {
  fetchCusdcHandle,
  fetchGroups,
  fetchUsdcBalance,
  type GroupInfo,
} from "@/lib/chama-hooks";
import { getFhevmInstance } from "@/lib/fhevm";
import {
  getOrCreateDecryptSession,
  userDecryptHandles,
} from "@/lib/fhevm-session";
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  CoinsIcon,
  HashIcon,
  LayersIcon,
  PlusIcon,
  ShieldIcon,
  VaultIcon,
  ZapIcon,
} from "@/components/Icons";

export default function DashboardPage() {
  const { wallet } = useWallet();
  const toast = useToast();

  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [usdcBalance, setUsdcBalance] = useState<bigint | null>(null);
  const [cusdcHandle, setCusdcHandle] = useState<string | null>(null);
  const [cusdcCleartext, setCusdcCleartext] = useState<bigint | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!wallet) return;
      setLoading(true);
      try {
        const me = wallet.address.toLowerCase();
        const [all, usdc, cHandle] = await Promise.all([
          fetchGroups(wallet.provider),
          fetchUsdcBalance(wallet.provider, wallet.address).catch(() => null),
          fetchCusdcHandle(wallet.provider, wallet.address).catch(() => null),
        ]);
        setGroups(all.filter((g) => g.members.some((m) => m.toLowerCase() === me)));
        setUsdcBalance(usdc);
        setCusdcHandle(cHandle);
        // If the handle changed (e.g. fresh wrap/transfer), the cached
        // cleartext is stale.
        setCusdcCleartext(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Dashboard unavailable.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [wallet]);

  async function decryptCusdc() {
    if (!wallet || !cusdcHandle || decrypting) return;
    setDecrypting(true);
    const id = toast.pending("Decrypting cUSDC balance…", {
      message: "Establishing user-decrypt session with the relayer.",
    });
    try {
      const instance = await getFhevmInstance(window.ethereum!);
      const session = await getOrCreateDecryptSession(instance, wallet.provider, [
        ChamaUSDC.address,
      ]);
      const result = await userDecryptHandles(instance, session, ChamaUSDC.address, [
        cusdcHandle,
      ]);
      const value = result[cusdcHandle];
      const cleartext = typeof value === "bigint" ? value : BigInt(value);
      setCusdcCleartext(cleartext);
      toast.update(id, {
        variant: "success",
        title: "cUSDC balance revealed",
        message: `${formatUnits(cleartext, ChamaUSDC.decimals)} ${ChamaUSDC.symbol} held — visible only to you.`,
      });
    } catch (e) {
      toast.update(id, {
        variant: "error",
        title: "Decryption failed",
        message: e instanceof Error ? e.message : "Unknown error.",
      });
    } finally {
      setDecrypting(false);
    }
  }

  const me = wallet?.address.toLowerCase() ?? "";
  const kpis = computeKpis(groups, me);

  return (
    <div className="max-w-6xl mx-auto py-16 px-12">
      <header className="mb-16">
        <div className="mb-10">
          <h1 className="serif text-5xl text-ivory mb-2">Vault Overview</h1>
          <p className="text-slate text-sm font-medium">Manage your active positions and protocol participation.</p>
        </div>

        <div className="space-y-px bg-line border border-line rounded-sm overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line">
            <KpiCell
              label="Pools Created"
              icon={<PlusIcon className="size-3" />}
              value={kpis.createdCount}
            />
            <KpiCell
              label="Active"
              icon={<ZapIcon className="size-3" />}
              value={kpis.activeCount}
              accent={kpis.activeCount > 0 ? "emerald" : undefined}
            />
            <KpiCell
              label="Completed"
              icon={<CheckIcon className="size-3" />}
              value={kpis.completedCount}
            />
            <KpiCell
              label="Next Payout"
              icon={<ClockIcon className="size-3" />}
              value={kpis.nextPayout?.label ?? "—"}
              sublabel={kpis.nextPayout?.groupName}
            />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line">
            <KpiCell
              label="Exposure"
              icon={<LayersIcon className="size-3" />}
              value={renderTokenLine(kpis.exposureByToken) ?? "—"}
            />
            <KpiCell
              label="Lifetime Earnings"
              icon={<CoinsIcon className="size-3" />}
              value={renderTokenLine(kpis.earningsByToken) ?? "—"}
              accent={kpis.earningsByToken.size > 0 ? "emerald" : undefined}
            />
            <KpiCell
              label="USDC · Public"
              icon={<CoinsIcon className="size-3" />}
              value={
                usdcBalance === null
                  ? "—"
                  : `${formatUnits(usdcBalance, USDC.decimals)} ${USDC.symbol}`
              }
              sublabel="Visible to anyone"
            />
            <CusdcKpiCell
              cleartext={cusdcCleartext}
              hasHandle={!!cusdcHandle}
              decrypting={decrypting}
              onDecrypt={decryptCusdc}
            />
          </div>
        </div>
      </header>

      {!wallet ? (
        <div className="py-24 border border-line bg-void/50 text-center rounded-sm italic text-slate text-sm">
          Authorize wallet to view positions.
        </div>
      ) : error ? (
        <div className="py-12 border border-ruby/30 bg-ruby/5 text-center rounded-sm text-ruby text-sm">
          {error}
        </div>
      ) : loading ? (
        <div className="space-y-px">
          {[...Array(3)].map((_, i) => (
             <div key={i} className="h-20 bg-void border border-line animate-pulse" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="py-20 border border-line bg-void text-center rounded-sm">
           <VaultIcon className="size-8 mx-auto mb-4 text-slate-dim" />
           <p className="text-slate-dim text-sm italic mb-6">No active vault positions.</p>
           <Link href="/explore" className="metadata text-emerald hover:underline underline-offset-4 inline-flex items-center gap-2">
             Browse Registry
             <ArrowRightIcon className="size-3" />
           </Link>
        </div>
      ) : (
        <div className="border border-line bg-void rounded-sm overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface/30 border-b border-line">
                <th className="px-6 py-4 metadata">Identification</th>
                <th className="px-6 py-4 metadata">Protocol State</th>
                <th className="px-6 py-4 metadata text-right">Your Position</th>
                <th className="px-6 py-4 metadata text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.map((g) => (
                <DashboardRow key={g.groupId.toString()} g={g} me={wallet.address} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KpiCell({
  label,
  icon,
  value,
  sublabel,
  accent,
}: {
  label: string;
  icon: ReactNode;
  value: ReactNode;
  sublabel?: string;
  accent?: "emerald";
}) {
  const valueClass = accent === "emerald" ? "text-emerald" : "text-ivory";
  return (
    <div className="bg-void px-5 py-5 flex flex-col gap-2 min-h-[88px]">
      <p className="metadata flex items-center gap-2">
        {icon}
        {label}
      </p>
      <p className={`mono text-xl ${valueClass} leading-tight`}>{value}</p>
      {sublabel && (
        <p className="mono text-[10px] text-slate-dim truncate">{sublabel}</p>
      )}
    </div>
  );
}

function CusdcKpiCell({
  cleartext,
  hasHandle,
  decrypting,
  onDecrypt,
}: {
  cleartext: bigint | null;
  hasHandle: boolean;
  decrypting: boolean;
  onDecrypt: () => void;
}) {
  const revealed = cleartext !== null;
  const interactive = hasHandle && !revealed;

  return (
    <button
      type="button"
      disabled={!interactive || decrypting}
      onClick={onDecrypt}
      className={`bg-void px-5 py-5 flex flex-col gap-2 min-h-[88px] text-left transition-colors ${
        interactive
          ? "hover:bg-surface/60 cursor-pointer"
          : "cursor-default"
      }`}
    >
      <p className="metadata flex items-center gap-2">
        <ShieldIcon className="size-3" />
        cUSDC · Encrypted
      </p>
      {revealed ? (
        <p className="mono text-xl text-emerald leading-tight">
          {formatUnits(cleartext, ChamaUSDC.decimals)} {ChamaUSDC.symbol}
        </p>
      ) : (
        <p className="mono text-xl text-slate-dim leading-tight tracking-widest">
          ●●●●●
        </p>
      )}
      <p className="mono text-[10px] text-slate-dim truncate">
        {revealed
          ? "Visible only to you"
          : decrypting
            ? "Decrypting…"
            : hasHandle
              ? "Tap to decrypt"
              : "No balance"}
      </p>
    </button>
  );
}

function renderTokenLine(byToken: Map<string, bigint>): ReactNode | null {
  if (byToken.size === 0) return null;
  const entries = Array.from(byToken.entries())
    .map(([addr, total]) => {
      const t = findPoolToken(addr);
      return t ? formatTokenAmount(total, t) : null;
    })
    .filter((v): v is string => v !== null);
  if (entries.length === 0) return null;
  if (entries.length === 1) return entries[0];
  return (
    <span className="flex flex-col gap-0.5">
      {entries.map((line) => (
        <span key={line} className="text-base">{line}</span>
      ))}
    </span>
  );
}

function DashboardRow({ g, me }: { g: GroupInfo; me: string }) {
  const myIndex = g.members.findIndex((m) => m.toLowerCase() === me.toLowerCase());
  const isRecipient = g.state === GroupState.Active && g.currentRecipient.toLowerCase() === me.toLowerCase();
  const myPaid = myIndex >= 0 && g.paidThisCycle[myIndex];

  return (
    <tr className="hover:bg-surface/50 transition-colors group">
      <td className="px-6 py-6">
        <div className="flex items-center gap-4">
           <div className={`size-1.5 rounded-full ${g.state === GroupState.Active ? 'bg-emerald shadow-[0_0_5px_rgba(16,185,129,0.5)]' : 'bg-slate-dim'}`} />
           <div className="flex flex-col">
              <span className="serif text-xl text-ivory">{g.name}</span>
              <span className="mono text-[10px] text-slate-dim uppercase tracking-wider flex items-center gap-1">
                 <HashIcon className="size-2.5" />
                 {g.groupId.toString()}
              </span>
           </div>
        </div>
      </td>
      <td className="px-6 py-6">
         <div className="flex flex-col gap-1">
            <span className="metadata text-[9px]">{stateLabel(g.state)}</span>
            <span className="mono text-[11px] text-slate">Cycle {g.currentCycleIndex + 1} / {g.memberLimit}</span>
         </div>
      </td>
      <td className="px-6 py-6 text-right">
         {isRecipient ? (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-obsidian bg-emerald px-2 py-1 rounded-sm uppercase tracking-tighter">
               <ZapIcon className="size-3" />
               Settlement Ready
            </span>
         ) : (
            <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2 py-1 border rounded-sm ${
               myPaid ? 'border-emerald/20 text-emerald/70 bg-emerald/5' : 'border-ruby/30 text-ruby bg-ruby/5'
            }`}>
               {myPaid ? <CheckIcon className="size-3" /> : <CoinsIcon className="size-3" />}
               {myPaid ? 'Verified' : 'Contribution Due'}
            </span>
         )}
      </td>
      <td className="px-6 py-6 text-right">
        <Link href={`/chama/${g.groupId.toString()}`}>
           <button className="metadata text-slate hover:text-ivory transition-colors inline-flex items-center gap-1.5">
              Access Console
              <ArrowRightIcon className="size-3" />
           </button>
        </Link>
      </td>
    </tr>
  );
}

function stateLabel(s: number): string {
  switch (s) {
    case GroupState.Recruiting: return "Formation";
    case GroupState.Sealing: return "Sealed";
    case GroupState.Active: return "Active Rotation";
    case GroupState.Complete: return "Settled";
    default: return "Unknown";
  }
}

// =============================================================================
// KPI aggregation
// =============================================================================

type Kpis = {
  activeCount: number;
  createdCount: number;
  completedCount: number;
  nextPayout: { label: string; groupName: string } | null;
  exposureByToken: Map<string, bigint>;
  earningsByToken: Map<string, bigint>;
};

function computeKpis(groups: GroupInfo[], me: string): Kpis {
  const exposureByToken = new Map<string, bigint>();
  const earningsByToken = new Map<string, bigint>();
  let activeCount = 0;
  let createdCount = 0;
  let completedCount = 0;
  let bestNext: { cycles: number; groupName: string } | null = null;

  for (const g of groups) {
    const tokenKey = g.token.toLowerCase();
    exposureByToken.set(
      tokenKey,
      (exposureByToken.get(tokenKey) ?? 0n) + g.contributionAmount * BigInt(g.memberLimit),
    );

    if (g.state === GroupState.Active) activeCount++;
    if (g.state === GroupState.Complete) completedCount++;
    if (g.organizer.toLowerCase() === me) createdCount++;

    const myIdx = g.members.findIndex((m) => m.toLowerCase() === me);
    if (myIdx < 0) continue;

    // Earnings: settled cycles where my slot was the recipient.
    // Active state implies cycles [0, currentCycleIndex) are claimed (contract
    // advances only after claimPot). Complete implies all cycles claimed.
    const settledCycles =
      g.state === GroupState.Complete
        ? g.memberLimit
        : g.state === GroupState.Active
          ? g.currentCycleIndex
          : 0;
    let receivedCycles = 0;
    for (let c = 0; c < settledCycles; c++) {
      if (g.rotationOrder[c] === myIdx) receivedCycles++;
    }
    if (receivedCycles > 0) {
      const amount = BigInt(receivedCycles) * g.contributionAmount * BigInt(g.memberLimit);
      earningsByToken.set(tokenKey, (earningsByToken.get(tokenKey) ?? 0n) + amount);
    }

    // Next payout: across active pools, find the soonest cycle that pays me.
    if (g.state === GroupState.Active) {
      for (let c = g.currentCycleIndex; c < g.memberLimit; c++) {
        if (g.rotationOrder[c] === myIdx) {
          const cyclesAway = c - g.currentCycleIndex;
          if (!bestNext || cyclesAway < bestNext.cycles) {
            bestNext = { cycles: cyclesAway, groupName: g.name };
          }
          break;
        }
      }
    }
  }

  const nextPayout = bestNext
    ? {
        label: bestNext.cycles === 0 ? "this cycle" : `in ${bestNext.cycles} cycle${bestNext.cycles === 1 ? "" : "s"}`,
        groupName: bestNext.groupName,
      }
    : null;

  return {
    activeCount,
    createdCount,
    completedCount,
    nextPayout,
    exposureByToken,
    earningsByToken,
  };
}
