import Link from "next/link";
import { Button } from "@/components/Button";

export default function HowItWorksPage() {
  return (
    <div className="max-w-4xl mx-auto py-24 px-12 space-y-32">
      <header className="space-y-8">
         <p className="metadata text-emerald">Technical Protocol</p>
         <h1 className="serif text-7xl text-ivory leading-tight">The ROSCA <br /> Architecture</h1>
         <p className="text-slate text-xl leading-relaxed italic max-w-2xl">
            A digitized savings pact using Fully Homomorphic Encryption to preserve participant privacy 
            while ensuring collective accountability.
         </p>
      </header>

      <div className="space-y-24">
         <DocumentationStep 
            num="01"
            title="Circle Formation"
            desc="Groups are initialized with fixed contribution amounts and rotation periods. Participants join by committing liquidity to the vault. Once the membership limit is met, the vault is sealed."
         />
         
         <DocumentationStep 
            num="02"
            title="Encrypted Aggregation"
            desc="FHE (Fully Homomorphic Encryption) allows the protocol to sum contributions without decrypting individual inflow values. This ensures that while the total pot is verified, individual income levels remain strictly private."
         />

         <DocumentationStep 
            num="03"
            title="Randomized Rotation"
            desc="Rotation order is determined via a secure entropy draw. Each cycle, a new recipient is assigned. Only the current recipient holds the key to decrypt and claim the aggregated pot for that cycle."
         />

         <DocumentationStep 
            num="04"
            title="Settlement"
            desc="The recipient executes a claim, triggering a confidential transfer. The cycle advances, and the next inflow phase begins until the rotation is complete."
         />
      </div>

      <footer className="pt-24 border-t border-line flex items-center justify-between">
         <p className="serif text-3xl text-ivory">Ready to begin?</p>
         <Link href="/create">
            <Button size="lg" className="h-14 px-12 text-[10px] font-bold uppercase tracking-widest">Initialize Vault</Button>
         </Link>
      </footer>
    </div>
  );
}

function DocumentationStep({ num, title, desc }: { num: string, title: string, desc: string }) {
  return (
    <section className="grid md:grid-cols-12 gap-12 group">
       <span className="md:col-span-1 serif text-4xl text-slate-dim group-hover:text-emerald transition-colors duration-500">{num}</span>
       <div className="md:col-span-11 space-y-6">
          <h2 className="serif text-4xl text-ivory">{title}</h2>
          <p className="text-slate text-lg leading-relaxed italic">{desc}</p>
       </div>
    </section>
  );
}
