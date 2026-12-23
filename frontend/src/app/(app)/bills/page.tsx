"use client";

import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { Empty, Failed, Input, Loading, Page, Pager, Panel, SearchBox, Table, Tabs, Tag, LinkButton } from "@/components/ui";
import { api, query } from "@/lib/api";
import { dateTime, daysAgo, qty, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Page as P } from "@/lib/types";

type Row = { id: number; invoice_no: string; created_at: string; total: number; due: number; refunded: number; customer: string | null; phone: string | null; user: string; pieces: number; methods: string | null };
const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note" };

export default function Bills() {
  const t = useT();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [span, setSpan] = useState<"today" | "week" | "all" | "due" | "dates">("week");
  const [own, setOwn] = useState({ from: daysAgo(29), to: daysAgo(0) });
  const [page, setPage] = useState(1);
  const f = { today: { from: daysAgo(0) }, week: { from: daysAgo(6) }, all: {}, due: { due: 1 }, dates: own }[span];
  const r = useQuery({ queryKey: ["sales", dq, span, own, page], queryFn: () => api<P<Row>>(`/sales${query({ q: dq, page, ...f })}`), placeholderData: (p) => p });
  const status = (s: Row) => <>{s.due > 0 && <Tag tone="bad">{t("{n} due", { n: rs(s.due) })}</Tag>}{s.refunded > 0 && <> <Tag tone="warn">{s.refunded >= s.total ? t("Returned") : t("Part returned")}</Tag></>}</>;
  const ways = (s: Row) => s.methods?.split(",").map((m) => t(WAY[m] ?? m)).join(", ") || t("Udhaar");
  return (
    <Page title={t("Bills")} actions={<LinkButton href="/sell">{t("New bill")}</LinkButton>}>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Bill number, customer or mobile")} className="max-w-md" />
      <Tabs className="my-3" value={span} onChange={(v) => { setSpan(v); setPage(1); }} items={[["today", t("Today")], ["week", t("7 days")], ["all", t("All")], ["due", t("With udhaar")], ["dates", t("Choose dates")]]} />
      {span === "dates" && <div className="mb-3 flex max-w-md gap-3"><Input type="date" aria-label={t("From")} value={own.from} onChange={(e) => e.target.value && setOwn({ ...own, from: e.target.value })} /><Input type="date" aria-label={t("To")} value={own.to} onChange={(e) => e.target.value && setOwn({ ...own, to: e.target.value })} /></div>}
      <Panel flush>
        {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("No bills found")} text={t("Change the dates or the search.")} /> : <>
          <Table rows={r.data.data} keyOf={(s) => s.id} href={(s) => `/bills/${s.id}`}
            cols={[{ head: t("Bill"), cell: (s) => <span className="num font-medium">{s.invoice_no}</span> }, { head: t("Time"), cell: (s) => <span className="num whitespace-nowrap">{dateTime(s.created_at)}</span> }, { head: t("Customer"), cell: (s) => s.customer ?? <span className="text-soft">{t("Walk-in customer")}</span> },
              { head: t("Pieces"), right: true, wide: true, cell: (s) => qty(s.pieces) }, { head: t("Paid by"), wide: true, cell: ways }, { head: t("Billed by"), wide: true, cell: (s) => s.user }, { head: t("Status"), cell: status }, { head: t("Total"), right: true, cell: (s) => <span className="font-semibold">{rs(s.total)}</span> }]}
            row={(s) => <span className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{s.customer ?? t("Walk-in customer")}</span><span className="num block text-[0.95rem] text-soft">{s.invoice_no}</span><span className="num block text-[0.95rem] text-soft">{dateTime(s.created_at)}</span></span><span className="shrink-0 text-right"><span className="num block font-semibold">{rs(s.total)}</span><span className="block text-[0.95rem] text-soft">{ways(s)}</span>{status(s)}</span></span>} />
          <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} />
        </>}
      </Panel>
    </Page>
  );
}
