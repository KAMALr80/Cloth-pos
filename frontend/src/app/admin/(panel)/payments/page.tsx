"use client";

import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { PaymentCard } from "@/components/admin/PaymentCard";
import { Empty, Failed, Loading, Page, Pager, Panel, SearchBox, Table, Tabs, Tag } from "@/components/ui";
import type { PayRow } from "@/lib/admin";
import { api, query } from "@/lib/api";
import { date, dateTime, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Page as P } from "@/lib/types";

export default function Payments() {
  const t = useT();
  const [tab, setTab] = useState<"pending" | "approved" | "rejected">("pending");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [page, setPage] = useState(1);
  const r = useQuery({ queryKey: ["admin", "payments", tab, dq, page], queryFn: () => api<P<PayRow>>(`/admin/payments${query({ status: tab, q: dq, page })}`), refetchInterval: tab === "pending" ? 15_000 : false, placeholderData: (p) => p });
  const end = (p: PayRow) => p.status === "approved" ? <Tag tone="good">{t("Until {d}", { d: date(p.valid_until!) })}</Tag> : <span className="text-madder">{p.reason}</span>;
  return (
    <Page title={t("Payments")}>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("UTR, shop or mobile")} className="max-w-md" />
      <Tabs className="my-3" value={tab} onChange={(v) => { setTab(v); setPage(1); }} items={[["pending", t("To check")], ["approved", t("Accepted")], ["rejected", t("Not accepted")]]} />
      {r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Panel><Empty title={tab === "pending" ? t("Nothing to check") : t("Nothing here")} text={tab === "pending" ? t("When a shop pays and presses Send, it shows here.") : undefined} /></Panel>
        : tab === "pending" && r.data.data[0].status === "pending" ? <div className="grid gap-4 lg:grid-cols-2">{r.data.data.map((p) => <PaymentCard key={p.id} p={p} />)}</div> : <Panel flush>
          <Table rows={r.data.data} keyOf={(p) => p.id} href={(p) => `/admin/shops/${p.shop_id}`} cols={[{ head: t("Number"), cell: (p) => <span className="num">{p.ref}</span> }, { head: t("Shop"), cell: (p) => <span className="font-medium">{p.shop}</span> }, { head: t("Plan"), cell: (p) => p.plan_name }, { head: "UTR", wide: true, cell: (p) => <span className="num">{p.utr ?? t(p.method === "cash" ? "Cash" : p.method === "free" ? "Free" : "Bank transfer")}</span> }, { head: t("Date"), wide: true, cell: (p) => dateTime(p.created_at) }, { head: t("Status"), cell: end }, { head: t("Amount"), right: true, cell: (p) => <b className="font-semibold">{rs(p.amount)}</b> }]}
            row={(p) => <span className="flex justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{p.shop}</span><span className="num block text-[0.95rem] text-soft">{p.ref}, {p.plan_name}</span><span className="num block text-[0.95rem] text-soft">{p.utr}</span></span><span className="shrink-0 text-right"><span className="num block font-semibold">{rs(p.amount)}</span>{end(p)}</span></span>} />
          <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} /></Panel>}
    </Page>
  );
}
