"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Supplier } from "@/lib/types";
import { Button, Field, Input, Sheet, useFail } from "./ui";

export function SupplierForm({ s, onClose, onSaved }: { s: Partial<Supplier>; onClose: () => void; onSaved?: (s: Supplier) => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ name: s.name ?? "", phone: s.phone ?? "", gstin: s.gstin ?? "", address: s.address ?? "" });
  return (
    <Sheet title={s.id ? t("Edit supplier") : t("Add supplier")} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); api<Supplier>(s.id ? `/suppliers/${s.id}` : "/suppliers", s.id ? "PUT" : "POST", f).then((x) => { refresh(); onSaved?.(x); onClose(); }, fail); }}>
        <Field label={t("Name")}><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("Mobile number")}><Input inputMode="tel" maxLength={20} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="GSTIN"><Input maxLength={15} value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></Field>
        <Field label={t("Address")}><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Button type="submit" size="lg" className="w-full">{t("Save supplier")}</Button>
      </form>
    </Sheet>
  );
}
