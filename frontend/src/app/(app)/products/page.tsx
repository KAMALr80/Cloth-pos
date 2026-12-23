"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Upload } from "lucide-react";
import { useDeferredValue, useRef, useState } from "react";
import { toast } from "sonner";
import { Swatch } from "@/components/Swatch";
import { Button, Empty, Failed, LinkButton, Loading, Page, Pager, Panel, SearchBox, Select, Sheet, Table, Tag, useFail } from "@/components/ui";
import { api, query } from "@/lib/api";
import { csv, qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useLookups, useRefresh, useSession } from "@/lib/session";
import type { Page as P, Product } from "@/lib/types";

export default function Products() {
  const t = useT();
  const { senior, can } = useSession();
  const look = useLookups();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [imp, setImp] = useState(false);
  const r = useQuery({ queryKey: ["products", dq, cat, filter, page], queryFn: () => api<P<Product>>(`/products${query({ q: dq, category_id: cat, filter, page })}`), placeholderData: (p) => p });
  const left = (p: Product) => p.variants.reduce((a, v) => a + v.stock, 0);
  const price = (p: Product) => { const a = p.variants.map((v) => v.price); const lo = Math.min(...a), hi = Math.max(...a); return a.length ? (lo === hi ? rs(lo) : `${rs(lo)} – ${rs(hi)}`) : ""; };
  const sizes = (p: Product) => [...new Set(p.variants.map((v) => v.size))].join(", ");
  const pic = (p: Product, c: string) => <Swatch colors={p.variants.map((v) => v.color_hex)} weave={p.weave} image={p.image} className={`${c} shrink-0 rounded-sm ring-1 ring-black/10`} />;
  const stock = (p: Product) => { const n = left(p); return <Tag tone={n <= 0 ? "bad" : p.variants.some((v) => v.stock <= (v.reorder_level ?? 0)) ? "warn" : "good"}>{n <= 0 ? t("Sold out") : `${qty(n)}${p.unit === "mtr" ? " m" : ""}`}</Tag>; };
  return (
    <Page title={t("Products")} actions={senior && <>{can("import") && <Button kind="line" onClick={() => setImp(true)}><Upload className="size-5" />{t("Import")}</Button>}<LinkButton href="/products/new"><Plus className="size-5" />{t("Add product")}</LinkButton></>}>
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Name, style code or barcode")} className="basis-full sm:max-w-md sm:basis-60" />
        <Select aria-label={t("Category")} className="min-w-36 flex-1 sm:max-w-52" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }}><option value="">{t("All categories")}</option>{look.data?.categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}</Select>
        <Select aria-label={t("Status")} className="min-w-36 flex-1 sm:max-w-44" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}><option value="">{t("On sale")}</option><option value="low">{t("Running low")}</option><option value="inactive">{t("Not on sale")}</option></Select>
      </div>
      <Panel flush>
        {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("No products here")} text={q || cat || filter ? t("Change the search or the filters.") : t("Add them one by one, or import a CSV file from Excel.")} /> : <>
          <Table rows={r.data.data} keyOf={(p) => p.id} href={(p) => `/products/${p.id}`}
            cols={[{ head: t("Product"), cell: (p) => <span className="flex items-center gap-3">{pic(p, "size-11")}<span><span className="block font-medium">{p.name}</span><span className="text-[0.95rem] text-soft">{p.style_code}{p.brand && `, ${p.brand.name}`}</span></span></span> },
              { head: t("Category"), wide: true, cell: (p) => p.category && t(p.category.name) }, { head: t("Sizes"), wide: true, cell: sizes }, { head: t("Price"), right: true, cell: price }, { head: t("Stock"), right: true, cell: stock }]}
            row={(p) => <span className="flex items-center gap-3">{pic(p, "size-14")}<span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-[0.95rem] text-soft">{sizes(p)}</span><span className="num font-semibold">{price(p)}</span></span>{stock(p)}</span>} />
          <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} />
        </>}
      </Panel>
      {imp && <Import onClose={() => setImp(false)} />}
    </Page>
  );
}

const HEAD = ["name", "category", "brand", "gender", "fabric", "size", "color", "color_hex", "barcode", "hsn", "unit", "mrp", "price", "cost", "stock"];
function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  const s = text.replace(/^\ufeff/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { rows[rows.length - 1].push(cell); cell = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows[rows.length - 1].push(cell.replace(/\r$/, ""));
  return rows.filter((r) => r.some((x) => x.trim()));
}
function Import({ onClose }: { onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const file = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const read = async (f?: File) => {
    if (!f) return;
    const [head, ...body] = parseCsv(await f.text());
    const h = (head ?? []).map((x) => x.trim().toLowerCase());
    if (!h.includes("name") || !h.includes("mrp")) { setRows(null); setBad("The first row must have the columns name and mrp. Download the sample to see the format."); return; }
    setBad("");
    setRows(body.map((r) => Object.fromEntries(h.flatMap((k, i) => (HEAD.includes(k) && r[i]?.trim() ? [[k, r[i].trim()]] : [])))));
  };
  return (
    <Sheet title={t("Import products")} onClose={onClose} footer={<Button size="lg" busy={busy} disabled={!rows?.length} onClick={() => { setBusy(true); api<{ added: number }>("/products/import", "POST", { rows }).then((r) => { toast.success(t("{n} products added", { n: r.added })); refresh(); onClose(); }, fail).finally(() => setBusy(false)); }}>{rows ? t("Import {n} rows", { n: rows.length }) : t("Import")}</Button>}>
      <ol className="list-decimal space-y-3 pl-5">
        <li>{t("Download the sample file and open it in Excel.")} <button type="button" className="font-semibold text-indigo underline" onClick={() => csv("products-sample", HEAD, [["Cotton kurta", "Ethnic wear", "Tana Bana", "men", "Cotton", "M", "White", "#F4F2EC", "", "6211", "pcs", 1299, 999, 540, 10], ["Cotton kurta", "Ethnic wear", "Tana Bana", "men", "Cotton", "L", "White", "#F4F2EC", "", "6211", "pcs", 1299, 999, 540, 8]])}>{t("Sample file")}</button></li>
        <li>{t("Write one row for every size and colour. Rows with the same name become one product.")}</li>
        <li>{t("Save as CSV and choose it here. Empty barcodes are made for you.")}</li>
      </ol>
      <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => read(e.target.files?.[0])} />
      <Button kind="line" size="lg" className="mt-5 w-full" onClick={() => file.current?.click()}><Upload className="size-5" />{t("Choose CSV file")}</Button>
      {bad && <p className="mt-3 text-madder">{t(bad)}</p>}
    </Sheet>
  );
}
