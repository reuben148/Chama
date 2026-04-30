import Link from "next/link";
import { Button } from "@/components/Button";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col justify-center max-w-5xl mx-auto px-12">
      <div className="space-y-12 animate-reveal">
        <div className="flex items-center gap-4">
           <div className="h-px w-12 bg-emerald" />
           <p className="metadata text-emerald">V1.0 Operational</p>
        </div>
        
        <h1 className="serif text-[120px] text-ivory leading-[0.85] tracking-tighter">
          Social Capital, <br />
          <span className="italic text-slate">Encrypted.</span>
        </h1>
        
        <p className="text-slate text-2xl leading-relaxed max-w-2xl italic font-medium">
          A decentralized protocol for private rotating savings circles. 
          Powered by Fully Homomorphic Encryption.
        </p>
        
        <div className="flex gap-8 pt-8">
           <Link href="/create">
              <Button size="lg" className="h-16 px-12 text-[11px] font-bold tracking-widest uppercase">
                 Initialize Protocol
              </Button>
           </Link>
           <Link href="/explore">
              <Button variant="secondary" size="lg" className="h-16 px-12 text-[11px] font-bold tracking-widest uppercase">
                 Registry
              </Button>
           </Link>
        </div>
      </div>

      <div className="mt-48 grid grid-cols-3 gap-16 border-t border-line pt-16">
         <ValueProp title="Confidential" desc="Contributions are aggregated under encryption. Individual income levels remain private." />
         <ValueProp title="Autonomous" desc="Rules are enforced by smart contracts. No human intermediaries or treasurers required." />
         <ValueProp title="Transparent" desc="Public rotation order ensures accountability while capital flow remains secret." />
      </div>
    </div>
  );
}

function ValueProp({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="space-y-4">
       <h3 className="serif text-3xl text-ivory">{title}</h3>
       <p className="text-slate text-sm leading-relaxed italic">{desc}</p>
    </div>
  );
}
