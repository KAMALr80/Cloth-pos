import { create } from "zustand";
import { persist } from "zustand/middleware";
import { hi } from "./hi";

type Lang = "en" | "hi";
export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>()(persist((set) => ({ lang: "en", setLang: (lang) => set({ lang }) }), { name: "thaan-lang" }));

/** English text is the key. {x} is filled from the second argument. */
export function useT() {
  const lang = useLang((s) => s.lang);
  return (key: string, vars?: Record<string, string | number>) => {
    let s = (lang === "hi" && hi[key]) || key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    if (lang === "en" && vars) s = s.replace(/(^|\D)1 (bill|piece|customer|point|label|row|product|time|day|login|shop)s\b/g, (_, a, w) => `${a}1 ${w}`);
    return s;
  };
}
