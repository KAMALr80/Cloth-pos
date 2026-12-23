"use client";

import { Info, Lock, Phone, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Subscription } from "@/lib/types";
import { cx, Empty, LinkButton } from "./ui";

/** One line at the top, only when there is something to know. */
export function SubscriptionBar({ sub, owner, quiet }: { sub: Subscription; owner: boolean; quiet: boolean }) {
  const t = useT();
  const [hidden, setHidden] = useState("");
  const n = sub.days_left ?? 0;
  const text = sub.state === "expired" ? t("Your subscription has ended. You can see everything, but new bills are stopped.") : sub.state === "grace" ? t("Your subscription has ended. Pay now, billing will stop soon.")
    : sub.state === "trial" ? (n === 0 ? t("Your free trial ends today.") : t("Free trial: {n} days left.", { n })) : sub.state === "active" && n <= 7 ? (n === 0 ? t("Your subscription ends today.") : t("Your subscription ends in {n} days.", { n })) : "";
  const tone = sub.state === "expired" ? "bg-madder text-white" : sub.state === "grace" || n <= 3 ? "bg-haldi-wash text-[#6d4803]" : "bg-wash text-vat";
  return (
    <>
      {text && !quiet && (owner || sub.state !== "trial") && (
        <div role="status" className={cx("flex flex-wrap items-center justify-center gap-x-3 px-4 py-2 text-center font-medium", tone)}>
          <span>{text}</span>{owner && (sub.waiting ? <span>{t("Your payment is being checked.")}</span> : <Link href="/subscription" className="font-semibold underline underline-offset-2">{sub.state === "trial" ? t("See plans") : t("Renew")}</Link>)}
        </div>
      )}
      {sub.notice && hidden !== sub.notice && <div className="flex items-center gap-2 border-b border-line bg-paper py-1 pr-1 pl-4"><Info className="size-5 shrink-0 text-indigo" /><span className="flex-1">{sub.notice}</span><button type="button" aria-label={t("Close")} onClick={() => setHidden(sub.notice)} className="grid size-9 place-items-center text-soft"><X className="size-4" /></button></div>}
    </>
  );
}

export function Locked({ sub, owner, what }: { sub: Subscription; owner: boolean; what?: string }) {
  const t = useT();
  const blocked = sub.state === "blocked";
  const title = what ? t("{n} is not in your plan", { n: t(what) }) : blocked ? t("This shop has been stopped") : sub.waiting ? t("Your payment is being checked") : t("Choose a plan to start");
  const text = what ? (owner ? t("Choose a bigger plan to use it. Your data is safe.") : t("Ask the shop owner to change the plan.")) : blocked ? sub.block_reason || t("Please call us to start it again.") : sub.waiting ? t("The software opens by itself as soon as it is approved.") : owner ? t("Pay by UPI, tell us, and we switch it on.") : t("Ask the shop owner to log in and choose a plan.");
  return (
    <div className="grid min-h-[70dvh] place-items-center"><div>
      <Lock className="mx-auto size-10 text-[#a9b4c8]" strokeWidth={1.5} />
      <Empty title={title} text={text} action={<span className="flex flex-wrap justify-center gap-2">{owner && !blocked && <LinkButton href="/subscription">{sub.waiting ? t("See payment") : t("See plans")}</LinkButton>}{sub.support.phone && <a href={`tel:+91${sub.support.phone}`} className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-paper px-4 font-semibold"><Phone className="size-5" />{t("Call {n}", { n: sub.support.name })}</a>}</span>} />
    </div></div>
  );
}
