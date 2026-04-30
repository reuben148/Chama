"use client";

import { useEffect, useState } from "react";

export function ProtocolCycle() {
  const [rotation, setRotation] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setRotation((r) => (r + 0.3) % 360);
    }, 16);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const idx = Math.floor(((rotation + 22.5) % 360) / 45);
    setActiveIdx(idx);
  }, [rotation]);

  return (
    <div className="relative w-full max-w-[600px] aspect-square flex items-center justify-center scale-90 lg:scale-110">
      <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 600 600">
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        {/* Outer Ring */}
        <circle cx="300" cy="300" r="280" fill="none" stroke="#10B981" strokeOpacity="0.05" strokeWidth="1" />

        {/* Participants Group */}
        <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: '300px 300px' }}>
          {[...Array(8)].map((_, i) => {
            const angle = i * 45;
            const x = 300 + 280 * Math.cos((angle * Math.PI) / 180);
            const y = 300 + 280 * Math.sin((angle * Math.PI) / 180);
            const isActive = activeIdx === i;

            return (
              <g key={i} style={{ transform: `rotate(${-rotation}deg)`, transformOrigin: `${x}px ${y}px` }} className="transition-opacity duration-500" opacity={isActive ? 1 : 0.2}>
                {/* Human Silhouette */}
                <path 
                  d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
                  transform={`translate(${x - 12}, ${y - 12})`}
                  fill={isActive ? '#10B981' : '#71717A'}
                  filter={isActive ? 'url(#glow)' : 'none'}
                />
                
                {/* Encrypted Shield above active member */}
                {isActive && (
                  <path 
                    d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"
                    transform={`translate(${x - 8}, ${y - 32}) scale(0.7)`}
                    fill="#10B981"
                    className="animate-bounce"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* FHE Particles */}
        <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: '300px 300px' }}>
          {[...Array(8)].map((_, i) => (
            <circle key={i} r="1.5" fill="#10B981" opacity="0.4">
              <animateMotion 
                path={`M 300 20 L 300 230`} 
                dur={`${1.5 + Math.random()}s`} 
                repeatCount="indefinite"
                rotate="auto"
                transform={`rotate(${i * 45})`}
              />
            </circle>
          ))}
        </g>
      </svg>

      {/* Central Vault (Keep as Div for complex styling) */}
      <div className="relative size-44 flex items-center justify-center">
        <div className="absolute inset-0 border border-emerald/20 rounded-full animate-ping opacity-10" />
        <div className="relative size-32 bg-void border border-emerald/40 flex items-center justify-center rounded-sm rotate-45">
           <div className="size-16 border border-emerald/20 flex items-center justify-center -rotate-45">
              <svg className="size-10 text-emerald animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
           </div>
        </div>
      </div>

      {/* Real-time Status Overlay */}
      <div className="absolute bottom-[-100px] left-1/2 -translate-x-1/2 w-[320px] bg-void border border-line p-4 rounded-sm flex items-center gap-4">
         <div className="size-2 rounded-full bg-emerald animate-pulse" />
         <div className="flex-1">
            <p className="metadata text-[9px] text-emerald">SYNC: CYCLE_VERIFIED</p>
            <p className="mono text-[10px] text-slate-dim">PROTOCOL ADDR: 0x{rotation.toFixed(0)}...7984</p>
         </div>
         <div className="text-right">
            <p className="metadata text-[9px]">MEMBER</p>
            <p className="mono text-[11px] text-ivory">0{activeIdx + 1}</p>
         </div>
      </div>
    </div>
  );
}
