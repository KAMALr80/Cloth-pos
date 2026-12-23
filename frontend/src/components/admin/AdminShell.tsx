"use client";

import { BadgeIndianRupee, CreditCard, LayoutDashboard, LogOut, Settings as Gear, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useAdmin } from "@/lib/admin";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { LangSwitch } from "../Shell";
import { cx, Failed, Loading } from "../ui";

const NAV = [["/admin", "Overview", LayoutDashboard], ["/admin/payments", "Payments", BadgeIndianRupee], ["/admin/shops", "Shops", Store], ["/admin/plans", "Plans", CreditCard], ["/admin/settings", "Settings", Gear]] as const;

/** The seller's panel. White side menu, so it can never be mistaken for a shop's own screen. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const t = useT();
  const me = useAdmin();
  if (me.isPending) return <div className="grid min-h-dvh place-items-center"><Loading /></div>;
  if (!me.data) return <div className="grid min-h-dvh place-items-center"><Failed error={me.error as Error} retry={() => me.refetch()} /></div>;
  const { settings, waiting, admin } = me.data;
  const on = (h: string) => (h === "/admin" ? path === h : path.startsWith(h));
  const out = async () => { try { await api("/admin/logout", "POST"); } finally { location.href = "/admin/login"; } };
  const dot = (h: string) => h === "/admin/payments" && waiting > 0 && <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-madder px-1.5 text-sm font-semibold text-white">{waiting}</span>;
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line bg-paper px-3 md:flex">
        <div className="border-b border-line px-2 py-5"><p className="truncate text-xl font-semibold" style={{ fontStretch: "88%" }}>{settings.brand}</p><p className="text-soft">{t("Admin panel")}</p></div>
        <nav aria-label={t("Main menu")} className="flex-1 space-y-0.5 py-3">{NAV.map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={cx("flex h-11 items-center gap-3 rounded-md px-3 font-medium", on(h) ? "bg-vat text-white" : "text-soft hover:bg-wash hover:text-ink")}><I className="size-5" /><span className="flex-1">{t(l)}</span>{dot(h)}</Link>)}</nav>
        <div className="border-t border-line py-3"><LangSwitch /><button type="button" onClick={out} className="flex h-11 w-full items-center gap-3 rounded-md px-3 font-medium text-soft hover:bg-wash"><LogOut className="size-5" />{t("Log out")} ({admin.username})</button></div>
      </aside>
      <div className="min-w-0 flex-1 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">
        <header className="sticky top-0 z-20 flex h-14 items-center border-b border-line bg-paper pl-4 md:hidden"><span className="min-w-0 flex-1 truncate text-lg font-semibold">{settings.brand} <span className="font-normal text-soft">{t("Admin")}</span></span><LangSwitch /><button type="button" aria-label={t("Log out")} onClick={out} className="grid size-12 place-items-center text-soft"><LogOut className="size-5" /></button></header>
        <main><Suspense fallback={<Loading />}>{children}</Suspense></main>
      </div>
      <nav aria-label={t("Main menu")} className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper md:hidden"><div className="grid h-17 grid-cols-5">{NAV.map(([h, l, I]) => <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={cx("relative flex flex-col items-center justify-center gap-1 text-sm font-medium", on(h) ? "text-indigo" : "text-soft")}><I className="size-5.5" /><span className="leading-none">{t(l)}</span>{waiting > 0 && h === "/admin/payments" && <span className="absolute top-1 left-1/2 ml-1.5">{dot(h)}</span>}</Link>)}</div></nav>
    </div>
  );
}
