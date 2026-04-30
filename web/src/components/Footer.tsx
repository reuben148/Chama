import { ChamaMark, ExternalLinkIcon, NetworkIcon } from "./Icons";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-charcoal/50">
      <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-dim">
        <div className="flex items-center gap-3">
          <ChamaMark className="size-4 text-slate" />
          <span className="serif italic text-slate text-sm">Chama</span>
          <span className="opacity-30">·</span>
          <span className="tracking-wide">Confidential ROSCAs powered by Zama FHE</span>
        </div>
        <div className="flex items-center gap-6">
          <a
            href="https://docs.zama.ai/protocol"
            target="_blank"
            rel="noreferrer"
            className="hover:text-emerald transition-colors flex items-center gap-2"
          >
            Zama Protocol
            <ExternalLinkIcon className="size-3" />
          </a>
          <span className="tracked text-[10px] text-emerald/50 flex items-center gap-2">
            <NetworkIcon className="size-3" />
            Sepolia Devnet
          </span>
        </div>
      </div>
    </footer>
  );
}
