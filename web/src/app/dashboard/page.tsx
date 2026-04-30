"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { Button } from "@/components/Button";
import {
  Chama,
  GroupState,
  chamaToDisplay,
} from "@/lib/contracts";
import { fetchGroup, type GroupInfo } from "@/lib/chama-hooks";
import { shortAddress } from "@/lib/wallet";

export default function DashboardPage() {
  const { wallet, connect, connecting } = useWallet();
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!wallet) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const c = new Contract(Chama.address, Chama.abi, wallet.provider);
        const total: bigint = await c.nextGroupId();
        const me = wallet.address.toLowerCase();
        const mine: GroupInfo[] = [];
        for (let i = 0n; i < total; i++) {
          try {
            const g = await fetchGroup(wallet.provider, i);
            if (g.members.map((m) => m.toLowerCase()).includes(me)) {
              mine.push(g);
            }
          } catch {
            /* skip broken ids */
          }
        }
        setGroups(mine);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load groups");
      } finally {
        setLoading(false);
      }
    })();
  }, [wallet]);

  if (!wallet) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <p className="serif text-3xl mb-4">Connect to see your chamas.</p>
        <Button onClick={connect} loading={connecting} size="lg">
          Connect wallet
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <div className="flex items-end justify-between mb-10">
        <div>
          <p className="tracked text-xs text-emerald mb-2">◆ Your chamas</p>
          <h1 className="serif text-4xl">Dashboard</h1>
          <p className="text-ink-muted mt-2 text-sm">
            Active and recruiting circles you&rsquo;re a member of.
          </p>
        </div>
        <Link href="/create">
          <Button>Start a new chama</Button>
        </Link>
      </div>

      {loading && <p className="text-ink-muted">Scanning groups…</p>}
      {error && <p className="text-oxblood text-sm">{error}</p>}

      {!loading && groups.length === 0 && (
        <div className="bg-card border border-line rounded-lg p-12 text-center">
          <p className="serif text-2xl mb-2">No chamas yet.</p>
          <p className="text-ink-muted mb-6 text-sm">
            Browse public circles or start your own.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link href="/explore">
              <Button variant="secondary">Browse</Button>
            </Link>
            <Link href="/create">
              <Button>Create</Button>
            </Link>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {groups.map((g) => (
          <GroupRow key={g.groupId.toString()} g={g} me={wallet.address} />
        ))}
      </div>
    </div>
  );
}

function GroupRow({ g, me }: { g: GroupInfo; me: string }) {
  const isRecipient =
    g.state === GroupState.Active &&
    g.currentRecipient.toLowerCase() === me.toLowerCase();
  const myIndex = g.members.findIndex(
    (m) => m.toLowerCase() === me.toLowerCase()
  );
  const myPaid = myIndex >= 0 && g.paidThisCycle[myIndex];

  return (
    <Link href={`/chama/${g.groupId.toString()}`}>
      <div className="bg-card border border-line rounded-lg p-5 hover:bg-raised transition-colors flex items-center justify-between">
        <div>
          <p className="serif text-xl mb-1">{g.name}</p>
          <p className="text-xs text-ink-muted mono">
            #{g.groupId.toString()} · {shortAddress(g.organizer)}
          </p>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-right">
            <p className="tracked text-xs text-ink-muted">Pot per cycle</p>
            <p className="serif text-lg">
              {chamaToDisplay(
                g.contributionAmount * BigInt(g.memberLimit)
              )}
            </p>
          </div>
          <div className="text-right min-w-32">
            {g.state === GroupState.Recruiting && (
              <span className="text-xs tracked text-brass">
                Recruiting · {g.memberCount}/{g.memberLimit}
              </span>
            )}
            {g.state === GroupState.Sealing && (
              <span className="text-xs tracked text-emerald">
                Sealed · awaiting reveal
              </span>
            )}
            {g.state === GroupState.Active && (
              <>
                <span className="text-xs tracked text-emerald">
                  Cycle {g.currentCycleIndex + 1}/{g.memberLimit}
                </span>
                {isRecipient && (
                  <p className="text-xs text-emerald font-semibold mt-1">
                    ◆ Your turn
                  </p>
                )}
                {!isRecipient && !myPaid && (
                  <p className="text-xs text-ink-dim mt-1">
                    Action needed
                  </p>
                )}
              </>
            )}
            {g.state === GroupState.Complete && (
              <span className="text-xs tracked text-ink-dim">Complete</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
