"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWallet } from "./WalletContext";
import { shortAddress } from "@/lib/wallet";
import { clearSession } from "@/lib/fhevm-session";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  PowerIcon,
  SwitchIcon,
} from "./Icons";

type Props = {
  align?: "left" | "right";
  variant?: "navbar" | "sidebar";
};

export function WalletMenu({ align = "right", variant = "navbar" }: Props) {
  const { wallet, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!wallet) return null;

  async function handleSwitch() {
    setSwitching(true);
    try {
      await window.ethereum?.request({
        method: "wallet_requestPermissions",
        params: [{ eth_accounts: {} }],
      });
      setOpen(false);
    } catch {
      /* user rejected */
    } finally {
      setSwitching(false);
    }
  }

  function handleDisconnect() {
    clearSession();
    disconnect();
    setOpen(false);
  }

  return (
    <div className="relative" ref={ref}>
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center gap-3 px-3 py-2 -mx-3 hover:bg-surface/40 rounded-sm transition-colors text-left"
        >
          <div className="size-8 rounded-sm bg-gradient-to-br from-emerald/20 to-surface border border-line flex items-center justify-center shrink-0">
            <CheckIcon className="size-3.5 text-emerald" />
          </div>
          <div className="flex flex-col flex-1 min-w-0">
            <span className="mono text-[11px] text-ivory truncate">
              {shortAddress(wallet.address)}
            </span>
            <span className="text-[9px] text-emerald font-bold tracking-widest uppercase">
              Verified
            </span>
          </div>
          <ChevronDownIcon
            className={`size-3.5 text-slate transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-10 px-4 inline-flex items-center gap-2 border border-line-strong bg-charcoal hover:bg-surface rounded-md text-[10px] font-bold uppercase tracking-widest text-ivory transition-colors"
        >
          <span className="size-1.5 rounded-full bg-emerald shadow-[0_0_5px_rgba(16,185,129,0.5)]" />
          <span className="mono normal-case tracking-normal">{shortAddress(wallet.address)}</span>
          <ChevronDownIcon className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}

      {open && (
        <div
          className={
            "absolute mt-2 w-64 bg-void border border-line rounded-sm shadow-2xl overflow-hidden z-50 " +
            (align === "left" ? "left-0" : "right-0") +
            (variant === "sidebar" ? " bottom-full mb-2 mt-0" : "")
          }
        >
          <div className="px-4 py-3 border-b border-line bg-surface/30">
            <p className="metadata mb-1">Connected</p>
            <p className="mono text-[10px] text-ivory break-all">{wallet.address}</p>
          </div>
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="px-4 py-3 text-[11px] text-slate hover:text-ivory hover:bg-surface/50 transition-colors flex items-center gap-2.5"
          >
            <ArrowRightIcon className="size-3.5" />
            Console
          </Link>
          <button
            type="button"
            onClick={handleSwitch}
            disabled={switching}
            className="w-full text-left px-4 py-3 text-[11px] text-slate hover:text-ivory hover:bg-surface/50 transition-colors flex items-center gap-2.5 disabled:opacity-50"
          >
            <SwitchIcon className="size-3.5" />
            {switching ? "Awaiting wallet…" : "Switch Account"}
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            className="w-full text-left px-4 py-3 text-[11px] text-ruby hover:bg-ruby/10 transition-colors border-t border-line flex items-center gap-2.5"
          >
            <PowerIcon className="size-3.5" />
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
