"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { PaymentCard } from "@/components/admin/PaymentCard";
import { Button, cx, Failed, LinkButton, Loading, Page, Panel, Tag } from "@/components/ui";
import { type PayRow, useAdmin } from "@/lib/admin";
import { api } from "@/lib/api";
import { STATE, wa } from "@/lib/features";
import { date, dateTime, rs, short } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { SubState } from "@/lib/types";

type Data = { this_month: number; last_month: number; months: { month: string; total: number }[]; shops: number; states: Partial<Record<SubState, number>>; soon: { id: number; name: string; owner_name: string; phone: string; plan_name: string; expires_on: string; days_left: number; state: SubState }[]; waiting: PayRow[]; log: { id: number; action: string; detail: string | null; shop: string | null; created_at: string }[] };
export default function Overview() {
  const t = useT();
  const { settings } = useAdmin().data!;
  const r = useQuery({ queryKey: ["admin", "overview"], queryFn: () => api<Data>("/admin/overview"), refetchInterval: 20_000 });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  const d = r.data, by = new Map(d.months.map((m) => [m.month, m.total]));
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => { const x = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return { k: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`, l: x.toLocaleDateString("en-IN", { month: "short" }) }; });
  const top = Math.max(1, ...d.months.map((m) => m.total));
  const remind = (s: Data["soon"][number]) => wa(s.phone, `Namaste ${s.owner_name}, your ${settings.brand} subscription for ${s.name} ${s.days_left < 0 ? "ended" : "ends"} on ${date(s.expires_on)}. Please renew it from the Subscription page. Thank you.`);
  return (
    <Page title={t("Overview")}>
      {!settings.upi_id && !settings.qr_image && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 bg-haldi-wash px-4 py-3 text-[#6d4803]"><span className="font-medium">{t("Shops cannot pay yet. Add your UPI QR code first.")}</span><LinkButton size="sm" href="/admin/settings">{t("Add QR code")}</LinkButton></div>}
      {d.waiting.length > 0 && <section className="mb-6"><h2 className="mb-3 text-xl">{t("Payments to check")}</h2><div className="grid gap-4 lg:grid-cols-2">{d.waiting.map((p) => <PaymentCard key={p.id} p={p} />)}</div></section>}
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr] lg:gap-5">
        <section className="border border-line bg-paper p-4 md:p-6"><h2 className="text-lg text-soft">{t("Received this month")}</h2><p className="num mt-1 text-5xl font-semibold" style={{ fontStretch: "82%" }}>{rs(d.this_month)}</p><p className="num mt-1 text-soft">{t("Last month {n}", { n: rs(d.last_month) })}</p>
          <ol className="mt-4 flex h-32 items-end gap-1.5">{months.map((m, i) => { const v = by.get(m.k) ?? 0; return <li key={m.k} title={`${m.l}: ${rs(v)}`} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center"><span className="num hidden text-sm text-soft sm:block">{v ? short(v) : ""}</span><span className={cx("mt-1 block rounded-t-[3px]", i === 11 ? "bg-madder" : "bg-[#8fa3cf]")} style={{ height: `${Math.max(1, (v / top) * 68)}%` }} /><span className="mt-1 text-xs text-soft sm:text-sm">{m.l}</span></li>; })}</ol></section>
        <Panel title={t("{n} shops", { n: d.shops })} flush><ul className="divide-y divide-line">{(["active", "trial", "grace", "expired", "pending", "blocked"] as SubState[]).map((s) => <li key={s}><Link href={`/admin/shops?filter=${s === "grace" ? "active" : s}`} className="flex items-center justify-between px-4 py-2.5 hover:bg-[#f7f9fc]"><Tag tone={STATE[s][1]}>{t(STATE[s][0])}</Tag><span className="num text-lg font-semibold">{d.states[s] ?? 0}</span></Link></li>)}</ul></Panel>
        <Panel title={t("Ending soon")} flush>{!d.soon.length && <p className="p-4 text-soft">{t("No subscription ends in the next 7 days.")}</p>}<ul className="divide-y divide-line">{d.soon.map((s) => <li key={s.id} className="flex items-center gap-3 px-4 py-2.5"><Link href={`/admin/shops/${s.id}`} className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="num text-[0.95rem] text-soft">{s.plan_name && t(s.plan_name)}, {date(s.expires_on)}</span></Link><Tag tone={s.days_left < 0 ? "bad" : "warn"}>{s.days_left < 0 ? t("Ended") : s.days_left === 0 ? t("Today") : t("{n} days", { n: s.days_left })}</Tag><Button kind="line" size="sm" onClick={() => remind(s)}><MessageCircle className="size-4" />{t("Remind")}</Button></li>)}</ul></Panel>
        <Panel title={t("Activity")} flush><ul className="max-h-96 divide-y divide-line overflow-y-auto">{d.log.map((l) => <li key={l.id} className="px-4 py-2.5"><span className="font-medium">{t(l.action)}</span>{l.shop && <span>, {l.shop}</span>}<span className="block text-[0.95rem] text-soft">{l.detail}</span><span className="num text-sm text-soft">{dateTime(l.created_at)}</span></li>)}</ul></Panel>
      </div>
    </Page>
  );
}
