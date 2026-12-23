"use client";

import JsBarcode from "jsbarcode";
import { useEffect, useRef, useState } from "react";
import { rs } from "@/lib/format";
import { useMe } from "@/lib/session";

type Label = { name: string; size: string; color: string; code: string; mrp: number; price: number; n: number };
type Job = { size: string; rows: Label[] };
const DIM: Record<string, [number, number]> = { "50x25": [50, 25], "38x25": [38, 25], a4: [64, 33.9] };

/** Bars are whole dots wide on a 203 dpi label printer (1 dot = 0.125 mm), so they print sharp and scan first time. */
function Code({ code, dots, max }: { code: string; dots: number; max: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [mm, setMm] = useState(0);
  useEffect(() => {
    const o = { displayValue: false, margin: 0, height: 40, width: 2 };
    try { JsBarcode(ref.current, code, { ...o, format: /^\d{13}$/.test(code) ? "EAN13" : "CODE128", flat: true }); } catch { JsBarcode(ref.current, code, { ...o, format: "CODE128" }); }
    const s = ref.current!;
    const modules = parseFloat(s.getAttribute("width")!) / o.width;
    setMm(Math.min(max, modules * dots * 0.125));
    s.setAttribute("viewBox", `0 0 ${parseFloat(s.getAttribute("width")!)} ${parseFloat(s.getAttribute("height")!)}`);
    s.setAttribute("preserveAspectRatio", "none"); s.removeAttribute("width"); s.removeAttribute("height");
  }, [code, dots, max]);
  return <svg ref={ref} style={{ width: `${mm}mm`, height: "8mm", display: "block", margin: "0.6mm auto 0" }} />;
}

export default function Labels() {
  const shop = useMe().data?.settings.shop_name;
  const [job, setJob] = useState<Job | null>(null);
  // Read after mounting: the job is handed over through this browser's storage.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { try { setJob(JSON.parse(localStorage.getItem("thaan-labels") ?? "null")); } catch { /* nothing to print */ } }, []);
  useEffect(() => { if (job && shop && location.search.includes("auto")) document.fonts.ready.then(() => setTimeout(() => window.print(), 250)); }, [job, shop]);
  if (!job || !shop) return null;
  const [w, h] = DIM[job.size] ?? DIM["50x25"], a4 = job.size === "a4";
  const all = job.rows.flatMap((r) => Array.from({ length: r.n }, () => r));
  return (
    <div style={a4 ? { display: "grid", gridTemplateColumns: "repeat(3, 64mm)", gridAutoRows: "33.9mm", columnGap: "2.5mm", width: "197mm", margin: "0 auto" } : { width: w + "mm" }}>
      <style>{`@page{size:${a4 ? "A4" : `${w}mm ${h}mm`};margin:${a4 ? "12.9mm 6.5mm" : "0"}}html,body{background:#fff}`}</style>
      {all.map((r, i) => (
        <div key={i} style={{ width: w + "mm", height: h + "mm", padding: a4 ? "2.5mm" : "1mm 1.5mm", overflow: "hidden", breakInside: "avoid", breakAfter: a4 || i === all.length - 1 ? undefined : "page", textAlign: "center", color: "#000", lineHeight: 1.1, fontSize: "2.5mm" }}>
          <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{shop}</div>
          <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}{r.color && `, ${r.color}`}</div>
          <Code code={r.code} dots={w < 40 ? 2 : 3} max={w - 6} /><div className="num" style={{ fontSize: "2.2mm", letterSpacing: "0.3mm" }}>{r.code}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "0 1.5mm" }}><span style={{ fontWeight: 700, fontSize: "3.6mm" }}>{r.size}</span><span className="num">{r.mrp > r.price && <span style={{ marginRight: "1mm" }}>MRP <s>{rs(r.mrp)}</s></span>}<b style={{ fontSize: "3.6mm" }}>{rs(r.price)}</b></span></div>
        </div>))}
    </div>
  );
}
