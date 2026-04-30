"use client";

import { BrowserProvider, type Eip1193Provider } from "ethers";
import { SEPOLIA_CHAIN_ID } from "./contracts";

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on?: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener?: (
        event: string,
        handler: (...args: unknown[]) => void
      ) => void;
    };
  }
}

export type WalletState = {
  address: string;
  chainId: number;
  provider: BrowserProvider;
};

export async function connectWallet(): Promise<WalletState> {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("No Ethereum wallet found. Install MetaMask to continue.");
  }

  const eth = window.ethereum;
  const provider = new BrowserProvider(eth);

  // Force the account picker every time the user hits Connect — without this,
  // MetaMask silently returns whichever account was last authorized for this
  // dApp, which makes "switch accounts" impossible from our side.
  let accounts: string[] = [];
  try {
    await eth.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }],
    });
    accounts = (await eth.request({ method: "eth_accounts" })) as string[];
  } catch (e) {
    // Wallets that don't support wallet_requestPermissions (or user dismissed
    // the picker) fall back to the standard request flow.
    const code = (e as { code?: number })?.code;
    if (code === 4001) throw new Error("Connection rejected.");
    accounts = (await eth.request({
      method: "eth_requestAccounts",
    })) as string[];
  }

  if (!accounts || accounts.length === 0) throw new Error("No account approved");

  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);

  if (chainId !== SEPOLIA_CHAIN_ID) {
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${SEPOLIA_CHAIN_ID.toString(16)}` }],
      });
    } catch {
      throw new Error(
        `Wrong network. Please switch to Sepolia (chain ${SEPOLIA_CHAIN_ID}).`
      );
    }
  }

  return {
    address: accounts[0],
    chainId: SEPOLIA_CHAIN_ID,
    provider: new BrowserProvider(eth),
  };
}

export function shortAddress(addr: string, chars = 4): string {
  if (!addr) return "";
  return `${addr.slice(0, 2 + chars)}…${addr.slice(-chars)}`;
}
