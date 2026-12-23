"use client";

import { useDeferredValue, useState } from "react";
import { qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useCatalog } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";
import { Swatch } from "./Swatch";
import { SearchBox } from "./ui";

/** Search box that offers single sizes, for stock-in, counting and labels. */
export function ItemPicker({ onPick }: { onPick: (p: Product, v: Variant) => void }) {
  const t = useT();
  const catalog = useCatalog();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q.trim().toLowerCase());
  const parts = dq.split(/\s+/).filter(Boolean);
  const hits = !parts.length ? [] : (catalog.data ?? []).flatMap((p) => p.variants.map((v) => ({ p, v })))
    .filter(({ p, v }) => { const h = `${p.name} ${p.style_code} ${v.size} ${v.color} ${v.barcode} ${v.sku}`.toLowerCase(); return parts.every((x) => h.includes(x)); }).slice(0, 30);
  return (
    <div className="relative">
      <SearchBox value={q} onChange={setQ} placeholder={t("Search item, for example: jeans 32 black")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits[0]) { onPick(hits[0].p, hits[0].v); setQ(""); } } }} />
      {parts.length > 0 && (
        <ul className="absolute inset-x-0 top-12 z-20 max-h-80 divide-y divide-line overflow-y-auto rounded-md border border-line bg-paper shadow-[0_12px_32px_-8px_rgb(24_43_92/0.35)]">
          {hits.map(({ p, v }) => <li key={v.id}><button type="button" onClick={() => { onPick(p, v); setQ(""); }} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-wash"><Swatch colors={[v.color_hex]} weave={p.weave} className="size-9 shrink-0 rounded-sm" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="text-[0.95rem] text-soft">{[v.size, v.color].filter(Boolean).join(", ")}</span></span><span className="num text-right text-[0.95rem]">{rs(v.price)}<span className="block text-soft">{t("{n} left", { n: qty(v.stock) })}</span></span></button></li>)}
          {!hits.length && <li className="px-4 py-5 text-soft">{t("Nothing matches this search")}</li>}
        </ul>
      )}
    </div>
  );
}
