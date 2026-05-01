"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/Button";
import {
  Chama,
  CYCLE_PRESETS,
  POOL_TOKENS,
  parseUnits,
  formatUnits,
  type PoolToken,
} from "@/lib/contracts";
import {
  ClockIcon,
  CoinsIcon,
  HashIcon,
  PlusIcon,
  ShieldIcon,
  SparkIcon,
  UserIcon,
  VaultIcon,
} from "@/components/Icons";
import type { ComponentType, SVGProps } from "react";

export default function CreateChamaPage() {
  const { wallet, connect, connecting } = useWallet();
  const toast = useToast();
  const router = useRouter();

  const [token, setToken] = useState<PoolToken>(POOL_TOKENS[0]);
  const [name, setName] = useState("");
  const [memberLimit, setMemberLimit] = useState(5);
  const [contributionInput, setContributionInput] = useState("50");
  const [cycleSeconds, setCycleSeconds] = useState(30 * 24 * 3600);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contributionUnits = (() => {
    try { return parseUnits(contributionInput || "0", token.decimals); }
    catch { return 0n; }
  })();

  const totalPot = contributionUnits * BigInt(memberLimit);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) { await connect(); return; }
    if (!name.trim()) { setError("Master identifier required."); return; }
    
    setSubmitting(true);
    setError(null);
    const id = toast.pending("Initializing protocol…", {
      message: "Committing immutable parameters to the FHE registry.",
    });
    try {
      const signer = await wallet.provider.getSigner();
      const chama = new Contract(Chama.address, Chama.abi, signer);
      const tx = await chama.createGroup(token.address, name, memberLimit, contributionUnits, cycleSeconds);
      const receipt = await tx.wait();

      let groupId: bigint | null = null;
      for (const log of receipt.logs) {
        try {
          const parsed = chama.interface.parseLog(log);
          if (parsed?.name === "GroupCreated") {
            groupId = parsed.args.groupId as bigint;
            break;
          }
        } catch {}
      }
      if (groupId === null) throw new Error("Initialization event not confirmed.");
      toast.update(id, {
        variant: "success",
        title: "Vault initialized",
        message: `Ref ${groupId.toString()} is now live in the registry.`,
        txHash: tx.hash,
      });
      router.push(`/chama/${groupId}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Initialization failed.";
      setError(msg);
      toast.update(id, { variant: "error", title: "Initialization failed", message: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto py-24 px-12">
      <header className="mb-20">
         <div className="flex items-center gap-3 mb-3">
            <PlusIcon className="size-5 text-emerald" />
            <span className="metadata text-emerald">Initialize</span>
         </div>
         <h1 className="serif text-6xl text-ivory mb-2">Initialize Vault</h1>
         <p className="text-slate text-sm font-medium italic">Configure immutable protocol parameters for a new savings circle.</p>
      </header>

      <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-16">
         <div className="space-y-12">
            <TechnicalInput
               label="Pool Denomination"
               hint="The token participants contribute and receive. Final once the vault is sealed."
               Icon={ShieldIcon}
            >
               <div className="grid grid-cols-1 gap-2">
                  {POOL_TOKENS.map((t) => {
                     const active = t.address.toLowerCase() === token.address.toLowerCase();
                     return (
                        <button
                          key={t.address}
                          type="button"
                          onClick={() => setToken(t)}
                          className={`text-left p-4 border transition-all ${
                            active
                              ? "border-emerald bg-emerald/5"
                              : "border-line hover:border-line-strong bg-void"
                          }`}
                        >
                           <div className="flex items-baseline justify-between mb-1">
                              <span className={`mono text-[13px] font-bold ${active ? "text-emerald" : "text-ivory"}`}>
                                 {t.symbol}
                              </span>
                              <span className="metadata text-[8px]">{t.name}</span>
                           </div>
                           <p className="text-[10px] text-slate leading-relaxed italic">
                              {t.description}
                           </p>
                        </button>
                     );
                  })}
               </div>
            </TechnicalInput>

            <TechnicalInput label="Protocol Identifier" hint="Public label for registry identification." Icon={HashIcon}>
               <input
                 type="text"
                 value={name}
                 onChange={(e) => setName(e.target.value)}
                 placeholder="ENTER IDENTIFIER"
                 className="w-full bg-void border border-line p-4 mono text-[13px] text-ivory focus:outline-none focus:border-emerald transition-colors"
               />
            </TechnicalInput>

            <TechnicalInput label="Collective Size" hint="Number of participants in the rotation (2-20)." Icon={UserIcon}>
               <input
                 type="number"
                 min={2}
                 max={20}
                 value={memberLimit}
                 onChange={(e) => setMemberLimit(parseInt(e.target.value))}
                 className="w-24 bg-void border border-line p-4 mono text-[13px] text-ivory focus:outline-none focus:border-emerald transition-colors"
               />
            </TechnicalInput>

            <TechnicalInput label="Cycle Contribution" hint="Fixed inflow volume per participant per cycle." Icon={CoinsIcon}>
               <div className="relative">
                  <input
                    type="text"
                    value={contributionInput}
                    onChange={(e) => setContributionInput(e.target.value.replace(/[^\d.]/g, ""))}
                    className="w-full bg-void border border-line p-4 mono text-[13px] text-ivory focus:outline-none focus:border-emerald transition-colors"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 metadata text-[9px] text-slate-dim">{token.symbol}</span>
               </div>
            </TechnicalInput>

            <TechnicalInput label="Temporal Window" hint="Frequency of rotation and settlement." Icon={ClockIcon}>
               <div className="grid grid-cols-2 gap-2">
                  {CYCLE_PRESETS.map(p => (
                     <button
                       key={p.seconds}
                       type="button"
                       onClick={() => setCycleSeconds(p.seconds)}
                       className={`p-3 text-[10px] font-bold tracking-widest border transition-all ${
                         cycleSeconds === p.seconds ? 'border-emerald text-emerald bg-emerald/5' : 'border-line text-slate hover:border-line-strong'
                       }`}
                     >
                        {p.label.toUpperCase()}
                     </button>
                  ))}
               </div>
            </TechnicalInput>

            {error && <div className="p-4 border border-ruby/30 bg-ruby/5 text-ruby mono text-[10px] uppercase">{error}</div>}

            <Button size="lg" className="w-full h-14 uppercase tracking-widest text-[10px] font-bold" loading={submitting}>
               <SparkIcon className="size-3.5" />
               Initialize Protocol
            </Button>
         </div>

         <aside className="space-y-12 bg-void p-10 border border-line rounded-sm h-fit">
            <div className="flex items-center gap-2 mb-8">
               <VaultIcon className="size-3.5 text-emerald" />
               <p className="metadata text-[9px]">Expected Configuration Summary</p>
            </div>
            
            <div className="space-y-8">
               <SummaryItem
                  label="Pot Inflow Target"
                  value={`${formatUnits(totalPot, token.decimals)} ${token.symbol}`}
                  highlight
               />
               <SummaryItem label="Denomination" value={token.symbol} />
               <SummaryItem label="Participant Count" value={memberLimit.toString()} />
               <SummaryItem label="Cycle Frequency" value={CYCLE_PRESETS.find(p => p.seconds === cycleSeconds)?.label || 'Custom'} />
               <SummaryItem label="Protocol Type" value="Confidential ROSCA" />
            </div>

            <div className="pt-8 border-t border-line">
               <p className="text-[11px] text-slate leading-relaxed italic">
                  Note: Parameters are permanent once the first participant joins and the organizer seals the vault.
               </p>
            </div>
         </aside>
      </form>
    </div>
  );
}

function TechnicalInput({
  label,
  hint,
  Icon,
  children,
}: {
  label: string;
  hint: string;
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
       <div className="flex flex-col">
          <label className="metadata text-[9px] text-slate mb-1 flex items-center gap-2">
             {Icon && <Icon className="size-3 text-emerald" />}
             {label}
          </label>
          <span className="text-[10px] text-slate-dim italic">{hint}</span>
       </div>
       {children}
    </div>
  );
}

function SummaryItem({ label, value, highlight }: { label: string, value: string, highlight?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
       <span className="text-[11px] text-slate">{label}</span>
       <span className={`mono ${highlight ? 'text-xl text-ivory' : 'text-sm text-slate'}`}>{value}</span>
    </div>
  );
}
