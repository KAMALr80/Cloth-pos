export type Role = "owner" | "manager" | "cashier";
export type Weave = "plain" | "twill" | "check" | "stripe" | "print" | "zari";
export type Method = "cash" | "upi" | "card" | "credit_note" | "bank";
export type User = { id: number; name: string; username: string; role: Role; phone: string | null; is_active: boolean; commission_pct: number };
export type Settings = {
  shop_name: string; tagline: string; address: string; phone: string; gstin: string; gst_enabled: boolean; gst_low: number; gst_high: number;
  gst_threshold: number; upi_id: string; invoice_prefix: string; receipt_width: string; receipt_footer: string; return_days: number; round_off: boolean;
  allow_negative_stock: boolean; cashier_max_discount: number; points_per_100: number; point_value: number; min_redeem_points: number; default_credit_limit: number;
};
export type Shift = { id: number; opened_at: string; opening_cash: number };
export type Feature = "purchases" | "alterations" | "coupons" | "expenses" | "reports" | "import";
export type SubState = "trial" | "active" | "grace" | "expired" | "pending" | "blocked";
export type Subscription = {
  code: string; state: SubState; plan_name: string | null; expires_on: string | null; days_left: number | null; features: Feature[]; max_staff: number | null; max_products: number | null;
  block_reason: string | null; waiting: boolean; notice: string; support: { name: string; phone: string };
};
export type Plan = { id: number; name: string; tagline: string | null; price: number; days: number; features: Feature[]; max_staff: number | null; max_products: number | null; sort: number; is_popular: boolean; is_active: boolean; shops?: number };
export type SubPayment = { id: number; ref: string; plan_name: string; amount: number; utr: string | null; method?: string; status: "pending" | "approved" | "rejected"; days: number | null; valid_until: string | null; reason: string | null; created_at: string };
export type Me = { user: User; settings: Settings; shift: Shift | null; subscription: Subscription };
export type Variant = {
  id: number; product_id: number; size: string; color: string; color_hex: string; sku: string; barcode: string;
  mrp: number; price: number; cost?: number; stock: number; reorder_level?: number;
};
export type Product = {
  id: number; name: string; style_code: string; category_id: number | null; brand_id: number | null; brand?: { id: number; name: string } | null;
  category?: { id: number; name: string } | null; gender: string; fabric: string | null; fit?: string | null; season?: string | null; weave: Weave;
  unit: "pcs" | "mtr"; hsn: string | null; tax_mode: "apparel" | "fixed"; tax_rate: number; image: string | null; description?: string | null;
  is_active?: boolean; variants: Variant[];
};
export type Named = { id: number; name: string };
export type Lookups = { categories: Named[]; brands: Named[]; staff: Named[] };
export type Customer = {
  id: number; name: string; phone: string; email: string | null; address: string | null; gstin: string | null; birthday: string | null; points: number; due: number;
  credit_limit: number; measurements: Record<string, string> | null; notes: string | null; spent?: number; last_visit?: string | null;
};
export type Coupon = { id: number; code: string; type: "pct" | "amt"; value: number; min_bill: number; max_discount: number | null; starts_on: string | null; ends_on: string | null; usage_limit: number | null; used: number; is_active: boolean };
export type SaleItem = {
  id: number; variant_id: number | null; name: string; size: string; color: string; sku: string; hsn: string | null; unit: string; qty: number; mrp: number; price: number;
  discount: number; bill_share: number; tax_rate: number; taxable: number; tax: number; total: number; returned_qty: number; returned_amount: number;
};
export type Payment = { id: number; type: string; method: Method; amount: number; reference: string | null };
export type Sale = {
  id: number; invoice_no: string; created_at: string; customer: Customer | null; user: Named; salesperson: Named | null; gross: number; line_discount: number; bill_discount: number;
  coupon_code: string | null; coupon_discount: number; points_redeemed: number; points_discount: number; points_earned: number; taxable: number; cgst: number; sgst: number; round_off: number;
  total: number; paid: number; due: number; tendered: number; change_given: number; refunded: number; note: string | null; items: SaleItem[]; payments: Payment[];
  returns: { id: number; return_no: string; total: number; due_adjusted: number; refund: number; method: string | null; credit_note_code: string | null; created_at: string }[];
};
export type Page<T> = { data: T[]; current_page: number; last_page: number; total: number };
export type StockRow = Variant & { name: string; style_code: string; unit: string; weave: Weave; reorder_level: number };
export type Supplier = { id: number; name: string; phone: string | null; gstin: string | null; address: string | null; balance: number };
