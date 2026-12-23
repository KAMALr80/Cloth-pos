"use client";

import { useQuery } from "@tanstack/react-query";
import { Printer, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ItemPicker } from "@/components/ItemPicker";
import { Button, Empty, Field, IconButton, Num, Page, Panel, Select } from "@/components/ui";
import { qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { openPrint } from "@/lib/print";
import { useCatalog } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";

export default function Labels() {
  const t = useT();
  const pid = Number(useSearchParams().get("product"));
  const catalog = useCatalog();
  const [rows, setRows] = useState<{ p: Product; v: Variant; n: number }[]>([]);
  const [size, setSize] = useState("50x25");
  const [seeded, setSeeded] = useState(false);
  if (!seeded && catalog.data) {
    setSeeded(true);
    const p = pid ? catalog.data.find((x) => x.id === pid) : undefined;
    if (p) setRows(p.variants.map((v) => ({ p, v, n: p.unit === "mtr" ? 1 : Math.max(0, Math.floor(v.stock)) })));
  }
  useEffect(() => { document.title = `${t("Labels")} | Thaan POS`; });
  const total = rows.reduce((a, r) => a + r.n, 0);
  const print = () => { try { localStorage.setItem("thaan-labels", JSON.stringify({ size, rows: rows.filter((r) => r.n > 0).map((r) => ({ name: r.p.name, size: r.v.size, color: r.v.color, code: r.v.barcode, mrp: r.v.mrp, price: r.v.price, n: r.n })) })); openPrint("/print/labels?auto=1"); } catch { /* private mode without storage */ } };
  return (
    <Page title={t("Barcode labels")}>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1"><span className="mb-1 block text-[0.95rem] font-medium">{t("Add items")}</span><ItemPicker onPick={(p, v) => setRows((r) => (r.some((x) => x.v.id === v.id) ? r : [{ p, v, n: 1 }, ...r]))} /></div>
        <Field label={t("Label size")} className="w-full sm:w-60"><Select value={size} onChange={(e) => setSize(e.target.value)}><option value="50x25">{t("Roll, 50 × 25 mm")}</option><option value="38x25">{t("Roll, 38 × 25 mm")}</option><option value="a4">{t("A4 sheet, 24 labels")}</option></Select></Field>
        <Button size="lg" className="w-full sm:w-auto" disabled={!total} onClick={print}><Printer className="size-5" />{t("Print {n} labels", { n: total })}</Button>
      </div>
      <Panel flush>{!rows.length ? <Empty title={t("Choose what to label")} text={t("Search an item above, or press Print labels on a product.")} /> : <ul className="divide-y divide-line">{rows.map((r) => <li key={r.v.id} className="flex items-center gap-3 px-4 py-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.p.name}</span><span className="num text-[0.95rem] text-soft">{[r.v.size, r.v.color].filter(Boolean).join(", ")}, {rs(r.v.price)}, {t("{n} left", { n: qty(r.v.stock) })}</span></span><div className="w-20"><Num aria-label={t("Labels")} value={r.n} onValue={(n) => setRows(rows.map((x) => (x === r ? { ...x, n: Math.min(500, Math.floor(n ?? 0)) } : x)))} /></div><IconButton label={t("Remove")} onClick={() => setRows(rows.filter((x) => x !== r))}><Trash2 className="size-5" /></IconButton></li>)}</ul>}</Panel>
      <p className="mt-3 text-soft">{t("In the print window set the scale to 100% and margins to none, then scan one label to check it.")}</p>
    </Page>
  );
}
