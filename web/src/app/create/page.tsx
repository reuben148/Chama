"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { Button } from "@/components/Button";
import {
  Chama,
  CYCLE_PRESETS,
  parseChama,
  formatChama,
} from "@/lib/contracts";

export default function CreateChamaPage() {
  const { wallet, connect, connecting } = useWallet();
  const router = useRouter();

  const [name, setName] = useState("");
  const [memberLimit, setMemberLimit] = useState(5);
  const [contributionInput, setContributionInput] = useState("50");
  const [cycleSeconds, setCycleSeconds] = useState(
    30 * 24 * 3600 // monthly default
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contributionUnits = (() => {
    try {
      return parseChama(contributionInput || "0");
    } catch {
      return 0n;
    }
  })();

  const totalPot = contributionUnits * BigInt(memberLimit);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) {
      await connect();
      return;
    }
    if (!name.trim()) {
      setError("Name your chama.");
      return;
    }
    if (contributionUnits <= 0n) {
      setError("Contribution must be greater than zero.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const signer = await wallet.provider.getSigner();
      const chama = new Contract(Chama.address, Chama.abi, signer);
      const tx = await chama.createGroup(
        name,
        memberLimit,
        contributionUnits,
        cycleSeconds
      );
      const receipt = await tx.wait();

      // Find groupId from GroupCreated event
      let groupId: bigint | null = null;
      for (const log of receipt.logs) {
        try {
          const parsed = chama.interface.parseLog(log);
          if (parsed?.name === "GroupCreated") {
            groupId = parsed.args.groupId as bigint;
            break;
          }
        } catch {
          /* ignore non-matching logs */
        }
      }
      if (groupId === null) throw new Error("GroupCreated event not found");
      router.push(`/chama/${groupId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-16">
      <p className="tracked text-xs text-emerald mb-3">◆ Step 1 of 1</p>
      <h1 className="serif text-4xl mb-3">Create a chama</h1>
      <p className="text-ink-muted mb-12 leading-relaxed">
        Set the terms. Once locked, contribution amount and member count can&rsquo;t
        change — that&rsquo;s the whole point of the commitment.
      </p>

      <form onSubmit={handleSubmit} className="space-y-8">
        <Field
          label="Name"
          hint="Something the group will recognize. Public."
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Family Savings, Q3 Friends"
            className="w-full px-4 py-3 rounded-md border border-line-strong bg-card focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald"
            maxLength={64}
          />
        </Field>

        <Field
          label="Members"
          hint="2–20. Everyone contributes once per cycle. Sequential rotation in V1 — join order = receive order."
        >
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={2}
              max={20}
              value={memberLimit}
              onChange={(e) =>
                setMemberLimit(
                  Math.max(2, Math.min(20, parseInt(e.target.value) || 2))
                )
              }
              className="w-24 px-4 py-3 rounded-md border border-line-strong bg-card focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald mono"
            />
            <span className="text-ink-muted text-sm">members per circle</span>
          </div>
        </Field>

        <Field
          label="Contribution per cycle"
          hint="Each member contributes this exact amount each cycle. Encrypted aggregation produces the pot."
        >
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <input
                type="text"
                inputMode="decimal"
                value={contributionInput}
                onChange={(e) =>
                  setContributionInput(
                    e.target.value.replace(/[^\d.]/g, "")
                  )
                }
                className="w-full px-4 py-3 pr-20 rounded-md border border-line-strong bg-card focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald mono"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-dim text-sm tracked">
                CHAMA
              </span>
            </div>
          </div>
        </Field>

        <Field label="Cycle period" hint="How often the pot rotates.">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CYCLE_PRESETS.map((p) => (
              <button
                key={p.seconds}
                type="button"
                onClick={() => setCycleSeconds(p.seconds)}
                className={
                  "px-3 py-2 rounded-md border text-sm transition-colors " +
                  (cycleSeconds === p.seconds
                    ? "bg-emerald text-white border-emerald-deep"
                    : "bg-card text-ink border-line-strong hover:bg-raised")
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </Field>

        {/* Summary card */}
        <div className="bg-raised border border-line rounded-lg p-6">
          <p className="tracked text-xs text-ink-muted mb-4">
            ◆ Cycle summary
          </p>
          <SummaryRow
            label="Each member contributes"
            value={`${formatChama(contributionUnits)} CHAMA per cycle`}
          />
          <SummaryRow
            label="Pot per cycle"
            value={`${formatChama(totalPot)} CHAMA`}
            emphasize
          />
          <SummaryRow
            label="Cycles until complete"
            value={`${memberLimit} (everyone receives once)`}
          />
          <SummaryRow
            label="Total committed by each member"
            value={`${formatChama(contributionUnits * BigInt(memberLimit))} CHAMA`}
          />
        </div>

        {error && (
          <div className="bg-oxblood/10 border border-oxblood/20 text-oxblood text-sm rounded-md p-3">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <Button
            type="submit"
            size="lg"
            loading={submitting || connecting}
          >
            {wallet ? "Create chama" : "Connect wallet to create"}
          </Button>
          <p className="text-xs text-ink-dim">
            You&rsquo;ll be auto-joined as member 1.
          </p>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block">
        <span className="text-sm font-medium text-ink mb-1 block">{label}</span>
        {hint && <span className="block text-xs text-ink-muted mb-3">{hint}</span>}
        {children}
      </label>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  emphasize,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between py-2 border-b border-line last:border-0">
      <span className="text-sm text-ink-muted">{label}</span>
      <span
        className={
          emphasize
            ? "serif text-2xl text-emerald"
            : "mono text-sm text-ink"
        }
      >
        {value}
      </span>
    </div>
  );
}
