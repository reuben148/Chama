"use client";

import Link from "next/link";
import { useWallet } from "./WalletContext";
import { Button } from "./Button";
import { shortAddress } from "@/lib/wallet";

export function Header() {
  const { wallet, connecting, connect, error } = useWallet();

  return (
    <header className="border-b border-line bg-paper/80 backdrop-blur sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="serif text-2xl font-medium tracking-tight">Chama</span>
          <span className="text-ink-dim text-xs tracked hidden sm:inline">
            confidential savings
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm text-ink-muted">
          <Link href="/explore" className="hover:text-ink">
            Explore
          </Link>
          <Link href="/dashboard" className="hover:text-ink">
            Dashboard
          </Link>
          <Link href="/how-it-works" className="hover:text-ink">
            How it works
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {wallet ? (
            <Link href="/dashboard">
              <span className="mono text-xs px-3 py-1.5 rounded-pill bg-emerald-tint text-emerald-deep border border-emerald/20">
                {shortAddress(wallet.address)}
              </span>
            </Link>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={connect}
              loading={connecting}
              title={error ?? undefined}
            >
              Connect wallet
            </Button>
          )}
        </div>
      </div>
      {error && !wallet && (
        <div className="bg-oxblood/10 border-t border-oxblood/20 text-oxblood text-xs px-6 py-2 text-center">
          {error}
        </div>
      )}
    </header>
  );
}
