"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ItemPicker } from "@/components/ItemPicker";
import { Scanner } from "@/components/Scanner";
import { Button, Empty, IconButton, Num, Page, Panel, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { qty } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useCatalog, useRefresh } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";
import { useScanner } from "@/lib/useScanner";

export default function Count() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const router = useRouter();
  const catalog = useCatalog();
  const [rows, setRows] = useState<{ p: Product; v: Variant; n: number }[]>([]);
  const [cam, setCam] = useState(false);
  const codes = useMemo(() => new Map((catalog.data ?? []).flatMap((p) => p.variants.map((v) => [v.barcode, { p, v }] as const))), [catalog.data]);
  const add = (p: Product, v: Variant) => setRows((r) => (r.some((x) => x.v.id === v.id) ? r.map((x) => (x.v.id === v.id ? { ...x, n: x.n + 1 } : x)) : [{ p, v, n: 1 }, ...r]));
  const scan = (c: string) => { const h = codes.get(c); if (h) add(h.p, h.v); else toast.error(t("No item has the barcode {code}", { code: c })); };
  useScanner(scan);
  const diff = rows.filter((r) => r.n !== r.v.stock).length;
  return (
    <Page title={t("Count stock")} back="/stock" actions={<Button kind="line" onClick={() => setCam(true)}><Camera className="size-5" />{t("Scan with camera")}</Button>}>
      <p className="mb-3 max-w-prose text-soft">{t("Scan every piece on one rack. Each scan adds one. When you save, the stock becomes what you counted. Items you did not scan stay as they are.")}</p>
      <ItemPicker onPick={add} />
      <Panel flush className="mt-4">
        {!rows.length ? <Empty title={t("Start scanning")} /> : <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.v.id} className="flex items-center gap-3 px-4 py-2.5"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.p.name}</span><span className="text-[0.95rem] text-soft">{[r.v.size, r.v.color].filter(Boolean).join(", ")}, {t("{n} in software", { n: qty(r.v.stock) })}</span></span>
            {r.n !== r.v.stock && <Tag tone="warn">{r.n > r.v.stock ? "+" : "−"}{qty(Math.abs(r.n - r.v.stock))}</Tag>}<div className="w-20"><Num aria-label={t("Quantity")} value={r.n} onValue={(n) => setRows(rows.map((x) => (x.v.id === r.v.id ? { ...x, n: n ?? 0 } : x)))} /></div>
            <IconButton label={t("Remove")} onClick={() => setRows(rows.filter((x) => x.v.id !== r.v.id))}><Trash2 className="size-5" /></IconButton></li>))}</ul>}
      </Panel>
      {rows.length > 0 && <Button size="lg" className="mt-4 w-full sm:w-auto" onClick={() => api("/stock/count", "POST", { items: rows.map((r) => ({ variant_id: r.v.id, qty: r.n })) }).then(() => { toast.success(t("Count saved")); refresh(); router.push("/stock"); }, fail)}>{t("Save count, {n} different", { n: diff })}</Button>}
      {cam && <Scanner onScan={scan} onClose={() => setCam(false)} />}
    </Page>
  );
}
