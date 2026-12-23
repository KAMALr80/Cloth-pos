"use client";

import { useQuery } from "@tanstack/react-query";
import { Camera, Clock, Copy, MessageCircle, Phone } from "lucide-react";
import QR from "qrcode";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PlanCard } from "@/components/PlanCard";
import { Button, cx, Failed, Field, Input, Loading, Page, Panel, Sheet, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { span, STATE, upiLink, wa } from "@/lib/features";
import { date, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { shrink } from "@/lib/photo";
import { useRefresh, useSession } from "@/lib/session";
import type { Plan, SubPayment, Subscription } from "@/lib/types";

type Data = { subscription: Subscription; usage: { staff: number; products: number }; plans: Plan[]; pay: { upi_id: string; upi_name: string; qr_image: string; note: string }; payments: SubPayment[] };

export default function SubscriptionPage() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { owner, settings, subscription } = useSession();
  const waiting = subscription.waiting;
  // While a payment is being checked, look often: the shop opens by itself when the admin says yes.
  const r = useQuery({ queryKey: ["subscription"], queryFn: () => api<Data>("/subscription"), refetchInterval: waiting ? 10_000 : false });
  const [plan, setPlan] = useState<Plan | null>(null);
  const was = useRef(waiting);
  const now = r.data?.subscription.waiting;
  useEffect(() => { if (now === undefined) return; if (was.current && !now) refresh(); was.current = now; });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  const { subscription: s, usage, plans, payments } = r.data;
  const open = payments.find((p) => p.status === "pending");
  const phone = s.support.phone;
  const tell = open && t("Hello, I have paid {n} for {plan}. Shop: {shop} ({code}). UPI reference: {utr}. Please check and start it.", { n: rs(open.amount), plan: open.plan_name, shop: settings.shop_name, code: s.code, utr: open.utr ?? "" });
  const used = (n: number, max: number | null) => (max ? `${n} / ${max}` : String(n));

  return (
    <Page title={t("Subscription")}>
      {open && (
        <section className="mb-5 border-2 border-indigo bg-paper p-4 md:p-6">
          <div className="flex items-start gap-3"><Clock className="mt-1 size-6 shrink-0 text-indigo" /><div className="min-w-0 flex-1">
            <h2 className="text-xl">{t("Your payment is being checked")}</h2>
            <p className="mt-1 text-soft">{t("Call or message us now, so we can check it and switch the software on. This page changes by itself.")}</p>
            <p className="num mt-3">{open.ref}, {open.plan_name}, <b className="font-semibold">{rs(open.amount)}</b>, UPI {open.utr}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {phone && <><a href={`tel:+91${phone}`} className="inline-flex h-11 items-center gap-2 rounded-md bg-indigo px-4 font-semibold text-white hover:bg-vat"><Phone className="size-5" />{t("Call {n}", { n: phone })}</a><Button kind="line" onClick={() => wa(phone, tell!)}><MessageCircle className="size-5" />{t("Tell on WhatsApp")}</Button></>}
              <Button kind="bare" onClick={() => api(`/subscription/pay/${open.id}`, "DELETE").then(refresh, fail)}>{t("Wrong number, take it back")}</Button>
            </div></div></div>
        </section>
      )}
      <section className="grid gap-5 border border-line bg-paper p-4 sm:grid-cols-[1.3fr_1fr] md:p-6">
        <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl">{s.plan_name ? t(s.plan_name) : t("No plan yet")}</h2><Tag tone={STATE[s.state][1]}>{t(STATE[s.state][0])}</Tag></div>
          {s.expires_on ? <p className="num mt-2 text-lg">{(s.days_left ?? 0) >= 0 ? t("Works until {d}, {n} days left", { d: date(s.expires_on), n: s.days_left! }) : t("Ended on {d}", { d: date(s.expires_on) })}</p> : <p className="mt-2 text-soft">{t("Choose a plan below and pay by UPI.")}</p>}
          {s.block_reason && <p className="mt-2 text-madder">{s.block_reason}</p>}
          <p className="mt-2 text-soft">{t("Shop code")}: <b className="font-semibold text-ink">{s.code}</b></p></div>
        <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6"><div><dt className="text-soft">{t("Logins")}</dt><dd className="num text-2xl font-semibold">{used(usage.staff, s.max_staff)}</dd></div><div><dt className="text-soft">{t("Products")}</dt><dd className="num text-2xl font-semibold">{used(usage.products, s.max_products)}</dd></div>{phone && <div className="col-span-2"><dt className="text-soft">{t("Help")}</dt><dd><a href={`tel:+91${phone}`} className="num font-semibold text-indigo">{phone}</a></dd></div>}</dl>
      </section>

      {!owner ? <p className="mt-5 text-soft">{t("Ask the shop owner to log in and choose a plan.")}</p> : !open && <>
        <h2 className="mt-8 mb-3 text-xl">{s.state === "active" ? t("Renew or change plan") : t("Plans")}</h2>
        {s.state === "active" && <p className="-mt-2 mb-3 text-soft">{t("Days you already paid for are kept. New days are added after them.")}</p>}
        {!plans.length ? <p className="text-soft">{t("No plans are offered right now. Please call us.")}</p> : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{plans.map((p) => <li key={p.id}><PlanCard p={p}><Button kind={p.is_popular ? "main" : "line"} size="lg" onClick={() => setPlan(p)}>{t("Pay {n}", { n: rs(p.price) })}</Button></PlanCard></li>)}</ul>}
      </>}

      {payments.some((p) => p.status !== "pending") && <Panel flush title={t("Payments")} className="mt-8"><ul className="divide-y divide-line">{payments.filter((p) => p.status !== "pending").map((p) => (
        <li key={p.id} className="flex justify-between gap-3 px-4 py-3"><span><span className="font-medium">{p.plan_name}</span>{p.days && <span className="text-soft">, {span(p.days, t)}</span>}<span className="num block text-[0.95rem] text-soft">{p.ref}, {date(p.created_at)}{p.utr && `, UPI ${p.utr}`}</span>{p.reason && <span className="block text-madder">{p.reason}</span>}</span><span className="text-right"><span className="num block font-semibold">{rs(p.amount)}</span><Tag tone={p.status === "approved" ? "good" : "bad"}>{p.status === "approved" ? t("Accepted") : t("Not accepted")}</Tag></span></li>))}</ul></Panel>}
      {plan && <Pay plan={plan} d={r.data} onClose={() => setPlan(null)} />}
    </Page>
  );
}

function Pay({ plan, d, onClose }: { plan: Plan; d: Data; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { pay, subscription: s } = d;
  const [qr, setQr] = useState("");
  const [paid, setPaid] = useState(false);
  const [utr, setUtr] = useState("");
  const [shot, setShot] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const link = pay.upi_id ? upiLink(pay.upi_id, pay.upi_name, plan.price, `${s.code} ${plan.name}`) : "";
  useEffect(() => { if (link) QR.toDataURL(link, { width: 520, margin: 1, color: { dark: "#17223b" } }).then(setQr); }, [link]);
  const src = pay.qr_image ? `/api/media/platform/${pay.qr_image}` : qr;
  const send = () => {
    setBusy(true);
    const f = new FormData();
    f.append("plan_id", String(plan.id)); f.append("utr", utr);
    if (shot) f.append("screenshot", shot);
    api("/subscription/pay", "POST", f).then(() => { toast.success(t("Sent. Now call us.")); refresh(); onClose(); scrollTo(0, 0); }, fail).finally(() => setBusy(false));
  };
  return (
    <Sheet title={`${plan.name}, ${span(plan.days, t)}`} onClose={onClose} footer={!paid ? <Button size="lg" disabled={!pay.upi_id && !pay.qr_image} onClick={() => setPaid(true)}>{t("I have paid")}</Button> : <><Button kind="line" size="lg" onClick={() => setPaid(false)}>{t("Back")}</Button><Button size="lg" busy={busy} disabled={utr.replace(/\s/g, "").length < 8} onClick={send}>{t("Send")}</Button></>}>
      <div className="flex items-end justify-between bg-vat px-4 py-3 text-white"><span>{t("To pay")}</span><span className="num text-4xl font-semibold" style={{ fontStretch: "85%" }}>{rs(plan.price)}</span></div>
      {!paid ? (pay.upi_id || pay.qr_image ? <div className="mt-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt={t("UPI QR code for {n}", { n: rs(plan.price) })} className="mx-auto max-h-80 w-64 border border-line object-contain" />}
        <p className="mt-3 text-lg font-medium">{t("Scan with any UPI app and pay {n}", { n: rs(plan.price) })}</p>
        {pay.upi_id && <p className="mt-1 flex items-center justify-center gap-1"><span className="num">{pay.upi_id}</span><button type="button" aria-label={t("Copy UPI ID")} onClick={() => navigator.clipboard?.writeText(pay.upi_id).then(() => toast.success(t("Copied")))} className="grid size-10 place-items-center text-indigo"><Copy className="size-4.5" /></button></p>}
        {link && <a href={link} className="mt-1 inline-flex h-12 items-center rounded-md border border-line px-5 font-semibold md:hidden">{t("Pay with an app on this phone")}</a>}
        {pay.note && <p className="mt-3 text-soft">{pay.note}</p>}
      </div> : <p className="py-8 text-center text-soft">{t("The payment QR code is not ready yet. Please call us.")}{s.support.phone && ` ${s.support.phone}`}</p>) : (
        <div className="mt-4 space-y-4">
          <Field label={t("UPI reference number (UTR)")} hint={t("12 digits. Your payment app shows it on the paid screen.")}><Input autoFocus inputMode="numeric" maxLength={30} value={utr} onChange={(e) => setUtr(e.target.value)} /></Field>
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (!x) return; setBusy(true); shrink(x).then(setShot, () => toast.error(t("This photo could not be read. Try a JPG or PNG."))).finally(() => setBusy(false)); }} />
          <button type="button" onClick={() => file.current?.click()} className={cx("flex h-12 w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#9aa8c2] px-3 font-medium text-indigo hover:bg-wash")}><Camera className="size-5" /><span className="truncate">{shot ? shot.name : t("Add payment screenshot (optional)")}</span></button>
        </div>
      )}
    </Sheet>
  );
}
