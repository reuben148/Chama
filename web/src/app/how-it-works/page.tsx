import Link from "next/link";

export default function HowItWorksPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <p className="tracked text-xs text-emerald mb-3">◆ Reference</p>
      <h1 className="serif text-5xl mb-4 leading-tight">How Chama works</h1>
      <p className="text-ink-muted text-lg leading-relaxed mb-12">
        A rotating savings circle, made confidential.
      </p>

      <Section title="The savings circle">
        <p>
          A <strong>rotating savings and credit association</strong> — chama in
          Swahili, susu in Ghana, tanda in Mexico, hui in China — is a savings
          pact between a small group. Every cycle, every member contributes the
          same amount. One member receives the full pot. Rotation continues
          until everyone has received once.
        </p>
        <p>
          It&rsquo;s a 4,000-year-old way to access lump-sum savings without
          banks or interest. About <strong>$50 billion</strong> flows through
          informal ROSCAs each year. The reason it works: the group, not a
          bank, holds the trust.
        </p>
      </Section>

      <Section title="Why on-chain?">
        <p>
          Real-world chamas are vulnerable to the &ldquo;treasurer runs off
          with the pot&rdquo; risk. They also rely on manual coordination over
          WhatsApp and paper. A smart contract automates the rules — but a
          regular smart contract puts every contribution in plain view. That
          breaks the social layer of a chama, where income visibility creates
          shame and friction.
        </p>
      </Section>

      <Section title="Why FHE?">
        <p>
          Three things have to be simultaneously true for an on-chain chama to
          work:
        </p>
        <ol className="list-decimal pl-5 space-y-2 marker:text-brass">
          <li>
            The contract must verify that each member contributed the right
            amount.
          </li>
          <li>
            Other members must <em>not</em> see individual contribution amounts.
          </li>
          <li>The pot total must be calculable so the recipient can claim it.</li>
        </ol>
        <p>
          Zero-knowledge proofs handle (1) but can&rsquo;t aggregate across
          members under encryption. Off-chain trust defeats the point. Public
          ledger violates (2). <strong>Only Fully Homomorphic Encryption</strong>{" "}
          gives you all three.
        </p>
      </Section>

      <Section title="What stays encrypted">
        <ul className="space-y-2">
          <li>
            <strong>Each member&rsquo;s individual contribution amount.</strong>{" "}
            Stored on-chain as an <code className="mono text-xs">euint64</code>.
          </li>
          <li>
            <strong>The running pot total.</strong> Aggregated under encryption
            via <code className="mono text-xs">FHE.add</code>. Only that
            cycle&rsquo;s recipient can decrypt it.
          </li>
          <li>
            <strong>The pot transfer.</strong> Settled via{" "}
            <code className="mono text-xs">confidentialTransfer</code> (ERC-7984).
          </li>
        </ul>
      </Section>

      <Section title="What stays public">
        <ul className="space-y-2">
          <li>Group name, member list, rotation order.</li>
          <li>
            Whether each member contributed in a given cycle (a boolean — but
            not <em>how much</em>).
          </li>
          <li>State transitions: recruiting → active → complete.</li>
        </ul>
        <p className="text-sm">
          This is by design. The privacy that matters in a real-world chama is
          income confidentiality, not membership. Rotation is supposed to be
          public — that&rsquo;s the whole accountability layer.
        </p>
      </Section>

      <Section title="What V1 doesn't do (yet)">
        <ul className="space-y-2">
          <li>
            Variable contribution amounts. V1 is fixed; V2 will add
            income-weighted chamas.
          </li>
          <li>
            Random rotation order. V1 is sequential (join order = receive
            order); V2 will use encrypted randomness.
          </li>
          <li>
            Default handling. If a member misses a contribution, V1 just shows
            them as late and the cycle stalls. V2 adds collateralization or
            slashing.
          </li>
        </ul>
      </Section>

      <div className="mt-16 bg-emerald-tint border border-emerald/20 rounded-lg p-8 text-center">
        <p className="serif text-2xl text-emerald-deep mb-3">
          Ready to start?
        </p>
        <Link
          href="/create"
          className="inline-block px-6 py-3 bg-emerald text-white rounded-md font-medium hover:bg-emerald-deep"
        >
          Create your first chama
        </Link>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-12">
      <h2 className="serif text-2xl mb-4">{title}</h2>
      <div className="prose-sm text-ink-muted leading-relaxed space-y-4 [&_strong]:text-ink [&_strong]:font-semibold [&_em]:italic [&_em]:text-ink">
        {children}
      </div>
    </section>
  );
}
