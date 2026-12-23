"use client";

import { Check, Minus } from "lucide-react";
import { FEATURES, span } from "@/lib/features";
import { rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Plan } from "@/lib/types";
import { cx, Tag } from "./ui";

export function PlanCard({ p, children, tag }: { p: Plan; children?: React.ReactNode; tag?: React.ReactNode }) {
  const t = useT();
  return (
    <div className={cx("flex h-full flex-col border bg-paper p-5", p.is_popular ? "border-2 border-indigo" : "border-line", !p.is_active && "opacity-60")}>
      <div className="flex min-h-7 items-start justify-between gap-2"><h3 className="text-xl">{p.name}</h3>{tag ?? (p.is_popular && <Tag tone="info">{t("Most chosen")}</Tag>)}</div>
      {p.tagline && <p className="text-soft">{t(p.tagline)}</p>}
      <p className="mt-3"><span className="num text-4xl font-semibold" style={{ fontStretch: "85%" }}>{rs(p.price)}</span> <span className="text-soft">/ {span(p.days, t)}</span></p>
      <ul className="mt-4 mb-5 flex-1 space-y-1.5">
        <li className="flex gap-2"><Check className="mt-0.5 size-5 shrink-0 text-neem" />{t("Billing, stock, customers, labels")}</li>
        <li className="flex gap-2"><Check className="mt-0.5 size-5 shrink-0 text-neem" />{p.max_staff ? t("{n} logins", { n: p.max_staff }) : t("Any number of logins")}</li>
        <li className="flex gap-2"><Check className="mt-0.5 size-5 shrink-0 text-neem" />{p.max_products ? t("{n} products", { n: p.max_products }) : t("Any number of products")}</li>
        {FEATURES.map(([k, l]) => { const on = p.features.includes(k); return <li key={k} className={cx("flex gap-2", !on && "text-soft")}>{on ? <Check className="mt-0.5 size-5 shrink-0 text-neem" /> : <Minus aria-label={t("Not included")} className="mt-0.5 size-5 shrink-0 text-[#a9b4c8]" />}{t(l)}</li>; })}
      </ul>
      {children}
    </div>
  );
}
