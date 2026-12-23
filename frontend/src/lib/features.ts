import type { Feature, SubState } from "./types";

export const FEATURES: [Feature, string, string][] = [
  ["purchases", "Purchases and suppliers", "Supplier bills, dues and cost"], ["alterations", "Alterations", "Fitting and stitching jobs"], ["coupons", "Coupons", "Discount codes"],
  ["expenses", "Expenses", "Rent, salary and other costs"], ["reports", "Reports", "Profit, best sellers, GST"], ["import", "Excel import", "Many products from one file"],
];
export const STATE: Record<SubState, [string, "good" | "warn" | "bad" | "info" | "plain"]> = {
  trial: ["Free trial", "info"], active: ["Active", "good"], grace: ["Payment late", "warn"], expired: ["Ended", "bad"], pending: ["Not started", "warn"], blocked: ["Stopped", "bad"],
};
export const upiLink = (id: string, name: string, amount: number, note: string) => `upi://pay?pa=${id}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
export const wa = (phone: string, text: string) => window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
/** 30 days, 1 year */
export const span = (days: number, t: (k: string, v?: Record<string, string | number>) => string) => (days % 365 === 0 ? t(days === 365 ? "1 year" : "{n} years", { n: days / 365 }) : t("{n} days", { n: days }));
