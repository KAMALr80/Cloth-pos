"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SupplierForm } from "@/components/SupplierForm";
import { Button, Empty, Failed, Field, LinkButton, Loading, Num, Page, Pager, Panel, Select, Sheet, Table, Tabs, Tag, Total, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { date, qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Page as P, Supplier } from "@/lib/types";

type Row = { id: number; purchase_no: string; bill_no: string | null; bill_date: string; total: number; paid: number; pieces: number; supplier: { name: string } };
type Full = Row & { subtotal: number; tax: number; note: string | null; items: { id: number; qty: number; cost: number; tax_rate: number; total: number; variant: { size: string; color: string; product: { name: string } } }[] };

export default function Purchases() {
  const t = useT();
  const [tab, setTab] = useState<"bills" | "suppliers">("bills");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [sup, setSup] = useState<Partial<Supplier> | null>(null);
  const [pay, setPay] = useState<Supplier | null>(null);
  const r = useQuery({ queryKey: ["purchases", page], queryFn: () => api<P<Row>>(`/purchases?page=${page}`) });
  const s = useQuery({ queryKey: ["suppliers"], queryFn: () => api<Supplier[]>("/suppliers") });
  return (
    <Page title={t("Purchases")} actions={<><Button kind="line" onClick={() => setSup({})}>{t("Add supplier")}</Button><LinkButton href="/purchases/new"><Plus className="size-5" />{t("Add purchase")}</LinkButton></>}>
      <Tabs className="mb-3" value={tab} onChange={setTab} items={[["bills", t("Purchase bills")], ["suppliers", t("Suppliers")]]} />
      <Panel flush>
        {tab === "bills" ? (r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("No purchases yet")} text={t("When goods arrive, enter the supplier's bill. Stock and cost are updated from it.")} action={<LinkButton href="/purchases/new">{t("Add purchase")}</LinkButton>} /> : <>
          <Table rows={r.data.data} keyOf={(p) => p.id} onRow={(p) => setOpen(p.id)}
            cols={[{ head: t("Number"), cell: (p) => <span className="num font-medium">{p.purchase_no}</span> }, { head: t("Supplier"), cell: (p) => p.supplier.name }, { head: t("Supplier's bill"), wide: true, cell: (p) => p.bill_no }, { head: t("Date"), cell: (p) => date(p.bill_date) }, { head: t("Pieces"), right: true, cell: (p) => qty(p.pieces) }, { head: t("Total"), right: true, cell: (p) => <b className="font-semibold">{rs(p.total)}</b> }]}
            row={(p) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{p.supplier.name}</span><span className="num text-[0.95rem] text-soft">{p.purchase_no}, {date(p.bill_date)}</span></span><span className="num font-semibold">{rs(p.total)}</span></span>} />
          <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} />
        </>) : s.isPending ? <Loading /> : s.error ? <Failed error={s.error} retry={() => s.refetch()} /> : !s.data.length ? <Empty title={t("No suppliers yet")} action={<Button onClick={() => setSup({})}>{t("Add supplier")}</Button>} /> : (
          <ul className="divide-y divide-line">{s.data.map((x) => <li key={x.id} className="flex items-center gap-3 px-4 py-2"><button type="button" onClick={() => setSup(x)} className="min-w-0 flex-1 py-1 text-left"><span className="block truncate font-medium">{x.name}</span><span className="num text-[0.95rem] text-soft">{x.phone}</span></button>{x.balance > 0 ? <><Tag tone="warn">{t("Pay {n}", { n: rs(x.balance) })}</Tag><Button size="sm" kind="line" onClick={() => setPay(x)}>{t("Pay")}</Button></> : <Tag tone="good">{t("Settled")}</Tag>}</li>)}</ul>)}
      </Panel>
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
      {sup && <SupplierForm s={sup} onClose={() => setSup(null)} />}
      {pay && <Pay s={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}
function Detail({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useT();
  const r = useQuery({ queryKey: ["purchase", id], queryFn: () => api<Full>(`/purchases/${id}`) });
  const p = r.data;
  return <Sheet title={p?.purchase_no ?? t("Purchase")} onClose={onClose}>{!p ? <Loading /> : <><p className="text-soft">{p.supplier.name}, {date(p.bill_date)}{p.bill_no && `, ${p.bill_no}`}</p><ul className="my-3 divide-y divide-line border-y border-line">{p.items.map((i) => <li key={i.id} className="flex justify-between gap-3 py-2"><span><span className="block font-medium">{i.variant.product.name}</span><span className="num text-[0.95rem] text-soft">{[i.variant.size, i.variant.color].filter(Boolean).join(", ")}, {qty(i.qty)} × {rs(i.cost)}</span></span><span className="num font-medium">{rs(i.total)}</span></li>)}</ul><Total label={t("Without GST")}>{rs(p.subtotal)}</Total><Total label="GST">{rs(p.tax)}</Total><Total label={t("Total")} strong>{rs(p.total)}</Total><Total label={t("Paid at the time")}>{rs(p.paid)}</Total>{p.note && <p className="mt-2 text-soft">{p.note}</p>}</>}</Sheet>;
}
function Pay({ s, onClose }: { s: Supplier; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [amount, setAmount] = useState<number | null>(s.balance);
  const [method, setMethod] = useState("bank");
  return <Sheet title={t("Pay {n}", { n: s.name })} onClose={onClose} footer={<Button size="lg" disabled={!amount} onClick={() => api(`/suppliers/${s.id}/pay`, "POST", { amount, method }).then(() => { toast.success(t("Payment saved")); refresh(); onClose(); }, fail)}>{t("Save payment")}</Button>}>
    <div className="space-y-4"><Field label={t("Amount")} hint={t("{n} is owed", { n: rs(s.balance) })}><Num value={amount} onValue={setAmount} /></Field><Field label={t("Paid by")}><Select value={method} onChange={(e) => setMethod(e.target.value)}><option value="bank">{t("Bank transfer")}</option><option value="cash">{t("Cash from register")}</option><option value="upi">{t("UPI")}</option><option value="card">{t("Card")}</option></Select></Field></div></Sheet>;
}
