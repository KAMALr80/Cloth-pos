"use client";

import { Banknote, CreditCard, QrCode, TicketCheck, Trash2 } from "lucide-react";
import QR from "qrcode";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { computeBill } from "@/lib/bill";
import { cartData, useCart } from "@/lib/cart";
import { rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import type { Sale } from "@/lib/types";
import { Button, cx, Field, IconButton, Input, Num, Sheet, Total, useFail } from "../ui";

type Way = "cash" | "upi" | "card" | "credit_note";
type Row = { method: Way; amount: number; reference: string };
const r2 = (n: number) => Math.round(n * 100) / 100;
const NAMES: Record<Way, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note" };
const ICONS = { cash: Banknote, upi: QrCode, card: CreditCard, credit_note: TicketCheck };

export function PaySheet({ bill, onClose, onDone, onStale }: { bill: ReturnType<typeof computeBill>; onClose: () => void; onDone: (s: Sale) => void; onStale: () => void }) {
  const t = useT();
  const fail = useFail();
  const cart = useCart();
  const { settings, senior } = useSession();
  const [done, setDone] = useState<Row[]>([]); // parts already taken, for split payment
  const [way, setWay] = useState<Way>("cash");
  const paid = done.reduce((a, r) => a + r.amount, 0);
  const left = r2(bill.total - paid);
  const [amount, setAmount] = useState<number | null>(bill.total);
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const lock = useRef(false);
  const amt = amount ?? 0;
  const over = way !== "cash" && amt > left;
  const short = r2(left - amt);
  const change = way === "cash" ? r2(Math.max(0, amt - left)) : 0;
  const c = cart.customer;

  useEffect(() => {
    if (way !== "upi" || !settings.upi_id || !(amt > 0)) return;
    const url = `upi://pay?pa=${settings.upi_id}&pn=${encodeURIComponent(settings.shop_name)}&am=${amt.toFixed(2)}&cu=INR`;
    QR.toDataURL(url, { width: 440, margin: 1, color: { dark: "#17223b" } }).then(setQr);
  }, [way, amt, settings]);

  const pick = (w: Way) => { setWay(w); setAmount(left); setRef(""); };
  const split = () => { setDone([...done, { method: way, amount: amt, reference: ref }]); setAmount(short); setRef(""); setWay(way === "cash" ? "upi" : "cash"); };
  const notes = [...new Set([left, ...[50, 100, 500, 1000, 2000].map((n) => Math.ceil(left / n) * n)])].filter((n) => n >= left).slice(0, 5);

  const save = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    const s = cartData(useCart.getState());
    const payments = [...done, { method: way, amount: amt, reference: ref }].filter((p) => p.amount > 0);
    try {
      onDone(await api<Sale>("/sales", "POST", {
        client_uuid: s.uuid, expected_total: bill.total, customer_id: s.customer?.id, salesperson_id: s.salesperson_id, disc_type: s.disc_type, disc_value: s.disc_value,
        coupon: s.coupon?.code, points: bill.points, note: s.note || null, held_id: s.held_id, payments,
        items: s.lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty, disc_type: l.disc_type, disc_value: l.disc_value, ...(senior && l.own_price !== undefined ? { price: l.own_price } : {}) })),
      }));
    } catch (e) {
      fail(e as Error);
      if ((e as { errors?: object }).errors && ("expected_total" in (e as { errors: object }).errors || "stock" in (e as { errors: object }).errors)) onStale();
      if ((e as { errors?: object }).errors && "saved" in (e as { errors: object }).errors) { useCart.getState().clear(); onStale(); }
      lock.current = false; setBusy(false);
    }
  };

  return (
    <Sheet title={t("Take payment")} onClose={onClose} footer={
      short > 0 ? <>
        <Button kind="line" size="lg" disabled={!amt || (way === "credit_note" && !ref)} onClick={split}>{t("Split, {n} left", { n: rs(short) })}</Button>
        <Button size="lg" busy={busy} disabled={!c || (way === "credit_note" && amt > 0 && !ref)} onClick={save}>{t("Put {n} on udhaar", { n: rs(short) })}</Button>
      </> : <Button size="lg" busy={busy} disabled={over || (way === "credit_note" && !ref)} onClick={save}>{t("Complete bill")}</Button>}>
      <div className="flex items-end justify-between gap-4 bg-vat px-4 py-3 text-white">
        <span>{done.length ? t("Still to pay") : t("To pay")}</span><span className="num text-4xl font-semibold" style={{ fontStretch: "85%" }}>{rs(left)}</span>
      </div>
      {done.map((r, i) => (
        <div key={i} className="flex items-center justify-between border-b border-line pl-4"><span>{t(NAMES[r.method])}{r.reference && `, ${r.reference}`}</span><span className="flex items-center gap-1"><span className="num font-medium">{rs(r.amount)}</span>
          <IconButton label={t("Remove")} onClick={() => { const rest = done.filter((_, j) => j !== i); setDone(rest); setAmount(r2(bill.total - rest.reduce((a, x) => a + x.amount, 0))); }}><Trash2 className="size-4" /></IconButton></span></div>
      ))}
      <div className="my-4 grid grid-cols-4 gap-2">
        {(Object.keys(NAMES) as Way[]).map((w) => {
          const I = ICONS[w];
          return <button key={w} type="button" aria-pressed={w === way} onClick={() => pick(w)} className={cx("flex h-18 flex-col items-center justify-center gap-1 rounded-md border text-center text-[0.95rem] leading-tight font-medium", w === way ? "border-indigo bg-wash text-indigo" : "border-line text-soft hover:border-[#b5c0d2]")}><I className="size-6" />{t(NAMES[w])}</button>;
        })}
      </div>
      <Field label={way === "cash" ? t("Cash received") : t("Amount")} error={over ? t("This is more than the bill.") : undefined}>
        <Num value={amount} onValue={setAmount} className="h-14 text-2xl! font-semibold" onKeyDown={(e) => e.key === "Enter" && short <= 0 && !over && save()} />
      </Field>
      {way === "cash" && <div className="mt-3 flex flex-wrap gap-2">{notes.map((n) => <Button key={n} kind="line" size="sm" className="num" onClick={() => setAmount(n)}>{rs(n)}</Button>)}</div>}
      {change > 0 && <div className="mt-4 bg-neem-wash px-4 text-neem"><Total label={t("Give back")} strong>{rs(change)}</Total></div>}
      {way === "upi" && (settings.upi_id
        // eslint-disable-next-line @next/next/no-img-element
        ? <div className="mt-4 text-center">{qr && amt > 0 && <img src={qr} alt={t("UPI QR code for {n}", { n: rs(amt) })} className="mx-auto size-52 border border-line" />}<p className="mt-2 text-soft">{t("Check that the money has arrived before you complete the bill.")}</p></div>
        : <p className="mt-3 text-soft">{t("Add your UPI ID in Settings to show a QR code here.")}</p>)}
      {(way === "upi" || way === "card") && <Field className="mt-4" label={t("Reference number (optional)")}><Input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} /></Field>}
      {way === "credit_note" && <Field className="mt-4" label={t("Credit note number")}><Input value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="CN…" onBlur={() => ref && api<{ balance: number }>(`/credit-notes/${encodeURIComponent(ref)}`).then((n) => setAmount(Math.min(left, n.balance)), fail)} /></Field>}
      {short > 0 && !c && <p className="mt-3 text-haldi">{t("To leave an amount on udhaar, add the customer to the bill first.")}</p>}
    </Sheet>
  );
}
