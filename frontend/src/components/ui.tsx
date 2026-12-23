import { Check, Heart, LoaderCircle, X } from "lucide-react";
import { type ButtonHTMLAttributes, createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type Verdict } from "../api";
import { VERDICT } from "../lib";

export function Button({ kind = "quiet", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "quiet" | "danger" }) {
  return <button type="button" {...p} className={`${btn(kind)} ${className}`} />;
}
export const btn = (kind: "primary" | "quiet" | "danger" = "quiet") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-medium transition active:scale-[.98] ${
    kind === "primary" ? "bg-violet text-[#0d0a1c] hover:bg-violet-ink" : kind === "danger" ? "bg-bad/12 text-bad hover:bg-bad/20" : "bg-raised text-ink hover:bg-line"}`;

export function Chip({ on, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button type="button" aria-pressed={on} {...p}
      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition ${on ? "border-violet bg-violet/18 text-ink" : "border-line text-soft hover:border-mute hover:text-ink"}`}>
      {children}
    </button>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="-m-2 shrink-0 p-2">
      <span className={`block h-6 w-10 rounded-full p-0.5 transition ${on ? "bg-violet" : "bg-line"}`}><span className={`block size-5 rounded-full bg-white transition ${on ? "translate-x-4" : ""}`} /></span>
    </button>
  );
}

export function VerdictBadge({ v, long }: { v: Verdict; long?: boolean }) {
  const { icon: I, cls, label, short } = VERDICT[v];
  return <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${cls}`} title={label}><I size={16} aria-hidden className="shrink-0" />{long ? label : short}</span>;
}
export const Demo = () => <span className="rounded bg-warn px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-black">DEMO</span>;
export const Spinner = () => <LoaderCircle className="animate-spin text-mute" size={20} aria-label="Загрузка" />;

export function Title({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div><h1 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-[34px]">{children}</h1>{sub && <p className="mt-1.5 max-w-[62ch] text-[15px] text-mute">{sub}</p>}</div>
      {right}
    </header>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center"><p className="text-lg font-medium">{title}</p><div className="mx-auto mt-2 max-w-[46ch] text-[15px] text-mute">{children}</div></div>;
}
export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return <div role="alert" className="rounded-2xl border border-bad/40 px-6 py-10 text-center"><p>{error instanceof Error ? error.message : "Не удалось загрузить"}</p><Button className="mt-4" onClick={retry}>Повторить</Button></div>;
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => { document.documentElement.style.overflow = ""; };
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between py-3 pr-3 pl-5"><h2 className="text-lg font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Закрыть" className="grid size-11 place-items-center rounded-xl text-soft hover:bg-raised"><X size={20} /></button></div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6">{children}</div>
          {footer && <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: ReactNode }) {
  const [list, set] = useState<{ id: number; text: string; bad?: boolean }[]>([]);
  const push = useCallback((text: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    set((l) => [...l.slice(-2), { id, text, bad }]);
    setTimeout(() => set((l) => l.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:items-end">
        {list.map((t) => <div key={t.id} className="enter flex items-center gap-2.5 rounded-xl border border-line bg-raised px-4 py-3 text-[15px] shadow-xl shadow-black/50">{t.bad ? <X size={18} className="text-bad" /> : <Check size={18} className="text-good" />}{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

export function FavButton({ id, on, label }: { id: number; on: boolean; label?: boolean }) {
  const qc = useQueryClient(), toast = useToast();
  const m = useMutation({
    mutationFn: (next: boolean) => api(`/favorites/${id}`, next ? "PUT" : "DELETE"),
    onSuccess: (_, next) => { toast(next ? "Добавлено в избранное" : "Убрано из избранного"); return qc.invalidateQueries({ predicate: (q) => ["list", "detail"].includes(q.queryKey[0] as string) }); },
    onError: (e) => toast(e.message, true),
  });
  const active = m.isPending ? !!m.variables : on;
  return (
    <button type="button" aria-pressed={active} aria-label={active ? "Убрать из избранного" : "В избранное"} onClick={() => m.mutate(!active)} disabled={m.isPending}
      className={label ? btn() : "grid size-11 place-items-center rounded-xl text-soft transition hover:bg-raised hover:text-ink disabled:opacity-100"}>
      <Heart size={20} className={active ? "fill-violet text-violet" : ""} />{label && (active ? "В избранном" : "В избранное")}
    </button>
  );
}
