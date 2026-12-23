"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { FeatureChecks, Limits } from "@/components/admin/Terms";
import { PlanCard } from "@/components/PlanCard";
import { Button, Check, Failed, Field, Input, Loading, Num, Page, Sheet, Tag, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { useRefresh } from "@/lib/session";
import type { Plan } from "@/lib/types";

export default function Plans() {
  const t = useT();
  const [open, setOpen] = useState<Partial<Plan> | null>(null);
  const r = useQuery({ queryKey: ["admin", "plans"], queryFn: () => api<Plan[]>("/admin/plans") });
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  return (
    <Page title={t("Plans")} actions={<Button onClick={() => setOpen({})}><Plus className="size-5" />{t("New plan")}</Button>}>
      <p className="mb-4 max-w-prose text-soft">{t("Shops see these plans when they pay. A change counts for the next payment, shops that already paid keep what they bought.")}</p>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{r.data.map((p) => <li key={p.id}><PlanCard p={p} tag={p.is_active ? undefined : <Tag>{t("Hidden")}</Tag>}><div className="flex items-center justify-between border-t border-line pt-3"><span className="num text-soft">{t("{n} shops", { n: p.shops ?? 0 })}</span><Button kind="line" size="sm" onClick={() => setOpen(p)}>{t("Edit")}</Button></div></PlanCard></li>)}</ul>
      {open && <Edit p={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}
function Edit({ p, onClose }: { p: Partial<Plan>; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [f, setF] = useState({ name: p.name ?? "", tagline: p.tagline ?? "", price: p.price ?? null, days: p.days ?? 30, features: p.features ?? FEATURES.map((x) => x[0]), max_staff: p.max_staff ?? null, max_products: p.max_products ?? null, sort: p.sort ?? 9, is_popular: p.is_popular ?? false, is_active: p.is_active ?? true });
  return (
    <Sheet title={p.id ? p.name! : t("New plan")} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); api(p.id ? `/admin/plans/${p.id}` : "/admin/plans", p.id ? "PUT" : "POST", { ...f, price: f.price ?? 0 }).then(() => { toast.success(t("Plan saved")); refresh(); onClose(); }, fail); }}>
      <Field label={t("Name")}><Input required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label={t("Line under the name")}><Input maxLength={120} value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label={t("Price in ₹")}><Num required value={f.price} onValue={(price) => setF({ ...f, price })} /></Field><Field label={t("How many days")}><Num required value={f.days} onValue={(d) => setF({ ...f, days: Math.floor(d ?? 0) })} /></Field></div>
      <FeatureChecks value={f.features} onChange={(features) => setF({ ...f, features })} /><Limits value={f} onChange={(l) => setF({ ...f, ...l })} />
      <Field label={t("Place in the list")} hint={t("1 is first")}><Num value={f.sort} onValue={(v) => setF({ ...f, sort: Math.floor(v ?? 0) })} /></Field>
      <Check label={t("Mark as most chosen")} checked={f.is_popular} onChange={(is_popular) => setF({ ...f, is_popular })} /><Check label={t("Offer this plan")} hint={t("Turn off to hide it from shops.")} checked={f.is_active} onChange={(is_active) => setF({ ...f, is_active })} />
      <Button type="submit" size="lg" className="w-full" disabled={!f.days}>{t("Save plan")}</Button></form></Sheet>
  );
}
