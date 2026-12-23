"use client";

import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import type { PayRow } from "@/lib/admin";
import { api } from "@/lib/api";
import { FEATURES, wa } from "@/lib/features";
import { date, dateTime, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Feature } from "@/lib/types";
import { Button, Field, Input, Num, Sheet, useFail } from "../ui";
import { Terms, type TermsValue } from "./Terms";

/** One payment waiting for the admin's answer. The bank reference is the biggest thing: it is what gets compared. */
export function PaymentCard({ p }: { p: PayRow }) {
  const t = useT();
  const [open, setOpen] = useState<"yes" | "no" | "shot" | null>(null);
  return (
    <article className="border border-line bg-paper p-4 md:p-5">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-xl"><Link href={`/admin/shops/${p.shop_id}`} className="hover:underline">{p.shop}</Link></h3><p className="text-soft">{p.owner_name}, <span className="num">{p.phone}</span></p></div><div className="text-right"><p className="num text-2xl font-semibold">{rs(p.amount)}</p><p className="text-soft">{p.plan_name}</p></div></div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 bg-wash px-3 py-2.5"><div><p className="text-[0.95rem] text-soft">{t("UPI reference number (UTR)")}</p><p className="num text-xl font-semibold tracking-wide break-all">{p.utr}</p></div>
        {p.screenshot && <button type="button" onClick={() => setOpen("shot")} className="min-h-11 font-semibold text-indigo hover:underline">{t("See screenshot")}</button>}</div>
      <p className="num mt-2 text-[0.95rem] text-soft">{p.ref}, {dateTime(p.created_at)}</p>
      <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => setOpen("yes")}>{t("Money came, start it")}</Button><Button kind="line" onClick={() => setOpen("no")}>{t("Not received")}</Button><a href={`tel:+91${p.phone}`} aria-label={t("Call {n}", { n: p.owner_name })} className="grid size-11 place-items-center rounded-md border border-line text-indigo hover:bg-wash"><Phone className="size-5" /></a><Button kind="line" className="px-3" aria-label="WhatsApp" onClick={() => wa(p.phone, `Namaste ${p.owner_name}, `)}><MessageCircle className="size-5 text-indigo" /></Button></div>
      {open === "yes" && <Approve p={p} onClose={() => setOpen(null)} />}
      {open === "no" && <Reject p={p} onClose={() => setOpen(null)} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {open === "shot" && <Sheet title={p.ref} onClose={() => setOpen(null)}><img src={`/api/admin/payments/${p.id}/screenshot`} alt={t("Payment screenshot")} className="mx-auto max-h-[70dvh]" /></Sheet>}
    </article>
  );
}
function Approve({ p, onClose }: { p: PayRow; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [amount, setAmount] = useState<number | null>(p.amount);
  const [v, setV] = useState<TermsValue>({ days: p.plan_days ?? 30, features: p.plan_features ? (JSON.parse(p.plan_features) as Feature[]) : FEATURES.map((f) => f[0]), max_staff: p.plan_staff, max_products: p.plan_products });
  const [busy, setBusy] = useState(false);
  const save = () => { setBusy(true); api<{ valid_until: string }>(`/admin/payments/${p.id}/approve`, "POST", { ...v, amount }).then((r) => { toast.success(t("{n} is on until {d}", { n: p.shop, d: date(r.valid_until) })); refresh(); onClose(); }, fail).finally(() => setBusy(false)); };
  return (
    <Sheet title={t("Start {n}", { n: p.shop })} onClose={onClose} footer={<Button size="lg" busy={busy} disabled={!v.days} onClick={save}>{t("Start for {n} days", { n: v.days ?? 0 })}</Button>}>
      <p className="mb-4 bg-haldi-wash px-3 py-2.5 text-[#6d4803]">{t("First find {utr} in your bank or UPI app. A screenshot can be faked.", { utr: p.utr ?? "" })}</p>
      <div className="space-y-4"><Field label={t("Amount received")}><Num value={amount} onValue={setAmount} /></Field><Terms value={v} onChange={setV} from={p.expires_on} /></div>
    </Sheet>
  );
}
function Reject({ p, onClose }: { p: PayRow; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [reason, setReason] = useState("");
  const quick = ["Money not received", "The amount is not right", "The reference number is wrong"];
  return (
    <Sheet title={t("Not received")} onClose={onClose} footer={<Button size="lg" disabled={!reason.trim()} onClick={() => api(`/admin/payments/${p.id}/reject`, "POST", { reason }).then(() => { toast.success(t("The shop has been told")); refresh(); onClose(); }, fail)}>{t("Tell the shop")}</Button>}>
      <Field label={t("Reason, the shop will see it")}><Input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="mt-3 flex flex-wrap gap-2">{quick.map((q) => <Button key={q} kind="line" size="sm" onClick={() => setReason(t(q))}>{t(q)}</Button>)}</div>
    </Sheet>
  );
}
