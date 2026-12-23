import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Feature, SubPayment, SubState, Subscription } from "./types";

export type AdminSettings = { brand: string; phone: string; upi_id: string; upi_name: string; qr_image: string; pay_note: string; trial_days: number; grace_days: number; signup_open: boolean; notice: string };
export type AdminMe = { admin: { id: number; name: string; username: string }; settings: AdminSettings; waiting: number };
export type PayRow = SubPayment & { shop_id: number; plan_id: number | null; shop: string; owner_name: string; phone: string; code: string; expires_on: string | null; screenshot: string | null; plan_days: number | null; plan_features: string | null; plan_staff: number | null; plan_products: number | null };
export type Shop = Pick<Subscription, "code" | "plan_name" | "expires_on" | "days_left" | "max_staff" | "max_products" | "block_reason"> & {
  id: number; name: string; owner_name: string; phone: string; city: string | null; plan_id: number | null; is_trial: boolean; is_blocked: boolean; state: SubState; features: Feature[]; admin_note: string | null; last_seen_at: string | null; created_at: string;
};
export const useAdmin = () => useQuery({ queryKey: ["admin", "me"], queryFn: () => api<AdminMe>("/admin/me"), refetchInterval: 20_000 });
