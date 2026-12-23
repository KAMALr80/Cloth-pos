"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LangSwitch } from "@/components/Shell";
import { Button, Field, Input } from "@/components/ui";
import type { AdminMe } from "@/lib/admin";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function AdminLogin() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState({ username: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = "Admin"; }, []);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { const me = await api<AdminMe>("/admin/login", "POST", f); qc.clear(); qc.setQueryData(["admin", "me"], me); router.replace("/admin"); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <main className="grid min-h-dvh place-items-center bg-vat p-4"><div className="w-full max-w-sm bg-paper p-6 sm:p-8">
      <div className="mb-5 flex items-center justify-between"><h1 className="text-3xl">{t("Admin panel")}</h1><LangSwitch /></div>
      <form onSubmit={go} className="space-y-4">
        <Field label={t("Username")}><Input required autoCapitalize="none" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
        <Field label={t("Password")}><Input required type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {err && <p role="alert" className="rounded-md bg-madder-wash px-3 py-2.5 text-madder">{t(err)}</p>}
        <Button type="submit" size="lg" busy={busy} className="w-full">{t("Log in")}</Button>
      </form></div></main>
  );
}
