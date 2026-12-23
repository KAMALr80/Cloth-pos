"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import QR from "qrcode";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Area, Button, Check, Field, Input, Num, Page, Panel, useFail } from "@/components/ui";
import { type AdminSettings, useAdmin } from "@/lib/admin";
import { api } from "@/lib/api";
import { upiLink } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { shrink } from "@/lib/photo";
import { useRefresh } from "@/lib/session";

export default function AdminSettingsPage() {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const live = useAdmin().data!.settings;
  const [f, setF] = useState<AdminSettings>(live);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const [pw, setPw] = useState({ current: "", password: "" });
  const file = useRef<HTMLInputElement>(null);
  const good = /^[\w.-]+@[\w.-]+$/.test(f.upi_id);
  useEffect(() => { if (good) QR.toDataURL(upiLink(f.upi_id, f.upi_name || f.brand, 1, "test"), { width: 400, margin: 1, color: { dark: "#17223b" } }).then(setQr); }, [good, f.upi_id, f.upi_name, f.brand]);
  const save = (e: React.FormEvent) => { e.preventDefault(); setBusy(true); api("/admin/settings", "PUT", f).then(() => { toast.success(t("Settings saved")); refresh(); }, fail).finally(() => setBusy(false)); };
  const upload = async (x?: File) => { if (!x) return; try { const d = new FormData(); d.append("image", await shrink(x)); await api("/admin/settings/qr", "POST", d); toast.success(t("QR code saved")); refresh(); } catch (e) { fail(e as Error); } };
  return (
    <Page title={t("Settings")}>
      <form onSubmit={save} className="space-y-4 md:space-y-5">
        <Panel title={t("How shops pay you")}>
          <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
            <div className="space-y-4"><Field label={t("Your UPI ID")} hint={t("The best way: the QR code then carries the exact amount and the shop's name.")}><Input autoCapitalize="none" placeholder="name@bank" value={f.upi_id} onChange={(e) => setF({ ...f, upi_id: e.target.value.trim() })} /></Field><Field label={t("Name on the UPI account")}><Input maxLength={60} value={f.upi_name} onChange={(e) => setF({ ...f, upi_name: e.target.value })} /></Field>
              <div><span className="mb-1 block text-[0.95rem] font-medium">{t("Or your own QR code picture")}</span><div className="flex flex-wrap gap-2"><Button kind="line" onClick={() => file.current?.click()}><ImagePlus className="size-5" />{live.qr_image ? t("Change picture") : t("Upload QR code")}</Button>{live.qr_image && <Button kind="line" onClick={() => api("/admin/settings/qr", "DELETE").then(refresh, fail)}><Trash2 className="size-4.5" />{t("Remove")}</Button>}</div><span className="mt-1 block text-sm text-soft">{t("If there is a picture, shops see the picture. They then type the amount themselves.")}</span><input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></div>
              <Field label={t("Message under the QR code")}><Area rows={2} maxLength={300} value={f.pay_note} onChange={(e) => setF({ ...f, pay_note: e.target.value })} /></Field></div>
            <figure className="self-start border border-line p-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {live.qr_image || (good && qr) ? <img src={live.qr_image ? `/api/media/platform/${live.qr_image}` : qr} alt={t("Your QR code")} className="mx-auto max-h-72 w-full object-contain" /> : <p className="grid h-48 place-items-center text-soft">{t("No QR code yet")}</p>}
              <figcaption className="mt-2 text-[0.95rem] text-soft">{live.qr_image ? t("Shops see this picture") : good ? t("Scan it to test: it asks for ₹1") : t("Shops will see it here")}</figcaption></figure>
          </div>
        </Panel>
        <Panel title={t("Contact")}><div className="grid gap-4 sm:grid-cols-2"><Field label={t("Name of the software")}><Input required maxLength={60} value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></Field><Field label={t("Your mobile number")} hint={t("Shops call and message this number after they pay.")}><Input inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} /></Field></div></Panel>
        <Panel title={t("Rules")}><Check label={t("New shops can sign up by themselves")} hint={t("Turn off and only you can add shops.")} checked={f.signup_open} onChange={(signup_open) => setF({ ...f, signup_open })} />
          <div className="mt-2 grid gap-4 sm:grid-cols-2"><Field label={t("Free trial days")} hint={t("0 means a new shop waits until you start it.")}><Num value={f.trial_days} onValue={(v) => setF({ ...f, trial_days: Math.floor(v ?? 0) })} /></Field><Field label={t("Extra days after the end")} hint={t("The shop still works in these days, with a warning. After them new bills stop.")}><Num value={f.grace_days} onValue={(v) => setF({ ...f, grace_days: Math.floor(v ?? 0) })} /></Field></div></Panel>
        <Panel title={t("Message to all shops")}><Field label={t("One line at the top of every shop")} hint={t("Leave empty to show nothing.")}><Input maxLength={200} value={f.notice} onChange={(e) => setF({ ...f, notice: e.target.value })} /></Field></Panel>
        <Button type="submit" size="lg" busy={busy} className="w-full sm:w-auto">{t("Save settings")}</Button>
      </form>
      <Panel title={t("Change password")} className="mt-8"><form className="grid items-end gap-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); api("/admin/password", "POST", pw).then(() => { toast.success(t("Password changed")); setPw({ current: "", password: "" }); }, fail); }}><Field label={t("Current password")}><Input required type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field><Field label={t("New password, at least 8 characters")}><Input required type="password" minLength={8} autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field><Button type="submit" kind="line">{t("Change password")}</Button></form></Panel>
    </Page>
  );
}
