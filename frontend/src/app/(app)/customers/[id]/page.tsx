"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Pencil, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CustomerForm, MEASURES } from "@/components/CustomerForm";
import { Button, cx, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { date, dateTime, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh, useSession } from "@/lib/session";
import type { Customer } from "@/lib/types";

type Full = Customer & { spent: number; ledger: { id: number; type: string; amount: number; balance: number; ref: string | null; note: string | null; created_at: string }[]; sales: { id: number; invoice_no: string; created_at: string; total: number; due: number; refunded: number }[]; credit_notes: { code: string; balance: number }[] };
const KIND: Record<string, string> = { sale: "Bill on udhaar", receipt: "Money received", return: "Return" };

export default function CustomerPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const cart = useCart();
  const { settings } = useSession();
  const [edit, setEdit] = useState(false);
  const [pay, setPay] = useState(false);
  const r = useQuery({ queryKey: ["customer", id], queryFn: () => api<Full>(`/customers/${id}`) });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  const c = r.data;
  const remind = () => window.open(`https://wa.me/91${c.phone}?text=${encodeURIComponent(`Namaste ${c.name}, ${rs(c.due)} is due at ${settings.shop_name}. Please pay when convenient. Thank you.`)}`, "_blank", "noopener");
  const facts: [string, React.ReactNode][] = [[t("Bought so far"), rs(c.spent)], [t("Points"), c.points], [t("Udhaar limit"), rs(c.credit_limit)]];
  return (
    <Page title={c.name} back="/customers" actions={<><Button kind="line" onClick={() => setEdit(true)}><Pencil className="size-4.5" />{t("Edit")}</Button><Button onClick={() => { cart.set({ customer: c, points: 0 }); router.push("/sell"); }}><ShoppingBag className="size-5" />{t("New bill")}</Button></>}>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.5fr] lg:gap-5">
        <div className="space-y-4 lg:space-y-5">
          <Panel>
            <p className="text-soft">{t("Udhaar")}</p><p className={cx("num text-4xl font-semibold", c.due > 0 ? "text-madder" : "text-neem")}>{rs(c.due)}</p>
            {c.due > 0 && <div className="mt-3 grid grid-cols-2 gap-2"><Button onClick={() => setPay(true)}>{t("Receive money")}</Button><Button kind="line" onClick={remind}><MessageCircle className="size-5" />{t("Remind")}</Button></div>}
            <dl className="mt-4 divide-y divide-line border-t border-line">{facts.map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt className="text-soft">{k}</dt><dd className="num font-medium">{v}</dd></div>)}<div className="flex justify-between py-2"><dt className="text-soft">{t("Mobile number")}</dt><dd><a href={`tel:${c.phone}`} className="num font-medium text-indigo">{c.phone}</a></dd></div></dl>
            {c.address && <p className="border-t border-line pt-2">{c.address}</p>}{c.notes && <p className="mt-2 text-soft">{c.notes}</p>}
            {c.credit_notes.map((n) => <p key={n.code} className="mt-2"><Tag tone="info">{n.code}, {t("{n} left", { n: rs(n.balance) })}</Tag></p>)}
          </Panel>
          {c.measurements && Object.keys(c.measurements).length > 0 && <Panel title={t("Measurements")}><dl className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-3">{MEASURES.filter(([k]) => c.measurements![k]).map(([k, l]) => <div key={k}><dt className="text-sm text-soft">{t(l)}</dt><dd className="num text-xl font-semibold">{c.measurements![k]}″</dd></div>)}</dl></Panel>}
        </div>
        <div className="space-y-4 lg:space-y-5">
          <Panel flush title={t("Bills")}>{!c.sales.length && <p className="p-4 text-soft">{t("No bills yet.")}</p>}<ul className="divide-y divide-line">{c.sales.map((s) => <li key={s.id}><Link href={`/bills/${s.id}`} className="flex justify-between gap-3 px-4 py-2.5 hover:bg-[#f7f9fc]"><span><span className="num block font-medium">{s.invoice_no}</span><span className="text-[0.95rem] text-soft">{date(s.created_at)}</span></span><span className="num text-right font-semibold">{rs(s.total)}{s.due > 0 && <span className="block text-sm font-medium text-madder">{t("{n} due", { n: rs(s.due) })}</span>}</span></Link></li>)}</ul></Panel>
          {c.ledger.length > 0 && <Panel flush title={t("Udhaar account")}><ul className="divide-y divide-line">{c.ledger.map((l) => <li key={l.id} className="flex justify-between gap-3 px-4 py-2.5"><span><span className="block font-medium">{t(KIND[l.type] ?? l.type)}</span><span className="num text-[0.95rem] text-soft">{dateTime(l.created_at)}{(l.ref || l.note) && `, ${l.ref ?? l.note}`}</span></span><span className="num text-right"><span className={cx("font-semibold", l.amount > 0 ? "text-madder" : "text-neem")}>{l.amount > 0 ? "+" : ""}{rs(l.amount)}</span><span className="block text-sm text-soft">{t("Balance {n}", { n: rs(l.balance) })}</span></span></li>)}</ul></Panel>}
        </div>
      </div>
      {edit && <CustomerForm c={c} onClose={() => setEdit(false)} />}{pay && <Receive c={c} onClose={() => setPay(false)} />}
    </Page>
  );
}
function Receive({ c, onClose }: { c: Customer; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [amount, setAmount] = useState<number | null>(c.due);
  const [method, setMethod] = useState("cash");
  const [reference, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  return <Sheet title={t("Receive money")} onClose={onClose} footer={<Button size="lg" busy={busy} disabled={!amount || amount > c.due} onClick={() => { setBusy(true); api(`/customers/${c.id}/receive`, "POST", { amount, method, reference }).then(() => { toast.success(t("Payment saved")); refresh(); onClose(); }, fail).finally(() => setBusy(false)); }}>{t("Receive {n}", { n: rs(amount) })}</Button>}>
    <div className="space-y-4"><Field label={t("Amount")} hint={t("{n} due", { n: rs(c.due) })}><Num value={amount} onValue={setAmount} className="h-14 text-2xl! font-semibold" /></Field><Field label={t("Paid by")}><Select value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">{t("Cash")}</option><option value="upi">{t("UPI")}</option><option value="card">{t("Card")}</option></Select></Field><Field label={t("Reference number (optional)")}><Input value={reference} onChange={(e) => setRef(e.target.value)} /></Field></div></Sheet>;
}
