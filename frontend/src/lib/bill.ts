import type { Settings } from "./types";

/**
 * The same arithmetic as backend/app/Services/Bill.php, in whole paise.
 * The API works the bill out again and refuses to save it if the totals differ.
 */
export type BillLine = { price: number; qty: number; disc_type?: "pct" | "amt"; disc_value?: number; tax_mode: string; tax_rate: number };
export type BillOptions = {
  disc_type?: "pct" | "amt"; disc_value?: number; coupon?: { type: "pct" | "amt"; value: number; max_discount: number | null } | null; points?: number; settings: Settings;
};
const round = (x: number) => Math.floor(x + 0.5);
const paise = (r: number) => round(Number(r) * 100);

export function computeBill(lines: BillLine[], o: BillOptions) {
  const s = o.settings;
  const off = (type: string | undefined, value: number | undefined, base: number) => {
    const v = Number(value ?? 0);
    return Math.min(base, Math.max(0, type === "pct" ? round((base * Math.min(v, 100)) / 100) : paise(v)));
  };
  let gross = 0, sub = 0;
  const rows = lines.map((l) => {
    const g = round(paise(l.price) * l.qty);
    const discount = off(l.disc_type, l.disc_value, g);
    gross += g; sub += g - discount;
    return { gross: g, discount, net: g - discount, total: 0, rate: 0, l };
  });
  const bill = off(o.disc_type, o.disc_value, sub);
  let coupon = 0;
  if (o.coupon) {
    const base = sub - bill;
    coupon = o.coupon.type === "pct" ? round((base * o.coupon.value) / 100) : paise(o.coupon.value);
    if (o.coupon.max_discount !== null) coupon = Math.min(coupon, paise(o.coupon.max_discount));
    coupon = Math.min(base, coupon);
  }
  const pointPaise = Math.max(1, paise(s.point_value));
  const points = Math.min(o.points ?? 0, Math.floor((sub - bill - coupon) / pointPaise));
  const all = bill + coupon + points * pointPaise;
  let cum = 0, given = 0, final = 0, tax = 0;
  for (const r of rows) {
    cum += r.net;
    const upto = sub > 0 ? round((all * cum) / sub) : 0;
    r.total = r.net - (upto - given);
    given = upto;
    r.rate = !s.gst_enabled ? 0 : r.l.tax_mode !== "apparel" ? Number(r.l.tax_rate)
      : r.total / r.l.qty / (1 + s.gst_low / 100) <= s.gst_threshold * 100 + 0.5 ? s.gst_low : s.gst_high;
    tax += r.total - round((r.total * 100) / (100 + r.rate));
    final += r.total;
  }
  const total = s.round_off ? round(final / 100) * 100 : final;
  return {
    rows: rows.map((r) => ({ gross: r.gross / 100, discount: r.discount / 100, net: r.net / 100, rate: r.rate })),
    gross: gross / 100, line_discount: (gross - sub) / 100, bill_discount: bill / 100, coupon_discount: coupon / 100,
    points, points_discount: (points * pointPaise) / 100, tax: tax / 100, round_off: (total - final) / 100, total: total / 100,
    subtotal: (sub - bill) / 100,
  };
}
