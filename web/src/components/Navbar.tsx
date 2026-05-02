"use client";

import Link from "next/link";
import { Button } from "./Button";
import { useWallet } from "./WalletContext";
import { WalletMenu } from "./WalletMenu";
import {
  CompassIcon,
  KeyIcon,
  ShieldIcon,
} from "./Icons";

export function Navbar() {
  const { wallet, connect, connecting } = useWallet();

  return (
    <nav className="h-20 px-12 flex items-center justify-between border-b border-line bg-obsidian/50 backdrop-blur-md sticky top-0 z-50">
      <Link href="/" className="flex items-center gap-3 group">
        <div className="size-6 grid grid-cols-2 grid-rows-2">
          <div className="bg-emerald" />
          <div className="bg-emerald/60" />
          <div className="bg-emerald/40" />
          <div className="bg-emerald-dim" />
        </div>
        <span className="serif text-xl text-ivory font-medium tracking-tight">Chama</span>
      </Link>

      <div className="flex items-center gap-8">
        <div className="hidden md:flex items-center gap-8">
           <Link href="/how-it-works" className="metadata hover:text-emerald transition-colors flex items-center gap-2">
             <ShieldIcon className="size-3.5" />
             Protocol
           </Link>
           <Link href="/explore" className="metadata hover:text-emerald transition-colors flex items-center gap-2">
             <CompassIcon className="size-3.5" />
             Registry
           </Link>
        </div>

        <div className="h-6 w-px bg-line" />

        {wallet ? (
          <WalletMenu variant="navbar" align="right" />
        ) : (
          <Button
            onClick={connect}
            loading={connecting}
            className="h-10 px-6 text-[10px] font-bold uppercase tracking-widest"
          >
            <KeyIcon className="size-3.5" />
            Authorize
          </Button>
        )}
      </div>
    </nav>
  );
}
