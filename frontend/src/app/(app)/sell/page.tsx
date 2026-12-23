"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, ChevronUp, Minus, PauseCircle, Pencil, Plus, ShoppingBag, Trash2, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CustomerPicker } from "@/components/CustomerPicker";
import { OpenRegister } from "@/components/OpenRegister";
import { Scanner } from "@/components/Scanner";
import { Done } from "@/components/sell/Done";
import { PaySheet } from "@/components/sell/PaySheet";
import { VariantSheet } from "@/components/sell/VariantSheet";
import { Swatch } from "@/components/Swatch";
import { Button, cx, Empty, Failed, Field, IconButton, Input, Loading, Num, SearchBox, Select, Sheet, Tag, Total, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { computeBill } from "@/lib/bill";
import { cartData, uuid, useCart, type Cart, type Line } from "@/lib/cart";
import { qty as fq, rs, time } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useCatalog, useLookups, useRefresh, useSession } from "@/lib/session";
import type { Coupon, Product, Sale, Variant } from "@/lib/types";
import { useScanner } from "@/lib/useScanner";

type Held = { id: number; label: string; payload: Cart; total: number; created_at: string; user: string };

export default function Sell() {
  const { shift, settings } = useSession();
  const [sale, setSale] = useState<Sale | null>(null);
  const refresh = useRefresh();
  if (sale) return <Done sale={sale} shop={settings} onNext={() => { setSale(null); refresh(); }} />;
  if (!shift) return <div className="grid min-h-full place-items-center"><div className="w-full"><OpenRegister /><p className="text-center"><Back /></p></div></div>;
  return <Counter onDone={(s) => { useCart.getState().clear(); setSale(s); }} />;
}
function Back() { const t = useT(); return <Link href="/" className="inline-flex min-h-11 items-center font-medium text-indigo hover:underline">{t("Back to home")}</Link>; }

function Counter({ onDone }: { onDone: (s: Sale) => void }) {
  const t = useT();
  const { settings } = useSession();
  const catalog = useCatalog();
  const look = useLookups();
  const cart = useCart();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim().toLowerCase());
  const [cat, setCat] = useState(0);
  const [pick, setPick] = useState<{ p: Product; v?: Variant } | null>(null);
  const [open, setOpen] = useState<"cart" | "pay" | "scan" | "customer" | "held" | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const held = useQuery({ queryKey: ["held"], queryFn: () => api<Held[]>("/held") });
  const refresh = useRefresh();
  const fail = useFail();

  useEffect(() => { document.title = `${t("New bill")} | Thaan POS`; });
  useEffect(() => { if (catalog.data) useCart.getState().sync(catalog.data); }, [catalog.data]);
  useEffect(() => { if (matchMedia("(pointer: fine)").matches) search.current?.focus(); }, []);

  const codes = useMemo(() => {
    const m = new Map<string, { p: Product; v: Variant }>();
    for (const p of catalog.data ?? []) for (const v of p.variants) { m.set(v.barcode.toLowerCase(), { p, v }); m.set(v.sku.toLowerCase(), { p, v }); }
    return m;
  }, [catalog.data]);
  const brands = useMemo(() => new Map(look.data?.categories.map((c) => [c.id, c.name])), [look.data]);
  const list = useMemo(() => {
    const parts = dq.split(/\s+/).filter(Boolean);
    return (catalog.data ?? []).filter((p) => (!cat || p.category_id === cat) && (!parts.length || (() => {
      const hay = `${p.name} ${p.style_code} ${p.brand?.name ?? ""} ${p.fabric ?? ""} ${p.gender} ${brands.get(p.category_id ?? 0) ?? ""} ${p.variants.map((v) => `${v.color} ${v.size}`).join(" ")}`.toLowerCase();
      return parts.every((x) => hay.includes(x));
    })()));
  }, [catalog.data, dq, cat, brands]);

  const bill = useMemo(() => computeBill(cart.lines.map((l) => ({ ...l, price: l.own_price ?? l.price })), { disc_type: cart.disc_type, disc_value: cart.disc_value, coupon: cart.coupon, points: cart.points, settings }), [cart.lines, cart.disc_type, cart.disc_value, cart.coupon, cart.points, settings]);
  const pieces = cart.lines.reduce((a, l) => a + (l.unit === "mtr" ? 1 : l.qty), 0);

  const add = (p: Product, v: Variant, n = 1) => {
    const inCart = useCart.getState().lines.find((l) => l.variant_id === v.id)?.qty ?? 0;
    if (inCart + n > v.stock && !settings.allow_negative_stock) {
      toast.error(v.stock > 0 ? t("Only {n} in stock: {name}", { n: fq(v.stock), name: `${p.name} ${v.size}` }) : t("Sold out: {name}", { name: `${p.name} ${v.size}` }));
      return;
    }
    cart.add(p, v, n);
    toast.success(`${p.name} ${v.size} ${v.color}`, { duration: 1200, id: "added" });
  };
  const scan = (code: string) => {
    const hit = codes.get(code.trim().toLowerCase());
    if (!hit) { toast.error(t("No item has the barcode {code}", { code })); return; }
    if (hit.p.unit === "mtr" || (hit.v.stock <= 0 && !settings.allow_negative_stock)) setPick({ p: hit.p, v: hit.v.stock <= 0 ? hit.v : undefined }); else add(hit.p, hit.v);
  };
  useScanner(scan, open !== "pay" && !pick);

  const tap = (p: Product) => (p.variants.length === 1 && p.unit === "pcs" ? add(p, p.variants[0]) : setPick({ p }));
  const hold = async () => {
    if (!cart.lines.length) { setOpen("held"); return; }
    const s = cartData(useCart.getState());
    try {
      if (s.held_id) await api(`/held/${s.held_id}`, "DELETE");
      await api("/held", "POST", { label: s.customer?.name ?? t("{n} pieces", { n: fq(pieces) }), payload: { ...s, held_id: null }, total: bill.total });
      cart.clear(); setOpen(null); held.refetch(); toast.success(t("Bill put on hold"));
    } catch (e) { fail(e as Error); }
  };
  const pay = () => cart.lines.length && setOpen("pay");
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("[data-sheet]")) return;
      if (e.key === "F2") { e.preventDefault(); search.current?.focus(); }
      if (e.key === "F8") { e.preventDefault(); hold(); }
      if (e.key === "F9") { e.preventDefault(); pay(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const cartView = <CartView bill={bill} onEdit={setEdit} onCustomer={() => setOpen("customer")} onHold={hold} onPay={pay} held={held.data?.length ?? 0} onHeld={() => setOpen("held")} />;
  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-line bg-paper px-3 pt-2.5 md:px-4 md:pt-4">
          <div className="flex gap-1.5 md:gap-2">
            <Link href="/" aria-label={t("Back to home")} className="-ml-1.5 grid size-11 shrink-0 place-items-center text-soft md:hidden"><ArrowLeft className="size-5.5" /></Link>
            <SearchBox inputRef={search} value={q} onChange={setQ} placeholder={t("Search or scan barcode")} onKeyDown={(e) => {
              if (e.key !== "Enter" || !q.trim()) return;
              if (codes.has(q.trim().toLowerCase())) { scan(q); setQ(""); } else if (list.length === 1) { tap(list[0]); setQ(""); }
            }} />
            <Button kind="line" aria-label={t("Scan with camera")} title={t("Scan with camera")} className="px-3" onClick={() => setOpen("scan")}><Camera className="size-5" /></Button>
          </div>
          <div className="no-bar -mx-3 mt-1 flex gap-4 overflow-x-auto px-3 md:mx-0 md:px-0">
            {[{ id: 0, name: t("All") }, ...(look.data?.categories ?? [])].map((c) => (
              <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={cx("h-11 shrink-0 border-b-2 font-medium", cat === c.id ? "border-madder text-ink" : "border-transparent text-soft hover:text-ink")}>{t(c.name)}</button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 md:p-4">
          {catalog.isPending ? <Loading /> : catalog.error ? <Failed error={catalog.error} retry={() => catalog.refetch()} /> : !list.length ? (
            catalog.data.length ? <Empty title={t("Nothing matches this search")} text={t("Try a shorter word, a colour or the style code.")} action={<Button kind="line" onClick={() => { setQ(""); setCat(0); }}>{t("Show everything")}</Button>} />
              : <Empty title={t("No products yet")} text={t("Add your first product, then come back to bill it.")} action={<Link href="/products/new" className="font-semibold text-indigo underline">{t("Add product")}</Link>} />
          ) : (
            <ul className="grid grid-cols-2 gap-3 pb-2 xs:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] md:gap-4">
              {list.map((p) => {
                const left = p.variants.reduce((a, v) => a + v.stock, 0);
                const low = Math.min(...p.variants.map((v) => v.price)), high = Math.max(...p.variants.map((v) => v.price));
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => tap(p)} className={cx("flex h-full w-full flex-col bg-paper text-left ring-1 ring-line hover:ring-2 hover:ring-indigo active:scale-[0.985]", left <= 0 && "opacity-55")}>
                      <Swatch colors={p.variants.map((v) => v.color_hex)} weave={p.weave} image={p.image} pinked={!p.image} className="aspect-[5/3] w-full" />
                      <span className="flex w-full flex-1 flex-col justify-between px-2.5 pt-1.5 pb-2.5">
                        <span className="line-clamp-2 leading-tight font-medium">{p.name}</span>
                        <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2"><span className="num text-lg leading-tight font-semibold">{rs(low)}{high > low && "+"}{p.unit === "mtr" && <span className="text-sm font-normal text-soft"> /m</span>}</span><span className={cx("num text-sm", left <= 0 ? "text-madder" : "text-soft")}>{left > 0 ? t("{n} left", { n: fq(left) }) : t("Sold out")}</span></span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <button type="button" onClick={() => setOpen("cart")} className="pb-safe border-t border-line bg-indigo text-white md:hidden">
          <span className="flex h-16 items-center justify-between gap-3 px-4">
            <span className="flex items-center gap-2.5 font-medium"><ShoppingBag className="size-6" />{cart.lines.length ? t("{n} pieces", { n: fq(pieces) }) : t("Bill is empty")}</span>
            <span className="num flex items-center gap-1.5 text-2xl font-semibold">{rs(bill.total)}<ChevronUp className="size-5" /></span>
          </span>
        </button>
      </div>
      <aside className="hidden w-80 shrink-0 border-l border-line bg-paper md:block lg:w-96" aria-label={t("Current bill")}>{cartView}</aside>

      {open === "cart" && <div className="fixed inset-0 z-40 flex flex-col bg-paper md:hidden"><div className="flex h-14 items-center justify-between border-b border-line pr-1 pl-4"><h2 className="text-xl">{t("Current bill")}</h2><IconButton label={t("Close")} onClick={() => setOpen(null)}><X className="size-5" /></IconButton></div><div className="min-h-0 flex-1">{cartView}</div></div>}
      {pick && <VariantSheet product={catalog.data?.find((p) => p.id === pick.p.id) ?? pick.p} start={pick.v} onAdd={(v, n) => add(pick.p, v, n)} onClose={() => setPick(null)} />}
      {open === "scan" && <Scanner onScan={scan} onClose={() => setOpen(null)} />}
      {open === "customer" && <CustomerPicker onPick={(c) => { cart.set({ customer: c, points: 0 }); setOpen(null); }} onClose={() => setOpen(null)} />}
      {open === "pay" && <PaySheet bill={bill} onClose={() => setOpen(null)} onDone={onDone} onStale={() => { refresh(); setOpen(null); }} />}
      {open === "held" && (
        <Sheet title={t("Bills on hold")} onClose={() => setOpen(null)}>
          {!held.data?.length ? <Empty title={t("No bills on hold")} text={t("When a customer is still choosing, press Hold and serve the next one.")} /> : (
            <ul className="divide-y divide-line">{held.data.map((h) => (
              <li key={h.id} className="flex items-center gap-2 py-2">
                <button type="button" className="min-w-0 flex-1 py-1 text-left" onClick={() => {
                  if (cart.lines.length) { toast.error(t("Finish or hold the current bill first.")); return; }
                  cart.set({ ...h.payload, uuid: uuid(), held_id: h.id }); if (catalog.data) cart.sync(catalog.data); setOpen(null);
                }}><span className="block truncate font-medium">{h.label}</span><span className="num text-soft">{rs(h.total)}, {time(h.created_at)}, {h.user}</span></button>
                <IconButton label={t("Delete")} onClick={() => api(`/held/${h.id}`, "DELETE").then(() => held.refetch(), fail)}><Trash2 className="size-5" /></IconButton>
              </li>))}</ul>)}
        </Sheet>
      )}
      {edit !== null && <LineSheet id={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function CartView({ bill, onEdit, onCustomer, onHold, onPay, held, onHeld }: { bill: ReturnType<typeof computeBill>; onEdit: (id: number) => void; onCustomer: () => void; onHold: () => void; onPay: () => void; held: number; onHeld: () => void }) {
  const t = useT();
  const c = useCart();
  const { settings } = useSession();
  const [extra, setExtra] = useState(false);
  const n = c.lines.length;
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-14 items-center gap-1 border-b border-line pr-1 pl-2">
        <button type="button" onClick={onCustomer} className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 text-left hover:bg-wash">
          <UserRound className="size-5 shrink-0 text-indigo" />
          {c.customer ? <span className="min-w-0"><span className="block truncate leading-tight font-medium">{c.customer.name}</span><span className="num block text-sm leading-tight text-soft">{t("{n} points", { n: c.customer.points })}{c.customer.due > 0 && <span className="text-madder">, {t("{n} due", { n: rs(c.customer.due) })}</span>}</span></span> : <span className="font-medium text-indigo">{t("Add customer")}</span>}
        </button>
        {c.customer && <IconButton label={t("Remove customer")} onClick={() => c.set({ customer: null, points: 0 })}><X className="size-4" /></IconButton>}
        {held > 0 && <Button kind="bare" size="sm" onClick={onHeld}><PauseCircle className="size-4" />{t("On hold")} {held}</Button>}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain">
        {!n && <li className="grid h-full place-items-center px-8 text-center text-soft"><span><ShoppingBag className="mx-auto mb-2 size-8 text-[#a9b4c8]" strokeWidth={1.5} />{t("Scan a tag or tap a product to start the bill.")}</span></li>}
        {c.lines.map((l, i) => <CartLine key={l.variant_id} l={l} row={bill.rows[i]} onEdit={() => onEdit(l.variant_id)} />)}
      </ul>
      <div className="pb-safe border-t border-line">
        <div className="px-4 pt-2">
          {(bill.line_discount > 0 || bill.bill_discount > 0 || bill.coupon_discount > 0 || bill.points > 0) && <Total label={t("Price")}>{rs(bill.gross)}</Total>}
          {bill.line_discount + bill.bill_discount > 0 && <Total label={t("Discount")} tone="text-neem">{rs(-(bill.line_discount + bill.bill_discount))}</Total>}
          {bill.coupon_discount > 0 && <Total label={t("Coupon {c}", { c: c.coupon!.code })} tone="text-neem">{rs(-bill.coupon_discount)}</Total>}
          {bill.points > 0 && <Total label={t("Points used")} tone="text-neem">{rs(-bill.points_discount)}</Total>}
          {settings.gst_enabled && n > 0 && <Total label={t("GST included")}>{rs(bill.tax)}</Total>}
          <button type="button" disabled={!n} onClick={() => setExtra(true)} className="flex min-h-10 w-full items-center gap-2 font-medium text-indigo hover:underline disabled:text-[#8b94a7]"><Pencil className="size-4" />{t("Discount, coupon, points")}</button>
        </div>
        <div className="flex gap-2 p-3 pt-1">
          <Button kind="line" size="lg" className="px-4" onClick={onHold} title="F8" disabled={!n}>{t("Hold")}</Button>
          <button type="button" disabled={!n} title="F9" onClick={onPay} className="flex h-13 flex-1 items-center justify-between gap-2 rounded-md bg-indigo px-4 text-lg font-semibold text-white hover:bg-vat disabled:bg-[#9aa8c9]"><span>{t("Take payment")}</span><span className="num text-xl">{rs(bill.total)}</span></button>
        </div>
      </div>
      {extra && <ExtraSheet bill={bill} onClose={() => setExtra(false)} />}
    </div>
  );
}

function CartLine({ l, row, onEdit }: { l: Line; row?: { net: number; discount: number }; onEdit: () => void }) {
  const t = useT();
  const c = useCart();
  const { settings } = useSession();
  const more = l.qty + 1 <= l.stock || settings.allow_negative_stock;
  return (
    <li className="px-3 py-2.5">
      <button type="button" onClick={onEdit} className="flex w-full items-start gap-2.5 text-left" title={t("Change quantity or discount")}>
        <Swatch colors={[l.color_hex]} weave={l.weave} className="mt-0.5 size-10 shrink-0 rounded-sm ring-1 ring-black/10" />
        <span className="min-w-0 flex-1"><span className="line-clamp-2 leading-tight font-medium">{l.name}</span><span className="block text-[0.95rem] text-soft">{[l.size, l.color].filter(Boolean).join(", ")}</span></span>
        <span className="num text-right font-semibold">{rs(row?.net ?? 0)}{!!row?.discount && <span className="block text-sm font-normal text-soft line-through">{rs(row.net + row.discount)}</span>}</span>
      </button>
      <div className="mt-1.5 flex items-center justify-between pl-12.5">
        {l.unit === "mtr" ? <button type="button" onClick={onEdit} className="num h-9 rounded-md border border-line px-3 font-medium">{fq(l.qty)} m</button> : (
          <span className="inline-flex h-10 items-center rounded-md border border-line">
            <button type="button" aria-label={t("One less")} className="grid h-full w-10 place-items-center text-indigo" onClick={() => (l.qty > 1 ? c.line(l.variant_id, { qty: l.qty - 1 }) : c.remove(l.variant_id))}><Minus className="size-4" /></button>
            <span className="num min-w-7 text-center font-semibold">{fq(l.qty)}</span>
            <button type="button" aria-label={t("One more")} disabled={!more} className="grid h-full w-10 place-items-center text-indigo disabled:text-[#a9b4c8]" onClick={() => c.line(l.variant_id, { qty: l.qty + 1 })}><Plus className="size-4" /></button>
          </span>)}
        {l.qty > l.stock && !settings.allow_negative_stock && <Tag tone="bad">{t("Only {n} left", { n: fq(l.stock) })}</Tag>}
        <IconButton label={t("Remove")} className="size-10" onClick={() => c.remove(l.variant_id)}><Trash2 className="size-4.5" /></IconButton>
      </div>
    </li>
  );
}

function DiscountBox({ type, value, onChange }: { type: "pct" | "amt"; value: number; onChange: (t: "pct" | "amt", v: number) => void }) {
  const t = useT();
  return (
    <div className="flex gap-2">
      <Num value={value || null} placeholder="0" onValue={(v) => onChange(type, type === "pct" ? Math.min(100, v ?? 0) : v ?? 0)} aria-label={t("Discount")} />
      <div className="flex rounded-md border border-[#c3ccda] p-0.5">{(["pct", "amt"] as const).map((k) => <button key={k} type="button" aria-pressed={k === type} onClick={() => onChange(k, value)} className={cx("w-11 rounded-sm font-semibold", k === type ? "bg-indigo text-white" : "text-soft")}>{k === "pct" ? "%" : "₹"}</button>)}</div>
    </div>
  );
}

function LineSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useT();
  const c = useCart();
  const { senior } = useSession();
  const l = c.lines.find((x) => x.variant_id === id);
  if (!l) return null;
  return (
    <Sheet title={l.name} onClose={onClose} footer={<><Button kind="line" size="lg" onClick={() => { c.remove(id); onClose(); }}>{t("Remove")}</Button><Button size="lg" onClick={onClose}>{t("Done")}</Button></>}>
      <div className="space-y-4">
        <p className="text-soft">{[l.size, l.color].filter(Boolean).join(", ")}, MRP {rs(l.mrp)}</p>
        <Field label={l.unit === "mtr" ? t("Metres") : t("Quantity")} hint={t("{n} left", { n: fq(l.stock) })}><Num value={l.qty} onValue={(v) => v && c.line(id, { qty: l.unit === "pcs" ? Math.max(1, Math.floor(v)) : v })} /></Field>
        <div><span className="mb-1 block text-[0.95rem] font-medium">{t("Discount on this item")}</span><DiscountBox type={l.disc_type} value={l.disc_value} onChange={(disc_type, disc_value) => c.line(id, { disc_type, disc_value })} /></div>
        {senior && <Field label={t("Selling price")} hint={t("Only for this bill. The tag price is {p}.", { p: rs(l.price) })}><Num value={l.own_price ?? l.price} onValue={(v) => c.line(id, { own_price: v === null || v === l.price ? undefined : v })} /></Field>}
      </div>
    </Sheet>
  );
}

function ExtraSheet({ bill, onClose }: { bill: ReturnType<typeof computeBill>; onClose: () => void }) {
  const t = useT();
  const c = useCart();
  const fail = useFail();
  const { settings, senior, can } = useSession();
  const look = useLookups();
  const [code, setCode] = useState(c.coupon?.code ?? "");
  const apply = () => api<Coupon>(`/coupons/check?code=${encodeURIComponent(code)}`).then((x) => {
    if (bill.subtotal < x.min_bill) { toast.error(t("This coupon needs a bill of at least {n}.", { n: rs(x.min_bill) })); return; }
    c.set({ coupon: x }); toast.success(t("Coupon added"));
  }, fail);
  const max = c.customer ? Math.min(c.customer.points, Math.floor(bill.subtotal / settings.point_value)) : 0;
  return (
    <Sheet title={t("Discount, coupon, points")} onClose={onClose} footer={<Button size="lg" onClick={onClose}>{t("Done")}, {rs(bill.total)}</Button>}>
      <div className="space-y-5">
        <div><span className="mb-1 block text-[0.95rem] font-medium">{t("Discount on whole bill")}</span><DiscountBox type={c.disc_type} value={c.disc_value} onChange={(disc_type, disc_value) => c.set({ disc_type, disc_value })} />{!senior && <span className="mt-1 block text-sm text-soft">{t("You can give up to {n}%.", { n: settings.cashier_max_discount })}</span>}</div>
        {can("coupons") && <div><span className="mb-1 block text-[0.95rem] font-medium">{t("Coupon")}</span>
          <div className="flex gap-2"><Input aria-label={t("Coupon")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} disabled={!!c.coupon} />{c.coupon ? <Button kind="line" onClick={() => { c.set({ coupon: null }); setCode(""); }}>{t("Remove")}</Button> : <Button kind="line" disabled={!code} onClick={apply}>{t("Apply")}</Button>}</div></div>}
        <div><span className="mb-1 block text-[0.95rem] font-medium">{t("Loyalty points")}</span>
          {!c.customer ? <p className="text-soft">{t("Add the customer to use points.")}</p> : max < settings.min_redeem_points ? <p className="text-soft">{t("{n} points. At least {m} are needed.", { n: c.customer.points, m: settings.min_redeem_points })}</p>
            : <div className="flex items-center gap-3"><Num aria-label={t("Loyalty points")} value={c.points || null} placeholder="0" onValue={(v) => c.set({ points: Math.min(max, Math.floor(v ?? 0)) })} /><Button kind="line" onClick={() => c.set({ points: max })}>{t("Use all {n}", { n: max })}</Button></div>}</div>
        <Field label={t("Salesperson")}><Select value={c.salesperson_id ?? ""} onChange={(e) => c.set({ salesperson_id: Number(e.target.value) || null })}><option value="">{t("Not set")}</option>{look.data?.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t("Note on bill")}><Input maxLength={200} value={c.note} onChange={(e) => c.set({ note: e.target.value })} /></Field>
      </div>
    </Sheet>
  );
}
