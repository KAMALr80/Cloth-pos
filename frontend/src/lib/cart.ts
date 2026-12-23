import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Coupon, Customer, Product, Variant } from "./types";

export type Line = {
  variant_id: number; name: string; size: string; color: string; color_hex: string; weave: Product["weave"]; unit: "pcs" | "mtr"; stock: number;
  mrp: number; price: number; own_price?: number; tax_mode: string; tax_rate: number; qty: number; disc_type: "pct" | "amt"; disc_value: number;
};
export type Cart = {
  uuid: string; lines: Line[]; customer: Customer | null; disc_type: "pct" | "amt"; disc_value: number; coupon: Coupon | null; points: number;
  salesperson_id: number | null; held_id: number | null; note: string;
};
/** crypto.randomUUID needs https; a phone on the shop Wi-Fi uses plain http. */
export const uuid = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));

const empty = (): Cart => ({ uuid: uuid(), lines: [], customer: null, disc_type: "pct", disc_value: 0, coupon: null, points: 0, salesperson_id: null, held_id: null, note: "" });

type Store = Cart & {
  add: (p: Product, v: Variant, qty?: number) => void;
  line: (id: number, patch: Partial<Line>) => void;
  remove: (id: number) => void;
  set: (patch: Partial<Cart>) => void;
  sync: (catalog: Product[]) => void;
  clear: () => void;
};

export const useCart = create<Store>()(persist((set) => ({
  ...empty(),
  add: (p, v, qty = 1) => set((s) => {
    const old = s.lines.find((l) => l.variant_id === v.id);
    if (old) return { lines: s.lines.map((l) => (l === old ? { ...l, qty: +(l.qty + qty).toFixed(2) } : l)) };
    const line: Line = {
      variant_id: v.id, name: p.name, size: v.size, color: v.color, color_hex: v.color_hex, weave: p.weave, unit: p.unit, stock: v.stock,
      mrp: v.mrp, price: v.price, tax_mode: p.tax_mode, tax_rate: p.tax_rate, qty, disc_type: "pct", disc_value: 0,
    };
    return { lines: [line, ...s.lines] };
  }),
  line: (id, patch) => set((s) => ({ lines: s.lines.map((l) => (l.variant_id === id ? { ...l, ...patch } : l)) })),
  remove: (id) => set((s) => ({ lines: s.lines.filter((l) => l.variant_id !== id) })),
  set: (patch) => set(patch),
  // Prices and stock follow the server, also for a bill that waited overnight.
  sync: (catalog) => set((s) => {
    const by = new Map(catalog.flatMap((p) => p.variants.map((v) => [v.id, { p, v }] as const)));
    return { lines: s.lines.flatMap((l) => { const f = by.get(l.variant_id); return f ? [{ ...l, price: f.v.price, mrp: f.v.mrp, stock: f.v.stock, tax_mode: f.p.tax_mode, tax_rate: f.p.tax_rate }] : []; }) };
  }),
  clear: () => set(empty()),
}), { name: "thaan-cart", version: 1 }));

export const cartData = (s: Cart): Cart => ({
  uuid: s.uuid, lines: s.lines, customer: s.customer, disc_type: s.disc_type, disc_value: s.disc_value, coupon: s.coupon, points: s.points, salesperson_id: s.salesperson_id, held_id: s.held_id, note: s.note,
});
