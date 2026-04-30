"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Contract, JsonRpcProvider } from "ethers";
import { useWallet } from "@/components/WalletContext";
import {
  Chama,
  GroupState,
  chamaToDisplay,
} from "@/lib/contracts";
import { fetchGroup, type GroupInfo } from "@/lib/chama-hooks";
import { shortAddress } from "@/lib/wallet";
import { formatDuration } from "@/lib/utils";

const PUBLIC_RPC =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC ??
  "https://ethereum-sepolia.publicnode.com";

export default function ExplorePage() {
  const { wallet } = useWallet();
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const provider = wallet?.provider ?? new JsonRpcProvider(PUBLIC_RPC);
        const c = new Contract(Chama.address, Chama.abi, provider);
        const total: bigint = await c.nextGroupId();
        const all: GroupInfo[] = [];
        for (let i = 0n; i < total; i++) {
          try {
            const g = await fetchGroup(provider, i);
            all.push(g);
          } catch {
            /* skip */
          }
        }
        setGroups(all);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load groups");
      } finally {
        setLoading(false);
      }
    })();
  }, [wallet]);

  const recruiting = groups.filter((g) => g.state === GroupState.Recruiting);
  const sealing = groups.filter((g) => g.state === GroupState.Sealing);
  const active = groups.filter((g) => g.state === GroupState.Active);
  const complete = groups.filter((g) => g.state === GroupState.Complete);

  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <p className="tracked text-xs text-emerald mb-2">◆ Public chamas</p>
      <h1 className="serif text-4xl mb-3">Explore</h1>
      <p className="text-ink-muted mb-10 text-sm max-w-xl">
        Every chama on Sepolia. Join a recruiting circle to claim a slot, or
        browse active groups to see how confidential rotation works.
      </p>

      {loading && <p className="text-ink-muted">Loading…</p>}
      {error && <p className="text-oxblood text-sm">{error}</p>}

      <Section title="Recruiting" subtitle="Open slots — first-come, first-serve">
        {recruiting.length === 0 ? (
          <Empty text="No chamas accepting members right now." />
        ) : (
          recruiting.map((g) => <ExploreCard key={g.groupId.toString()} g={g} />)
        )}
      </Section>

      {sealing.length > 0 && (
        <Section title="Sealed" subtitle="FHE seed drawn — awaiting reveal">
          {sealing.map((g) => (
            <ExploreCard key={g.groupId.toString()} g={g} />
          ))}
        </Section>
      )}

      <Section title="Active" subtitle="Cycles in progress">
        {active.length === 0 ? (
          <Empty text="None active yet." />
        ) : (
          active.map((g) => <ExploreCard key={g.groupId.toString()} g={g} />)
        )}
      </Section>

      {complete.length > 0 && (
        <Section title="Completed" subtitle="Settled chamas">
          {complete.map((g) => (
            <ExploreCard key={g.groupId.toString()} g={g} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-12">
      <div className="mb-4">
        <h2 className="serif text-2xl">{title}</h2>
        <p className="text-xs text-ink-muted">{subtitle}</p>
      </div>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="text-sm text-ink-dim italic py-6 text-center bg-card border border-line rounded-lg">
      {text}
    </p>
  );
}

function ExploreCard({ g }: { g: GroupInfo }) {
  const slotsLeft = g.memberLimit - g.memberCount;
  return (
    <Link href={`/chama/${g.groupId.toString()}`}>
      <div className="bg-card border border-line rounded-lg p-5 hover:bg-raised transition-colors">
        <div className="flex items-start justify-between mb-3">
          <div>
            <p className="serif text-xl mb-1">{g.name}</p>
            <p className="text-xs text-ink-muted mono">
              #{g.groupId.toString()} · by {shortAddress(g.organizer)}
            </p>
          </div>
          <span
            className={
              "text-[10px] tracked px-2 py-1 rounded-pill " +
              (g.state === GroupState.Recruiting
                ? "bg-brass/15 text-brass"
                : g.state === GroupState.Sealing
                  ? "bg-emerald/15 text-emerald-deep"
                  : g.state === GroupState.Active
                    ? "bg-emerald-tint text-emerald-deep"
                    : "bg-line text-ink-muted")
            }
          >
            {g.state === GroupState.Recruiting && `${slotsLeft} slot${slotsLeft === 1 ? "" : "s"}`}
            {g.state === GroupState.Sealing && "Awaiting reveal"}
            {g.state === GroupState.Active && `Cycle ${g.currentCycleIndex + 1}/${g.memberLimit}`}
            {g.state === GroupState.Complete && "Complete"}
          </span>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <span>
            <span className="text-ink-muted">Per cycle:</span>{" "}
            <span className="mono">{chamaToDisplay(g.contributionAmount)}</span>
          </span>
          <span>
            <span className="text-ink-muted">Pot:</span>{" "}
            <span className="mono">
              {chamaToDisplay(g.contributionAmount * BigInt(g.memberLimit))}
            </span>
          </span>
          <span>
            <span className="text-ink-muted">Period:</span>{" "}
            <span className="mono">{formatDuration(g.cyclePeriodSeconds)}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
