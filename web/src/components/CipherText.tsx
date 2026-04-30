"use client";

import { useEffect, useState } from "react";

const ORIGINAL = "Encrypted.";
const HEX = "0123456789abcdef";
const HOLD_MS = 2000;
const ERASE_MS = 45;
const TYPE_MS = 70;

function generateCipher(): string {
  let body = "";
  for (let i = 0; i < 4; i++) body += HEX[Math.floor(Math.random() * HEX.length)];
  return `0x${body}.`;
}

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

export function CipherText() {
  const [text, setText] = useState(ORIGINAL);
  const [mode, setMode] = useState<"original" | "cipher">("original");
  const [cursorOn, setCursorOn] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loop() {
      while (!cancelled) {
        await sleep(HOLD_MS);
        if (cancelled) return;

        for (let i = ORIGINAL.length - 1; i >= 0; i--) {
          if (cancelled) return;
          setText(ORIGINAL.slice(0, i));
          await sleep(ERASE_MS);
        }

        const cipher = generateCipher();
        setMode("cipher");
        for (let i = 1; i <= cipher.length; i++) {
          if (cancelled) return;
          setText(cipher.slice(0, i));
          await sleep(TYPE_MS);
        }

        await sleep(HOLD_MS);
        if (cancelled) return;

        for (let i = cipher.length - 1; i >= 0; i--) {
          if (cancelled) return;
          setText(cipher.slice(0, i));
          await sleep(ERASE_MS);
        }

        setMode("original");
        for (let i = 1; i <= ORIGINAL.length; i++) {
          if (cancelled) return;
          setText(ORIGINAL.slice(0, i));
          await sleep(TYPE_MS);
        }
      }
    }

    loop();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setCursorOn((c) => !c), 530);
    return () => clearInterval(id);
  }, []);

  return (
    <span
      className={
        "inline-block whitespace-nowrap align-baseline " +
        (mode === "cipher"
          ? "mono text-emerald not-italic tracking-tight text-[0.78em]"
          : "italic text-slate")
      }
    >
      {text}
      <span
        aria-hidden
        className="inline-block ml-1 text-[0.45em] -translate-y-[0.35em]"
        style={{ opacity: cursorOn ? 1 : 0 }}
      >
        ▌
      </span>
    </span>
  );
}
