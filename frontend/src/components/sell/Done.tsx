"use client";

import { Check, MessageCircle, Printer } from "lucide-react";
import { useEffect, useRef } from "react";
import { rs, qty } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { openPrint } from "@/lib/print";
import type { Sale, Settings } from "@/lib/types";
import { Button, Total } from "../ui";

export function whatsapp(s: Sale, shop: Settings) {
  const text = [`*${shop.shop_name}*`, `Bill ${s.invoice_no}`, "", ...s.items.map((i) => `${i.name} ${[i.size, i.color].filter(Boolean).join(" ")} x ${qty(i.qty)}: ${rs(i.total + i.bill_share)}`), "",
    ...(s.bill_discount + s.coupon_discount + s.points_discount > 0 ? [`Discount: ${rs(s.bill_discount + s.coupon_discount + s.points_discount)}`] : []), `*Total: ${rs(s.total)}*`, ...(s.due > 0 ? [`Due: ${rs(s.due)}`] : []), "", shop.receipt_footer].join("\n");
  const phone = s.customer?.phone ? `91${s.customer.phone}` : "";
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

export function Done({ sale, shop, onNext }: { sale: Sale; shop: Settings; onNext: () => void }) {
  const t = useT();
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => { next.current?.focus(); }, []);
  return (
    <div className="grid min-h-full place-items-center bg-paper p-5">
      <div className="w-full max-w-sm">
        <span className="grid size-14 place-items-center rounded-full bg-neem text-white"><Check className="size-8" strokeWidth={3} /></span>
        <h1 className="mt-4 text-3xl">{t("Bill saved")}</h1>
        <p className="num text-soft">{sale.invoice_no}{sale.customer && `, ${sale.customer.name}`}</p>
        <div className="my-5 border-y border-line py-3">
          <Total label={t("Bill total")} strong>{rs(sale.total)}</Total>
          {sale.change_given > 0 && <Total label={t("Give back")} strong tone="text-neem">{rs(sale.change_given)}</Total>}
          {sale.due > 0 && <Total label={t("On udhaar")} strong tone="text-madder">{rs(sale.due)}</Total>}
          {sale.points_earned > 0 && <Total label={t("Points earned")}>{sale.points_earned}</Total>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button kind="line" size="lg" onClick={() => openPrint(`/print/bill/${sale.id}?auto=1`)}><Printer className="size-5" />{t("Print")}</Button>
          <Button kind="line" size="lg" onClick={() => whatsapp(sale, shop)}><MessageCircle className="size-5" />WhatsApp</Button>
          <button ref={next} type="button" onClick={onNext} className="col-span-2 h-14 rounded-md bg-indigo text-lg font-semibold text-white hover:bg-vat">{t("Next customer")}</button>
        </div>
      </div>
    </div>
  );
}
