"use client";

import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Plus, Tags, Trash2, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Swatch } from "@/components/Swatch";
import { Area, Button, Check, cx, Failed, Field, IconButton, Input, LinkButton, Loading, Num, Page, Panel, Select, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useLookups, useRefresh, useSession } from "@/lib/session";
import type { Product, Variant, Weave } from "@/lib/types";

const SIZES: Record<string, string[]> = { "S to XXL": ["S", "M", "L", "XL", "XXL"], "Waist 28 to 38": ["28", "30", "32", "34", "36", "38"], Kids: ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y"], "One size": ["Free"] };
const COLORS: [string, string][] = [["White", "#F4F2EC"], ["Black", "#23252B"], ["Navy", "#1F2F56"], ["Sky", "#8FB8DE"], ["Indigo", "#2F4A86"], ["Red", "#B4233C"], ["Maroon", "#7B1E33"], ["Rani pink", "#C22367"], ["Peach", "#F0B79B"], ["Haldi", "#E0A32E"], ["Rust", "#A9502B"], ["Cream", "#EADFC6"], ["Khaki", "#B79F74"], ["Olive", "#6B7043"], ["Bottle green", "#1E5A46"], ["Mint", "#A5D2BC"], ["Lavender", "#A897CB"], ["Grey", "#8C929C"]];
const WEAVES: [Weave, string][] = [["plain", "Plain"], ["twill", "Twill / denim"], ["check", "Checks"], ["stripe", "Stripes"], ["print", "Printed"], ["zari", "Zari / embroidered"]];
type Row = { id?: number; size: string; color: string; color_hex: string; barcode: string; mrp: number | null; price: number | null; cost: number | null; stock: number | null; reorder_level: number | null };
type Form = Pick<Product, "name" | "style_code" | "gender" | "weave" | "unit" | "tax_mode" | "tax_rate"> & { category: string; brand: string; fabric: string; fit: string; hsn: string; description: string; is_active: boolean };
const BLANK: Form = { name: "", style_code: "", gender: "men", weave: "plain", unit: "pcs", tax_mode: "apparel", tax_rate: 5, category: "", brand: "", fabric: "", fit: "", hsn: "", description: "", is_active: true };

/** Phone photos are huge. A tile needs 1000 pixels, and small files keep the billing screen fast. */
async function shrink(file: File): Promise<File> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("photo");
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const { senior } = useSession();
  const fresh = id === "new";
  const r = useQuery({ queryKey: ["product", id], queryFn: () => api<Product>(`/products/${id}`), enabled: !fresh });
  if (!fresh && r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  return senior ? <Editor key={r.dataUpdatedAt} p={fresh ? undefined : r.data} /> : <View p={r.data!} />;
}

function View({ p }: { p: Product }) {
  const t = useT();
  return (
    <Page title={p.name} back="/products">
      <Panel flush><ul className="divide-y divide-line">{p.variants.map((v) => <li key={v.id} className="flex items-center gap-3 px-4 py-2.5"><Swatch colors={[v.color_hex]} weave={p.weave} className="size-10 rounded-sm" /><span className="flex-1"><span className="block font-medium">{v.size}, {v.color}</span><span className="num text-soft">{v.barcode}</span></span><span className="text-right"><span className="num block font-semibold">{rs(v.price)}</span><span className="num text-soft">{t("{n} left", { n: qty(v.stock) })}</span></span></li>)}</ul></Panel>
    </Page>
  );
}

function Editor({ p }: { p?: Product }) {
  const t = useT();
  const fail = useFail();
  const router = useRouter();
  const refresh = useRefresh();
  const look = useLookups();
  const [f, setF] = useState<Form>(p ? { ...BLANK, ...Object.fromEntries(Object.entries(p).filter(([k, v]) => k in BLANK && v !== null)), category: p.category?.name ?? "", brand: p.brand?.name ?? "" } as Form : BLANK);
  const [rows, setRows] = useState<Row[]>(p?.variants.map((v: Variant) => ({ id: v.id, size: v.size, color: v.color, color_hex: v.color_hex, barcode: v.barcode, mrp: v.mrp, price: v.price, cost: v.cost ?? 0, stock: v.stock, reorder_level: v.reorder_level ?? 2 })) ?? []);
  const [sizes, setSizes] = useState<string[]>([]);
  const [colors, setColors] = useState<[string, string][]>([]);
  const [own, setOwn] = useState({ size: "", color: "", hex: "#7a5c99" });
  const [all, setAll] = useState<{ mrp: number | null; price: number | null; cost: number | null; stock: number | null }>({ mrp: null, price: null, cost: null, stock: null });
  const [busy, setBusy] = useState(false);
  const pic = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<File | null>(null);
  const put = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  const toggle = (s: string) => setSizes(sizes.includes(s) ? sizes.filter((x) => x !== s) : [...sizes, s]);
  const metre = f.unit === "mtr";

  const make = () => {
    const S = sizes.length ? sizes : ["Free"], C = colors.length ? colors : [["", "#8A94A6"] as [string, string]];
    const add = C.flatMap(([color, color_hex]) => S.map((size) => ({ size, color, color_hex, barcode: "", mrp: all.mrp, price: all.price ?? all.mrp, cost: all.cost, stock: all.stock, reorder_level: metre ? 15 : 2 })))
      .filter((n) => !rows.some((r) => r.size === n.size && r.color === n.color));
    if (!add.length) { toast.error(t("These sizes and colours are already in the list.")); return; }
    setRows([...rows, ...add]); setSizes([]); setColors([]);
  };
  const edit = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rows.length) { toast.error(t("Add at least one size and colour.")); return; }
    setBusy(true);
    try {
      const body = { ...f, variants: rows.map((r) => ({ ...r, stock: r.id ? undefined : r.stock ?? 0, barcode: r.barcode || null, cost: r.cost ?? 0, reorder_level: r.reorder_level ?? 0 })) };
      const saved = await api<Product>(p ? `/products/${p.id}` : "/products", p ? "PUT" : "POST", body);
      if (image) { const d = new FormData(); d.append("image", image); await api(`/products/${saved.id}/image`, "POST", d).catch(fail); }
      toast.success(t("Product saved"));
      refresh();
      if (!p) router.replace(`/products/${saved.id}`);
    } catch (x) { fail(x as Error); } finally { setBusy(false); }
  };

  return (
    <Page title={p ? p.name : t("Add product")} back="/products" actions={p && <LinkButton kind="line" href={`/labels?product=${p.id}`}><Tags className="size-5" />{t("Print labels")}</LinkButton>}>
      <form onSubmit={save} className="space-y-4 md:space-y-5">
        <Panel title={t("Details")}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("Product name")} className="sm:col-span-2"><Input required maxLength={160} value={f.name} onChange={(e) => put("name", e.target.value)} /></Field>
            <Field label={t("Style code")}><Input maxLength={40} placeholder={t("Made for you if empty")} value={f.style_code} onChange={(e) => put("style_code", e.target.value)} /></Field>
            <Field label={t("Sold by")}><Select value={f.unit} disabled={!!p} onChange={(e) => { const unit = e.target.value as "pcs" | "mtr"; setF({ ...f, unit, tax_mode: unit === "mtr" ? "fixed" : "apparel" }); }}><option value="pcs">{t("Piece")}</option><option value="mtr">{t("Metre")}</option></Select></Field>
            <Field label={t("Category")}><Input list="cats" maxLength={80} value={f.category} onChange={(e) => put("category", e.target.value)} /></Field>
            <Field label={t("Brand")}><Input list="brands" maxLength={80} value={f.brand} onChange={(e) => put("brand", e.target.value)} /></Field>
            <Field label={t("For")}><Select value={f.gender} onChange={(e) => put("gender", e.target.value)}>{[["men", "Men"], ["women", "Women"], ["boys", "Boys"], ["girls", "Girls"], ["unisex", "Everyone"]].map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select></Field>
            <Field label={t("Fabric")}><Input maxLength={60} value={f.fabric} onChange={(e) => put("fabric", e.target.value)} /></Field>
            <Field label={t("Pattern")}><Select value={f.weave} onChange={(e) => put("weave", e.target.value as Weave)}>{WEAVES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select></Field>
            <Field label={t("HSN code")}><Input inputMode="numeric" pattern="\d{4,8}" title={t("4 to 8 digits")} value={f.hsn} onChange={(e) => put("hsn", e.target.value.replace(/\D/g, "").slice(0, 8))} /></Field>
            <Field label="GST"><Select value={f.tax_mode === "apparel" ? "apparel" : String(f.tax_rate)} onChange={(e) => setF({ ...f, tax_mode: e.target.value === "apparel" ? "apparel" : "fixed", tax_rate: e.target.value === "apparel" ? 5 : +e.target.value })}><option value="apparel">{t("Clothes: by price")}</option>{[0, 5, 12, 18].concat([0, 5, 12, 18].includes(+f.tax_rate) ? [] : [+f.tax_rate]).map((x) => <option key={x} value={x}>{x}%</option>)}</Select></Field>
            <div className="flex items-end gap-3">
              <button type="button" onClick={() => pic.current?.click()} className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md border border-dashed border-[#9aa8c2] px-3 font-medium text-indigo hover:bg-wash"><ImagePlus className="size-5 shrink-0" /><span className="truncate">{image ? image.name : p?.image ? t("Change photo") : t("Add photo")}</span></button>
              <input ref={pic} type="file" accept="image/*" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (!x) return; setBusy(true); shrink(x).then(setImage, () => toast.error(t("This photo could not be read. Try a JPG or PNG."))).finally(() => setBusy(false)); }} />
            </div>
            <Field label={t("Description")} className="sm:col-span-2 lg:col-span-4"><Area rows={2} maxLength={2000} value={f.description} onChange={(e) => put("description", e.target.value)} /></Field>
          </div>
          <datalist id="cats">{look.data?.categories.map((c) => <option key={c.id} value={c.name} />)}</datalist><datalist id="brands">{look.data?.brands.map((c) => <option key={c.id} value={c.name} />)}</datalist>
          {p && <Check label={t("On sale")} hint={t("Turn off to hide it from billing. Old bills stay.")} checked={f.is_active} onChange={(v) => put("is_active", v)} />}
        </Panel>

        <Panel title={t("Add sizes and colours")}>
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2">{metre ? t("Width") : t("Sizes")}</h3>
              {!metre && <div className="mb-3 flex flex-wrap gap-2">{Object.entries(SIZES).map(([k, v]) => <Button key={k} kind="line" size="sm" onClick={() => setSizes([...new Set([...sizes, ...v])])}>{t(k)}</Button>)}</div>}
              <div className="flex flex-wrap items-center gap-2">
                {sizes.map((s) => <button key={s} type="button" onClick={() => toggle(s)} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-vat px-3 font-semibold text-white" aria-label={t("Remove {n}", { n: s })}>{s}<X className="size-4" /></button>)}
                <span className="flex gap-1"><Input className="w-28" maxLength={20} placeholder={metre ? "58 in" : t("Other size")} aria-label={t("Other size")} value={own.size} onChange={(e) => setOwn({ ...own, size: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (own.size.trim()) { toggle(own.size.trim()); setOwn({ ...own, size: "" }); } } }} /><IconButton label={t("Add size")} onClick={() => { if (own.size.trim()) { toggle(own.size.trim()); setOwn({ ...own, size: "" }); } }}><Plus className="size-5" /></IconButton></span>
              </div>
            </div>
            <div>
              <h3 className="mb-2">{t("Colours")}</h3>
              <div className="flex flex-wrap gap-1.5">
                {[...COLORS, ...colors.filter((c) => !COLORS.some((x) => x[0] === c[0]))].map(([n, h]) => { const on = colors.some((c) => c[0] === n); return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => setColors(on ? colors.filter((c) => c[0] !== n) : [...colors, [n, h]])} className={cx("flex h-10 items-center gap-2 rounded-md border pr-2.5 pl-1.5", on ? "border-indigo bg-wash font-semibold" : "border-line")}><span className="size-6 rounded-sm ring-1 ring-black/15" style={{ background: h }} />{t(n)}</button>); })}
              </div>
              <div className="mt-2 flex gap-2"><input type="color" aria-label={t("Colour shade")} value={own.hex} onChange={(e) => setOwn({ ...own, hex: e.target.value })} className="h-11 w-13 rounded-md border border-line bg-paper p-1" /><Input className="max-w-44" maxLength={40} placeholder={t("Other colour")} aria-label={t("Other colour")} value={own.color} onChange={(e) => setOwn({ ...own, color: e.target.value })} /><Button kind="line" disabled={!own.color.trim()} onClick={() => { setColors([...colors.filter((c) => c[0] !== own.color.trim()), [own.color.trim(), own.hex]]); setOwn({ ...own, color: "" }); }}>{t("Add")}</Button></div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 items-end gap-3 border-t border-line pt-4 sm:grid-cols-4 lg:grid-cols-5">
            <Field label="MRP"><Num value={all.mrp} onValue={(v) => setAll({ ...all, mrp: v })} /></Field><Field label={t("Selling price")}><Num value={all.price} onValue={(v) => setAll({ ...all, price: v })} /></Field>
            <Field label={t("Cost without GST")}><Num value={all.cost} onValue={(v) => setAll({ ...all, cost: v })} /></Field><Field label={t("Stock of each")}><Num value={all.stock} onValue={(v) => setAll({ ...all, stock: v })} /></Field>
            <Button className="col-span-2 sm:col-span-4 lg:col-span-1" onClick={make}>{t("Add {n} to list", { n: Math.max(1, sizes.length) * Math.max(1, colors.length) })}</Button>
          </div>
        </Panel>

        {rows.length > 0 && (
          <Panel flush title={t("Sizes and prices ({n})", { n: rows.length })}>
            <div className="hidden grid-cols-[minmax(8rem,1.4fr)_minmax(8rem,1.3fr)_repeat(5,minmax(4.5rem,1fr))_2.75rem] gap-2 border-b border-line px-4 py-2 text-[0.95rem] text-soft lg:grid"><span>{t("Size, colour")}</span><span>{t("Barcode")}</span><span>MRP</span><span>{t("Selling price")}</span><span>{t("Cost")}</span><span>{t("Stock")}</span><span>{t("Low at")}</span><span /></div>
            <ul className="divide-y divide-line">{rows.map((r, i) => (
              <li key={r.id ?? `${r.size}|${r.color}`} className="relative grid grid-cols-3 gap-2 px-4 py-3 lg:grid-cols-[minmax(8rem,1.4fr)_minmax(8rem,1.3fr)_repeat(5,minmax(4.5rem,1fr))_2.75rem] lg:items-center lg:py-2">
                <span className="col-span-3 flex items-center gap-2.5 pr-12 lg:col-span-1 lg:pr-0"><Swatch colors={[r.color_hex]} weave={f.weave} className="size-9 shrink-0 rounded-sm ring-1 ring-black/10" /><span className="leading-tight"><b className="font-semibold">{r.size}</b>{r.color && <span className="block text-soft">{t(r.color)}</span>}</span></span>
                <Cell label={t("Barcode")} className="col-span-3 lg:col-span-1"><Input maxLength={40} placeholder={t("Automatic")} value={r.barcode} onChange={(e) => edit(i, { barcode: e.target.value })} /></Cell>
                <Cell label="MRP"><Num required value={r.mrp} onValue={(mrp) => edit(i, { mrp })} /></Cell><Cell label={t("Selling price")}><Num required value={r.price} onValue={(price) => edit(i, { price })} /></Cell><Cell label={t("Cost")}><Num value={r.cost} onValue={(cost) => edit(i, { cost })} /></Cell>
                <Cell label={t("Stock")}><Num value={r.stock} disabled={!!r.id} title={r.id ? t("Change stock from the Stock screen") : undefined} onValue={(stock) => edit(i, { stock })} /></Cell><Cell label={t("Low at")}><Num value={r.reorder_level} onValue={(reorder_level) => edit(i, { reorder_level })} /></Cell>
                <IconButton label={t("Remove")} className="absolute top-2 right-2 lg:static" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="size-5" /></IconButton>
              </li>))}</ul>
          </Panel>
        )}
        <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-line bg-paper px-4 py-3 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0"><Button type="submit" size="lg" busy={busy} className="w-full md:w-auto">{t("Save product")}</Button></div>
      </form>
    </Page>
  );
}
const Cell = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => <label className={cx("block min-w-0", className)}><span className="mb-0.5 block text-sm text-soft lg:sr-only">{label}</span>{children}</label>;
