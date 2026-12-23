"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DoorFrame } from "@/components/DoorFrame";
import { Button, Failed, Field, Input, Loading } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { enterShop } from "@/lib/enter";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/types";

type Boot = { brand: string; phone: string; signup_open: boolean; trial_days: number; shop_name: string | null };

export default function Login() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState({ shop: "", username: "", password: "" });
  const [known, setKnown] = useState<string | null>(null); // the code this device used last time
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { let c = ""; try { c = new URLSearchParams(location.search).get("shop") ?? localStorage.getItem("thaan-shop") ?? ""; } catch { /* storage is off */ } setKnown(c); setF((x) => ({ ...x, shop: c })); }, []);
  const boot = useQuery({ queryKey: ["boot", known], queryFn: () => api<Boot>(`/boot?shop=${encodeURIComponent(known ?? "")}`), enabled: known !== null });
  const name = boot.data?.shop_name;

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { enterShop(qc, await api<Me>("/login", "POST", f)); router.replace("/"); } catch (x) { setErr(x as ApiError); setBusy(false); }
  };
  return (
    <DoorFrame>
      {boot.isPending ? <Loading /> : boot.error ? <Failed error={boot.error} retry={() => boot.refetch()} /> : <>
        <form onSubmit={go} className="space-y-4">
          <div className="mb-6"><h1 className="text-3xl md:text-4xl">{name ?? boot.data.brand}</h1><p className="mt-1.5 text-soft">{t("Log in to start billing")}</p></div>
          {name ? <p className="flex items-center justify-between rounded-md bg-wash px-3 py-1"><span className="truncate">{t("Shop code")}: <b className="font-semibold">{known}</b></span><button type="button" className="min-h-9 shrink-0 pl-3 font-medium text-indigo hover:underline" onClick={() => { setKnown(""); setF({ ...f, shop: "" }); }}>{t("Other shop")}</button></p>
            : <Field label={t("Shop code")} hint={t("You got it when the shop was made, like asha-silks")}><Input required autoCapitalize="none" spellCheck={false} value={f.shop} onChange={(e) => setF({ ...f, shop: e.target.value })} /></Field>}
          <Field label={t("Username")}><Input required autoCapitalize="none" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
          <Field label={t("Password")}><Input required type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          {err && <p role="alert" className="rounded-md bg-madder-wash px-3 py-2.5 text-madder">{t(err.message)}</p>}
          <Button type="submit" size="lg" busy={busy} className="w-full">{t("Log in")}</Button>
        </form>
        <p className="mt-6 border-t border-line pt-5 text-soft">{boot.data.signup_open && <>{t("New shop?")} <Link href="/signup" className="font-semibold text-indigo hover:underline">{boot.data.trial_days > 0 ? t("Try free for {n} days", { n: boot.data.trial_days }) : t("Make an account")}</Link><br /></>}{boot.data.phone && <>{t("Help")}: <a href={`tel:+91${boot.data.phone}`} className="num font-medium text-indigo">{boot.data.phone}</a></>}</p>
      </>}
    </DoorFrame>
  );
}
