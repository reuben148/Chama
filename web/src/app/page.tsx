import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="max-w-6xl mx-auto px-6">
      {/* Hero */}
      <section className="pt-20 pb-24 text-center">
        <p className="tracked text-xs text-emerald mb-6">
          ◆ A 4,000-year-old savings tradition · now confidential on-chain
        </p>
        <h1 className="serif text-5xl sm:text-6xl md:text-7xl tracking-tight leading-[1.05] max-w-4xl mx-auto">
          Save together.
          <br />
          <span className="italic text-emerald">Privately.</span>
        </h1>
        <p className="mt-8 text-lg text-ink-muted max-w-2xl mx-auto leading-relaxed">
          Chama is a rotating savings circle where each contribution stays
          encrypted under FHE — but the pot, the rotation, and the rules are
          publicly verifiable. Forced savings discipline without exposing
          anyone&rsquo;s income.
        </p>
        <div className="mt-10 flex items-center justify-center gap-4">
          <Link
            href="/create"
            className="px-8 py-3 bg-emerald text-white rounded-md font-medium hover:bg-emerald-deep transition-colors"
          >
            Start a chama
          </Link>
          <Link
            href="/explore"
            className="px-8 py-3 text-ink hover:bg-raised rounded-md font-medium border border-line-strong transition-colors"
          >
            Browse circles
          </Link>
        </div>
      </section>

      {/* Trust band */}
      <section className="border-y border-line py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
        <Stat number="$50B+" label="Annual flows through ROSCAs" />
        <Stat number="70%" label="Adult participation in some economies" />
        <Stat number="0" label="Information leaked about who paid what" />
        <Stat number="FHE" label="Encrypted aggregation, public rotation" />
      </section>

      {/* How it works */}
      <section className="py-24 grid md:grid-cols-3 gap-12">
        <div>
          <p className="serif text-5xl text-brass">01</p>
          <h3 className="serif text-2xl mt-2 mb-3">Create or join a circle</h3>
          <p className="text-ink-muted leading-relaxed">
            Five friends agree to contribute 50 CHAMA every cycle for five
            cycles. Anyone can be the organizer; everyone gets a slot.
          </p>
        </div>
        <div>
          <p className="serif text-5xl text-brass">02</p>
          <h3 className="serif text-2xl mt-2 mb-3">Contribute confidentially</h3>
          <p className="text-ink-muted leading-relaxed">
            Each cycle you push your contribution. The amount is encrypted on
            its way to the pot; even other members can&rsquo;t see your balance.
            Only the pot total — and only to that cycle&rsquo;s recipient — is
            decryptable.
          </p>
        </div>
        <div>
          <p className="serif text-5xl text-brass">03</p>
          <h3 className="serif text-2xl mt-2 mb-3">Receive your turn</h3>
          <p className="text-ink-muted leading-relaxed">
            One member receives the full pot each cycle. After every member has
            received once, the chama completes. No interest. No bank. No leaks.
          </p>
        </div>
      </section>

      {/* Privacy explainer */}
      <section className="py-20 border-t border-line">
        <div className="grid md:grid-cols-2 gap-16 items-center">
          <div>
            <p className="tracked text-xs text-emerald mb-4">
              Why FHE matters
            </p>
            <h2 className="serif text-3xl md:text-4xl mb-6 leading-tight">
              Public smart contracts can&rsquo;t do what we do.
            </h2>
            <p className="text-ink-muted leading-relaxed mb-4">
              On a regular blockchain, every contribution is visible to
              everyone — defeating the privacy that makes ROSCAs work in real
              life. Zero-knowledge proofs prove a single thing, not aggregates.
              Off-chain trust defeats the point.
            </p>
            <p className="text-ink-muted leading-relaxed">
              <span className="text-ink font-medium">
                Fully Homomorphic Encryption
              </span>{" "}
              is the only primitive that lets the contract aggregate encrypted
              contributions, transfer the encrypted pot, and stay verifiable —
              all without anyone seeing anyone&rsquo;s individual amount.
            </p>
          </div>
          <div className="bg-card border border-line rounded-lg p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="size-2 rounded-full bg-emerald" />
              <p className="tracked text-xs text-ink-muted">
                What&rsquo;s public · What&rsquo;s encrypted
              </p>
            </div>
            <Row label="Group name + rules" status="public" />
            <Row label="Membership + rotation order" status="public" />
            <Row label="Whether you contributed (boolean)" status="public" />
            <Row label="Your individual amount" status="encrypted" />
            <Row label="The running pot total" status="encrypted" />
            <Row label="The payout to the recipient" status="encrypted" />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 text-center">
        <h2 className="serif text-4xl mb-4">Ready to start?</h2>
        <p className="text-ink-muted mb-8 max-w-md mx-auto">
          You&rsquo;ll need a Sepolia wallet and a few minutes to create your
          first circle.
        </p>
        <Link
          href="/create"
          className="inline-block px-8 py-3 bg-emerald text-white rounded-md font-medium hover:bg-emerald-deep transition-colors"
        >
          Create a chama
        </Link>
      </section>
    </div>
  );
}

function Stat({ number, label }: { number: string; label: string }) {
  return (
    <div>
      <p className="serif text-3xl md:text-4xl">{number}</p>
      <p className="text-xs text-ink-muted mt-2 leading-snug">{label}</p>
    </div>
  );
}

function Row({
  label,
  status,
}: {
  label: string;
  status: "public" | "encrypted";
}) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-line last:border-0">
      <span className="text-sm text-ink">{label}</span>
      <span
        className={
          status === "public"
            ? "tracked text-[10px] text-ink-dim"
            : "tracked text-[10px] px-2 py-1 rounded-pill bg-emerald-tint text-emerald-deep"
        }
      >
        {status === "public" ? "Public" : "Encrypted"}
      </span>
    </div>
  );
}
