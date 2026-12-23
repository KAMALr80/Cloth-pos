"use client";

import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { CustomerForm } from "@/components/CustomerForm";
import { Button, Empty, Failed, Loading, Page, Pager, Panel, SearchBox, Table, Tabs, Tag } from "@/components/ui";
import { api, query } from "@/lib/api";
import { date, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Customer, Page as P } from "@/lib/types";

export default function Customers() {
  const t = useT();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [filter, setFilter] = useState(useSearchParams().get("filter") === "due" ? "due" : "all");
  const [page, setPage] = useState(1);
  const [add, setAdd] = useState(false);
  const r = useQuery({ queryKey: ["customers", dq, filter, page], queryFn: () => api<P<Customer>>(`/customers${query({ q: dq, filter, page })}`), placeholderData: (p) => p });
  return (
    <Page title={t("Customers")} actions={<Button onClick={() => setAdd(true)}><UserPlus className="size-5" />{t("Add customer")}</Button>}>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Name or mobile number")} className="max-w-md" />
      <Tabs className="my-3" value={filter} onChange={(v) => { setFilter(v); setPage(1); }} items={[["all", t("All")], ["due", t("With udhaar")]]} />
      <Panel flush>{r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("No customers here")} text={filter === "due" ? t("Nobody owes the shop anything.") : undefined} /> : <>
        <Table rows={r.data.data} keyOf={(c) => c.id} href={(c) => `/customers/${c.id}`}
          cols={[{ head: t("Name"), cell: (c) => <span className="font-medium">{c.name}</span> }, { head: t("Mobile number"), cell: (c) => <span className="num">{c.phone}</span> }, { head: t("Last visit"), wide: true, cell: (c) => c.last_visit && date(c.last_visit) }, { head: t("Points"), right: true, cell: (c) => c.points }, { head: t("Bought so far"), right: true, cell: (c) => rs(c.spent) }, { head: t("Udhaar"), right: true, cell: (c) => (c.due > 0 ? <span className="font-semibold text-madder">{rs(c.due)}</span> : <span className="text-soft">–</span>) }]}
          row={(c) => <span className="flex items-center justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="num text-[0.95rem] text-soft">{c.phone}</span></span>{c.due > 0 ? <Tag tone="bad">{t("{n} due", { n: rs(c.due) })}</Tag> : <span className="num text-soft">{rs(c.spent)}</span>}</span>} />
        <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} /></>}</Panel>
      {add && <CustomerForm onClose={() => setAdd(false)} />}
    </Page>
  );
}
