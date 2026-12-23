"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Empty, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Table, useFail } from "@/components/ui";
import { api, query } from "@/lib/api";
import { date, daysAgo, iso, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";

type Row = { id: number; category: string; amount: number; method: string; note: string | null; spent_on: string; user: string };
const CATS = ["Rent", "Electricity", "Salary", "Tea and snacks", "Packing", "Transport", "Repairs", "Advertising", "Other"];
const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank transfer" };
export default function Expenses() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const now = new Date();
  const [span, setSpan] = useState({ from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: daysAgo(0) });
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ category: CATS[0], method: "cash", note: "", spent_on: daysAgo(0) });
  const [amount, setAmount] = useState<number | null>(null);
  const r = useQuery({ queryKey: ["expenses", span], queryFn: () => api<Row[]>(`/expenses${query(span)}`) });
  return (
    <Page title={t("Expenses")} actions={<Button onClick={() => { setAmount(null); setAdd(true); }}><Plus className="size-5" />{t("Add expense")}</Button>}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div className="flex gap-3"><Field label={t("From")}><Input type="date" value={span.from} onChange={(e) => e.target.value && setSpan({ ...span, from: e.target.value })} /></Field><Field label={t("To")}><Input type="date" value={span.to} onChange={(e) => e.target.value && setSpan({ ...span, to: e.target.value })} /></Field></div>{r.data && <p><span className="text-soft">{t("Total")} </span><span className="num text-3xl font-semibold">{rs(r.data.reduce((a, x) => a + x.amount, 0))}</span></p>}</div>
      <Panel flush>{r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.length ? <Empty title={t("No expenses in these dates")} /> : <Table rows={r.data} keyOf={(x) => x.id}
        cols={[{ head: t("Date"), cell: (x) => date(x.spent_on) }, { head: t("For what"), cell: (x) => <span className="font-medium">{t(x.category)}</span> }, { head: t("Note"), cell: (x) => x.note }, { head: t("Paid by"), wide: true, cell: (x) => t(WAY[x.method]) }, { head: t("Staff"), wide: true, cell: (x) => x.user }, { head: t("Amount"), right: true, cell: (x) => <b className="font-semibold">{rs(x.amount)}</b> }]}
        row={(x) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{t(x.category)}</span><span className="text-[0.95rem] text-soft">{date(x.spent_on)}, {t(WAY[x.method])}{x.note && `, ${x.note}`}</span></span><span className="num font-semibold">{rs(x.amount)}</span></span>} />}</Panel>
      {add && <Sheet title={t("Add expense")} onClose={() => setAdd(false)} footer={<Button size="lg" disabled={!amount} onClick={() => api("/expenses", "POST", { ...f, amount }).then(() => { toast.success(t("Expense saved")); refresh(); setAdd(false); }, fail)}>{t("Save expense")}</Button>}><div className="space-y-4">
        <Field label={t("Amount")}><Num value={amount} onValue={setAmount} /></Field><Field label={t("For what")}><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{t(c)}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={t("Paid by")}><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="cash">{t("Cash from register")}</option><option value="upi">{t("UPI")}</option><option value="card">{t("Card")}</option><option value="bank">{t("Bank transfer")}</option></Select></Field><Field label={t("Date")}><Input type="date" max={daysAgo(0)} value={f.spent_on} onChange={(e) => setF({ ...f, spent_on: e.target.value })} /></Field></div>
        <Field label={t("Note")}><Input maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div></Sheet>}
    </Page>
  );
}
