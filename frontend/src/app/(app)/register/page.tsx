"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { OpenRegister } from "@/components/OpenRegister";
import { Button, cx, Failed, Field, Input, Loading, Num, Page, Panel, Sheet, Table, Total, useFail } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTime, rs } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useRefresh, useSession } from "@/lib/session";
import type { Shift } from "@/lib/types";

type Now = { shift: Shift | null; summary?: { bills: number; total: number; expected_cash: number; rows: { type: string; method: string; amount: number }[] } };
type Old = { id: number; user: string; opened_at: string; closed_at: string | null; opening_cash: number; expected_cash: number | null; counted_cash: number | null; total: number };
const KIND: Record<string, string> = { sale: "Sales", refund: "Returns", due_receipt: "Udhaar received", supplier: "Paid to suppliers", expense: "Expenses", cash_in: "Cash put in", cash_out: "Cash taken out", alteration: "Alterations" };
const WAY: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_note: "Credit note", bank: "Bank transfer" };
const NOTES = [500, 200, 100, 50, 20, 10];

export default function Register() {
  const t = useT();
  const { senior } = useSession();
  const r = useQuery({ queryKey: ["shift"], queryFn: () => api<Now>("/shift") });
  const old = useQuery({ queryKey: ["shifts"], queryFn: () => api<Old[]>("/shifts"), enabled: senior });
  const [open, setOpen] = useState<"close" | "cash_in" | "cash_out" | null>(null);
  if (r.isPending) return <Loading />;
  if (r.error) return <Failed error={r.error} retry={() => r.refetch()} />;
  const { shift, summary: s } = r.data;
  const diff = (o: Old) => (o.closed_at ? (o.counted_cash ?? 0) - (o.expected_cash ?? 0) : null);
  const show = (d: number | null) => d === null ? <span className="font-medium text-neem">{t("Open now")}</span> : <span className={cx(d !== 0 && "font-semibold text-madder")}>{d === 0 ? t("Exact") : d < 0 ? t("{n} short", { n: rs(-d) }) : t("{n} extra", { n: rs(d) })}</span>;
  return (
    <Page title={t("Cash register")} actions={shift && <><Button kind="line" onClick={() => setOpen("cash_in")}>{t("Put cash in")}</Button><Button kind="line" onClick={() => setOpen("cash_out")}>{t("Take cash out")}</Button><Button onClick={() => setOpen("close")}>{t("Close register")}</Button></>}>
      {!shift || !s ? <Panel className="py-4"><OpenRegister /></Panel> : (
        <Panel><div className="grid gap-6 md:grid-cols-2">
          <div><p className="text-soft">{t("Cash that should be in the drawer")}</p><p className="num text-5xl font-semibold" style={{ fontStretch: "85%" }}>{rs(s.expected_cash)}</p><p className="num mt-2 text-soft">{t("Open since {time}", { time: dateTime(shift.opened_at) })}</p><p className="num text-soft">{t("{n} bills", { n: s.bills })}, {rs(s.total)}</p></div>
          <div className="divide-y divide-line"><Total label={t("Cash at opening")}>{rs(shift.opening_cash)}</Total>{s.rows.map((x) => <Total key={x.type + x.method} label={`${t(KIND[x.type])}, ${t(WAY[x.method])}`}>{rs(x.amount)}</Total>)}</div>
        </div></Panel>)}
      {senior && old.data && old.data.length > 0 && <Panel flush title={t("Earlier registers")} className="mt-5"><Table rows={old.data} keyOf={(o) => o.id}
        cols={[{ head: t("Staff"), cell: (o) => <span className="font-medium">{o.user}</span> }, { head: t("Opened"), cell: (o) => dateTime(o.opened_at) }, { head: t("Closed"), wide: true, cell: (o) => o.closed_at && dateTime(o.closed_at) }, { head: t("Sales"), right: true, cell: (o) => rs(o.total) }, { head: t("Should be"), right: true, wide: true, cell: (o) => (o.expected_cash === null ? "" : rs(o.expected_cash)) }, { head: t("Counted"), right: true, wide: true, cell: (o) => (o.counted_cash === null ? "" : rs(o.counted_cash)) }, { head: t("Difference"), right: true, cell: (o) => show(diff(o)) }]}
        row={(o) => <span className="flex justify-between gap-3"><span><span className="block font-medium">{o.user}</span><span className="num text-[0.95rem] text-soft">{dateTime(o.opened_at)}</span></span><span className="num text-right"><span className="block font-semibold">{rs(o.total)}</span><span className="text-[0.95rem]">{show(diff(o))}</span></span></span>} /></Panel>}
      {open === "close" && s && <Close expected={s.expected_cash} onClose={() => setOpen(null)} />}
      {(open === "cash_in" || open === "cash_out") && <Cash type={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}
function Close({ expected, onClose }: { expected: number; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [n, setN] = useState<Record<number, number>>({});
  const [coins, setCoins] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const sum = NOTES.reduce((a, x) => a + x * (n[x] ?? 0), 0) + (coins ?? 0), d = Math.round((sum - expected) * 100) / 100;
  return (
    <Sheet title={t("Close register")} onClose={onClose} footer={<Button size="lg" onClick={() => api("/shift/close", "POST", { counted_cash: sum, note }).then(() => { toast.success(t("Register closed")); refresh(); onClose(); }, fail)}>{t("Close with {n}", { n: rs(sum) })}</Button>}>
      <p className="mb-3 text-soft">{t("Count the notes in the drawer.")}</p>
      <ul className="space-y-2">{NOTES.map((x) => <li key={x} className="grid grid-cols-[4rem_1fr_6rem] items-center gap-3"><span className="num text-right font-semibold">₹{x} ×</span><Num aria-label={`₹${x}`} placeholder="0" value={n[x] ?? null} onValue={(v) => setN({ ...n, [x]: Math.floor(v ?? 0) })} /><span className="num text-right text-soft">{rs(x * (n[x] ?? 0))}</span></li>)}<li className="grid grid-cols-[4rem_1fr_6rem] items-center gap-3"><span className="text-right font-semibold">{t("Coins")}</span><Num aria-label={t("Coins")} placeholder="0" value={coins} onValue={setCoins} /><span className="num text-right text-soft">{rs(coins)}</span></li></ul>
      <div className="mt-4 border-t border-line pt-2"><Total label={t("Should be")}>{rs(expected)}</Total><Total label={t("Counted")} strong>{rs(sum)}</Total><Total label={t("Difference")} strong tone={d === 0 ? "text-neem" : "text-madder"}>{rs(d)}</Total></div>
      {d !== 0 && <Field label={t("Why is there a difference?")} className="mt-3"><Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
    </Sheet>
  );
}
function Cash({ type, onClose }: { type: "cash_in" | "cash_out"; onClose: () => void }) {
  const t = useT();
  const fail = useFail();
  const refresh = useRefresh();
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  return <Sheet title={type === "cash_in" ? t("Put cash in") : t("Take cash out")} onClose={onClose} footer={<Button size="lg" disabled={!amount || !note.trim()} onClick={() => api("/shift/cash", "POST", { type, amount, note }).then(() => { toast.success(t("Saved")); refresh(); onClose(); }, fail)}>{t("Save")}</Button>}><div className="space-y-4"><Field label={t("Amount")}><Num value={amount} onValue={setAmount} /></Field><Field label={t("Reason")}><Input placeholder={type === "cash_in" ? t("For example: change from bank") : t("For example: bank deposit")} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div></Sheet>;
}
