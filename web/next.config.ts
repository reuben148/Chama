import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Zama Relayer SDK ships large WASM blobs (tfhe ~4.7MB, kms ~650KB).
  // We dynamic-import it on the client; keep it out of the build's bundle
  // graph entirely — Turbopack hangs on these blobs in prod, so the build
  // script forces webpack (`next build --webpack`).
  serverExternalPackages: ["@zama-fhe/relayer-sdk"],
};

export default nextConfig;
