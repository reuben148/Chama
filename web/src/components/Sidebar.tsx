"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "./WalletContext";
import { Button } from "./Button";
import { WalletMenu } from "./WalletMenu";
import {
  CompassIcon,
  CycleIcon,
  VaultIcon,
  PlusIcon,
  ShieldIcon,
  KeyIcon,
  NetworkIcon,
} from "./Icons";
import type { ComponentType, SVGProps } from "react";

type NavLink = {
  href: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

export function Sidebar() {
  const pathname = usePathname();
  const { wallet, connect, connecting } = useWallet();

  const links: NavLink[] = [
    { href: "/explore", label: "Vaults", Icon: CompassIcon },
    { href: "/dashboard", label: "Dashboard", Icon: VaultIcon },
    { href: "/create", label: "Initialize", Icon: PlusIcon },
    { href: "/wrap", label: "USDC Bridge", Icon: CycleIcon },
    { href: "/how-it-works", label: "Protocol", Icon: ShieldIcon },
  ];

  return (
    <aside className="sidebar flex flex-col justify-between h-full border-r border-line bg-void">
      <div>
        <Link href="/" className="flex items-center gap-3 mb-16 group px-2">
          <div className="size-6 grid grid-cols-2 grid-rows-2">
            <div className="bg-emerald" />
            <div className="bg-emerald/60" />
            <div className="bg-emerald/40" />
            <div className="bg-emerald-dim" />
          </div>
          <span className="serif text-xl text-ivory font-medium tracking-tight">Chama</span>
        </Link>

        <nav className="space-y-1">
          {links.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={
                  "flex items-center gap-3 h-10 px-3 text-[11px] font-medium transition-colors rounded-sm " +
                  (active
                    ? "bg-surface text-emerald border border-line-strong"
                    : "text-slate hover:text-ivory hover:bg-surface/50")
                }
              >
                <Icon className="size-3.5 shrink-0" />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-8 border-t border-line space-y-6">
        {wallet ? (
          <div className="px-3">
             <p className="metadata mb-3">Authentication</p>
             <WalletMenu variant="sidebar" align="left" />
          </div>
        ) : (
          <div className="px-2">
            <Button
              onClick={connect}
              loading={connecting}
              className="w-full h-10 text-[10px] font-bold uppercase tracking-wider rounded-sm"
            >
              <KeyIcon className="size-3.5" />
              Authorize
            </Button>
          </div>
        )}

        <div className="px-3">
           <div className="flex items-center justify-between mb-2">
              <span className="metadata flex items-center gap-2">
                <NetworkIcon className="size-3" />
                Status
              </span>
              <div className="size-1 rounded-full bg-emerald shadow-[0_0_5px_rgba(16,185,129,0.5)]" />
           </div>
           <p className="mono text-[9px] text-slate-dim">FHE-NODE: OPERATIONAL</p>
        </div>
      </div>
    </aside>
  );
}
