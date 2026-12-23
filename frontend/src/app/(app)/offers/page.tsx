"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Check, Empty, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { date, daysAgo, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Coupon } from "@/lib/types";

export default function Offers() {
  const t = useT();
  const r = useQuery({ queryKey: ["coupons"], queryFn: () => api<Coupon[]>("/coupons") });
  const [open, setOpen] = useState<Partial<Coupon> | null>(null);
  const state = (c: Coupon) => { const d = daysAgo(0); return !c.is_active ? <Tag>{t("Off")}</Tag> : c.ends_on && c.ends_on.slice(0, 10) < d ? <Tag tone="bad">{t("Ended")}</Tag> : c.starts_on && c.starts_on.slice(0, 10) > d ? <Tag tone="info">{t("Starts {d}", { d: date(c.starts_on) })}</Tag> : <Tag tone="good">{t("Running")}</Tag>; };
  return (
    <Page title={t("Coupons")} actions={<Button onClick={() => setOpen({})}><Plus className="size-5" />{t("New coupon")}</Button>}>
      {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.length ? <Panel><Empty title={t("No coupons yet")} text={t("Make a code for a festival or for new customers.")} /></Panel> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 md:gap-4">{r.data.map((c) => <li key={c.id}><button type="button" onClick={() => setOpen(c)} className="block h-full w-full border border-line bg-paper p-4 text-left hover:border-indigo"><span className="flex items-center justify-between gap-2"><span className="rounded-sm border border-dashed border-indigo px-2 py-0.5 font-semibold text-indigo">{c.code}</span>{state(c)}</span><span className="num mt-3 block text-2xl font-semibold">{c.type === "pct" ? `${c.value}%` : rs(c.value)} {t("off")}</span><span className="num block text-soft">{c.min_bill > 0 ? t("On bills from {n}", { n: rs(c.min_bill) }) : t("On any bill")}{c.max_discount && `, ${t("up to {n}", { n: rs(c.max_discount) })}`}</span><span className="num block text-soft">{t("Used {n} times", { n: c.used })}{c.ends_on && `, ${t("until {d}", { d: date(c.ends_on) })}`}</span></button></li>)}</ul>)}
      {open && <Edit c={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}
function Edit({ c, onClose }: { c: Partial<Coupon>; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ code: c.code ?? "", type: c.type ?? "pct", value: c.value ?? null, min_bill: c.min_bill ?? null, max_discount: c.max_discount ?? null, starts_on: c.starts_on?.slice(0, 10) ?? "", ends_on: c.ends_on?.slice(0, 10) ?? "", usage_limit: c.usage_limit ?? null, is_active: c.is_active ?? true });
  return (
    <Sheet title={c.id ? c.code! : t("New coupon")} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); api(c.id ? `/coupons/${c.id}` : "/coupons", c.id ? "PUT" : "POST", { ...f, starts_on: f.starts_on || null, ends_on: f.ends_on || null }).then(() => { toast.success(t("Coupon saved")); refresh(); onClose(); }, fail); }}>
      <Field label={t("Code")}><Input required maxLength={30} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") })} /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label={t("Discount")}><Num required value={f.value} onValue={(value) => setF({ ...f, value })} /></Field><Field label={t("In")}><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as "pct" | "amt" })}><option value="pct">%</option><option value="amt">₹</option></Select></Field>
        <Field label={t("Smallest bill")}><Num placeholder="0" value={f.min_bill} onValue={(min_bill) => setF({ ...f, min_bill })} /></Field><Field label={t("Largest discount")}><Num placeholder={t("No limit")} value={f.max_discount} onValue={(max_discount) => setF({ ...f, max_discount })} /></Field>
        <Field label={t("From")}><Input type="date" value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} /></Field><Field label={t("To")}><Input type="date" value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} /></Field></div>
      <Field label={t("How many times it can be used")}><Num placeholder={t("No limit")} value={f.usage_limit} onValue={(v) => setF({ ...f, usage_limit: v === null ? null : Math.floor(v) })} /></Field>
      <Check label={t("Running")} checked={f.is_active} onChange={(is_active) => setF({ ...f, is_active })} />
      <Button type="submit" size="lg" className="w-full">{t("Save coupon")}</Button></form></Sheet>
  );
}
