"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText, MessageCircle, Printer, Undo2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { whatsapp } from "@/components/sell/Done";
import { Button, Check, cx, Failed, Field, Loading, Num, Page, Panel, Select, Sheet, Tag, Total, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTime, qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { openPrint } from "@/lib/print";
import { useRefresh, useSession } from "@/lib/session";
import type { Method, Sale } from "@/lib/types";

const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note" };

export default function Bill() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const { settings } = useSession();
  const [back, setBack] = useState(false);
  const r = useQuery({ queryKey: ["sale", id], queryFn: () => api<Sale>(`/sales/${id}`) });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  const s = r.data;
  const can = s.items.some((i) => i.qty > i.returned_qty);
  return (
    <Page title={s.invoice_no} back="/bills" actions={<>
      <Button kind="line" onClick={() => openPrint(`/print/bill/${s.id}?auto=1`)}><Printer className="size-5" />{t("Receipt")}</Button>
      <Button kind="line" onClick={() => openPrint(`/print/bill/${s.id}?auto=1&w=a4`)}><FileText className="size-5" />{t("A4 invoice")}</Button>
      <Button kind="line" onClick={() => whatsapp(s, settings)}><MessageCircle className="size-5" />WhatsApp</Button>
      {can && <Button onClick={() => setBack(true)}><Undo2 className="size-5" />{t("Return or exchange")}</Button>}
    </>}>
      <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr] lg:gap-5">
        <Panel flush title={t("Items")}>
          <ul className="divide-y divide-line">{s.items.map((i) => (
            <li key={i.id} className="flex items-start justify-between gap-4 px-4 py-3">
              <span className="min-w-0"><span className="block font-medium">{i.name}</span><span className="block text-[0.95rem] text-soft">{[i.size, i.color].filter(Boolean).join(", ")}</span><span className="num block text-[0.95rem] text-soft">{qty(i.qty)}{i.unit === "mtr" ? " m" : ""} × {rs(i.price)}, GST {i.tax_rate}%</span>{i.returned_qty > 0 && <Tag tone="warn">{t("{n} returned", { n: qty(i.returned_qty) })}</Tag>}</span>
              <span className="num text-right font-semibold">{rs(i.total + i.bill_share)}{i.discount > 0 && <span className="block text-sm font-normal text-soft line-through">{rs(i.total + i.bill_share + i.discount)}</span>}</span>
            </li>))}</ul>
        </Panel>
        <div className="space-y-4 lg:space-y-5">
          <Panel>
            <Total label={t("Price")}>{rs(s.gross)}</Total>
            {s.line_discount + s.bill_discount > 0 && <Total label={t("Discount")}>{rs(-(s.line_discount + s.bill_discount))}</Total>}
            {s.coupon_discount > 0 && <Total label={t("Coupon {c}", { c: s.coupon_code! })}>{rs(-s.coupon_discount)}</Total>}
            {s.points_discount > 0 && <Total label={t("Points used")}>{rs(-s.points_discount)}</Total>}
            {s.round_off !== 0 && <Total label={t("Round off")}>{rs(s.round_off)}</Total>}
            <div className="mt-1 border-t border-line pt-1"><Total label={t("Bill total")} strong>{rs(s.total)}</Total></div>
            <Total label={t("GST included")}>{rs(s.cgst + s.sgst)}</Total>
            <div className="mt-2 border-t border-line pt-2">
              {s.payments.map((p) => <Total key={p.id} label={t(WAY[p.method] ?? p.method) + (p.reference ? `, ${p.reference}` : "")}>{rs(p.amount)}</Total>)}
              {s.due > 0 && <Total label={t("On udhaar")} strong tone="text-madder">{rs(s.due)}</Total>}
            </div>
          </Panel>
          <Panel>
            <dl className="space-y-2 [&_dt]:text-[0.95rem] [&_dt]:text-soft">
              <div><dt>{t("Customer")}</dt><dd className="font-medium">{s.customer ? `${s.customer.name}, ${s.customer.phone}` : t("Walk-in customer")}</dd></div>
              <div><dt>{t("Time")}</dt><dd className="num">{dateTime(s.created_at)}</dd></div>
              <div><dt>{t("Billed by")}</dt><dd>{s.user.name}{s.salesperson && `, ${t("sold by {n}", { n: s.salesperson.name })}`}</dd></div>
              {s.note && <div><dt>{t("Note on bill")}</dt><dd>{s.note}</dd></div>}
            </dl>
          </Panel>
          {s.returns.length > 0 && <Panel title={t("Returns")} flush><ul className="divide-y divide-line">{s.returns.map((x) => <li key={x.id} className="px-4 py-3"><span className="flex justify-between gap-3"><span className="num font-medium">{x.return_no}</span><span className="num font-semibold">{rs(x.total)}</span></span><span className="block text-[0.95rem] text-soft">{dateTime(x.created_at)}{x.method && `, ${t(WAY[x.method])}`}{x.credit_note_code && ` ${x.credit_note_code}`}</span></li>)}</ul></Panel>}
        </div>
      </div>
      {back && <ReturnSheet sale={s} onClose={() => setBack(false)} />}
    </Page>
  );
}

function ReturnSheet({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { senior } = useSession();
  const [n, setN] = useState<Record<number, number>>({});
  const [method, setMethod] = useState<Method>("credit_note");
  const [reason, setReason] = useState("Size did not fit");
  const [restock, setRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ code: string; amount: number } | null>(null);
  const sum = sale.items.reduce((a, i) => a + (i.total / i.qty) * (n[i.id] ?? 0), 0);
  const off = Math.min(sale.due, sum);
  const save = () => {
    setBusy(true);
    api<{ credit_note_code: string | null; refund: number }>(`/sales/${sale.id}/return`, "POST", { method, reason, items: Object.entries(n).filter(([, q]) => q > 0).map(([id, q]) => ({ sale_item_id: +id, qty: q, restock })) })
      .then((r) => { refresh(); if (r.credit_note_code) setNote({ code: r.credit_note_code, amount: r.refund }); else { toast.success(t("Return saved")); onClose(); } }, fail).finally(() => setBusy(false));
  };
  if (note) {
    return (
      <Sheet title={t("Credit note")} onClose={onClose} footer={<Button size="lg" onClick={() => { location.href = "/sell"; }}>{t("Start the exchange bill")}</Button>}>
        <p className="text-soft">{t("Write this number down or let the customer photograph it. It pays for the next bill.")}</p>
        <p className="my-4 border-2 border-dashed border-indigo py-5 text-center"><span className="num block text-3xl font-semibold tracking-wide">{note.code}</span><span className="num text-xl">{rs(note.amount)}</span></p>
      </Sheet>
    );
  }
  return (
    <Sheet title={t("Return or exchange")} onClose={onClose} footer={<Button size="lg" busy={busy} disabled={!(sum > 0)} onClick={save}>{method === "credit_note" ? t("Give credit note, about {n}", { n: rs(Math.round(sum - off)) }) : t("Pay back about {n}", { n: rs(Math.round(sum - off)) })}</Button>}>
      <ul className="divide-y divide-line border-y border-line">{sale.items.filter((i) => i.qty > i.returned_qty).map((i) => {
        const left = +(i.qty - i.returned_qty).toFixed(2), on = (n[i.id] ?? 0) > 0;
        return (
          <li key={i.id} className={cx("flex items-center gap-3 px-1 py-2", on && "bg-wash")}>
            <div className="min-w-0 flex-1"><Check label={i.name} hint={`${[i.size, i.color].filter(Boolean).join(", ")}, ${rs(i.total / i.qty)}`} checked={on} onChange={(v) => setN({ ...n, [i.id]: v ? left : 0 })} /></div>
            {on && left > 1 && <div className="w-20"><Num aria-label={t("Quantity")} value={n[i.id]} onValue={(v) => setN({ ...n, [i.id]: Math.min(left, v ?? 0) })} /></div>}
          </li>);
      })}</ul>
      <div className="mt-4 space-y-4">
        <Field label={t("Give the money as")} hint={senior ? undefined : t("A manager can pay cash back.")}><Select value={method} onChange={(e) => setMethod(e.target.value as Method)}><option value="credit_note">{t("Credit note (for exchange)")}</option>{senior && <><option value="cash">{t("Cash")}</option><option value="upi">{t("UPI")}</option><option value="card">{t("Card")}</option></>}</Select></Field>
        <Field label={t("Reason")}><Select value={reason} onChange={(e) => setReason(e.target.value)}>{["Size did not fit", "Did not like it", "Damaged or faulty", "Wrong item billed", "Other"].map((x) => <option key={x} value={x}>{t(x)}</option>)}</Select></Field>
        <Check label={t("Put back in stock")} hint={t("Turn off if the piece is damaged.")} checked={restock} onChange={setRestock} />
        {off > 0 && <p className="text-haldi">{t("{n} will first be taken off the unpaid udhaar.", { n: rs(off) })}</p>}
      </div>
    </Sheet>
  );
}
