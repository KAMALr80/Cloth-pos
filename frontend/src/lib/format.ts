const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456 or, when there are paise, ₹1,23,456.50 */
export const rs = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  const s = Math.abs(v % 1) > 0.004 ? inr2.format(Math.abs(v)) : inr0.format(Math.abs(v));
  return `${v < 0 ? "−" : ""}₹${s}`;
};
export const money2 = (n: number) => inr2.format(n);
export const short = (n: number) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : `₹${Math.round(n)}`);
export const qty = (n: number) => String(+Number(n).toFixed(2));

/** Times from the API are shop time without a zone: "2026-12-23 15:08:00" */
export const parse = (s: string) => new Date(s.length > 10 ? s.replace(" ", "T").slice(0, 19) : `${s}T00:00:00`);
export const date = (s: string) => parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
export const dayMonth = (s: string) => parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const time = (s: string) => parse(s).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export const dateTime = (s: string) => `${date(s)}, ${time(s)}`;
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

export function csv(name: string, head: string[], rows: (string | number | null | undefined)[][]) {
  // A leading = + - @ would run as a formula in Excel, so such text is quoted out.
  const cell = (v: string | number | null | undefined) => {
    const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(["\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
export function words(n: number): string {
  const two = (x: number) => (x < 20 ? ONES[x] : `${TENS[Math.floor(x / 10)]} ${ONES[x % 10]}`.trim());
  const go = (x: number): string => {
    if (x >= 1e7) return `${go(Math.floor(x / 1e7))} Crore ${go(x % 1e7)}`;
    if (x >= 1e5) return `${two(Math.floor(x / 1e5))} Lakh ${go(x % 1e5)}`;
    if (x >= 1000) return `${two(Math.floor(x / 1000))} Thousand ${go(x % 1000)}`;
    if (x >= 100) return `${ONES[Math.floor(x / 100)]} Hundred ${go(x % 100)}`;
    return two(x);
  };
  const r = Math.floor(n + 0.0001), p = Math.round((n - r) * 100);
  return `Rupees ${go(r).trim() || "Zero"}${p ? ` and ${two(p)} Paise` : ""} Only`.replace(/\s+/g, " ");
}
