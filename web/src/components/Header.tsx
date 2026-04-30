"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "./WalletContext";
import { Button } from "./Button";
import { shortAddress } from "@/lib/wallet";
import { clearSession } from "@/lib/fhevm-session";

export function Header() {
  const { wallet, connecting, connect, disconnect, error } = useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  function handleDisconnect() {
    clearSession();
    disconnect();
    setOpen(false);
  }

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
            <div className="relative" ref={ref}>
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="mono text-xs px-3 py-1.5 rounded-pill bg-emerald-tint text-emerald-deep border border-emerald/20 hover:bg-emerald/10 transition-colors flex items-center gap-2"
              >
                {shortAddress(wallet.address)}
                <span
                  className={
                    "size-1.5 rounded-full bg-emerald transition-transform " +
                    (open ? "rotate-180" : "")
                  }
                />
              </button>
              {open && (
                <div className="absolute right-0 mt-2 w-56 bg-card border border-line rounded-md shadow-lg overflow-hidden z-30">
                  <div className="px-4 py-3 border-b border-line">
                    <p className="text-[10px] tracked text-ink-muted mb-1">
                      Connected
                    </p>
                    <p className="mono text-xs text-ink break-all">
                      {wallet.address}
                    </p>
                  </div>
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="block px-4 py-2.5 text-sm text-ink hover:bg-raised"
                  >
                    Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="w-full text-left px-4 py-2.5 text-sm text-oxblood hover:bg-oxblood/10 border-t border-line"
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </div>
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
