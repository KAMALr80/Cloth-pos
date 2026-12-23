"use client";

import { useQuery } from "@tanstack/react-query";
import QR from "qrcode";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { date, money2, qty, time, words } from "@/lib/format";
import { useMe } from "@/lib/session";
import type { Sale, Settings } from "@/lib/types";

export default function Page() { return <Suspense><Print /></Suspense>; }
const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note" };

function Print() {
  const { id } = useParams<{ id: string }>();
  const p = useSearchParams();
  const me = useMe();
  const s = useQuery({ queryKey: ["sale", id], queryFn: () => api<Sale>(`/sales/${id}`) });
  const [qr, setQr] = useState<string | null>(null);
  const shop = me.data?.settings, sale = s.data, auto = p.get("auto");
  useEffect(() => {
    if (!shop || !sale) return;
    let on = true;
    (sale.due > 0 && shop.upi_id ? QR.toDataURL(`upi://pay?pa=${encodeURIComponent(shop.upi_id)}&pn=${encodeURIComponent(shop.shop_name)}&am=${sale.due.toFixed(2)}&cu=INR`, { margin: 0, width: 240 }) : Promise.resolve("")).then((x) => on && setQr(x));
    return () => { on = false; };
  }, [shop, sale]);
  useEffect(() => { if (auto && qr !== null) document.fonts.ready.then(() => setTimeout(() => window.print(), 150)); }, [auto, qr]);
  if (!shop || !sale || qr === null) return null;
  return p.get("w") === "a4" ? <A4 s={sale} shop={shop} /> : <Slip s={sale} shop={shop} mm={+shop.receipt_width} qr={qr} />;
}
/** Tax per rate, for the table every GST invoice needs. */
const rates = (s: Sale) => Object.values(s.items.reduce<Record<string, { rate: number; taxable: number; tax: number }>>((a, i) => { const r = (a[i.tax_rate] ??= { rate: i.tax_rate, taxable: 0, tax: 0 }); r.taxable += i.taxable; r.tax += i.tax; return a; }, {}));
const Row = ({ a, b, big }: { a: React.ReactNode; b: React.ReactNode; big?: boolean }) => <div style={{ display: "flex", justifyContent: "space-between", gap: 8, ...(big ? { fontWeight: 700, fontSize: "1.35em", lineHeight: 1.3 } : {}) }}><span>{a}</span><span className="num">{b}</span></div>;
const cut = { borderTop: "1px dashed #000", margin: "6px 0" };

function Slip({ s, shop, mm, qr }: { s: Sale; shop: Settings; mm: number; qr: string }) {
  const off = s.bill_discount + s.coupon_discount + s.points_discount, saved = s.items.reduce((a, i) => a + (i.mrp - i.price) * i.qty, 0) + s.line_discount + off;
  // A roll has no page length, so the page is made exactly as long as this receipt.
  const box = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(200);
  useLayoutEffect(() => {
    const fit = () => box.current && setTall(Math.ceil((box.current.offsetHeight * 25.4) / 96) + 3);
    fit();
    document.fonts.ready.then(fit);
  }, []);
  return (
    <div ref={box} style={{ width: mm - 8 + "mm", padding: "3mm 0", margin: "0 auto", color: "#000", background: "#fff", fontSize: mm < 70 ? 11 : 13, lineHeight: 1.35 }}>
      <style>{`@page{size:${mm}mm ${tall}mm;margin:0}html,body{background:#fff}`}</style>
      <div style={{ textAlign: "center" }}><div style={{ fontSize: "1.6em", fontWeight: 700, lineHeight: 1.15 }}>{shop.shop_name}</div>{shop.tagline && <div>{shop.tagline}</div>}<div>{shop.address}</div>{shop.phone && <div>Phone: {shop.phone}</div>}{shop.gstin && <div>GSTIN: {shop.gstin}</div>}<div style={{ fontWeight: 700, marginTop: 4 }}>{shop.gst_enabled && shop.gstin ? "Tax invoice" : "Bill"}</div></div>
      <div style={cut} /><Row a={s.invoice_no} b={`${date(s.created_at)} ${time(s.created_at)}`} />{s.customer && <Row a={s.customer.name} b={s.customer.phone} />}<div>Billed by: {s.user.name}</div><div style={cut} />
      {s.items.map((i) => <div key={i.id} style={{ marginBottom: 4 }}><div style={{ fontWeight: 600 }}>{i.name} {[i.size, i.color].filter(Boolean).join(" ")}</div><Row a={<>{qty(i.qty)}{i.unit === "mtr" ? " m" : ""} × {money2(i.price)}{i.hsn && ` (HSN ${i.hsn})`}</>} b={money2(i.total + i.bill_share + i.discount)} />{i.discount > 0 && <Row a="Discount" b={`-${money2(i.discount)}`} />}</div>)}
      <div style={cut} /><Row a={`Items: ${s.items.length}`} b={money2(s.gross - s.line_discount)} />{s.bill_discount > 0 && <Row a="Discount" b={`-${money2(s.bill_discount)}`} />}{s.coupon_discount > 0 && <Row a={`Coupon ${s.coupon_code}`} b={`-${money2(s.coupon_discount)}`} />}{s.points_discount > 0 && <Row a={`${s.points_redeemed} points`} b={`-${money2(s.points_discount)}`} />}{s.round_off !== 0 && <Row a="Round off" b={money2(s.round_off)} />}<Row big a="Total" b={`₹${money2(s.total)}`} /><div style={cut} />
      {s.payments.map((p) => <Row key={p.id} a={WAY[p.method] ?? p.method} b={money2(p.amount)} />)}{s.change_given > 0 && <><Row a="Cash given" b={money2(s.tendered)} /><Row a="Change" b={money2(s.change_given)} /></>}{s.due > 0 && <Row big a="Due" b={`₹${money2(s.due)}`} />}
      {s.cgst + s.sgst > 0 && <><div style={cut} /><div>GST included in the prices:</div>{rates(s).map((r) => <Row key={r.rate} a={`${r.rate}% on ${money2(r.taxable)}`} b={`CGST ${money2(r.tax / 2)} SGST ${money2(r.tax / 2)}`} />)}</>}
      <div style={cut} /><div style={{ textAlign: "center" }}>{saved > 0 && <div style={{ fontWeight: 700 }}>You saved ₹{money2(saved)}</div>}{s.points_earned > 0 && <div>Points earned: {s.points_earned}</div>}{qr && <><img src={qr} alt="UPI QR" style={{ width: "28mm", margin: "6px auto", display: "block" }} /><div>Scan to pay the due amount</div></>}<div style={{ marginTop: 4 }}>{shop.receipt_footer}</div>{shop.return_days > 0 && <div>Exchange within {shop.return_days} days with this bill.</div>}</div>
    </div>
  );
}

function A4({ s, shop }: { s: Sale; shop: Settings }) {
  const tax = shop.gst_enabled && !!shop.gstin;
  const th = { textAlign: "left" as const, padding: "6px 6px", borderBottom: "1.5px solid #000", fontWeight: 600 }, td = { padding: "6px 6px", borderBottom: "1px solid #ccc", verticalAlign: "top" as const }, R = { textAlign: "right" as const };
  return (
    <div style={{ maxWidth: "186mm", margin: "0 auto", padding: "10px 0", color: "#000", background: "#fff", fontSize: 13 }}>
      <style>{`@page{size:A4;margin:12mm}html,body{background:#fff}tr{break-inside:avoid}`}</style>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 24, borderBottom: "3px solid #182b5c", paddingBottom: 12 }}><div><div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>{shop.shop_name}</div><div>{shop.address}</div><div>{shop.phone}</div>{shop.gstin && <div>GSTIN: {shop.gstin}</div>}</div><div style={R}><div style={{ fontSize: 20, fontWeight: 600 }}>{tax ? "Tax invoice" : "Bill"}</div><div className="num">{s.invoice_no}</div><div className="num">{date(s.created_at)}, {time(s.created_at)}</div></div></div>
      <div style={{ padding: "12px 0" }}><div style={{ color: "#444" }}>Bill to</div><div style={{ fontWeight: 600 }}>{s.customer?.name ?? "Walk-in customer"}</div>{s.customer && <div>{[s.customer.phone, s.customer.address, s.customer.gstin && `GSTIN ${s.customer.gstin}`].filter(Boolean).join(", ")}</div>}</div>
      <table style={{ width: "100%", borderCollapse: "collapse" }} className="num"><thead><tr><th style={th}>Item</th><th style={th}>HSN</th><th style={{ ...th, ...R }}>Qty</th><th style={{ ...th, ...R }}>Price</th><th style={{ ...th, ...R }}>Discount</th><th style={{ ...th, ...R }}>Taxable</th><th style={{ ...th, ...R }}>GST</th><th style={{ ...th, ...R }}>Amount</th></tr></thead>
        <tbody>{s.items.map((i) => <tr key={i.id}><td style={td}><b style={{ fontWeight: 600 }}>{i.name}</b><br />{[i.size, i.color].filter(Boolean).join(", ")}</td><td style={td}>{i.hsn}</td><td style={{ ...td, ...R }}>{qty(i.qty)} {i.unit}</td><td style={{ ...td, ...R }}>{money2(i.price)}</td><td style={{ ...td, ...R }}>{money2(i.discount + i.bill_share)}</td><td style={{ ...td, ...R }}>{money2(i.taxable)}</td><td style={{ ...td, ...R }}>{i.tax_rate}%<br />{money2(i.tax)}</td><td style={{ ...td, ...R }}>{money2(i.total)}</td></tr>)}</tbody></table>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 32, marginTop: 14 }}><div style={{ flex: 1 }}><div>{words(s.total)}</div>{s.cgst + s.sgst > 0 && <table className="num" style={{ marginTop: 12, borderCollapse: "collapse" }}><thead><tr>{["GST rate", "Taxable", "CGST", "SGST"].map((h) => <th key={h} style={{ ...th, ...(h === "GST rate" ? {} : R) }}>{h}</th>)}</tr></thead><tbody>{rates(s).map((r) => <tr key={r.rate}><td style={td}>{r.rate}%</td><td style={{ ...td, ...R }}>{money2(r.taxable)}</td><td style={{ ...td, ...R }}>{money2(r.tax / 2)}</td><td style={{ ...td, ...R }}>{money2(r.tax / 2)}</td></tr>)}</tbody></table>}</div>
        <div style={{ width: "62mm" }}><Row a="Taxable value" b={money2(s.taxable)} /><Row a="CGST" b={money2(s.cgst)} /><Row a="SGST" b={money2(s.sgst)} />{s.round_off !== 0 && <Row a="Round off" b={money2(s.round_off)} />}<div style={{ borderTop: "1.5px solid #000", margin: "4px 0" }} /><Row big a="Total" b={`₹${money2(s.total)}`} />{s.payments.map((p) => <Row key={p.id} a={`Paid, ${WAY[p.method] ?? p.method}`} b={money2(p.amount)} />)}{s.due > 0 && <Row a={<b>Due</b>} b={<b>{money2(s.due)}</b>} />}</div></div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 48 }}><div style={{ maxWidth: "95mm" }}>{shop.receipt_footer}{shop.return_days > 0 && <><br />Exchange within {shop.return_days} days with this bill.</>}</div><div style={{ textAlign: "center", borderTop: "1px solid #000", paddingTop: 4, minWidth: "50mm" }}>For {shop.shop_name}</div></div>
    </div>
  );
}
