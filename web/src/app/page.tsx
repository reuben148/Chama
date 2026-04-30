import Link from "next/link";
import { Button } from "@/components/Button";
import { ProtocolCycle } from "@/components/ProtocolCycle";
import { CipherText } from "@/components/CipherText";
import {
  ArrowRightIcon,
  CompassIcon,
  CycleIcon,
  ShieldIcon,
  SparkIcon,
} from "@/components/Icons";
import type { ComponentType, SVGProps } from "react";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center max-w-7xl mx-auto px-12">
      <div className="grid lg:grid-cols-12 gap-24 items-center w-full animate-reveal">
        <div className="lg:col-span-7 space-y-12">
          <div className="flex items-center gap-4">
             <div className="h-px w-12 bg-emerald" />
             <p className="metadata text-emerald">V1.0 Operational</p>
          </div>
          
          <h1 className="serif text-[120px] text-ivory leading-[0.85] tracking-tighter">
            Social Capital, <br />
            <CipherText />
          </h1>
          
          <p className="text-slate text-2xl leading-relaxed max-w-2xl italic font-medium">
            A decentralized protocol for private rotating savings circles. 
            Powered by Fully Homomorphic Encryption.
          </p>
          
          <div className="flex gap-8 pt-8">
             <Link href="/create">
                <Button size="lg" className="h-16 px-12 text-[11px] font-bold tracking-widest uppercase">
                   <SparkIcon className="size-4" />
                   Initialize Protocol
                </Button>
             </Link>
             <Link href="/explore">
                <Button variant="secondary" size="lg" className="h-16 px-12 text-[11px] font-bold tracking-widest uppercase">
                   <CompassIcon className="size-4" />
                   Registry
                </Button>
             </Link>
          </div>
        </div>

        <div className="lg:col-span-5 flex justify-center py-20 lg:py-0">
           <ProtocolCycle />
        </div>
      </div>

      <div className="mt-48 grid grid-cols-3 gap-16 border-t border-line pt-16">
         <ValueProp Icon={ShieldIcon} title="Confidential" desc="Contributions are aggregated under encryption. Individual income levels remain private." />
         <ValueProp Icon={CycleIcon} title="Autonomous" desc="Rules are enforced by smart contracts. No human intermediaries or treasurers required." />
         <ValueProp Icon={ArrowRightIcon} title="Transparent" desc="Public rotation order ensures accountability while capital flow remains secret." />
      </div>
    </div>
  );
}

function ValueProp({
  title,
  desc,
  Icon,
}: {
  title: string;
  desc: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}) {
  return (
    <div className="space-y-4">
       <Icon className="size-6 text-emerald" />
       <h3 className="serif text-3xl text-ivory">{title}</h3>
       <p className="text-slate text-sm leading-relaxed italic">{desc}</p>
    </div>
  );
}
