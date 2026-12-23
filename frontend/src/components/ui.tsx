"use client";

import { Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useT } from "@/lib/i18n";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

const KIND = {
  main: "bg-indigo text-white hover:bg-vat disabled:bg-[#9aa8c9]",
  line: "bg-paper text-ink border border-line hover:border-[#b5c0d2] hover:bg-cotton disabled:text-[#8b94a7]",
  bare: "text-indigo hover:bg-wash disabled:text-[#8b94a7]",
  danger: "bg-madder text-white hover:bg-[#8f1a2e]",
} as const;
type Look = { kind?: keyof typeof KIND; size?: "md" | "lg" | "sm" };
const look = ({ kind = "main", size = "md" }: Look) => cx(
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors select-none",
  size === "lg" ? "h-13 px-6 text-lg" : size === "sm" ? "h-9 px-3 text-[0.95rem]" : "h-11 px-4", KIND[kind]);

export function Button({ kind, size, busy, className, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & Look & { busy?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} className={cx(look({ kind, size }), className)}>{busy && <Loader2 className="size-4 animate-spin" />}{children}</button>;
}
export function LinkButton({ kind, size, className, ...p }: React.ComponentProps<typeof Link> & Look) {
  return <Link {...p} className={cx(look({ kind, size }), className)} />;
}
export function IconButton({ label, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx("grid size-11 shrink-0 place-items-center rounded-md text-soft hover:bg-wash hover:text-indigo disabled:opacity-40", className)} />;
}

const box = "h-11 w-full min-w-0 rounded-md border border-[#c3ccda] bg-paper px-3 text-base text-ink focus:border-indigo focus:outline-2 focus:outline-offset-0 focus:outline-indigo/25 disabled:bg-cotton disabled:text-soft";
export function Input({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input autoComplete="off" {...p} className={cx(box, p.type === "number" && "num", className)} />;
}
/** Money and counts: opens the number pad on phones, selects on focus, lets the box be empty while typing. */
export function Num({ value, onValue, className, ...p }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value"> & { value: number | null; onValue: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if ((text === "" ? null : Number(text)) !== value) setText(value === null ? "" : String(value));
  }
  return (
    <input inputMode="decimal" autoComplete="off" {...p} value={text} className={cx(box, "num", className)} onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const s = e.target.value.replace(",", ".");
        if (!/^\d*\.?\d{0,2}$/.test(s)) return;
        setText(s);
        const v = s === "" || s === "." ? null : Number(s);
        setSeen(v); onValue(v);
      }} />
  );
}
export function Select({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(box, "pr-8", className)} />;
}
export function Area({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...p} className={cx(box, "h-auto py-2.5", className)} />;
}
export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: React.ReactElement<{ id?: string }>; className?: string }) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1 block text-[0.95rem] font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-sm text-madder">{error}</span> : hint ? <span className="mt-1 block text-sm text-soft">{hint}</span> : null}
    </label>
  );
}
export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-indigo" />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-soft">{hint}</span>}</span>
    </label>
  );
}

export function SearchBox({ value, onChange, placeholder, inputRef, className, ...p }: { value: string; onChange: (v: string) => void; placeholder: string; inputRef?: React.Ref<HTMLInputElement>; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const t = useT();
  return (
    <div className={cx("relative min-w-0 flex-1", className)}>
      <Search className="pointer-events-none absolute top-3 left-3 size-5 text-soft" />
      <input ref={inputRef} type="text" role="searchbox" aria-label={placeholder} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} {...p} className={cx(box, "pr-10 pl-10")} />
      {value && <button type="button" aria-label={t("Clear")} onClick={() => onChange("")} className="absolute top-0 right-0 grid size-11 place-items-center text-soft"><X className="size-4" /></button>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: [T, string][]; className?: string }) {
  return (
    <div role="tablist" className={cx("no-bar flex gap-1 overflow-x-auto", className)}>
      {items.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={k === value} onClick={() => onChange(k)}
          className={cx("h-11 shrink-0 rounded-md px-3.5 font-medium whitespace-nowrap", k === value ? "bg-vat text-white" : "text-soft hover:bg-wash hover:text-ink")}>{label}</button>
      ))}
    </div>
  );
}

export function Tag({ tone = "plain", children }: { tone?: "plain" | "good" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const c = { plain: "bg-[#e9edf3] text-soft", good: "bg-neem-wash text-neem", warn: "bg-haldi-wash text-haldi", bad: "bg-madder-wash text-madder", info: "bg-wash text-indigo" }[tone];
  return <span className={cx("inline-block rounded-sm px-1.5 py-0.5 text-sm leading-tight font-medium whitespace-nowrap", c)}>{children}</span>;
}

/** Page frame: title, actions, content. */
export function Page({ title, actions, children, back, wide }: { title: string; actions?: React.ReactNode; children: React.ReactNode; back?: string; wide?: boolean }) {
  useEffect(() => { document.title = `${title} | Thaan POS`; }, [title]);
  const t = useT();
  return (
    <div className={cx("mx-auto w-full px-4 pt-4 pb-8 md:px-6 md:pt-6 lg:px-8", wide ? "max-w-[90rem]" : "max-w-6xl")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:mb-6">
        <div>
          {back && <Link href={back} className="-ml-1 mb-1 inline-flex min-h-8 items-center px-1 text-[0.95rem] font-medium text-indigo hover:underline">{t("Back")}</Link>}
          <h1 className="text-2xl md:text-3xl">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
export const Panel = ({ title, action, children, className, flush }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) => (
  <section className={cx("min-w-0 border border-line bg-paper", className)}>
    {title && <div className="flex min-h-13 items-center justify-between gap-3 border-b border-line px-4 py-2"><h2 className="text-lg">{title}</h2>{action}</div>}
    <div className={flush ? "" : "p-4"}>{children}</div>
  </section>
);

export function Loading() {
  const t = useT();
  return <div role="status" className="flex items-center justify-center gap-2 py-16 text-soft"><Loader2 className="size-5 animate-spin" />{t("Loading")}</div>;
}
export function Empty({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return <div className="px-4 py-12 text-center"><p className="text-lg font-semibold">{title}</p>{text && <p className="mx-auto mt-1 max-w-sm text-soft">{text}</p>}{action && <div className="mt-4">{action}</div>}</div>;
}
export function Failed({ error, retry }: { error: Error; retry: () => void }) {
  const t = useT();
  return <Empty title={t("This did not load")} text={t(error.message)} action={<Button kind="line" onClick={retry}>{t("Try again")}</Button>} />;
}

/** One data source, two shapes: a table on wide screens, a list of rows on phones. */
export type Col<T> = { head: string; cell: (r: T) => React.ReactNode; right?: boolean; wide?: boolean };
export function Table<T>({ rows, cols, row, href, onRow, keyOf }: { rows: T[]; cols: Col<T>[]; row: (r: T) => React.ReactNode; href?: (r: T) => string; onRow?: (r: T) => void; keyOf: (r: T) => string | number }) {
  const tap = (r: T, inner: React.ReactNode) => href ? <Link href={href(r)} className="block px-4 py-3 active:bg-wash">{inner}</Link>
    : onRow ? <button type="button" onClick={() => onRow(r)} className="block w-full px-4 py-3 text-left active:bg-wash">{inner}</button> : <div className="px-4 py-3">{inner}</div>;
  return (
    <>
      <ul className="divide-y divide-line md:hidden">{rows.map((r) => <li key={keyOf(r)}>{tap(r, row(r))}</li>)}</ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left">
          <thead><tr className="border-b border-line text-[0.95rem] text-soft">{cols.map((c) => <th key={c.head} scope="col" className={cx("px-4 py-2.5 font-medium whitespace-nowrap", c.right && "text-right", c.wide && "hidden lg:table-cell")}>{c.head}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={keyOf(r)} className={cx((href || onRow) && "cursor-pointer hover:bg-[#f7f9fc]")} onClick={onRow && (() => onRow(r))}>
                {cols.map((c, i) => (
                  <td key={c.head} className={cx("px-4 py-2.5", c.right && "num text-right whitespace-nowrap", c.wide && "hidden lg:table-cell", href && "p-0")}>
                    {href ? <Link href={href(r)} tabIndex={i ? -1 : 0} className="block px-4 py-2.5">{c.cell(r)}</Link>
                      : onRow && !i ? <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); onRow(r); }}>{c.cell(r)}</button> : c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Pager({ page, last, onPage }: { page: number; last: number; onPage: (n: number) => void }) {
  const t = useT();
  if (last <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
      <Button kind="line" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t("Newer")}</Button>
      <span className="num text-soft">{page} / {last}</span>
      <Button kind="line" size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>{t("Older")}</Button>
    </div>
  );
}

/** Rises from the bottom on phones, sits in the middle on larger screens. */
export function Sheet({ title, onClose, children, footer, size = "md" }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; size?: "md" | "lg" }) {
  const t = useT();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    if (!el.contains(document.activeElement)) (matchMedia("(pointer: fine)").matches ? el.querySelector<HTMLElement>("[data-body] input, [data-body] select, [data-body] textarea") ?? el : el).focus();
    const key = (e: KeyboardEvent) => {
      const open = document.querySelectorAll("[data-sheet]");
      if (open[open.length - 1] !== el) return;
      if (e.key === "Escape") { e.stopPropagation(); close.current(); }
      if (e.key === "Tab") {
        const f = [...el.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), select, textarea")].filter((x) => x.offsetParent);
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && (document.activeElement === a || document.activeElement === el)) { e.preventDefault(); z?.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus(); }
      }
    };
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      if (document.querySelectorAll("[data-sheet]").length <= 1) document.body.style.overflow = "";
      before?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f1a35]/55 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} data-sheet tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
        className={cx("sheet-in flex max-h-[92dvh] w-full flex-col rounded-t-xl bg-paper outline-none sm:max-h-full sm:rounded-lg", size === "lg" ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 pr-2 pl-4"><h2 id={id} className="text-xl">{title}</h2><IconButton label={t("Close")} onClick={onClose}><X className="size-5" /></IconButton></div>
        <div data-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && <div className="border-t border-line p-4"><div className="pb-safe flex gap-3 [&>*]:flex-1">{footer}</div></div>}
      </div>
    </div>, document.body);
}

export const useFail = () => { const t = useT(); return (e: Error) => { toast.error(t(e.message)); }; };
export const Total = ({ label, children, strong, tone }: { label: string; children: React.ReactNode; strong?: boolean; tone?: string }) => (
  <div className={cx("flex items-baseline justify-between gap-4 py-1", strong && "text-lg font-semibold", tone)}><span className={strong ? "" : "text-soft"}>{label}</span><span className="num">{children}</span></div>
);
