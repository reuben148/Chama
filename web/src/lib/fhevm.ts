"use client";

import type { Eip1193Provider } from "ethers";
import type { FhevmInstance } from "@zama-fhe/relayer-sdk/web";

let instancePromise: Promise<FhevmInstance> | null = null;

/// Singleton Zama Relayer SDK instance. The SDK ships large WASM blobs that
/// we never want to bundle, so it's dynamic-imported on first use.
export async function getFhevmInstance(
  provider: Eip1193Provider | string
): Promise<FhevmInstance> {
  if (instancePromise) return instancePromise;

  instancePromise = (async () => {
    const { initSDK, createInstance, SepoliaConfig } = await import(
      "@zama-fhe/relayer-sdk/web"
    );
    await initSDK();
    return createInstance({ ...SepoliaConfig, network: provider });
  })();

  return instancePromise;
}

export function resetFhevmInstance() {
  instancePromise = null;
}
