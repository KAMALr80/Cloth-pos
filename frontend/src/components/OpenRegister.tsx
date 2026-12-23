"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import { Button, Field, Num, useFail } from "./ui";

export function OpenRegister() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [cash, setCash] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="mx-auto w-full max-w-sm space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); setBusy(true); api("/shift/open", "POST", { opening_cash: cash ?? 0 }).then(refresh, fail).finally(() => setBusy(false)); }}>
      <div><h1 className="text-2xl">{t("Open your cash register")}</h1><p className="mt-1 text-soft">{t("Count the cash in the drawer before the first bill. At closing the software tells you how much should be there.")}</p></div>
      <Field label={t("Cash in drawer now")}><Num value={cash} onValue={setCash} placeholder="0" className="h-14 text-2xl! font-semibold" /></Field>
      <Button type="submit" size="lg" busy={busy} className="w-full">{t("Open register")}</Button>
    </form>
  );
}
