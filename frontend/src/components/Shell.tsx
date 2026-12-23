"use client";

import { BadgeCheck, BarChart3, Boxes, Home, IndianRupee, KeyRound, Languages, Lock, LogOut, Menu, PackagePlus, Percent, ReceiptText, Scissors, Settings as Gear, Shirt, ShoppingBag, Tags, UserCog, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang, useT } from "@/lib/i18n";
import { useMe } from "@/lib/session";
import type { Feature, Role } from "@/lib/types";
import { Locked, SubscriptionBar } from "./SubscriptionBar";
import { Button, cx, Failed, Field, Input, Loading, Sheet, useFail } from "./ui";

type Item = { href: string; label: string; icon: typeof Home; roles?: Role[]; need?: Feature };
const S: Role[] = ["owner", "manager"];
const NAV: Item[][] = [
  [{ href: "/", label: "Home", icon: Home }, { href: "/sell", label: "New bill", icon: ShoppingBag }, { href: "/bills", label: "Bills", icon: ReceiptText }, { href: "/customers", label: "Customers", icon: Users }, { href: "/alterations", label: "Alterations", icon: Scissors, need: "alterations" }],
  [{ href: "/products", label: "Products", icon: Shirt }, { href: "/stock", label: "Stock", icon: Boxes, roles: S }, { href: "/purchases", label: "Purchases", icon: PackagePlus, need: "purchases", roles: S }, { href: "/labels", label: "Labels", icon: Tags, roles: S }],
  [{ href: "/register", label: "Cash register", icon: Wallet }, { href: "/expenses", label: "Expenses", icon: IndianRupee, need: "expenses", roles: S }, { href: "/offers", label: "Coupons", icon: Percent, need: "coupons", roles: S }, { href: "/reports", label: "Reports", icon: BarChart3, need: "reports", roles: S }],
  [{ href: "/staff", label: "Staff", icon: UserCog, roles: ["owner"] }, { href: "/settings", label: "Settings", icon: Gear, roles: ["owner"] }, { href: "/subscription", label: "Subscription", icon: BadgeCheck, roles: ["owner"] }],
];
const here = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function Mark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icon.svg" alt="" className={cx("size-9 shrink-0", className)} />;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const t = useT();
  const me = useMe();
  const [more, setMore] = useState(false);
  const [account, setAccount] = useState(false);
  const count = useCart((s) => s.lines.length);
  if (me.isPending) return <div className="grid min-h-dvh place-items-center"><Loading /></div>;
  if (!me.data) return <div className="grid min-h-dvh place-items-center"><Failed error={me.error as Error} retry={() => me.refetch()} /></div>;
  const { user, settings, subscription: sub } = me.data;
  const locked = (i: Item) => !!i.need && !sub.features.includes(i.need);
  const place = NAV.flat().find((i) => i.href !== "/" && here(path, i.href));
  const shut = path !== "/subscription" && (sub.state === "blocked" || sub.state === "pending");
  const groups = NAV.map((g) => g.filter((i) => !i.roles || i.roles.includes(user.role))).filter((g) => g.length);
  const selling = path === "/sell" && !(sub.state === "blocked" || sub.state === "pending");

  const menu = (full: boolean) => groups.map((g, n) => (
    <ul key={n} className={cx("space-y-0.5 py-2", n > 0 && "border-t border-white/12")}>
      {g.map((i) => (
        <li key={i.href}>
          <Link href={i.href} title={t(i.label)} aria-current={here(path, i.href) ? "page" : undefined}
            className={cx("relative flex h-11 items-center gap-3 rounded-md px-3 font-medium", !full && "justify-center xl:justify-start", here(path, i.href) ? "bg-white text-vat" : "text-[#cfd8ee] hover:bg-white/10 hover:text-white")}>
            <i.icon className="size-5 shrink-0" /><span className={cx("flex-1", !full && "sr-only xl:not-sr-only")}>{t(i.label)}</span>{locked(i) && <Lock aria-label={t("Not in your plan")} className={cx("size-4 shrink-0 opacity-70", !full && "absolute top-1 right-1 size-3.5 xl:static xl:size-4")} />}
          </Link>
        </li>
      ))}
    </ul>
  ));

  return (
    <div className="flex min-h-dvh">
      <aside className={cx("sticky top-0 hidden h-dvh w-18 shrink-0 flex-col bg-vat px-2.5 md:flex xl:w-60")}>
        <Link href="/" className="flex h-17 items-center justify-center gap-2.5 text-white xl:justify-start xl:px-1.5"><Mark className="rounded-md ring-1 ring-white/25" /><span className="sr-only truncate text-lg font-semibold xl:not-sr-only">{settings.shop_name}</span></Link>
        <nav aria-label={t("Main menu")} className="no-bar min-h-0 flex-1 overflow-y-auto">{menu(false)}</nav>
        <button type="button" onClick={() => setAccount(true)} title={t("My account")} className="mb-2 flex h-13 items-center justify-center gap-3 rounded-md border-t border-white/12 text-left text-white hover:bg-white/10 xl:justify-start xl:px-2">
          <span className="grid size-9 place-items-center rounded-full bg-white/15 font-semibold">{user.name.slice(0, 1).toUpperCase()}</span>
          <span className="sr-only min-w-0 xl:not-sr-only"><span className="block truncate leading-tight font-medium">{user.name}</span><span className="text-sm text-[#b9c5e2]">{t(user.role)}</span></span>
        </button>
      </aside>

      <div className={cx("flex min-w-0 flex-1 flex-col", selling && "h-dvh", !selling && "pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0")}>
        <header className={cx("sticky top-0 z-20 flex h-14 items-center gap-2.5 bg-vat px-4 text-white md:hidden", selling && "hidden")}>
          <Mark className="size-8 rounded-md ring-1 ring-white/25" /><span className="min-w-0 flex-1 truncate text-lg font-semibold">{settings.shop_name}</span>
          <button type="button" aria-label={t("My account")} onClick={() => setAccount(true)} className="grid size-11 place-items-center"><span className="grid size-8 place-items-center rounded-full bg-white/15 font-semibold">{user.name.slice(0, 1).toUpperCase()}</span></button>
        </header>
        <SubscriptionBar sub={sub} owner={user.role === "owner"} quiet={path === "/subscription"} />
        <main className={cx("min-w-0 flex-1", selling && "min-h-0 overflow-y-auto")}><Suspense fallback={<Loading />}>{shut || (place && locked(place)) ? <Locked sub={sub} owner={user.role === "owner"} what={shut ? undefined : place!.label} /> : children}</Suspense></main>
      </div>

      {!selling && (
        <nav aria-label={t("Main menu")} className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper md:hidden">
          <div className="grid h-17 grid-cols-5">
            {([["/", "Home", Home], ["/bills", "Bills", ReceiptText], ["/sell", "New bill", ShoppingBag], ["/products", "Products", Shirt]] as const).map(([href, label, Icon]) => (
              <Link key={href} href={href} aria-current={here(path, href) ? "page" : undefined} className={cx("relative flex flex-col items-center justify-center gap-0.5 text-sm font-medium", here(path, href) ? "text-indigo" : "text-soft")}>
                {href === "/sell" ? <span className="grid size-10 place-items-center rounded-md bg-indigo text-white"><Icon className="size-5" />{count > 0 && <span className="num absolute top-1 ml-8 grid h-5 min-w-5 place-items-center rounded-full bg-madder px-1 text-xs font-semibold">{count}</span>}</span> : <Icon className="size-5.5" />}
                <span className="leading-none">{t(label)}</span>
              </Link>
            ))}
            <button type="button" onClick={() => setMore(true)} className="flex flex-col items-center justify-center gap-0.5 text-sm font-medium text-soft"><Menu className="size-5.5" /><span className="leading-none">{t("More")}</span></button>
          </div>
        </nav>
      )}

      {more && (
        <Sheet title={t("More")} onClose={() => setMore(false)}>
          <ul className="grid grid-cols-3 gap-2">
            {groups.flat().filter((i) => !["/", "/bills", "/sell", "/products"].includes(i.href)).map((i) => (
              <li key={i.href}><Link href={i.href} onClick={() => setMore(false)} className="flex h-22 flex-col items-center justify-center gap-1.5 rounded-md border border-line px-1 text-center leading-tight font-medium active:bg-wash"><span className="relative"><i.icon className="size-6 text-indigo" />{locked(i) && <Lock aria-label={t("Not in your plan")} className="absolute -top-1 -right-4 size-3.5 text-soft" />}</span>{t(i.label)}</Link></li>
            ))}
          </ul>
        </Sheet>
      )}
      {account && <Account onClose={() => setAccount(false)} />}
    </div>
  );
}

export function LangSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <button type="button" onClick={() => setLang(lang === "hi" ? "en" : "hi")} className={cx("inline-flex h-11 items-center gap-2 rounded-md px-3 font-medium", dark ? "text-white hover:bg-white/10" : "text-indigo hover:bg-wash")}>
      <Languages className="size-5" />{lang === "hi" ? "English" : "हिंदी"}
    </button>
  );
}

function Account({ onClose }: { onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const me = useMe().data!;
  const [pw, setPw] = useState(false);
  const [f, setF] = useState({ current: "", password: "" });
  const out = async () => { try { await api("/logout", "POST"); } finally { useCart.getState().clear(); location.href = "/login"; } };
  return (
    <Sheet title={me.user.name} onClose={onClose}>
      <p className="text-soft">{me.user.username}, {t(me.user.role)}</p>
      <p className="text-soft">{t("Shop code")}: <b className="font-semibold text-ink">{me.subscription.code}</b></p>
      <div className="mt-4 divide-y divide-line border-y border-line">
        <div className="flex items-center justify-between py-1"><span className="font-medium">{t("Language")}</span><LangSwitch /></div>
        {pw ? (
          <form className="space-y-3 py-4" onSubmit={(e) => { e.preventDefault(); api("/password", "POST", f).then(() => { toast.success(t("Password changed")); onClose(); }, fail); }}>
            <Field label={t("Current password")}><Input type="password" autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
            <Field label={t("New password")} hint={t("At least 6 characters")}><Input type="password" autoComplete="new-password" required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
            <Button type="submit">{t("Change password")}</Button>
          </form>
        ) : <button type="button" onClick={() => setPw(true)} className="flex h-13 w-full items-center gap-3 font-medium"><KeyRound className="size-5 text-soft" />{t("Change password")}</button>}
        <Link href="/register" onClick={onClose} className="flex h-13 items-center gap-3 font-medium"><Wallet className="size-5 text-soft" />{t("Cash register")}</Link>
        <button type="button" onClick={out} className="flex h-13 w-full items-center gap-3 font-medium text-madder"><LogOut className="size-5" />{t("Log out")}</button>
      </div>
    </Sheet>
  );
}
