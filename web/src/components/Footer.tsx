export function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ink-dim">
        <div className="flex items-center gap-2">
          <span className="serif italic text-ink-muted">Chama</span>
          <span>·</span>
          <span>Confidential ROSCAs on the Zama protocol</span>
        </div>
        <div className="flex items-center gap-4">
          <a
            href="https://docs.zama.ai/protocol"
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink"
          >
            Zama docs
          </a>
          <span className="tracked">Sepolia testnet</span>
        </div>
      </div>
    </footer>
  );
}
