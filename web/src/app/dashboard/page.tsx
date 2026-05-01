"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@/components/WalletContext";
import {
  GroupState,
  findPoolToken,
  formatTokenAmount,
} from "@/lib/contracts";
import { fetchGroups, type GroupInfo } from "@/lib/chama-hooks";
import {
  ArrowRightIcon,
  CheckIcon,
  CoinsIcon,
  HashIcon,
  VaultIcon,
  ZapIcon,
} from "@/components/Icons";

export default function DashboardPage() {
  const { wallet } = useWallet();
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!wallet) return;
      setLoading(true);
      try {
        const all = await fetchGroups(wallet.provider);
        const me = wallet.address.toLowerCase();
        setGroups(all.filter((g) => g.members.some((m) => m.toLowerCase() === me)));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Dashboard unavailable.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [wallet]);

  const activeCount = groups.filter(g => g.state === GroupState.Active).length;
  // Aggregate exposure per token (different pools may use different denominations).
  const exposureByToken = new Map<string, bigint>();
  for (const g of groups) {
    const key = g.token.toLowerCase();
    exposureByToken.set(key, (exposureByToken.get(key) ?? 0n) + g.contributionAmount * BigInt(g.memberLimit));
  }

  return (
    <div className="max-w-6xl mx-auto py-16 px-12">
      <header className="mb-16 flex items-end justify-between">
        <div>
           <h1 className="serif text-5xl text-ivory mb-2">Vault Overview</h1>
           <p className="text-slate text-sm font-medium">Manage your active positions and protocol participation.</p>
        </div>
        <div className="flex gap-12 text-right">
           {Array.from(exposureByToken.entries()).map(([addr, total]) => {
              const t = findPoolToken(addr);
              if (!t) return null;
              return (
                 <div key={addr}>
                    <p className="metadata mb-1 flex items-center justify-end gap-2">
                       <CoinsIcon className="size-3" />
                       {t.symbol} Exposure
                    </p>
                    <p className="mono text-2xl text-ivory">{formatTokenAmount(total, t)}</p>
                 </div>
              );
           })}
           <div>
              <p className="metadata mb-1 flex items-center justify-end gap-2">
                <ZapIcon className="size-3" />
                Active
              </p>
              <p className="mono text-2xl text-emerald">{activeCount}</p>
           </div>
        </div>
      </header>

      {!wallet ? (
        <div className="py-24 border border-line bg-void/50 text-center rounded-sm italic text-slate text-sm">
          Authorize wallet to view positions.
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
