"use client";

import { useState } from "react";
import { FEATURES } from "@/lib/features";
import { date, iso, parse } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Feature } from "@/lib/types";
import { Button, Field, Num } from "../ui";

export type TermsValue = { days: number | null; features: Feature[]; max_staff: number | null; max_products: number | null };

export function FeatureChecks({ value, onChange }: { value: Feature[]; onChange: (v: Feature[]) => void }) {
  const t = useT();
  const all = value.length === FEATURES.length;
  return (
    <fieldset><div className="mb-1 flex items-center justify-between"><legend className="font-semibold">{t("What the shop may use")}</legend><Button kind="bare" size="sm" onClick={() => onChange(all ? [] : FEATURES.map((f) => f[0]))}>{all ? t("None") : t("All")}</Button></div>
      <p className="mb-2 text-[0.95rem] text-soft">{t("Billing, stock, customers and labels are always on.")}</p>
      <div className="grid gap-px border border-line bg-line sm:grid-cols-2">{FEATURES.map(([k, l, hint]) => <label key={k} className="flex cursor-pointer items-start gap-3 bg-paper px-3 py-2.5 hover:bg-wash"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-indigo" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /><span className="leading-tight"><span className="block font-medium">{t(l)}</span><span className="text-sm text-soft">{t(hint)}</span></span></label>)}</div></fieldset>
  );
}
export function Limits({ value, onChange }: { value: { max_staff: number | null; max_products: number | null }; onChange: (v: { max_staff: number | null; max_products: number | null }) => void }) {
  const t = useT();
  return <div className="grid grid-cols-2 gap-3"><Field label={t("Logins")}><Num placeholder={t("No limit")} value={value.max_staff} onValue={(v) => onChange({ ...value, max_staff: v ? Math.floor(v) : null })} /></Field><Field label={t("Products")}><Num placeholder={t("No limit")} value={value.max_products} onValue={(v) => onChange({ ...value, max_products: v ? Math.floor(v) : null })} /></Field></div>;
}
/** How long and how much: used when a payment is approved and when a shop is extended by hand. */
export function Terms({ value, onChange, from }: { value: TermsValue; onChange: (v: TermsValue) => void; from: string | null }) {
  const t = useT();
  const [today] = useState(() => iso(new Date()));
  const base = parse(from && from.slice(0, 10) >= today ? from.slice(0, 10) : today);
  base.setDate(base.getDate() + (value.days ?? 0));
  return (
    <div className="space-y-4">
      <div><Field label={t("How many days")} hint={value.days ? t("Will work until {d}", { d: date(iso(base)) }) : undefined}><Num value={value.days} onValue={(d) => onChange({ ...value, days: d === null ? null : Math.min(3660, Math.floor(d)) })} className="h-13 text-xl! font-semibold" /></Field>
        <div className="mt-2 flex flex-wrap gap-2">{([[7, "7 days"], [30, "1 month"], [90, "3 months"], [180, "6 months"], [365, "1 year"]] as const).map(([d, l]) => <Button key={d} kind="line" size="sm" onClick={() => onChange({ ...value, days: d })}>{t(l)}</Button>)}</div></div>
      <FeatureChecks value={value.features} onChange={(features) => onChange({ ...value, features })} />
      <Limits value={value} onChange={(l) => onChange({ ...value, ...l })} />
    </div>
  );
}
