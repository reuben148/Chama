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
import { shortAddress } from "@/lib/wallet";
import {
  ArrowRightIcon,
  CompassIcon,
  HashIcon,
  UserIcon,
  ZapIcon,
} from "@/components/Icons";

export default function ExplorePage() {
  const { wallet } = useWallet();
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!wallet) return;
      setLoading(true);
      try {
        setGroups(await fetchGroups(wallet.provider));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Registry unavailable.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [wallet]);

  return (
    <div className="max-w-6xl mx-auto py-16 px-12">
      <header className="mb-16">
        <div className="flex items-center gap-3 mb-3">
          <CompassIcon className="size-5 text-emerald" />
          <span className="metadata text-emerald">Registry</span>
        </div>
        <h1 className="serif text-5xl text-ivory mb-2">Protocol Registry</h1>
        <p className="text-slate text-sm font-medium">Browse active vault formations across the FHE network.</p>
      </header>

      {!wallet ? (
        <div className="py-24 border border-line bg-void/50 text-center rounded-sm">
          <p className="text-slate text-sm italic">Authorize wallet to access the registry.</p>
        </div>
      ) : loading ? (
        <div className="space-y-px">
          {[...Array(5)].map((_, i) => (
             <div key={i} className="h-16 bg-void border border-line animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-4 bg-ruby/5 border border-ruby/20 text-ruby mono text-[11px]">{error}</div>
      ) : (
        <div className="border border-line bg-void rounded-sm overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface/30 border-b border-line">
                <th className="px-6 py-4 metadata">Identification</th>
                <th className="px-6 py-4 metadata">Status</th>
                <th className="px-6 py-4 metadata text-right">Cycle Inflow</th>
                <th className="px-6 py-4 metadata text-right">Participants</th>
                <th className="px-6 py-4 metadata text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.map((g) => (
                <tr key={g.groupId.toString()} className="hover:bg-surface/50 transition-colors group">
                  <td className="px-6 py-5">
                    <div className="flex flex-col">
                       <span className="serif text-xl text-ivory group-hover:text-emerald transition-colors">{g.name}</span>
                       <span className="mono text-[10px] text-slate-dim flex items-center gap-1">
                          <HashIcon className="size-2.5" />
                          {g.groupId.toString()} · {shortAddress(g.organizer)}
                       </span>
                    </div>
                  </td>
                  <td className="px-6 py-5">
                     <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-sm border ${
                        g.state === GroupState.Recruiting ? 'border-gold/30 text-gold bg-gold/5' : 'border-emerald/30 text-emerald bg-emerald/5'
                     }`}>
                        {g.state === GroupState.Recruiting ? <UserIcon className="size-3" /> : <ZapIcon className="size-3" />}
                        {g.state === GroupState.Recruiting ? 'Formation' : 'Active'}
                     </span>
                  </td>
                  <td className="px-6 py-5 text-right">
                     {(() => {
                        const t = findPoolToken(g.token);
                        return (
                           <span className="mono text-sm text-ivory">
                              {t ? formatTokenAmount(g.contributionAmount, t) : g.contributionAmount.toString()}
                           </span>
                        );
                     })()}
                  </td>
                  <td className="px-6 py-5 text-right">
                     <span className="mono text-sm text-slate inline-flex items-center gap-1.5 justify-end">
                        <UserIcon className="size-3 text-slate-dim" />
                        {g.memberCount} / {g.memberLimit}
                     </span>
                  </td>
                  <td className="px-6 py-5 text-right">
                    <Link href={`/chama/${g.groupId.toString()}`}>
                       <button className="text-[10px] font-bold text-slate hover:text-emerald transition-colors uppercase tracking-widest inline-flex items-center gap-1.5">
                          Enter Vault
                          <ArrowRightIcon className="size-3" />
                       </button>
                    </Link>
                  </td>
                </tr>
              ))}
              {groups.length === 0 && (
                 <tr>
                    <td colSpan={5} className="py-20 text-center text-slate-dim italic text-sm">No vaults detected in the registry.</td>
                 </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
