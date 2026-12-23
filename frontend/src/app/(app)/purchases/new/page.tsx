"use client";

import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ItemPicker } from "@/components/ItemPicker";
import { SupplierForm } from "@/components/SupplierForm";
import { Button, Empty, Field, IconButton, Input, Num, Page, Panel, Select, Total, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { daysAgo, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useCatalog, useRefresh } from "@/lib/session";
import type { Product, Supplier, Variant } from "@/lib/types";
import { useScanner } from "@/lib/useScanner";

type Row = { p: Product; v: Variant; qty: number | null; cost: number | null; price: number | null };
export default function NewPurchase() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const router = useRouter();
  const catalog = useCatalog();
  const sups = useQuery({ queryKey: ["suppliers"], queryFn: () => api<Supplier[]>("/suppliers") });
  const [rows, setRows] = useState<Row[]>([]);
  const [f, setF] = useState({ supplier_id: "", bill_no: "", bill_date: daysAgo(0), note: "", method: "bank" });
  const [tax, setTax] = useState("5");
  const [paid, setPaid] = useState<number | null>(null);
  const [add, setAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const codes = useMemo(() => new Map((catalog.data ?? []).flatMap((p) => p.variants.map((v) => [v.barcode, { p, v }] as const))), [catalog.data]);
  const pick = (p: Product, v: Variant) => setRows((r) => (r.some((x) => x.v.id === v.id) ? r.map((x) => (x.v.id === v.id ? { ...x, qty: (x.qty ?? 0) + 1 } : x)) : [...r, { p, v, qty: 1, cost: v.cost ?? 0, price: v.price }]));
  useScanner((c) => { const h = codes.get(c); if (h) pick(h.p, h.v); else toast.error(t("No item has the barcode {code}", { code: c })); });
  const edit = (id: number, x: Partial<Row>) => setRows(rows.map((r) => (r.v.id === id ? { ...r, ...x } : r)));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const sub = r2(rows.reduce((a, r) => a + r2((r.qty ?? 0) * (r.cost ?? 0)), 0)), gst = r2(rows.reduce((a, r) => a + r2((r2((r.qty ?? 0) * (r.cost ?? 0)) * +tax) / 100), 0)), total = r2(sub + gst);
  const save = () => {
    setBusy(true);
    api("/purchases", "POST", { ...f, paid: paid ?? 0, items: rows.map((r) => ({ variant_id: r.v.id, qty: r.qty, cost: r.cost ?? 0, tax_rate: +tax, price: r.price !== r.v.price ? r.price : null })) })
      .then(() => { toast.success(t("Purchase saved, stock updated")); refresh(); router.push("/purchases"); }, fail).finally(() => setBusy(false));
  };
  return (
    <Page title={t("Add purchase")} back="/purchases">
      <div className="grid items-start gap-4 lg:grid-cols-[1.9fr_1fr] lg:gap-5">
        <Panel title={t("Goods received")}>
          <ItemPicker onPick={pick} />
          {!rows.length ? <Empty title={t("Scan or search the items that came")} text={t("A new design? Add it under Products first.")} /> : <ul className="mt-3 divide-y divide-line">{rows.map((r) => (
            <li key={r.v.id} className="py-3"><div className="flex items-center justify-between gap-2"><span className="min-w-0"><span className="block truncate font-medium">{r.p.name}</span><span className="text-[0.95rem] text-soft">{[r.v.size, r.v.color].filter(Boolean).join(", ")}</span></span><span className="flex items-center"><span className="num font-semibold">{rs((r.qty ?? 0) * (r.cost ?? 0))}</span><IconButton label={t("Remove")} onClick={() => setRows(rows.filter((x) => x !== r))}><Trash2 className="size-5" /></IconButton></span></div>
              <div className="mt-1 grid grid-cols-3 gap-2"><Field label={r.p.unit === "mtr" ? t("Metres") : t("Quantity")}><Num value={r.qty} onValue={(qty) => edit(r.v.id, { qty })} /></Field><Field label={t("Cost")}><Num value={r.cost} onValue={(cost) => edit(r.v.id, { cost })} /></Field><Field label={t("Selling price")}><Num value={r.price} onValue={(price) => edit(r.v.id, { price })} /></Field></div></li>))}</ul>}
        </Panel>
        <Panel title={t("Supplier's bill")}>
          <div className="space-y-4">
            <div className="flex items-end gap-2"><Field label={t("Supplier")} className="flex-1"><Select value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })}><option value="">{t("Choose")}</option>{sups.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field><Button kind="line" onClick={() => setAdd(true)}>{t("New")}</Button></div>
            <div className="grid grid-cols-2 gap-3"><Field label={t("Bill number")}><Input maxLength={40} value={f.bill_no} onChange={(e) => setF({ ...f, bill_no: e.target.value })} /></Field><Field label={t("Bill date")}><Input type="date" value={f.bill_date} onChange={(e) => setF({ ...f, bill_date: e.target.value })} /></Field></div>
            <Field label={t("GST on this bill")}><Select value={tax} onChange={(e) => setTax(e.target.value)}>{[0, 5, 12, 18].map((x) => <option key={x} value={x}>{x}%</option>)}</Select></Field>
            <div className="border-y border-line py-2"><Total label={t("Without GST")}>{rs(sub)}</Total><Total label="GST">{rs(gst)}</Total><Total label={t("Total")} strong>{rs(total)}</Total></div>
            <div className="grid grid-cols-2 gap-3"><Field label={t("Paid now")}><Num value={paid} placeholder="0" onValue={setPaid} /></Field><Field label={t("Paid by")}><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="bank">{t("Bank transfer")}</option><option value="cash">{t("Cash from register")}</option><option value="upi">{t("UPI")}</option></Select></Field></div>
            <Button size="lg" className="w-full" busy={busy} disabled={!f.supplier_id || !rows.length || rows.some((r) => !r.qty)} onClick={save}>{t("Save purchase")}</Button>
          </div>
        </Panel>
      </div>
      {add && <SupplierForm s={{}} onClose={() => setAdd(false)} onSaved={(s) => setF({ ...f, supplier_id: String(s.id) })} />}
    </Page>
  );
}
