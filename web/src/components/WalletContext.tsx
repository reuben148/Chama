"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { BrowserProvider } from "ethers";
import { connectWallet, type WalletState } from "@/lib/wallet";
import { SEPOLIA_CHAIN_ID } from "@/lib/contracts";

type WalletCtx = {
  wallet: WalletState | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
};

const Ctx = createContext<WalletCtx | null>(null);

const DISCONNECT_FLAG = "chama.wallet.disconnected";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const w = await connectWallet();
      setWallet(w);
      if (typeof window !== "undefined") {
        localStorage.removeItem(DISCONNECT_FLAG);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to connect");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setWallet(null);
    setError(null);
    if (typeof window !== "undefined") {
      localStorage.setItem(DISCONNECT_FLAG, "1");
    }
  }, []);

  // Re-bind on account/chain change
  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;
    const eth = window.ethereum;
    const onAccounts = (accounts: unknown) => {
      const list = accounts as string[];
      if (!list || list.length === 0) {
        setWallet(null);
      } else if (wallet && list[0].toLowerCase() !== wallet.address.toLowerCase()) {
        setWallet({ ...wallet, address: list[0] });
      }
    };
    const onChain = (chainHex: unknown) => {
      const id = parseInt(chainHex as string, 16);
      if (wallet && id !== SEPOLIA_CHAIN_ID) {
        setError(`Wrong network. Switch back to Sepolia.`);
        setWallet(null);
      } else if (wallet) {
        setWallet({
          ...wallet,
          chainId: id,
          provider: new BrowserProvider(eth),
        });
      }
    };
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, [wallet]);

  // Auto-reconnect if previously connected — unless the user explicitly
  // hit Disconnect. The flag is cleared on next manual `connect()`.
  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;
    if (localStorage.getItem(DISCONNECT_FLAG) === "1") return;
    (async () => {
      try {
        const accounts = (await window.ethereum!.request({
          method: "eth_accounts",
        })) as string[];
        if (accounts && accounts.length > 0) {
          const provider = new BrowserProvider(window.ethereum!);
          const network = await provider.getNetwork();
          if (Number(network.chainId) === SEPOLIA_CHAIN_ID) {
            setWallet({
              address: accounts[0],
              chainId: SEPOLIA_CHAIN_ID,
              provider,
            });
          }
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const value = useMemo(
    () => ({ wallet, connecting, error, connect, disconnect }),
    [wallet, connecting, error, connect, disconnect]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet must be used inside WalletProvider");
  return v;
}
