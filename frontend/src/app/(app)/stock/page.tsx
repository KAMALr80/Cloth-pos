"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { toast } from "sonner";
import { Swatch } from "@/components/Swatch";
import { Button, cx, Empty, Failed, Field, Input, LinkButton, Loading, Num, Page, Pager, Panel, SearchBox, Select, Sheet, Table, Tabs, Tag, useFail } from "@/components/ui";
import { api, query } from "@/lib/api";
import { dateTime, qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Page as P, StockRow } from "@/lib/types";

const MOVE: Record<string, string> = { opening: "Opening stock", purchase: "Purchase", sale: "Sale", return: "Customer return", adjust: "Correction", count: "Stock count", damage: "Damaged", supplier_return: "Sent back to supplier" };

export default function Stock() {
  const t = useT();
  const first = useSearchParams().get("filter");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [filter, setFilter] = useState(first === "low" || first === "out" ? first : "all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<StockRow | null>(null);
  const r = useQuery({ queryKey: ["stock", dq, filter, page], queryFn: () => api<P<StockRow>>(`/stock${query({ q: dq, filter, page })}`), placeholderData: (p) => p });
  const n = (v: StockRow) => <Tag tone={v.stock <= 0 ? "bad" : v.stock <= v.reorder_level ? "warn" : "good"}>{qty(v.stock)}{v.unit === "mtr" && " m"}</Tag>;
  const sw = (v: StockRow) => <Swatch colors={[v.color_hex]} weave={v.weave} className="size-10 shrink-0 rounded-sm ring-1 ring-black/10" />;
  return (
    <Page title={t("Stock")} actions={<LinkButton href="/stock/count" kind="line"><ClipboardCheck className="size-5" />{t("Count stock")}</LinkButton>}>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Name, colour, SKU or barcode")} className="max-w-md" />
      <Tabs className="my-3" value={filter} onChange={(v) => { setFilter(v); setPage(1); }} items={[["all", t("All")], ["low", t("Running low")], ["out", t("Sold out")]]} />
      <Panel flush>
        {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("Nothing here")} text={filter === "all" ? t("Change the search.") : t("Every size has enough stock.")} /> : <>
          <Table rows={r.data.data} keyOf={(v) => v.id} onRow={setOpen}
            cols={[{ head: t("Item"), cell: (v) => <span className="flex items-center gap-3">{sw(v)}<span><span className="block font-medium">{v.name}</span><span className="text-[0.95rem] text-soft">{[v.size, v.color].filter(Boolean).join(", ")}</span></span></span> }, { head: t("Barcode"), wide: true, cell: (v) => <span className="num">{v.barcode}</span> }, { head: t("Cost"), right: true, wide: true, cell: (v) => rs(v.cost) }, { head: t("Price"), right: true, cell: (v) => rs(v.price) }, { head: t("Stock"), right: true, cell: n }]}
            row={(v) => <span className="flex items-center gap-3">{sw(v)}<span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.name}</span><span className="text-[0.95rem] text-soft">{[v.size, v.color].filter(Boolean).join(", ")}</span></span>{n(v)}</span>} />
          <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} />
        </>}
      </Panel>
      {open && <Item v={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function Item({ v, onClose }: { v: StockRow; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const m = useQuery({ queryKey: ["moves", v.id], queryFn: () => api<{ id: number; type: string; qty: number; balance: number; ref: string | null; note: string | null; user: string | null; created_at: string }[]>(`/stock/${v.id}/moves`) });
  const [f, setF] = useState<{ type: string; dir: 1 | -1; qty: number | null; note: string }>({ type: "adjust", dir: 1, qty: null, note: "" });
  const save = (e: React.FormEvent) => { e.preventDefault(); api(`/stock/${v.id}/adjust`, "POST", { type: f.type, qty: (f.qty ?? 0) * (f.type === "adjust" ? f.dir : -1), note: f.note }).then(() => { toast.success(t("Stock changed")); refresh(); onClose(); }, fail); };
  return (
    <Sheet title={v.name} onClose={onClose}>
      <p className="text-soft">{[v.size, v.color].filter(Boolean).join(", ")}, {v.sku}</p>
      <p className="num mt-1 text-4xl font-semibold">{qty(v.stock)}<span className="ml-1.5 text-lg font-normal text-soft">{t("in stock")}</span></p>
      <form onSubmit={save} className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-4">
        <Field label={t("What happened")} className="col-span-2"><Select value={f.type + (f.type === "adjust" ? f.dir : "")} onChange={(e) => { const x = e.target.value; setF({ ...f, type: x.startsWith("adjust") ? "adjust" : x, dir: x === "adjust-1" ? -1 : 1 }); }}><option value="adjust1">{t("Found more pieces")}</option><option value="adjust-1">{t("Pieces missing")}</option><option value="damage">{t("Damaged")}</option><option value="supplier_return">{t("Sent back to supplier")}</option></Select></Field>
        <Field label={v.unit === "mtr" ? t("Metres") : t("Quantity")}><Num required value={f.qty} onValue={(x) => setF({ ...f, qty: x })} /></Field><Field label={t("Note")}><Input maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <Button type="submit" className="col-span-2" disabled={!f.qty}>{t("Change stock")}</Button>
      </form>
      <h3 className="mt-4 text-lg">{t("History")}</h3>
      {m.isPending ? <Loading /> : <ul className="divide-y divide-line">{m.data?.map((x) => <li key={x.id} className="flex justify-between gap-3 py-2"><span><span className="font-medium">{t(MOVE[x.type])}</span> <span className="num text-soft">{x.ref ?? x.note}</span><span className="num block text-sm text-soft">{dateTime(x.created_at)}{x.user && `, ${x.user}`}</span></span><span className="num text-right"><span className={cx("font-semibold", x.qty > 0 ? "text-neem" : "text-madder")}>{x.qty > 0 ? "+" : "−"}{qty(Math.abs(x.qty))}</span><span className="block text-sm text-soft">{qty(x.balance)}</span></span></li>)}</ul>}
    </Sheet>
  );
}
