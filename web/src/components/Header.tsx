"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "./WalletContext";
import { Button } from "./Button";
import { shortAddress } from "@/lib/wallet";

export function Sidebar() {
  const pathname = usePathname();
  const { wallet, connect, connecting } = useWallet();

  const links = [
    { href: "/explore", label: "Registry" },
    { href: "/dashboard", label: "Your Vaults" },
    { href: "/create", label: "Initialize" },
    { href: "/how-it-works", label: "Protocol" },
  ];

  return (
    <aside className="sidebar flex flex-col justify-between h-full border-r border-line bg-void">
      <div>
        <Link href="/" className="flex items-center gap-3 mb-16 group px-2">
          <div className="size-6 bg-emerald" />
          <span className="serif text-xl text-ivory font-medium tracking-tight">Chama</span>
        </Link>

        <nav className="space-y-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={
                "flex items-center h-10 px-3 text-[11px] font-medium transition-colors rounded-sm " +
                (pathname === link.href 
                  ? "bg-surface text-emerald border border-line-strong" 
                  : "text-slate hover:text-ivory hover:bg-surface/50")
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="pt-8 border-t border-line space-y-6">
        {wallet ? (
          <div className="px-3">
             <p className="metadata mb-3">Authentication</p>
             <div className="flex items-center gap-3">
                <div className="size-8 rounded-sm bg-gradient-to-br from-emerald/20 to-surface border border-line" />
                <div className="flex flex-col">
                   <span className="mono text-[11px] text-ivory">{shortAddress(wallet.address)}</span>
                   <span className="text-[9px] text-emerald font-bold tracking-widest uppercase">Verified</span>
                </div>
             </div>
          </div>
        ) : (
          <div className="px-2">
            <Button
              onClick={connect}
              loading={connecting}
              className="w-full h-10 text-[10px] font-bold uppercase tracking-wider rounded-sm"
            >
              Authorize
            </Button>
          </div>
        )}

        <div className="px-3">
           <div className="flex items-center justify-between mb-2">
              <span className="metadata">Status</span>
              <div className="size-1 rounded-full bg-emerald shadow-[0_0_5px_rgba(16,185,129,0.5)]" />
           </div>
           <p className="mono text-[9px] text-slate-dim">FHE-NODE: OPERATIONAL</p>
        </div>
      </div>
    </aside>
  );
}
