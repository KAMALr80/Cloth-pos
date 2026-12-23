"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Phone } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FeatureChecks, Limits, Terms, type TermsValue } from "@/components/admin/Terms";
import { Area, Button, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Tag, useFail } from "@/components/ui";
import type { Shop } from "@/lib/admin";
import { api } from "@/lib/api";
import { FEATURES, STATE, wa } from "@/lib/features";
import { date, dateTime, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Plan, SubPayment } from "@/lib/types";

type Full = Shop & { usage: { staff: number; products: number; bills: number; bills_30: number; owners: string[] }; payments: SubPayment[]; log: { id: number; action: string; detail: string | null; created_at: string }[] };
export default function ShopPage() {
  const { id } = useParams<{ id: string }>();
  const r = useQuery({ queryKey: ["admin", "shop", id], queryFn: () => api<Full>(`/admin/shops/${id}`), refetchOnWindowFocus: false, refetchOnReconnect: false }); // a refetch would wipe a half-filled form
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  return <View key={r.dataUpdatedAt} s={r.data} />;
}
function View({ s }: { s: Full }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ features: s.features, max_staff: s.max_staff, max_products: s.max_products, expires_on: s.expires_on?.slice(0, 10) ?? "" });
  const [note, setNote] = useState(s.admin_note ?? "");
  const [open, setOpen] = useState<"grant" | "block" | "password" | null>(null);
  const save = (body: object, msg: string) => api(`/admin/shops/${s.id}`, "PUT", body).then(() => { toast.success(t(msg)); refresh(); setOpen(null); }, fail);
  const facts: [string, React.ReactNode][] = [[t("Shop code"), s.code], [t("Owner"), s.owner_name], [t("City"), s.city || "–"], [t("Joined"), date(s.created_at)], [t("Last used"), s.last_seen_at ? dateTime(s.last_seen_at) : "–"], [t("Bills in 30 days"), s.usage.bills_30], [t("Logins"), `${s.usage.staff}${s.max_staff ? ` / ${s.max_staff}` : ""}`], [t("Products"), `${s.usage.products}${s.max_products ? ` / ${s.max_products}` : ""}`]];
  return (
    <Page title={s.name} back="/admin/shops" actions={<><a href={`tel:+91${s.phone}`} className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-paper px-4 font-semibold hover:bg-cotton"><Phone className="size-5" /><span className="num">{s.phone}</span></a><Button kind="line" onClick={() => wa(s.phone, `Namaste ${s.owner_name}, `)}><MessageCircle className="size-5" />WhatsApp</Button></>}>
      <section className="mb-5 flex flex-wrap items-center justify-between gap-4 border border-line bg-paper p-4 md:p-6"><div><div className="flex items-center gap-2"><h2 className="text-2xl">{s.plan_name ? t(s.plan_name) : t("No plan yet")}</h2><Tag tone={STATE[s.state][1]}>{t(STATE[s.state][0])}</Tag></div><p className="num mt-1 text-lg">{s.expires_on ? ((s.days_left ?? 0) >= 0 ? t("Works until {d}, {n} days left", { d: date(s.expires_on), n: s.days_left! }) : t("Ended on {d}", { d: date(s.expires_on) })) : t("Waits for you to start it")}</p>{s.is_blocked && s.block_reason && <p className="text-madder">{s.block_reason}</p>}</div>
        <div className="flex flex-wrap gap-2"><Button onClick={() => setOpen("grant")}>{s.expires_on && !s.is_trial ? t("Add more days") : t("Start a plan")}</Button>{s.is_blocked ? <Button kind="line" onClick={() => save({ is_blocked: false }, "Shop started again")}>{t("Start again")}</Button> : <Button kind="line" className="text-madder" onClick={() => setOpen("block")}>{t("Stop shop")}</Button>}</div></section>
      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr] lg:gap-5">
        <Panel title={t("Permissions")}><div className="space-y-4"><FeatureChecks value={f.features} onChange={(features) => setF({ ...f, features })} /><Limits value={f} onChange={(l) => setF({ ...f, ...l })} /><Field label={t("Last working day")} hint={t("You can also shorten it.")}><Input type="date" value={f.expires_on} onChange={(e) => setF({ ...f, expires_on: e.target.value })} /></Field><Button onClick={() => save({ ...f, expires_on: f.expires_on || null }, "Permissions saved")}>{t("Save permissions")}</Button></div></Panel>
        <div className="space-y-4 lg:space-y-5"><Panel><dl className="divide-y divide-line">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2"><dt className="text-soft">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>)}</dl><Button kind="bare" className="mt-2 -ml-4" onClick={() => setOpen("password")}>{t("Owner forgot the password")}</Button></Panel>
          <Panel title={t("My note")}><Area maxLength={2000} aria-label={t("My note")} value={note} onChange={(e) => setNote(e.target.value)} /><p className="mt-1 mb-3 text-[0.95rem] text-soft">{t("The shop never sees this.")}</p><Button kind="line" size="sm" disabled={note === (s.admin_note ?? "")} onClick={() => save({ admin_note: note }, "Note saved")}>{t("Save note")}</Button></Panel></div>
        <Panel flush title={t("Payments")}>{!s.payments.length && <p className="p-4 text-soft">{t("No payments yet.")}</p>}<ul className="divide-y divide-line">{s.payments.map((p) => <li key={p.id} className="flex justify-between gap-3 px-4 py-2.5"><span><span className="font-medium">{p.plan_name}</span><span className="num block text-[0.95rem] text-soft">{p.ref}, {date(p.created_at)}{p.utr && `, ${p.utr}`}</span></span><span className="text-right"><span className="num block font-semibold">{rs(p.amount)}</span><Tag tone={p.status === "approved" ? "good" : p.status === "pending" ? "warn" : "bad"}>{t(p.status === "approved" ? "Accepted" : p.status === "pending" ? "To check" : "Not accepted")}</Tag></span></li>)}</ul></Panel>
        <Panel flush title={t("Activity")}><ul className="max-h-96 divide-y divide-line overflow-y-auto">{s.log.map((l) => <li key={l.id} className="px-4 py-2.5"><span className="font-medium">{t(l.action)}</span><span className="block text-[0.95rem] text-soft">{l.detail}</span><span className="num text-sm text-soft">{dateTime(l.created_at)}</span></li>)}</ul></Panel>
      </div>
      {open === "grant" && <Grant s={s} onClose={() => setOpen(null)} />}{open === "password" && <Password s={s} onClose={() => setOpen(null)} />}
      {open === "block" && <Block onClose={() => setOpen(null)} onSave={(block_reason) => save({ is_blocked: true, block_reason }, "Shop stopped")} />}
    </Page>
  );
}
function Block({ onClose, onSave }: { onClose: () => void; onSave: (r: string) => void }) {
  const t = useT();
  const [r, setR] = useState("");
  return <Sheet title={t("Stop shop")} onClose={onClose} footer={<Button kind="danger" size="lg" onClick={() => onSave(r)}>{t("Stop shop")}</Button>}><p className="mb-4 text-soft">{t("Nobody in the shop can use the software until you start it again. The data stays safe.")}</p><Field label={t("Reason, the shop will see it")}><Input maxLength={200} value={r} onChange={(e) => setR(e.target.value)} /></Field></Sheet>;
}
function Password({ s, onClose }: { s: Full; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const [u, setU] = useState(s.usage.owners[0] ?? "");
  const [p, setP] = useState("");
  return <Sheet title={t("New password for the owner")} onClose={onClose} footer={<Button size="lg" disabled={p.length < 6 || !u} onClick={() => api(`/admin/shops/${s.id}/password`, "POST", { username: u, password: p }).then(() => { toast.success(t("Password changed")); onClose(); }, fail)}>{t("Change password")}</Button>}><div className="space-y-4"><p className="text-soft">{t("Call the number saved for this shop first, so you know it is really the owner.")}</p><Field label={t("Username")}><Select value={u} onChange={(e) => setU(e.target.value)}>{s.usage.owners.map((o) => <option key={o}>{o}</option>)}</Select></Field><Field label={t("New password")} hint={t("At least 6 characters")}><Input value={p} onChange={(e) => setP(e.target.value)} /></Field></div></Sheet>;
}
function Grant({ s, onClose }: { s: Full; onClose: () => void }) {
  const t = useT();
  const plans = useQuery({ queryKey: ["admin", "plans"], queryFn: () => api<Plan[]>("/admin/plans") });
  if (!plans.data) return <Sheet title={t("Start a plan")} onClose={onClose}><Loading /></Sheet>;
  return <GrantForm s={s} plans={plans.data.filter((p) => p.is_active)} onClose={onClose} />;
}
function GrantForm({ s, plans, onClose }: { s: Full; plans: Plan[]; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const from = (p?: Plan): TermsValue => ({ days: p?.days ?? 30, features: p?.features ?? FEATURES.map((x) => x[0]), max_staff: p?.max_staff ?? null, max_products: p?.max_products ?? null });
  const [plan, setPlan] = useState(plans.find((p) => p.id === s.plan_id) ?? plans[0]);
  const [v, setV] = useState(from(plan));
  const [amount, setAmount] = useState<number | null>(plan?.price ?? 0);
  const [way, setWay] = useState("cash");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!plan) return <Sheet title={t("Start a plan")} onClose={onClose}><p className="text-soft">{t("Make a plan first.")}</p></Sheet>;
  return (
    <Sheet title={t("Start a plan")} onClose={onClose} footer={<Button size="lg" busy={busy} disabled={!v.days} onClick={() => { setBusy(true); api(`/admin/shops/${s.id}/grant`, "POST", { ...v, plan_id: plan.id, amount: amount ?? 0, method: way, utr: utr || null }).then(() => { toast.success(t("Saved")); refresh(); onClose(); }, fail).finally(() => setBusy(false)); }}>{t("Start for {n} days", { n: v.days ?? 0 })}</Button>}>
      <div className="space-y-4"><Field label={t("Plan")}><Select value={plan.id} onChange={(e) => { const p = plans.find((x) => x.id === +e.target.value)!; setPlan(p); setV(from(p)); setAmount(p.price); }}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}, {rs(p.price)}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={t("Paid by")}><Select value={way} onChange={(e) => setWay(e.target.value)}><option value="cash">{t("Cash")}</option><option value="upi">{t("UPI")}</option><option value="bank">{t("Bank transfer")}</option><option value="free">{t("Free")}</option></Select></Field>{way !== "free" && <Field label={t("Amount received")}><Num value={amount} onValue={setAmount} /></Field>}</div>
        {(way === "upi" || way === "bank") && <Field label={t("Reference number (optional)")}><Input maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value)} /></Field>}
        <Terms value={v} onChange={setV} from={s.expires_on} /></div>
    </Sheet>
  );
}
