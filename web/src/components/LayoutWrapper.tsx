"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { Navbar } from "@/components/Navbar";

export function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLanding = pathname === "/";

  return (
    <>
      {isLanding ? (
        <div className="flex flex-col h-screen">
          <Navbar />
          <main className="flex-1 overflow-y-auto overflow-x-hidden bg-obsidian">
            {children}
          </main>
        </div>
      ) : (
        <div className="flex h-screen overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-y-auto bg-obsidian overflow-x-hidden">
            {children}
          </main>
        </div>
      )}
    </>
  );
}
