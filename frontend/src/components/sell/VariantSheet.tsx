"use client";

import { useState } from "react";
import { qty as fq, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";
import { Button, cx, Field, Num, Sheet, Tag } from "../ui";
import { Swatch } from "../Swatch";

/** Pick colour, then size. Sizes without stock stay visible, so the cashier can answer "do you have it in L?" */
export function VariantSheet({ product: p, start, onAdd, onClose }: { product: Product; start?: Variant; onAdd: (v: Variant, qty: number) => void; onClose: () => void }) {
  const t = useT();
  const { settings } = useSession();
  const colors = [...new Map(p.variants.map((v) => [v.color, v])).values()];
  const [color, setColor] = useState(start?.color ?? (colors.find((c) => p.variants.some((v) => v.color === c.color && v.stock > 0)) ?? colors[0]).color);
  const sizes = p.variants.filter((v) => v.color === color);
  const metre = p.unit === "mtr";
  const [size, setSize] = useState(metre ? sizes[0].size : "");
  const [n, setN] = useState<number | null>(metre ? 1 : 1);
  const v = sizes.find((x) => x.size === size);
  const off = (x: Variant) => x.stock <= 0 && !settings.allow_negative_stock;

  return (
    <Sheet title={p.name} onClose={onClose} footer={metre && v ? <Button size="lg" disabled={!n} onClick={() => { onAdd(v, n!); onClose(); }}>{t("Add {n} m, {p}", { n: fq(n ?? 0), p: rs(v.price * (n ?? 0)) })}</Button> : undefined}>
      <p className="text-soft">{[p.brand?.name, p.fabric, p.style_code].filter(Boolean).join(", ")}</p>
      <h3 className="mt-4 mb-2 text-lg">{t("Colour")}</h3>
      <div className="flex flex-wrap gap-2">
        {colors.map((c) => {
          const left = p.variants.filter((x) => x.color === c.color).reduce((a, x) => a + x.stock, 0);
          return (
            <button key={c.color} type="button" aria-pressed={c.color === color} onClick={() => setColor(c.color)}
              className={cx("w-22 rounded-md border-2 p-1 text-center", c.color === color ? "border-indigo" : "border-transparent hover:border-line")}>
              <Swatch colors={[c.color_hex]} weave={p.weave} className="h-13 rounded-sm ring-1 ring-black/10" />
              <span className="mt-1 block truncate text-[0.95rem] leading-tight font-medium">{c.color || t("One colour")}</span><span className="num text-sm text-soft">{fq(left)}</span>
            </button>
          );
        })}
      </div>
      {metre ? (
        <div className="mt-4 grid grid-cols-2 items-end gap-3">
          <Field label={t("Metres")}><Num autoFocus value={n} onValue={setN} className="h-13 text-xl! font-semibold" /></Field>
          <p className="pb-2 text-soft">{t("{p} per metre, {n} m left", { p: rs(sizes[0].price), n: fq(sizes[0].stock) })}</p>
          <div className="col-span-2 flex flex-wrap gap-2">{[1.25, 1.6, 2, 2.25, 2.5, 3].map((x) => <Button key={x} kind="line" size="sm" onClick={() => setN(x)}>{x} m</Button>)}</div>
        </div>
      ) : (
        <>
          <h3 className="mt-5 mb-2 text-lg">{t("Size")}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {sizes.map((x) => (
              <button key={x.id} type="button" disabled={off(x)} onClick={() => { setSize(x.size); onAdd(x, 1); onClose(); }}
                className={cx("rounded-md border px-2 py-2.5 text-center", off(x) ? "border-line bg-cotton text-[#7a8398]" : "border-[#b5c0d2] hover:border-indigo hover:bg-wash active:bg-indigo active:text-white")}>
                <span className="block text-xl leading-tight font-semibold">{x.size}</span><span className="num block text-[0.95rem]">{rs(x.price)}</span>
                <span className={cx("num text-sm", x.stock <= 0 && "text-madder")}>{x.stock > 0 ? t("{n} left", { n: fq(x.stock) }) : t("Sold out")}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {start && <p className="mt-4"><Tag tone="warn">{t("This size is sold out")}</Tag></p>}
    </Sheet>
  );
}
