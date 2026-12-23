"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CustomerPicker } from "@/components/CustomerPicker";
import { Area, Button, cx, Empty, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Tabs, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { date, daysAgo, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh, useSession } from "@/lib/session";
import type { Customer } from "@/lib/types";

type Status = "pending" | "stitching" | "ready" | "delivered";
type Row = { id: number; ticket_no: string; garment: string; work: string; tailor: string | null; charge: number; paid: number; due_on: string; status: Status; customer: { id: number; name: string; phone: string } };
const STEP: Record<Status, [string, "warn" | "info" | "good" | "plain"]> = { pending: ["To start", "warn"], stitching: ["With tailor", "info"], ready: ["Ready", "good"], delivered: ["Given", "plain"] };
const NEXT: Partial<Record<Status, [Status, string]>> = { pending: ["stitching", "Give to tailor"], stitching: ["ready", "Mark ready"], ready: ["delivered", "Give to customer"] };

export default function Alterations() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { settings } = useSession();
  const [tab, setTab] = useState<"open" | "delivered">("open");
  const [add, setAdd] = useState(false);
  const [give, setGive] = useState<Row | null>(null);
  const [way, setWay] = useState("cash");
  const r = useQuery({ queryKey: ["alterations", tab], queryFn: () => api<Row[]>(`/alterations?status=${tab}`) });
  const move = (a: Row, status: Status, method?: string) => api(`/alterations/${a.id}`, "PUT", { status, method }).then(() => { toast.success(`${a.ticket_no}: ${t(STEP[status][0])}`); setGive(null); refresh(); }, fail);
  return (
    <Page title={t("Alterations")} actions={<Button onClick={() => setAdd(true)}><Plus className="size-5" />{t("New alteration")}</Button>}>
      <Tabs className="mb-3" value={tab} onChange={setTab} items={[["open", t("Open work")], ["delivered", t("Given")]]} />
      {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.length ? <Panel><Empty title={t("No alterations here")} text={t("Note fitting, hemming and stitching work here with the day it is promised.")} /></Panel> : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 md:gap-4">{r.data.map((a) => {
          const late = a.status !== "delivered" && a.status !== "ready" && a.due_on.slice(0, 10) < daysAgo(0), left = a.charge - a.paid;
          return (
            <li key={a.id} className="flex flex-col border border-line bg-paper p-4">
              <div className="flex items-start justify-between gap-2"><h2 className="text-lg">{a.garment}</h2><Tag tone={STEP[a.status][1]}>{t(STEP[a.status][0])}</Tag></div>
              <p className="mt-1 flex-1">{a.work}</p>
              <p className="mt-2 text-soft">{a.customer.name}, <a href={`tel:${a.customer.phone}`} className="num text-indigo">{a.customer.phone}</a></p>
              <p className="num text-soft">{a.ticket_no}{a.tailor && `, ${a.tailor}`}</p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3"><span><span className={cx("block font-medium", late && "text-madder")}>{late ? t("Late, promised {d}", { d: date(a.due_on) }) : t("Promised {d}", { d: date(a.due_on) })}</span>{a.charge > 0 && <span className="num text-soft">{rs(a.charge)}{left <= 0 && `, ${t("paid")}`}</span>}</span>
                {NEXT[a.status] && <Button size="sm" kind={a.status === "ready" ? "main" : "line"} onClick={() => (a.status === "ready" && left > 0 ? setGive(a) : move(a, NEXT[a.status]![0]))}>{t(NEXT[a.status]![1])}</Button>}</div>
              {a.status === "ready" && <button type="button" className="mt-2 self-start py-1 font-medium text-indigo hover:underline" onClick={() => window.open(`https://wa.me/91${a.customer.phone}?text=${encodeURIComponent(`Namaste ${a.customer.name}, your ${a.garment} (${a.ticket_no}) is ready at ${settings.shop_name}.`)}`, "_blank", "noopener")}>{t("Tell the customer on WhatsApp")}</button>}
            </li>);
        })}</ul>)}
      {give && <Sheet title={t("Collect {n}", { n: rs(give.charge - give.paid) })} onClose={() => setGive(null)} footer={<Button size="lg" onClick={() => move(give, "delivered", way)}>{t("Money received, give garment")}</Button>}><Field label={t("Paid by")}><Select value={way} onChange={(e) => setWay(e.target.value)}><option value="cash">{t("Cash")}</option><option value="upi">{t("UPI")}</option><option value="card">{t("Card")}</option></Select></Field></Sheet>}
      {add && <Add onClose={() => setAdd(false)} />}
    </Page>
  );
}
function Add({ onClose }: { onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [c, setC] = useState<Customer | null>(null);
  const [f, setF] = useState({ garment: "", work: "", tailor: "", due_on: daysAgo(-2) });
  const [charge, setCharge] = useState<number | null>(null);
  if (!c) return <CustomerPicker onPick={setC} onClose={onClose} />;
  return (
    <Sheet title={t("New alteration")} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); api("/alterations", "POST", { ...f, charge: charge ?? 0, customer_id: c.id, measurements: c.measurements }).then(() => { toast.success(t("Alteration saved")); refresh(); onClose(); }, fail); }}>
        <button type="button" onClick={() => setC(null)} className="flex min-h-11 w-full items-center gap-2 rounded-md bg-wash px-3 text-left font-medium"><UserRound className="size-5 text-indigo" />{c.name}, {c.phone}</button>
        <Field label={t("Garment")}><Input required maxLength={120} value={f.garment} onChange={(e) => setF({ ...f, garment: e.target.value })} /></Field>
        <Field label={t("Work to do")}><Area required maxLength={1000} value={f.work} onChange={(e) => setF({ ...f, work: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={t("Promised for")}><Input required type="date" min={daysAgo(0)} value={f.due_on} onChange={(e) => setF({ ...f, due_on: e.target.value })} /></Field><Field label={t("Charge")}><Num placeholder="0" value={charge} onValue={setCharge} /></Field></div>
        <Field label={t("Tailor")}><Input maxLength={80} value={f.tailor} onChange={(e) => setF({ ...f, tailor: e.target.value })} /></Field>
        <Button type="submit" size="lg" className="w-full">{t("Save alteration")}</Button>
      </form>
    </Sheet>
  );
}
