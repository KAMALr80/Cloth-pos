"use client";

import { useState } from "react";
import { toast } from "sonner";
import { LangSwitch } from "@/components/Shell";
import { Area, Button, Check, Field, Input, Num, Page, Panel, Select, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useRefresh, useSession } from "@/lib/session";
import type { Settings } from "@/lib/types";

export default function SettingsPage() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const { settings } = useSession();
  const [f, setF] = useState<Settings>(settings);
  const [busy, setBusy] = useState(false);
  const text = (k: keyof Settings, max = 120) => <Input maxLength={max} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;
  const num = (k: keyof Settings) => <Num value={Number(f[k])} onValue={(v) => setF({ ...f, [k]: v ?? 0 })} />;
  const save = (e: React.FormEvent) => { e.preventDefault(); setBusy(true); api("/settings", "PUT", f).then(() => { toast.success(t("Settings saved")); refresh(); }, fail).finally(() => setBusy(false)); };
  return (
    <Page title={t("Settings")} actions={<LangSwitch />}>
      <form onSubmit={save} className="space-y-4 md:space-y-5">
        <Panel title={t("Shop")}><div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Shop name")}>{text("shop_name", 80)}</Field><Field label={t("Line under the name")}>{text("tagline")}</Field><Field label={t("Address")} className="sm:col-span-2">{text("address", 250)}</Field><Field label={t("Phone")}>{text("phone", 30)}</Field><Field label={t("UPI ID")} hint={t("For the payment QR code, like shop@bank")}>{text("upi_id", 80)}</Field>
        </div></Panel>
        <Panel title="GST"><Check label={t("Charge GST on bills")} hint={t("Prices always include GST. Turn off if the shop is not registered or is in the composition scheme.")} checked={f.gst_enabled} onChange={(v) => setF({ ...f, gst_enabled: v })} />
          <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Field label="GSTIN"><Input maxLength={15} value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></Field><Field label={t("Clothes up to, per piece")} hint={t("Price without GST")}>{num("gst_threshold")}</Field><Field label={t("GST % up to this price")}>{num("gst_low")}</Field><Field label={t("GST % above it")}>{num("gst_high")}</Field></div>
          <p className="mt-3 text-soft">{t("Check rates and HSN codes with your accountant. If the government changes the slab, change it here.")}</p></Panel>
        <Panel title={t("Bill and receipt")}><div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Letters before the bill number")} hint={t("Up to 4 letters")}><Input required maxLength={4} pattern="[A-Za-z0-9]+" value={f.invoice_prefix} onChange={(e) => setF({ ...f, invoice_prefix: e.target.value.toUpperCase() })} /></Field><Field label={t("Receipt paper")}><Select value={f.receipt_width} onChange={(e) => setF({ ...f, receipt_width: e.target.value })}><option value="80">80 mm</option><option value="58">58 mm</option></Select></Field>
          <Field label={t("Message at the bottom")} className="sm:col-span-2"><Area rows={2} maxLength={250} value={f.receipt_footer} onChange={(e) => setF({ ...f, receipt_footer: e.target.value })} /></Field></div>
          <Check label={t("Round the bill to the nearest rupee")} checked={f.round_off} onChange={(v) => setF({ ...f, round_off: v })} /></Panel>
        <Panel title={t("Rules")}><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("Return within days")}>{num("return_days")}</Field><Field label={t("Cashier discount up to %")}>{num("cashier_max_discount")}</Field><Field label={t("Udhaar limit for new customers")}>{num("default_credit_limit")}</Field><Field label={t("Points for every ₹100")}>{num("points_per_100")}</Field><Field label={t("One point is worth ₹")}>{num("point_value")}</Field><Field label={t("Points needed to redeem")}>{num("min_redeem_points")}</Field></div>
          <Check label={t("Allow billing when stock is zero")} hint={t("Useful in the first days, before all stock is entered.")} checked={f.allow_negative_stock} onChange={(v) => setF({ ...f, allow_negative_stock: v })} /></Panel>
        <Button type="submit" size="lg" busy={busy} className="w-full sm:w-auto">{t("Save settings")}</Button>
      </form>
    </Page>
  );
}
