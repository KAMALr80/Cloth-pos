"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, ChevronRight, PackagePlus, Scissors, ShoppingBag, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Swatch } from "@/components/Swatch";
import { cx, Failed, Loading, Panel, Tag } from "@/components/ui";
import { api } from "@/lib/api";
import { date, daysAgo, parse, qty, rs, short, time } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import type { Weave } from "@/lib/types";

type Sum = { bills: number; total: number };
type Home = {
  today: Sum; last_week: Sum; pieces: number; methods: { method: string; amount: number }[]; low_count: number;
  recent: { id: number; invoice_no: string; created_at: string; total: number; due: number; customer: string | null }[];
  alterations: { id: number; ticket_no: string; garment: string; due_on: string; status: string; customer: string }[];
  low: { id: number; name: string; size: string; color: string; color_hex: string; weave: Weave; unit: string; stock: number }[];
  days?: { day: string; total: number; bills: number }[]; due_total?: number; due_people?: number;
  top?: { name: string; weave: Weave; color_hex: string; qty: number; total: number }[];
};
const WAY: Record<string, [string, string]> = { cash: ["Cash", "#236b44"], upi: ["UPI", "#274690"], card: ["Card", "#c98a12"], credit_note: ["Credit note", "#b0223a"] };

export default function HomePage() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { user, shift, senior, can } = useSession();
  const h = useQuery({ queryKey: ["home"], queryFn: () => api<Home>("/home"), refetchInterval: 60_000 });
  useEffect(() => { document.title = "Thaan POS"; }, []);
  if (h.isPending) return <Loading />;
  if (h.error) return <Failed error={h.error} retry={() => h.refetch()} />;
  const d = h.data;
  const diff = d.last_week.total > 0 ? Math.round(((d.today.total - d.last_week.total) / d.last_week.total) * 100) : null;
  const taken = d.methods.reduce((a, m) => a + m.amount, 0);
  const now = new Date();
  const links = [
    { href: "/customers", label: "Customers", icon: UserRound, show: true }, { href: "/alterations", label: "Alterations", icon: Scissors, show: can("alterations") },
    { href: "/purchases/new", label: "Add purchase", icon: PackagePlus, show: senior && can("purchases") }, { href: "/register", label: "Cash register", icon: Wallet, show: true },
  ].filter((x) => x.show);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-8 md:px-6 md:pt-6 lg:px-8">
      <p className="text-soft">{now.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
      <h1 className="text-2xl md:text-3xl">{t("Namaste, {name}", { name: user.name.split(" ")[0] })}</h1>

      <div className="mt-4 grid gap-4 md:mt-5 md:grid-cols-[1.6fr_1fr] md:gap-5">
        <section className="border border-line bg-paper p-4 md:p-6" aria-label={t("Sales today")}>
          <h2 className="text-lg text-soft">{senior ? t("Sales today") : t("Your sales today")}</h2>
          <p className="num mt-1 text-5xl leading-none font-semibold md:text-6xl" style={{ fontStretch: "82%" }}>{rs(d.today.total)}</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-soft">
            <span className="num">{t("{n} bills", { n: d.today.bills })}</span><span className="num">{t("{n} pieces", { n: qty(d.pieces) })}</span>
            {diff !== null && <span className={cx("num inline-flex items-center gap-1 font-medium", diff >= 0 ? "text-neem" : "text-madder")}>{diff >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}{t(diff >= 0 ? "{n}% more than last {day} by this time" : "{n}% less than last {day} by this time", { n: Math.abs(diff), day: now.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long" }) })}</span>}
          </p>
          {taken > 0 && (
            <div className="mt-5">
              <div className="flex h-2.5 gap-0.5" aria-hidden>{d.methods.map((m) => <span key={m.method} style={{ flex: m.amount, background: WAY[m.method]?.[1] }} />)}</div>
              <ul className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1">{d.methods.map((m) => <li key={m.method} className="flex items-center gap-2"><span className="size-2.5" style={{ background: WAY[m.method]?.[1] }} /><span className="text-soft">{t(WAY[m.method]?.[0] ?? m.method)}</span><span className="num font-medium">{rs(m.amount)}</span></li>)}</ul>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-3">
          <Link href="/sell" className="flex min-h-22 flex-1 items-center justify-between gap-3 bg-indigo px-5 text-white hover:bg-vat">
            <span><span className="block text-2xl font-semibold" style={{ fontStretch: "88%" }}>{t("New bill")}</span><span className="text-[#cfd8ee]">{shift ? t("Register open since {time}", { time: time(shift.opened_at) }) : t("Open the register to start")}</span></span><ShoppingBag className="size-9" strokeWidth={1.6} />
          </Link>
          <ul className="grid grid-cols-2 gap-px border border-line bg-line">
            {links.map((l) => <li key={l.href} className="last:odd:col-span-2"><Link href={l.href} className="flex h-full min-h-14 items-center gap-2.5 bg-paper px-3 leading-tight font-medium hover:bg-wash"><l.icon className="size-5 shrink-0 text-indigo" />{t(l.label)}</Link></li>)}
          </ul>
        </div>
      </div>

      {d.days && d.days.length > 0 && <Fortnight days={d.days} />}

      <div className="mt-4 grid gap-4 md:mt-5 md:grid-cols-2 md:gap-5">
        <Panel flush title={t("Latest bills")} action={<More href="/bills" />}>
          {!d.recent.length && <p className="p-4 text-soft">{t("Your first bill will show here.")}</p>}
          <ul className="divide-y divide-line">{d.recent.map((s) => (
            <li key={s.id}><Link href={`/bills/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#f7f9fc]"><span className="min-w-0"><span className="block truncate font-medium">{s.customer ?? t("Walk-in customer")}</span><span className="num text-[0.95rem] text-soft">{s.invoice_no}, {s.created_at.startsWith(daysAgo(0)) ? time(s.created_at) : date(s.created_at)}</span></span><span className="flex shrink-0 items-center gap-2">{s.due > 0 && <Tag tone="bad">{t("Due")}</Tag>}<span className="num font-semibold">{rs(s.total)}</span></span></Link></li>
          ))}</ul>
        </Panel>
        <Panel flush title={t("Running low")} action={senior && d.low_count > 0 ? <More href="/stock?filter=low" text={t("All {n}", { n: d.low_count })} /> : undefined}>
          {!d.low.length && <p className="p-4 text-soft">{t("Every size has enough stock.")}</p>}
          <ul className="divide-y divide-line">{d.low.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-4 py-2.5"><Swatch colors={[v.color_hex]} weave={v.weave} className="size-10 shrink-0 rounded-sm ring-1 ring-black/10" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{v.name}</span><span className="text-[0.95rem] text-soft">{[v.size, v.color].filter(Boolean).join(", ")}</span></span><Tag tone={v.stock <= 0 ? "bad" : "warn"}>{v.stock <= 0 ? t("Sold out") : t("{n} left", { n: qty(v.stock) })}</Tag></li>
          ))}</ul>
        </Panel>
        {d.top && d.top.length > 0 && (
          <Panel flush title={t("Best sellers this week")} action={can("reports") ? <More href="/reports?tab=items" /> : undefined}>
            <ul className="divide-y divide-line">{d.top.map((p) => <li key={p.name} className="flex items-center gap-3 px-4 py-2.5"><Swatch colors={[p.color_hex]} weave={p.weave} className="size-10 shrink-0 rounded-sm ring-1 ring-black/10" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="num text-[0.95rem] text-soft">{t("{n} sold", { n: qty(p.qty) })}</span></span><span className="num font-semibold">{rs(p.total)}</span></li>)}</ul>
          </Panel>
        )}
        <Panel flush title={t("To do")}>
          <ul className="divide-y divide-line">
            {d.alterations.map((a) => { const late = parse(a.due_on) < parse(daysAgo(0)); return <li key={a.id}><Link href="/alterations" className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#f7f9fc]"><Scissors className="size-5 shrink-0 text-soft" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.garment}</span><span className="text-[0.95rem] text-soft">{a.customer}</span></span><Tag tone={a.status === "ready" ? "good" : late ? "bad" : "warn"}>{a.status === "ready" ? t("Ready") : late ? t("Late") : a.due_on.startsWith(daysAgo(0)) ? t("Due today") : t("Due tomorrow")}</Tag></Link></li>; })}
            {!!d.due_total && <li><Link href="/customers?filter=due" className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#f7f9fc]"><Wallet className="size-5 shrink-0 text-soft" /><span className="min-w-0 flex-1"><span className="block font-medium">{t("Udhaar to collect")}</span><span className="num text-[0.95rem] text-soft">{t("{n} customers", { n: d.due_people! })}</span></span><span className="num font-semibold text-madder">{rs(d.due_total)}</span></Link></li>}
            {!d.alterations.length && !d.due_total && <li className="p-4 text-soft">{t("Nothing is waiting today.")}</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
const More = ({ href, text }: { href: string; text?: string }) => { const t = useT(); return <Link href={href} className="-mr-2 inline-flex min-h-11 items-center px-2 font-medium whitespace-nowrap text-indigo hover:underline">{text ?? t("See all")}<ChevronRight className="size-4" /></Link>; };

function Fortnight({ days }: { days: { day: string; total: number; bills: number }[] }) {
  const t = useT();
  const by = new Map(days.map((d) => [d.day.slice(0, 10), d]));
  const all = Array.from({ length: 14 }, (_, i) => { const k = daysAgo(13 - i); return { k, total: by.get(k)?.total ?? 0, bills: by.get(k)?.bills ?? 0 }; });
  const top = Math.max(1, ...all.map((d) => d.total));
  return (
    <section className="mt-4 border border-line bg-paper p-4 md:mt-5 md:p-6">
      <h2 className="text-lg">{t("Last 14 days")}</h2>
      <ol className="mt-3 flex h-40 items-end gap-1 md:gap-2.5">
        {all.map((d, i) => (
          <li key={d.k} className="group flex h-full min-w-0 flex-1 flex-col justify-end text-center" title={`${date(d.k)}: ${rs(d.total)}, ${t("{n} bills", { n: d.bills })}`}>
            <span className={cx("num text-xs text-soft md:block md:text-sm", i === 13 || d.total === top ? "block" : "hidden md:block")}><span className="hidden md:inline">{d.total ? short(d.total) : ""}</span></span>
            <span className={cx("mt-1 block w-full rounded-t-[3px]", i === 13 ? "bg-madder" : "bg-[#8fa3cf] group-hover:bg-indigo")} style={{ height: `${Math.max(d.total ? 3 : 1, (d.total / top) * 74)}%` }} />
            <span className={cx("num mt-1.5 text-sm leading-none", i === 13 ? "font-semibold text-ink" : "text-soft")}>{parse(d.k).getDate()}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[0.95rem] text-soft">{t("Best day: {d}, {n}", { d: date(all.find((d) => d.total === top)?.k ?? daysAgo(0)), n: rs(top === 1 ? 0 : top) })}</p>
    </section>
  );
}
