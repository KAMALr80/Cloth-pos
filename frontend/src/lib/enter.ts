import type { QueryClient } from "@tanstack/react-query";
import { useCart } from "./cart";
import type { Me } from "./types";

/** After login or signup. A bill left open by another shop on this device must not follow into this one. */
export function enterShop(qc: QueryClient, me: Me) {
  try {
    if (localStorage.getItem("thaan-shop") !== me.subscription.code) useCart.getState().clear();
    localStorage.setItem("thaan-shop", me.subscription.code);
  } catch { useCart.getState().clear(); }
  qc.clear();
  qc.setQueryData(["me"], me);
}
