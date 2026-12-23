"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useRefresh, useSession } from "@/lib/session";
import type { Customer } from "@/lib/types";
import { Button, Field, Input, Num, Sheet, useFail } from "./ui";

export const MEASURES = [["chest", "Chest"], ["waist", "Waist"], ["hip", "Hip"], ["shoulder", "Shoulder"], ["sleeve", "Sleeve"], ["length", "Length"], ["neck", "Neck"], ["inseam", "Inseam"]] as const;

export function CustomerForm({ c, onClose }: { c?: Customer; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { senior, settings } = useSession();
  const [f, setF] = useState({ name: c?.name ?? "", phone: c?.phone ?? "", address: c?.address ?? "", gstin: c?.gstin ?? "", birthday: c?.birthday?.slice(0, 10) ?? "", notes: c?.notes ?? "" });
  const [m, setM] = useState<Record<string, string>>(c?.measurements ?? {});
  const [limit, setLimit] = useState<number | null>(c?.credit_limit ?? settings.default_credit_limit);
  const put = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    api(c ? `/customers/${c.id}` : "/customers", c ? "PUT" : "POST", { ...f, birthday: f.birthday || null, measurements: Object.fromEntries(Object.entries(m).filter(([, v]) => v)), credit_limit: limit ?? 0 }).then(() => { toast.success(t("Customer saved")); refresh(); onClose(); }, fail);
  };
  return (
    <Sheet title={c ? t("Edit customer") : t("Add customer")} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label={t("Name")}><Input required maxLength={120} value={f.name} onChange={put("name")} /></Field>
        <Field label={t("Mobile number")}><Input required inputMode="numeric" pattern="\d{10}" maxLength={10} title={t("Enter a 10-digit mobile number.")} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, "") })} /></Field>
        <Field label={t("Address")}><Input value={f.address} onChange={put("address")} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={t("Birthday")}><Input type="date" value={f.birthday} onChange={put("birthday")} /></Field><Field label="GSTIN"><Input maxLength={15} value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></Field></div>
        {senior && <Field label={t("Udhaar limit")} hint={t("0 means no udhaar.")}><Num value={limit} onValue={setLimit} /></Field>}
        <fieldset><legend className="mb-1.5 font-semibold">{t("Measurements in inches")}</legend><div className="grid grid-cols-4 gap-2">{MEASURES.map(([k, l]) => <label key={k} className="block"><span className="block truncate text-sm text-soft">{t(l)}</span><Input inputMode="decimal" maxLength={20} className="px-2" value={m[k] ?? ""} onChange={(e) => setM({ ...m, [k]: e.target.value })} /></label>)}</div></fieldset>
        <Field label={t("Note")}><Input maxLength={250} value={f.notes} onChange={put("notes")} /></Field>
        <Button type="submit" size="lg" className="w-full">{t("Save customer")}</Button>
      </form>
    </Sheet>
  );
}
