"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import {
  CheckIcon,
  ExternalLinkIcon,
  PowerIcon,
  ShieldIcon,
} from "./Icons";

type ToastVariant = "success" | "error" | "info" | "pending";

type Toast = {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
  txHash?: string;
  durationMs: number;
};

type ToastInput = {
  message?: string;
  txHash?: string;
  durationMs?: number;
};

type ToastApi = {
  push: (t: { variant: ToastVariant; title: string } & ToastInput) => string;
  update: (id: string, patch: Partial<Omit<Toast, "id">>) => void;
  dismiss: (id: string) => void;
};

const Ctx = createContext<ToastApi | null>(null);
const DEFAULT_DURATION = 6000;
const PENDING_DURATION = 1_000_000_000; // effectively infinite

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push: ToastApi["push"] = useCallback((t) => {
    const id = Math.random().toString(36).slice(2, 10);
    const durationMs =
      t.variant === "pending"
        ? PENDING_DURATION
        : t.durationMs ?? DEFAULT_DURATION;
    setToasts((p) => [...p, { id, durationMs, ...t }]);
    return id;
  }, []);

  const update: ToastApi["update"] = useCallback((id, patch) => {
    setToasts((p) =>
      p.map((t) => {
        if (t.id !== id) return t;
        const next: Toast = { ...t, ...patch };
        if (patch.variant && patch.variant !== "pending" && !patch.durationMs) {
          next.durationMs = DEFAULT_DURATION;
        }
        return next;
      })
    );
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((p) => p.filter((t) => t.id !== id));
  }, []);

  return (
    <Ctx.Provider value={{ push, update, dismiss }}>
      {children}
      <ToastViewport toasts={toasts} dismiss={dismiss} />
    </Ctx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return {
    success: (title: string, opts?: ToastInput) =>
      ctx.push({ variant: "success", title, ...opts }),
    error: (title: string, opts?: ToastInput) =>
      ctx.push({ variant: "error", title, ...opts }),
    info: (title: string, opts?: ToastInput) =>
      ctx.push({ variant: "info", title, ...opts }),
    pending: (title: string, opts?: ToastInput) =>
      ctx.push({ variant: "pending", title, ...opts }),
    update: ctx.update,
    dismiss: ctx.dismiss,
  };
}

type Palette = {
  border: string;
  tint: string;
  fg: string;
  bar: string;
  scan: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
};

function paletteFor(v: ToastVariant): Palette {
  switch (v) {
    case "success":
      return {
        border: "border-emerald/30",
        tint: "bg-emerald/5",
        fg: "text-emerald",
        bar: "bg-emerald",
        scan: "bg-gradient-to-r from-transparent via-emerald to-transparent",
        Icon: CheckIcon,
        label: "Protocol ACK",
      };
    case "error":
      return {
        border: "border-ruby/40",
        tint: "bg-ruby/5",
        fg: "text-ruby",
        bar: "bg-ruby",
        scan: "bg-gradient-to-r from-transparent via-ruby to-transparent",
        Icon: PowerIcon,
        label: "Rejected",
      };
    case "info":
      return {
        border: "border-line-strong",
        tint: "bg-surface",
        fg: "text-slate",
        bar: "bg-slate",
        scan: "bg-gradient-to-r from-transparent via-slate to-transparent",
        Icon: ShieldIcon,
        label: "Notice",
      };
    case "pending":
      return {
        border: "border-emerald/20",
        tint: "bg-emerald/5",
        fg: "text-emerald",
        bar: "bg-emerald",
        scan: "bg-gradient-to-r from-transparent via-emerald to-transparent",
        Icon: ShieldIcon,
        label: "Sealing",
      };
  }
}

function ToastViewport({
  toasts,
  dismiss,
}: {
  toasts: Toast[];
  dismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-3 pointer-events-none w-[380px] max-w-[calc(100vw-3rem)]">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: () => void;
}) {
  const [progress, setProgress] = useState(100);
  const [exiting, setExiting] = useState(false);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    startedAt.current = Date.now();
    setProgress(100);
  }, [toast.variant, toast.durationMs]);

  useEffect(() => {
    if (toast.variant === "pending") return;
    const id = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      const pct = Math.max(0, 100 - (elapsed / toast.durationMs) * 100);
      if (pct <= 0) {
        clearInterval(id);
        setExiting(true);
        setTimeout(onDismiss, 220);
      } else {
        setProgress(pct);
      }
    }, 50);
    return () => clearInterval(id);
  }, [toast.variant, toast.durationMs, onDismiss]);

  function handleDismiss() {
    setExiting(true);
    setTimeout(onDismiss, 220);
  }

  const palette = paletteFor(toast.variant);
  const isPending = toast.variant === "pending";

  return (
    <div
      role="status"
      aria-live={toast.variant === "error" ? "assertive" : "polite"}
      className={`pointer-events-auto relative w-full bg-void/95 backdrop-blur-md border ${palette.border} rounded-sm overflow-hidden`}
      style={{
        animation: exiting
          ? "toast-exit 220ms cubic-bezier(0.4,0,1,1) forwards"
          : "toast-enter 280ms cubic-bezier(0,0,0.2,1)",
        boxShadow: "0 4px 24px -4px rgba(0,0,0,0.6), 0 0 0 1px rgba(0,0,0,0.4)",
      }}
    >
      <span
        className={`absolute inset-x-0 top-0 h-px ${palette.scan} pointer-events-none`}
        style={{ animation: "scan-sweep 700ms ease-out" }}
      />

      <div className="px-4 pt-3 pb-4 flex items-start gap-3">
        <div
          className={`size-7 shrink-0 rounded-sm border ${palette.border} ${palette.tint} flex items-center justify-center`}
        >
          {isPending ? (
            <span className="inline-block size-3 rounded-full border-2 border-emerald border-t-transparent animate-spin" />
          ) : (
            <palette.Icon className={`size-3.5 ${palette.fg}`} />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-3">
            <p className={`metadata text-[9px] ${palette.fg}`}>
              {palette.label}
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss"
              className="text-slate-dim hover:text-slate transition-colors text-base leading-none -mt-0.5"
            >
              ×
            </button>
          </div>
          <p className="text-ivory text-[13px] font-medium leading-snug">
            {toast.title}
          </p>
          {toast.message && (
            <p className="text-slate text-[11px] italic leading-relaxed break-words">
              {toast.message}
            </p>
          )}
          {toast.txHash && (
            <a
              href={`https://sepolia.etherscan.io/tx/${toast.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-2 text-[10px] text-slate hover:text-emerald transition-colors mono group"
            >
              <span className="metadata text-[8px]">TX</span>
              <span className="tracking-tight">
                {toast.txHash.slice(0, 10)}…{toast.txHash.slice(-6)}
              </span>
              <ExternalLinkIcon className="size-3 opacity-60 group-hover:opacity-100 transition-opacity" />
            </a>
          )}
        </div>
      </div>

      <div className="absolute bottom-0 inset-x-0 h-px bg-line-strong/40">
        {isPending ? (
          <div
            className={`h-full ${palette.bar} opacity-60`}
            style={{
              width: "30%",
              animation: "scan-sweep 1400ms linear infinite",
            }}
          />
        ) : (
          <div
            className={`h-full ${palette.bar}`}
            style={{ width: `${progress}%`, transition: "width 50ms linear" }}
          />
        )}
      </div>
    </div>
  );
}
