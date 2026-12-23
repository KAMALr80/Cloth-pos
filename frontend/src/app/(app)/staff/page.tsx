"use client";

import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Check, Failed, Field, Input, Loading, Num, Page, Panel, Select, Sheet, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Role, User } from "@/lib/types";

const CAN: Record<Role, string> = { owner: "Everything, also staff and settings", manager: "Billing, returns, stock, purchases and reports", cashier: "Billing, customers and alterations" };
export default function Staff() {
  const t = useT();
  const [open, setOpen] = useState<Partial<User> | null>(null);
  const r = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const log = useQuery({ queryKey: ["audit"], queryFn: () => api<{ id: number; user: string | null; action: string; ref: string | null; detail: string | null; created_at: string }[]>("/audit") });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  return (
    <Page title={t("Staff")} actions={<Button onClick={() => setOpen({})}><UserPlus className="size-5" />{t("Add staff")}</Button>}>
      <Panel flush><ul className="divide-y divide-line">{r.data.map((u) => <li key={u.id}><button type="button" onClick={() => setOpen(u)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#f7f9fc]"><span className="grid size-10 place-items-center rounded-full bg-wash font-semibold text-indigo">{u.name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{u.name}</span><span className="text-[0.95rem] text-soft">{u.username}</span></span>{!u.is_active && <Tag tone="bad">{t("Blocked")}</Tag>}<Tag tone={u.role === "owner" ? "info" : "plain"}>{t(u.role)}</Tag></button></li>)}</ul></Panel>
      <Panel flush className="mt-5" title={t("Activity")}>{!log.data?.length ? <p className="p-4 text-soft">{t("Returns, stock changes and settings changes are noted here.")}</p> : <ul className="max-h-96 divide-y divide-line overflow-y-auto">{log.data.map((a) => <li key={a.id} className="px-4 py-2.5"><span className="font-medium">{a.user}</span> <span>{t(a.action)}</span> <span className="num text-soft">{a.ref} {a.detail}</span><span className="num block text-sm text-soft">{dateTime(a.created_at)}</span></li>)}</ul>}</Panel>
      {open && <Edit u={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}
function Edit({ u, onClose }: { u: Partial<User>; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ name: u.name ?? "", username: u.username ?? "", phone: u.phone ?? "", role: u.role ?? ("cashier" as Role), password: "", is_active: u.is_active ?? true, commission_pct: u.commission_pct ?? 0 });
  return (
    <Sheet title={u.id ? u.name! : t("Add staff")} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); api(u.id ? `/users/${u.id}` : "/users", u.id ? "PUT" : "POST", f).then(() => { toast.success(t("Staff saved")); refresh(); onClose(); }, fail); }}>
      <Field label={t("Name")}><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label={t("Username")}><Input required autoCapitalize="none" pattern="[A-Za-z0-9_\-]+" title={t("Letters and numbers only")} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
      <Field label={u.id ? t("New password") : t("Password")} hint={u.id ? t("Leave empty to keep the old one") : t("At least 6 characters")}><Input type="password" autoComplete="new-password" required={!u.id} minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <Field label={t("Job")} hint={t(CAN[f.role])}><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}><option value="cashier">{t("cashier")}</option><option value="manager">{t("manager")}</option><option value="owner">{t("owner")}</option></Select></Field>
      <div className="grid grid-cols-2 gap-3"><Field label={t("Mobile number")}><Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label={t("Commission %")}><Num value={f.commission_pct} onValue={(v) => setF({ ...f, commission_pct: v ?? 0 })} /></Field></div>
      {u.id && <Check label={t("Can log in")} checked={f.is_active} onChange={(is_active) => setF({ ...f, is_active })} />}
      <Button type="submit" size="lg" className="w-full">{t("Save staff")}</Button></form></Sheet>
  );
}
