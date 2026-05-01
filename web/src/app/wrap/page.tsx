"use client";

import { useCallback, useEffect, useState } from "react";
import { Contract } from "ethers";
import { useWallet } from "@/components/WalletContext";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/Button";
import {
  ChamaUSDC,
  USDC,
  formatTokenAmount,
  formatUnits,
  parseUnits,
} from "@/lib/contracts";
import {
  approveUsdcForWrap,
  fetchUsdcAllowance,
  fetchUsdcBalance,
  mintMockUsdc,
  wrapUsdc,
} from "@/lib/chama-hooks";
import { getFhevmInstance } from "@/lib/fhevm";
import {
  getOrCreateDecryptSession,
  userDecryptHandles,
} from "@/lib/fhevm-session";
import {
  ArrowRightIcon,
  CoinsIcon,
  CycleIcon,
  ShieldIcon,
  SparkIcon,
} from "@/components/Icons";

const FAUCET_AMOUNT = 1_000n * 10n ** BigInt(USDC.decimals); // 1,000 USDC

export default function WrapPage() {
  const { wallet, connect, connecting } = useWallet();
  const toast = useToast();

  const [usdcBalance, setUsdcBalance] = useState<bigint>(0n);
  const [cusdcBalance, setCusdcBalance] = useState<bigint | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [wrapAmount, setWrapAmount] = useState("100");
  const [unwrapAmount, setUnwrapAmount] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  const refreshBalances = useCallback(async () => {
    if (!wallet) return;
    setRefreshing(true);
    try {
      const usdc = await fetchUsdcBalance(wallet.provider, wallet.address);
      setUsdcBalance(usdc);
    } catch {
      /* ignore */
    } finally {
      setRefreshing(false);
    }
  }, [wallet]);

  useEffect(() => {
    refreshBalances();
  }, [refreshBalances]);

  async function syncCusdcBalance() {
    if (!wallet) return;
    setPending("sync");
    const id = toast.pending("Decrypting cUSDC balance…", {
      message: "Establishing user-decrypt session with the relayer.",
    });
    try {
      const c = new Contract(ChamaUSDC.address, ChamaUSDC.abi, wallet.provider);
      const handle: string = await c.confidentialBalanceOf(wallet.address);
      const instance = await getFhevmInstance(window.ethereum!);
      const session = await getOrCreateDecryptSession(instance, wallet.provider, [
        ChamaUSDC.address,
      ]);
      const result = await userDecryptHandles(instance, session, ChamaUSDC.address, [
        handle,
      ]);
      const value = result[handle];
      const cleartext = typeof value === "bigint" ? value : BigInt(value);
      setCusdcBalance(cleartext);
      toast.update(id, {
        variant: "success",
        title: "cUSDC balance revealed",
        message: `${formatUnits(cleartext, ChamaUSDC.decimals)} ${ChamaUSDC.symbol} held.`,
      });
    } catch (e) {
      toast.update(id, {
        variant: "error",
        title: "Decryption failed",
        message: e instanceof Error ? e.message : "Unknown error.",
      });
    } finally {
      setPending(null);
    }
  }

  async function handleMint() {
    if (!wallet) return;
    setPending("mint");
    const id = toast.pending("Minting test USDC…", {
      message: `Open faucet on Mock USDC. Disabled on real Sepolia USDC.`,
    });
    try {
      const tx = await mintMockUsdc(wallet.provider, FAUCET_AMOUNT);
      await refreshBalances();
      toast.update(id, {
        variant: "success",
        title: "Test USDC received",
        message: `${formatUnits(FAUCET_AMOUNT, USDC.decimals)} USDC dropped into your wallet.`,
        txHash: tx,
      });
    } catch (e) {
      toast.update(id, {
        variant: "error",
        title: "Mint failed",
        message:
          e instanceof Error
            ? e.message.includes("function selector was not recognized")
              ? "This USDC isn't a mock — use Circle's faucet for real Sepolia USDC."
              : e.message
            : "Unknown error.",
      });
    } finally {
      setPending(null);
    }
  }

  async function handleWrap() {
    if (!wallet) return;
    let amountUnits: bigint;
    try {
      amountUnits = parseUnits(wrapAmount || "0", USDC.decimals);
    } catch {
      toast.error("Invalid amount", { message: "Enter a positive USDC amount." });
      return;
    }
    if (amountUnits === 0n) {
      toast.error("Invalid amount", { message: "Wrap amount must be greater than zero." });
      return;
    }
    if (amountUnits > usdcBalance) {
      toast.error("Insufficient USDC", {
        message: `You hold ${formatUnits(usdcBalance, USDC.decimals)} USDC; cannot wrap ${wrapAmount}.`,
      });
      return;
    }

    setPending("wrap");
    const id = toast.pending("Wrapping USDC…", {
      message: "Approve, then wrap to confidential cUSDC.",
    });
    try {
      const allowance = await fetchUsdcAllowance(wallet.provider, wallet.address);
      if (allowance < amountUnits) {
        await approveUsdcForWrap(wallet.provider, amountUnits);
      }
      const tx = await wrapUsdc(wallet.provider, amountUnits);
      await refreshBalances();
      // cUSDC mint happens, but the new balance is encrypted — invalidate the
      // local cleartext snapshot so the user re-decrypts to see it.
      setCusdcBalance(null);
      toast.update(id, {
        variant: "success",
        title: "USDC wrapped",
        message: `${wrapAmount} USDC sealed into encrypted cUSDC. Sync balance to reveal.`,
        txHash: tx,
      });
    } catch (e) {
      toast.update(id, {
        variant: "error",
        title: "Wrap failed",
        message: e instanceof Error ? e.message : "Unknown error.",
      });
    } finally {
      setPending(null);
    }
  }

  async function handleUnwrap() {
    if (!wallet) return;
    let amountUnits: bigint;
    try {
      amountUnits = parseUnits(unwrapAmount || "0", ChamaUSDC.decimals);
    } catch {
      toast.error("Invalid amount", { message: "Enter a positive cUSDC amount." });
      return;
    }
    if (amountUnits === 0n) {
      toast.error("Invalid amount", { message: "Unwrap amount must be greater than zero." });
      return;
    }

    setPending("unwrap");
    const id = toast.pending("Burning cUSDC…", {
      message: "Encrypting amount and queueing unwrap request.",
    });
    try {
      const instance = await getFhevmInstance(window.ethereum!);

      // Step 1 — encrypt the unwrap amount and call unwrap. The wrapper burns
      // the encrypted balance, makes the burn amount publicly decryptable,
      // and returns an unwrapRequestId equal to the encrypted handle.
      const enc = instance.createEncryptedInput(ChamaUSDC.address, wallet.address);
      enc.add64(amountUnits);
      const encrypted = await enc.encrypt();

      const signer = await wallet.provider.getSigner();
      const cusdc = new Contract(ChamaUSDC.address, ChamaUSDC.abi, signer);
      const unwrapTx = await cusdc[
        "unwrap(address,address,bytes32,bytes)"
      ](wallet.address, wallet.address, encrypted.handles[0], encrypted.inputProof);
      const receipt = await unwrapTx.wait();

      // The unwrap request id is emitted in UnwrapRequested. Parse it.
      let unwrapRequestId: string | null = null;
      for (const log of receipt.logs) {
        try {
          const parsed = cusdc.interface.parseLog(log);
          if (parsed?.name === "UnwrapRequested") {
            unwrapRequestId = parsed.args.unwrapRequestId as string;
            break;
          }
        } catch {}
      }
      if (!unwrapRequestId) throw new Error("UnwrapRequested event missing.");

      toast.update(id, {
        variant: "pending",
        title: "Awaiting decryption proof…",
        message: "Relayer is publishing the burn-amount proof. Releasing USDC next.",
      });

      // Step 2 — public-decrypt the burn-amount handle and finalize.
      const decRes = (await instance.publicDecrypt([unwrapRequestId])) as {
        clearValues: Record<string, bigint | string>;
        abiEncodedClearValues: string;
        decryptionProof: string;
      };
      const cleartextRaw = decRes.clearValues[unwrapRequestId];
      const cleartext = typeof cleartextRaw === "bigint" ? cleartextRaw : BigInt(cleartextRaw);

      const finalizeTx = await cusdc.finalizeUnwrap(
        unwrapRequestId,
        cleartext,
        decRes.decryptionProof
      );
      await finalizeTx.wait();

      await refreshBalances();
      setCusdcBalance(null);
      toast.update(id, {
        variant: "success",
        title: "USDC released",
        message: `${formatUnits(cleartext, USDC.decimals)} USDC unwrapped to your wallet.`,
        txHash: finalizeTx.hash,
      });
    } catch (e) {
      toast.update(id, {
        variant: "error",
        title: "Unwrap failed",
        message: e instanceof Error ? e.message : "Unknown error.",
      });
    } finally {
      setPending(null);
    }
  }

  if (!wallet) {
    return (
      <div className="max-w-3xl mx-auto py-24 px-12">
        <header className="mb-16">
          <div className="flex items-center gap-3 mb-3">
             <CycleIcon className="size-5 text-emerald" />
             <span className="metadata text-emerald">Stablecoin Bridge</span>
          </div>
          <h1 className="serif text-5xl text-ivory mb-2">USDC ↔ cUSDC</h1>
          <p className="text-slate text-sm font-medium italic">
            Wrap real USDC into encrypted cUSDC; unwrap back when you're ready.
          </p>
        </header>
        <div className="py-24 border border-line bg-void/50 text-center rounded-sm">
          <p className="text-slate text-sm italic mb-6">Authorize wallet to use the bridge.</p>
          <Button onClick={connect} loading={connecting} className="px-12 h-12 uppercase tracking-widest text-[10px]">
             Authorize
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-16 px-12 space-y-16">
      <header>
        <div className="flex items-center gap-3 mb-3">
           <CycleIcon className="size-5 text-emerald" />
           <span className="metadata text-emerald">Stablecoin Bridge</span>
        </div>
        <h1 className="serif text-5xl text-ivory mb-2">USDC ↔ cUSDC</h1>
        <p className="text-slate text-sm font-medium italic">
          Bridge between public USDC and encrypted cUSDC. Wrapping is instant; unwrapping is two-phase via relayer proof.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-line">
        <div className="bg-void p-10 space-y-10">
          <div className="flex items-center justify-between">
             <div className="flex items-center gap-2">
                <CoinsIcon className="size-4 text-emerald" />
                <span className="metadata">USDC → cUSDC</span>
             </div>
             <button
               type="button"
               onClick={refreshBalances}
               disabled={refreshing}
               className="metadata text-slate hover:text-ivory transition-colors disabled:opacity-50"
             >
                {refreshing ? "Syncing…" : "Refresh"}
             </button>
          </div>

          <div>
             <p className="metadata mb-2">Wallet USDC Balance</p>
             <div className="flex items-baseline gap-2">
                <span className="serif text-4xl text-ivory">{formatUnits(usdcBalance, USDC.decimals)}</span>
                <span className="mono text-sm text-slate">USDC</span>
             </div>
          </div>

          <Button
            variant="secondary"
            onClick={handleMint}
            loading={pending === "mint"}
            className="w-full h-11 uppercase tracking-widest text-[10px]"
          >
             <SparkIcon className="size-3.5" />
             Mint Test USDC ({formatUnits(FAUCET_AMOUNT, USDC.decimals)})
          </Button>

          <div className="space-y-3">
             <p className="metadata">Wrap Amount</p>
             <div className="relative">
                <input
                  type="text"
                  value={wrapAmount}
                  onChange={(e) => setWrapAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="0.00"
                  className="w-full bg-obsidian border border-line p-4 mono text-[13px] text-ivory focus:outline-none focus:border-emerald transition-colors"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 metadata text-[9px] text-slate-dim">USDC</span>
             </div>
             <Button
               onClick={handleWrap}
               loading={pending === "wrap"}
               className="w-full h-12 uppercase tracking-widest text-[10px]"
             >
                <ShieldIcon className="size-3.5" />
                Wrap to cUSDC
                <ArrowRightIcon className="size-3.5" />
             </Button>
          </div>

          <p className="text-[10px] text-slate-dim italic leading-relaxed pt-4 border-t border-line">
             Approve once per amount, then wrap. Your USDC is held by the wrapper; an equal amount of encrypted cUSDC is minted to your wallet.
          </p>
        </div>

        <div className="bg-void p-10 space-y-10">
          <div className="flex items-center gap-2">
             <ShieldIcon className="size-4 text-emerald" />
             <span className="metadata">cUSDC → USDC</span>
          </div>

          <div>
             <p className="metadata mb-2">Wallet cUSDC Balance</p>
             {cusdcBalance !== null ? (
                <div className="flex items-baseline gap-2">
                   <span className="serif text-4xl text-emerald">{formatUnits(cusdcBalance, ChamaUSDC.decimals)}</span>
                   <span className="mono text-sm text-slate">cUSDC</span>
                </div>
             ) : (
                <div className="flex items-baseline gap-2">
                   <span className="serif text-4xl text-slate-dim mono">●●●●●</span>
                   <span className="mono text-sm text-slate-dim">ENCRYPTED</span>
                </div>
             )}
          </div>

          <Button
            variant="secondary"
            onClick={syncCusdcBalance}
            loading={pending === "sync"}
            className="w-full h-11 uppercase tracking-widest text-[10px]"
          >
             <ShieldIcon className="size-3.5" />
             Decrypt Balance
          </Button>

          <div className="space-y-3">
             <p className="metadata">Unwrap Amount</p>
             <div className="relative">
                <input
                  type="text"
                  value={unwrapAmount}
                  onChange={(e) => setUnwrapAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="0.00"
                  className="w-full bg-obsidian border border-line p-4 mono text-[13px] text-ivory focus:outline-none focus:border-emerald transition-colors"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 metadata text-[9px] text-slate-dim">cUSDC</span>
             </div>
             <Button
               onClick={handleUnwrap}
               loading={pending === "unwrap"}
               className="w-full h-12 uppercase tracking-widest text-[10px]"
             >
                <CycleIcon className="size-3.5" />
                Unwrap to USDC
                <ArrowRightIcon className="size-3.5" />
             </Button>
          </div>

          <p className="text-[10px] text-slate-dim italic leading-relaxed pt-4 border-t border-line">
             Two-phase: encrypted burn first, then a public decryption proof from the relayer releases your USDC. Both txs are submitted in sequence.
          </p>
        </div>
      </div>
    </div>
  );
}
