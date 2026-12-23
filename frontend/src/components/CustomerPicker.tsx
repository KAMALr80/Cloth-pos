"use client";

import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { api, query } from "@/lib/api";
import { rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Customer, Page } from "@/lib/types";
import { Button, Field, Input, SearchBox, Sheet, Tag, useFail } from "./ui";

export function CustomerPicker({ onPick, onClose }: { onPick: (c: Customer) => void; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const list = useQuery({ queryKey: ["customers", "pick", dq], queryFn: () => api<Page<Customer>>(`/customers${query({ q: dq, per_page: 12 })}`), placeholderData: (p) => p });
  const [add, setAdd] = useState<{ name: string; phone: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const digits = q.replace(/\D/g, "").slice(-10);

  if (add) {
    return (
      <Sheet title={t("New customer")} onClose={onClose}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setBusy(true); api<Customer>("/customers", "POST", add).then(onPick, fail).finally(() => setBusy(false)); }}>
          <Field label={t("Mobile number")}><Input required inputMode="numeric" pattern="\d{10}" maxLength={10} title={t("Enter a 10-digit mobile number.")} value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label={t("Name")}><Input required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /></Field>
          <Button type="submit" size="lg" busy={busy} className="w-full">{t("Save customer")}</Button>
        </form>
      </Sheet>
    );
  }
  return (
    <Sheet title={t("Choose customer")} onClose={onClose}>
      <div className="flex gap-2"><SearchBox value={q} onChange={setQ} placeholder={t("Name or mobile number")} inputMode="search" />
        <Button kind="line" onClick={() => setAdd({ phone: digits.length >= 4 ? digits : "", name: /\d/.test(q) ? "" : q })}><UserPlus className="size-5" />{t("New")}</Button></div>
      <ul className="mt-3 min-h-60 divide-y divide-line">
        {list.data?.data.map((c) => (
          <li key={c.id}><button type="button" onClick={() => onPick(c)} className="flex w-full items-center justify-between gap-3 px-1 py-3 text-left hover:bg-wash">
            <span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="num text-soft">{c.phone}</span></span>
            <span className="flex shrink-0 gap-1.5">{c.points > 0 && <Tag>{t("{n} points", { n: c.points })}</Tag>}{c.due > 0 && <Tag tone="bad">{t("{n} due", { n: rs(c.due) })}</Tag>}</span>
          </button></li>
        ))}
        {list.data && !list.data.data.length && <li className="py-8 text-center text-soft">{t("No customer found. Add them with New.")}</li>}
      </ul>
    </Sheet>
  );
}
