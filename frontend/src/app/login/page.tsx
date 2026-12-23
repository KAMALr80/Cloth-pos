"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LangSwitch } from "@/components/Shell";
import { Swatch } from "@/components/Swatch";
import { Button, Check, Failed, Field, Input, Loading } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { Me, Weave } from "@/lib/types";

const RACK: [string, Weave][] = [["#7B1E33", "zari"], ["#E0A32E", "stripe"], ["#1E5A46", "check"], ["#F4F2EC", "print"], ["#2F4A86", "twill"], ["#C22367", "print"], ["#A9502B", "check"]];

export default function Login() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const boot = useQuery({ queryKey: ["boot"], queryFn: () => api<{ setup: boolean; shop_name: string }>("/boot") });
  const [f, setF] = useState({ username: "", password: "", name: "", shop_name: "", demo: false });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const setup = boot.data?.setup;
  const put = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const me = await api<Me>(setup ? "/setup" : "/login", "POST", setup ? f : { username: f.username, password: f.password });
      qc.clear();
      qc.setQueryData(["me"], me);
      router.replace("/");
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  };

  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="flex h-36 gap-1 overflow-hidden bg-vat px-4 sm:h-48 lg:h-auto lg:gap-2 lg:px-10" aria-hidden>
        {RACK.map(([c, w], i) => <Swatch key={i} colors={[c]} weave={w} pinked className="min-w-0 flex-1" />).map((s, i) => <div key={i} className="flex flex-1" style={{ height: `${[78, 90, 70, 84, 94, 74, 86][i]}%` }}>{s}</div>)}
      </div>
      <main className="flex flex-1 flex-col bg-paper px-5 py-6 sm:px-10">
        <div className="flex justify-end"><LangSwitch /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-10">
          {boot.isPending ? <Loading /> : boot.error ? <Failed error={boot.error} retry={() => boot.refetch()} /> : (
            <form onSubmit={go} className="space-y-4">
              <div className="mb-6">
                <h1 className="text-3xl md:text-4xl">{setup ? t("Set up your shop") : boot.data!.shop_name}</h1>
                <p className="mt-1.5 text-soft">{setup ? t("Make the owner login. You can add staff later.") : t("Log in to start billing")}</p>
              </div>
              {setup && <>
                <Field label={t("Shop name")} error={err?.errors.shop_name?.[0]}><Input required value={f.shop_name} onChange={put("shop_name")} /></Field>
                <Field label={t("Your name")} error={err?.errors.name?.[0]}><Input required value={f.name} onChange={put("name")} /></Field>
              </>}
              <Field label={t("Username")} error={setup ? err?.errors.username?.[0] : undefined}><Input required autoCapitalize="none" autoComplete="username" value={f.username} onChange={put("username")} /></Field>
              <Field label={t("Password")} hint={setup ? t("At least 6 characters") : undefined} error={err?.errors.password?.[0]}><Input required type="password" minLength={setup ? 6 : 1} autoComplete={setup ? "new-password" : "current-password"} value={f.password} onChange={put("password")} /></Field>
              {setup && <Check label={t("Add sample products and bills")} hint={t("To try the software. Leave it off for your real shop.")} checked={f.demo} onChange={(demo) => setF({ ...f, demo })} />}
              {err && (!setup || !Object.keys(err.errors).length) && <p role="alert" className="rounded-md bg-madder-wash px-3 py-2.5 text-madder">{t(err.message)}</p>}
              <Button type="submit" size="lg" busy={busy} className="w-full">{setup ? t("Open the shop") : t("Log in")}</Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
