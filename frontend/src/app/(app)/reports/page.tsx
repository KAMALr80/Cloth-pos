"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button, cx, Empty, Failed, Field, Input, Loading, Page, Panel, Select, Table, Tabs, type Col } from "@/components/ui";
import { api, query } from "@/lib/api";
import { csv, dayMonth, daysAgo, iso, money2, parse, qty, rs, short } from "@/lib/format";
import { useT } from "@/lib/i18n";

type Tab = "sales" | "items" | "gst" | "staff" | "stock";
type Line = { label: string; qty: number; total: number; profit: number; color_hex?: string };
type Sales = { days: { day: string; bills: number; total: number }[]; totals: Record<"bills" | "total" | "discount" | "tax" | "returned" | "qty" | "gross_profit" | "expenses" | "net_profit", number>; methods: { method: string; amount: number }[]; hours: { hour: number; bills: number; total: number }[] };
type Tax = { tax_rate: number; hsn?: string | null; unit?: string; qty: number; taxable: number; cgst: number; sgst: number; total: number };
const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note" };

export default function Reports() {
  const t = useT();
  const first = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab>(first === "items" ? "items" : "sales");
  const [span, setSpan] = useState({ from: daysAgo(29), to: daysAgo(0) });
  const now = new Date();
  const month = (n: number): [string, string] => [iso(new Date(now.getFullYear(), now.getMonth() + n, 1)), n ? iso(new Date(now.getFullYear(), now.getMonth() + n + 1, 0)) : daysAgo(0)];
  const fy = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
  const quick: Record<string, [string, string]> = { Today: [daysAgo(0), daysAgo(0)], "7 days": [daysAgo(6), daysAgo(0)], "30 days": [daysAgo(29), daysAgo(0)], "This month": month(0), "Last month": month(-1), "This financial year": [`${fy}-04-01`, daysAgo(0)] };
  const now_ = Object.entries(quick).find(([, [a, b]]) => a === span.from && b === span.to)?.[0] ?? "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = useQuery({ queryKey: ["report", tab, span], queryFn: () => api<any>(`/reports/${tab}${query(span)}`) });
  return (
    <Page title={t("Reports")}>
      <Tabs value={tab} onChange={setTab} items={[["sales", t("Sales and profit")], ["items", t("What sells")], ["gst", "GST"], ["staff", t("Staff")], ["stock", t("Stock value")]]} />
      {tab !== "stock" && <div className="my-4 grid grid-cols-2 gap-3 sm:flex sm:items-end">
        <Field label={t("Period")} className="col-span-2 sm:w-52"><Select value={now_} onChange={(e) => { const q = quick[e.target.value]; if (q) setSpan({ from: q[0], to: q[1] }); }}><option value="">{t("Choose dates")}</option>{Object.keys(quick).map((k) => <option key={k} value={k}>{t(k)}</option>)}</Select></Field>
        <Field label={t("From")}><Input type="date" value={span.from} max={span.to} onChange={(e) => e.target.value && setSpan({ ...span, from: e.target.value })} /></Field><Field label={t("To")}><Input type="date" value={span.to} min={span.from} onChange={(e) => e.target.value && setSpan({ ...span, to: e.target.value })} /></Field></div>}
      <div className={cx(tab === "stock" && "mt-4")}>{r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : tab === "sales" ? <SalesTab d={r.data} span={span} /> : tab === "items" ? <Items d={r.data} /> : tab === "gst" ? <Gst d={r.data} span={span} /> : tab === "staff" ? <StaffTab rows={r.data.staff} /> : <StockTab d={r.data} />}</div>
    </Page>
  );
}
const Save = ({ onClick }: { onClick: () => void }) => { const t = useT(); return <Button kind="bare" size="sm" onClick={onClick}><Download className="size-4" />{t("Excel (CSV)")}</Button>; };

function SalesTab({ d, span }: { d: Sales; span: { from: string; to: string } }) {
  const t = useT();
  const x = d.totals;
  const days: { k: string; total: number; bills: number }[] = [];
  const by = new Map(d.days.map((v) => [v.day.slice(0, 10), v]));
  for (let c = parse(span.from); c <= parse(span.to) && days.length < 400; c.setDate(c.getDate() + 1)) { const k = iso(c); days.push({ k, total: by.get(k)?.total ?? 0, bills: by.get(k)?.bills ?? 0 }); }
  const facts: [string, string][] = [[t("Bills"), String(x.bills)], [t("Average bill"), rs(x.bills ? Math.round(x.total / x.bills) : 0)], [t("Pieces sold"), qty(x.qty)], [t("Discount given"), rs(x.discount)], [t("Returns"), rs(x.returned)], [t("GST in bills"), rs(x.tax)]];
  const top = Math.max(1, ...d.hours.map((h) => h.total));
  return (
    <div className="space-y-4 md:space-y-5">
      <div className="grid gap-4 border border-line bg-paper p-4 md:grid-cols-[1fr_1.3fr] md:gap-8 md:p-6">
        <div className="space-y-3"><div><p className="text-soft">{t("Sales")}</p><p className="num text-5xl leading-none font-semibold" style={{ fontStretch: "82%" }}>{rs(x.total)}</p></div>
          <dl className="space-y-1"><div className="flex justify-between"><dt className="text-soft">{t("Profit on goods")}</dt><dd className="num font-medium">{rs(x.gross_profit)}</dd></div><div className="flex justify-between"><dt className="text-soft">{t("Shop expenses")}</dt><dd className="num font-medium">{rs(-x.expenses)}</dd></div><div className="flex justify-between border-t border-line pt-1 text-lg font-semibold"><dt>{t("Net profit")}</dt><dd className={cx("num", x.net_profit < 0 ? "text-madder" : "text-neem")}>{rs(x.net_profit)}</dd></div></dl></div>
        <dl className="grid grid-cols-2 content-start gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-3 md:border-t-0 md:border-l md:pt-0 md:pl-8">{facts.map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="num text-xl font-semibold">{v}</dd></div>)}</dl>
      </div>
      <Panel title={t("Sales by day")} action={<Save onClick={() => csv("sales-by-day", ["Date", "Bills", "Sales"], days.map((v) => [v.k, v.bills, v.total]))} />}>
        <div className="h-64" role="img" aria-label={t("Sales by day")}><ResponsiveContainer width="100%" height="100%"><BarChart data={days} margin={{ left: -8, right: 4, top: 4 }}><CartesianGrid vertical={false} stroke="#dce2eb" /><XAxis dataKey="k" tickFormatter={dayMonth} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: "#586279", fontSize: 14 }} /><YAxis tickFormatter={(v) => (v ? short(v) : "0")} tickLine={false} axisLine={false} width={58} tick={{ fill: "#586279", fontSize: 14 }} />
          <Tooltip cursor={{ fill: "#e8edf7" }} content={({ active, payload }) => active && payload?.[0] ? <div className="rounded-md bg-vat px-3 py-2 text-white"><p>{dayMonth(payload[0].payload.k)}</p><p className="num text-lg font-semibold">{rs(payload[0].payload.total)}</p><p>{t("{n} bills", { n: payload[0].payload.bills })}</p></div> : null} /><Bar dataKey="total" fill="#274690" radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2 md:gap-5">
        <Panel title={t("Money by method")}><Bars rows={d.methods.map((m) => ({ label: t(WAY[m.method] ?? m.method), v: m.amount, text: rs(m.amount) }))} /></Panel>
        <Panel title={t("Busy hours")}><ol className="flex h-40 items-end gap-1">{d.hours.map((h) => <li key={h.hour} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center" title={`${rs(h.total)}, ${t("{n} bills", { n: h.bills })}`}><span className={cx("block rounded-t-[3px]", h.total === top ? "bg-madder" : "bg-[#8fa3cf]")} style={{ height: `${Math.max(2, (h.total / top) * 82)}%` }} /><span className="num mt-1 text-sm text-soft">{h.hour % 12 || 12}{h.hour < 12 ? "a" : "p"}</span></li>)}</ol></Panel>
      </div>
    </div>
  );
}
function Bars({ rows }: { rows: { label: string; v: number; text: string; color?: string }[] }) {
  const t = useT();
  const top = Math.max(1, ...rows.map((r) => r.v));
  if (!rows.length) return <p className="text-soft">{t("Nothing in these dates.")}</p>;
  return <ul className="space-y-2.5">{rows.map((r) => <li key={r.label}><span className="flex justify-between gap-3"><span className="truncate">{r.label}</span><span className="num font-medium whitespace-nowrap">{r.text}</span></span><span className="mt-1 block h-2 bg-[#e9edf3]"><span className="block h-full" style={{ width: `${Math.max(0, (r.v / top) * 100)}%`, background: r.color ?? "#274690" }} /></span></li>)}</ul>;
}
function Items({ d }: { d: Record<"products" | "categories" | "brands" | "sizes" | "colors", Line[]> }) {
  const t = useT();
  const cols: Col<Line>[] = [{ head: t("Product"), cell: (r) => <span className="font-medium">{r.label}</span> }, { head: t("Sold"), right: true, cell: (r) => qty(r.qty) }, { head: t("Sales"), right: true, cell: (r) => rs(r.total) }, { head: t("Profit"), right: true, cell: (r) => rs(Math.round(r.profit)) }];
  return (
    <div className="space-y-4 md:space-y-5">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 md:gap-5"><Panel title={t("Categories")}><Bars rows={d.categories.map((c) => ({ label: t(c.label), v: c.total, text: rs(c.total) }))} /></Panel><Panel title={t("Sizes")}><Bars rows={d.sizes.slice(0, 9).map((c) => ({ label: c.label, v: c.qty, text: qty(c.qty) }))} /></Panel><Panel title={t("Colours")} className="md:col-span-2 lg:col-span-1"><Bars rows={d.colors.slice(0, 9).map((c) => ({ label: t(c.label), v: c.qty, text: qty(c.qty), color: c.color_hex }))} /></Panel></div>
      <Panel flush title={t("Products")} action={<Save onClick={() => csv("products-sold", ["Product", "Qty", "Sales", "Profit"], d.products.map((p) => [p.label, p.qty, p.total, p.profit.toFixed(2)]))} />}>{!d.products.length ? <Empty title={t("Nothing in these dates.")} /> : <Table rows={d.products} cols={cols} keyOf={(r) => r.label} row={(r) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{r.label}</span><span className="num text-[0.95rem] text-soft">{t("{n} sold", { n: qty(r.qty) })}, {t("profit")} {rs(Math.round(r.profit))}</span></span><span className="num font-semibold">{rs(r.total)}</span></span>} />}</Panel>
    </div>
  );
}
function Gst({ d, span }: { d: { rates: Tax[]; hsn: Tax[]; input: { taxable: number; tax: number } }; span: { from: string } }) {
  const t = useT();
  const out = d.rates.reduce((a, r) => a + r.cgst + r.sgst, 0);
  const base: Col<Tax>[] = [{ head: t("Taxable value"), right: true, cell: (r) => money2(r.taxable) }, { head: "CGST", right: true, cell: (r) => money2(r.cgst) }, { head: "SGST", right: true, cell: (r) => money2(r.sgst) }, { head: t("Total"), right: true, cell: (r) => money2(r.total) }];
  const row = (h: (r: Tax) => string) => (r: Tax) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{h(r)}</span><span className="num text-[0.95rem] text-soft">{t("Taxable value")} {money2(r.taxable)}</span></span><span className="num text-right"><span className="block font-semibold">{money2(r.cgst + r.sgst)}</span><span className="text-[0.95rem] text-soft">GST</span></span></span>;
  return (
    <div className="space-y-4 md:space-y-5">
      <dl className="grid gap-4 border border-line bg-paper p-4 sm:grid-cols-3 md:p-6">{([[t("GST on sales"), out], [t("GST paid on purchases"), d.input.tax], [t("Difference"), out - d.input.tax]] as const).map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="num text-2xl font-semibold">{rs(v)}</dd></div>)}</dl>
      <Panel flush title={t("By GST rate")}>{!d.rates.length ? <Empty title={t("Nothing in these dates.")} /> : <Table rows={d.rates} keyOf={(r) => r.tax_rate} cols={[{ head: t("Rate"), cell: (r) => `${r.tax_rate}%` }, ...base]} row={row((r) => `${r.tax_rate}%`)} />}</Panel>
      <Panel flush title={t("By HSN code")} action={<Save onClick={() => csv(`gst-hsn-${span.from}`, ["HSN", "Unit", "Rate", "Qty", "Taxable", "CGST", "SGST", "Total"], d.hsn.map((r) => [r.hsn ?? "", r.unit ?? "", r.tax_rate, r.qty, r.taxable.toFixed(2), r.cgst.toFixed(2), r.sgst.toFixed(2), r.total.toFixed(2)]))} />}>{d.hsn.length > 0 && <Table rows={d.hsn} keyOf={(r) => `${r.hsn}${r.unit}${r.tax_rate}`} cols={[{ head: "HSN", cell: (r) => <span className="num font-medium">{r.hsn ?? "–"}</span> }, { head: t("Rate"), cell: (r) => `${r.tax_rate}%` }, { head: t("Quantity"), right: true, cell: (r) => `${qty(r.qty)} ${r.unit}` }, ...base]} row={row((r) => `${r.hsn ?? "–"}, ${r.tax_rate}%`)} />}</Panel>
      <p className="text-soft">{t("Returns are already taken off. Show these figures to your accountant before filing.")}</p>
    </div>
  );
}
function StaffTab({ rows }: { rows: { label: string; bills: number; total: number; commission_pct: number; commission: number }[] }) {
  const t = useT();
  return <Panel flush title={t("Sales by staff")} action={<Save onClick={() => csv("sales-by-staff", ["Name", "Bills", "Sales", "Commission"], rows.map((r) => [r.label, r.bills, r.total, r.commission]))} />}>{!rows.length ? <Empty title={t("Nothing in these dates.")} /> : <Table rows={rows} keyOf={(r) => r.label} cols={[{ head: t("Name"), cell: (r) => <span className="font-medium">{r.label}</span> }, { head: t("Bills"), right: true, cell: (r) => r.bills }, { head: t("Sales"), right: true, cell: (r) => rs(r.total) }, { head: t("Commission"), right: true, cell: (r) => (r.commission_pct ? `${rs(r.commission)} (${r.commission_pct}%)` : "–") }]} row={(r) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{r.label}</span><span className="num text-[0.95rem] text-soft">{t("{n} bills", { n: r.bills })}{r.commission > 0 && `, ${t("commission")} ${rs(r.commission)}`}</span></span><span className="num font-semibold">{rs(r.total)}</span></span>} />}</Panel>;
}
function StockTab({ d }: { d: { totals: { qty: number; stock_value: number; retail_value: number }; categories: { label: string; qty: number; stock_value: number; retail_value: number }[]; slow: { label: string; size: string; color: string; sku: string; qty: number; stock_value: number }[] } }) {
  const t = useT();
  return (
    <div className="space-y-4 md:space-y-5">
      <dl className="grid gap-4 border border-line bg-paper p-4 sm:grid-cols-3 md:p-6">{([[t("Stock at cost"), rs(Math.round(d.totals.stock_value))], [t("Stock at selling price"), rs(Math.round(d.totals.retail_value))], [t("Pieces and metres"), qty(d.totals.qty)]] as const).map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="num text-2xl font-semibold">{v}</dd></div>)}</dl>
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5"><Panel title={t("Money in each category")}><Bars rows={d.categories.map((c) => ({ label: t(c.label), v: c.stock_value, text: rs(Math.round(c.stock_value)) }))} /></Panel>
        <Panel flush title={t("Not sold for 45 days")} action={d.slow.length > 0 && <Save onClick={() => csv("slow-stock", ["Item", "Size", "Colour", "SKU", "Qty", "Cost value"], d.slow.map((s) => [s.label, s.size, s.color, s.sku, s.qty, s.stock_value]))} />}>{!d.slow.length ? <p className="p-4 text-soft">{t("Everything has sold recently.")}</p> : <ul className="max-h-120 divide-y divide-line overflow-y-auto">{d.slow.map((s) => <li key={s.sku} className="flex justify-between gap-3 px-4 py-2.5"><span><span className="block font-medium">{s.label}</span><span className="num text-[0.95rem] text-soft">{[s.size, s.color].filter(Boolean).join(", ")}, {t("{n} left", { n: qty(s.qty) })}</span></span><span className="num font-semibold">{rs(s.stock_value)}</span></li>)}</ul>}</Panel></div>
    </div>
  );
}
