"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { Button, Empty, Failed, Field, Input, Loading, Num, Page, Pager, Panel, SearchBox, Sheet, Table, Tabs, Tag, useFail } from "@/components/ui";
import type { Shop } from "@/lib/admin";
import { api, query } from "@/lib/api";
import { STATE, wa } from "@/lib/features";
import { date } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Page as P } from "@/lib/types";

const TABS = ["all", "active", "trial", "expired", "pending", "blocked"] as const;
export default function Shops() {
  const t = useT();
  const first = useSearchParams().get("filter") as (typeof TABS)[number];
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS.includes(first) ? first : "all");
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [page, setPage] = useState(1);
  const [add, setAdd] = useState(false);
  const r = useQuery({ queryKey: ["admin", "shops", tab, dq, page], queryFn: () => api<P<Shop>>(`/admin/shops${query({ filter: tab, q: dq, page })}`), placeholderData: (p) => p });
  const tag = (s: Shop) => <Tag tone={STATE[s.state][1]}>{t(STATE[s.state][0])}</Tag>;
  return (
    <Page title={t("Shops")} actions={<Button onClick={() => setAdd(true)}><Plus className="size-5" />{t("Add shop")}</Button>}>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t("Shop, owner, mobile or code")} className="max-w-md" />
      <Tabs className="my-3" value={tab} onChange={(v) => { setTab(v); setPage(1); }} items={TABS.map((k) => [k, k === "all" ? t("All") : t(STATE[k][0])])} />
      <Panel flush>{r.isPending ? <Loading /> : r.error ? <Failed error={r.error} retry={() => r.refetch()} /> : !r.data.data.length ? <Empty title={t("No shops here")} /> : <>
        <Table rows={r.data.data} keyOf={(s) => s.id} href={(s) => `/admin/shops/${s.id}`} cols={[{ head: t("Shop"), cell: (s) => <><span className="block font-medium">{s.name}</span><span className="text-[0.95rem] text-soft">{s.code}</span></> }, { head: t("Owner"), cell: (s) => <>{s.owner_name}<span className="num block text-[0.95rem] text-soft">{s.phone}</span></> }, { head: t("City"), wide: true, cell: (s) => s.city }, { head: t("Plan"), cell: (s) => s.plan_name && t(s.plan_name) }, { head: t("Works until"), cell: (s) => (s.expires_on ? date(s.expires_on) : "–") }, { head: t("Last used"), wide: true, cell: (s) => (s.last_seen_at ? date(s.last_seen_at) : "–") }, { head: t("Status"), cell: tag }]}
          row={(s) => <span className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{s.name}</span><span className="num block text-[0.95rem] text-soft">{s.owner_name}, {s.phone}</span></span><span className="shrink-0 text-right">{tag(s)}{s.expires_on && <span className="num mt-1 block text-[0.95rem] text-soft">{date(s.expires_on)}</span>}</span></span>} />
        <Pager page={r.data.current_page} last={r.data.last_page} onPage={setPage} /></>}</Panel>
      {add && <Add onClose={() => setAdd(false)} />}
    </Page>
  );
}
function Add({ onClose }: { onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ shop_name: "", name: "", phone: "", city: "", username: "", password: "" });
  const [trial, setTrial] = useState<number | null>(7);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Shop | null>(null);
  const put = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: k === "phone" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value });
  if (done) return <Sheet title={t("Shop added")} onClose={onClose} footer={<Button size="lg" onClick={() => wa(done.phone, `Namaste ${done.owner_name}, your shop is ready.\nOpen: ${location.origin}/login?shop=${done.code}\nShop code: ${done.code}\nUsername: ${f.username}`)}>{t("Send on WhatsApp")}</Button>}><p className="text-soft">{t("Shop code")}</p><p className="text-2xl font-semibold">{done.code}</p><p className="mt-3 text-soft">{t("Username")}</p><p className="text-2xl font-semibold">{f.username}</p><p className="mt-3 text-soft">{t("Tell the owner the password on the phone. It is not in the message.")}</p></Sheet>;
  return (
    <Sheet title={t("Add shop")} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setBusy(true); api<Shop>("/admin/shops", "POST", { ...f, trial_days: trial ?? 0 }).then((s) => { refresh(); setDone(s); }, fail).finally(() => setBusy(false)); }}>
      <Field label={t("Shop name")}><Input required maxLength={80} value={f.shop_name} onChange={put("shop_name")} /></Field><Field label={t("Owner")}><Input required maxLength={80} value={f.name} onChange={put("name")} /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label={t("Mobile number")}><Input required inputMode="numeric" pattern="[6-9]\d{9}" title={t("Enter a 10-digit mobile number.")} value={f.phone} onChange={put("phone")} /></Field><Field label={t("City")}><Input value={f.city} onChange={put("city")} /></Field>
        <Field label={t("Username")}><Input required autoCapitalize="none" pattern="[A-Za-z0-9_\-]+" value={f.username} onChange={put("username")} /></Field><Field label={t("Password")}><Input required minLength={6} value={f.password} onChange={put("password")} /></Field></div>
      <Field label={t("Free trial days")} hint={t("0 means the shop waits until you start it.")}><Num value={trial} onValue={(v) => setTrial(v === null ? null : Math.floor(v))} /></Field>
      <Button type="submit" size="lg" busy={busy} className="w-full">{t("Add shop")}</Button></form></Sheet>
  );
}
