"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DoorFrame } from "@/components/DoorFrame";
import { Button, Check, Empty, Failed, Field, Input, Loading } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { enterShop } from "@/lib/enter";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/types";

export default function Signup() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const boot = useQuery({ queryKey: ["boot", ""], queryFn: () => api<{ brand: string; phone: string; signup_open: boolean; trial_days: number }>("/boot") });
  const [f, setF] = useState({ shop_name: "", name: "", phone: "", city: "", username: "", password: "", demo: false });
  const [err, setErr] = useState<ApiError | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: k === "phone" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value });
  const bad = (k: string) => { const m = err?.errors[k]?.[0]; return m && t(m); };
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { const x = await api<Me>("/signup", "POST", f); enterShop(qc, x); setMe(x); } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  };
  if (me) return (
    <DoorFrame>
      <h1 className="text-3xl md:text-4xl">{t("Your shop is ready")}</h1>
      <p className="mt-2 text-soft">{t("Write these down. Every login needs them.")}</p>
      <dl className="my-5 divide-y divide-line border-2 border-dashed border-indigo px-4"><div className="py-3"><dt className="text-soft">{t("Shop code")}</dt><dd className="text-2xl font-semibold break-all">{me.subscription.code}</dd></div><div className="py-3"><dt className="text-soft">{t("Username")}</dt><dd className="text-2xl font-semibold">{me.user.username}</dd></div></dl>
      <Button size="lg" onClick={() => router.replace("/")}>{t("Open the shop")}</Button>
    </DoorFrame>
  );
  return (
    <DoorFrame>
      {boot.isPending ? <Loading /> : boot.error ? <Failed error={boot.error} retry={() => boot.refetch()} /> : !boot.data.signup_open ? <Empty title={t("New shops are added by our team")} text={boot.data.phone ? t("Please call {n}.", { n: boot.data.phone }) : undefined} action={<Link href="/login" className="font-semibold text-indigo underline">{t("Log in")}</Link>} /> : (
        <form onSubmit={go} className="space-y-4">
          <div className="mb-5"><h1 className="text-3xl md:text-4xl">{t("Set up your shop")}</h1><p className="mt-1.5 text-soft">{boot.data.trial_days > 0 ? t("Free for {n} days. No payment now.", { n: boot.data.trial_days }) : t("Choose a plan after this step.")}</p></div>
          <Field label={t("Shop name")} error={bad("shop_name")}><Input required maxLength={80} value={f.shop_name} onChange={put("shop_name")} /></Field>
          <Field label={t("Your name")} error={bad("name")}><Input required maxLength={80} autoComplete="name" value={f.name} onChange={put("name")} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label={t("Mobile number")} error={bad("phone")}><Input required inputMode="numeric" autoComplete="tel-national" pattern="[6-9]\d{9}" title={t("Enter a 10-digit mobile number.")} value={f.phone} onChange={put("phone")} /></Field><Field label={t("City")}><Input maxLength={60} value={f.city} onChange={put("city")} /></Field></div>
          <Field label={t("Username")} hint={t("Letters and numbers only")} error={bad("username")}><Input required autoCapitalize="none" autoComplete="username" pattern="[A-Za-z0-9_\-]+" value={f.username} onChange={put("username")} /></Field>
          <Field label={t("Password")} hint={t("At least 6 characters")} error={bad("password")}><Input required type="password" minLength={6} autoComplete="new-password" value={f.password} onChange={put("password")} /></Field>
          <Check label={t("Add sample products and bills")} hint={t("To try the software. Leave it off for your real shop.")} checked={f.demo} onChange={(demo) => setF({ ...f, demo })} />
          {err && !Object.keys(err.errors).length && <p role="alert" className="rounded-md bg-madder-wash px-3 py-2.5 text-madder">{t(err.message)}</p>}
          <Button type="submit" size="lg" busy={busy} className="w-full">{busy ? t("Making your shop") : t("Make my shop")}</Button>
          <p className="text-center"><Link href="/login" className="font-medium text-indigo hover:underline">{t("I already have a shop")}</Link></p>
        </form>)}
    </DoorFrame>
  );
}
