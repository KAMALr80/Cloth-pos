import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Feature, Lookups, Me, Product } from "./types";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/me"), staleTime: 30_000, refetchInterval: 60_000 });
/** Only used below the app frame, which waits for the login to load. */
export function useSession() {
  const me = useMe().data!;
  return { ...me, senior: me.user.role !== "cashier", owner: me.user.role === "owner", can: (f: Feature) => me.subscription.features.includes(f) };
}
export const useCatalog = () => useQuery({ queryKey: ["catalog"], queryFn: () => api<Product[]>("/catalog"), staleTime: 60_000, refetchInterval: 120_000 });
export const useLookups = () => useQuery({ queryKey: ["lookups"], queryFn: () => api<Lookups>("/lookups"), staleTime: 300_000 });
/** After anything is saved, every list may have changed. */
export const useRefresh = () => { const q = useQueryClient(); return () => q.invalidateQueries(); };
