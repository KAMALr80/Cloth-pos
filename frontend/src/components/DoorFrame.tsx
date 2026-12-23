"use client";

import type { Weave } from "@/lib/types";
import { LangSwitch } from "./Shell";
import { Swatch } from "./Swatch";

const RACK: [string, Weave, number][] = [["#7B1E33", "zari", 78], ["#E0A32E", "stripe", 90], ["#1E5A46", "check", 70], ["#F4F2EC", "print", 84], ["#2F4A86", "twill", 94], ["#C22367", "print", 74], ["#A9502B", "check", 86]];

/** Cloth on a rack beside the login and signup forms. */
export function DoorFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="flex h-28 gap-1 overflow-hidden bg-vat px-4 sm:h-44 lg:sticky lg:top-0 lg:h-dvh lg:gap-2 lg:px-10" aria-hidden>
        {RACK.map(([c, w, h]) => <div key={c} className="flex flex-1" style={{ height: `${h}%` }}><Swatch colors={[c]} weave={w} pinked className="min-w-0 flex-1" /></div>)}
      </div>
      <main className="flex flex-1 flex-col bg-paper px-5 py-5 sm:px-10">
        <div className="flex justify-end"><LangSwitch /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-10">{children}</div>
      </main>
    </div>
  );
}
