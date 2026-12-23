import { useEffect, useRef } from "react";

/** USB and Bluetooth scanners type a code very fast and press Enter. This catches that anywhere on the page. */
export function useScanner(onScan: (code: string) => void, on = true) {
  const cb = useRef(onScan);
  useEffect(() => { cb.current = onScan; });
  useEffect(() => {
    if (!on) return;
    let buf = "", first = 0, last = 0;
    const key = (e: KeyboardEvent) => {
      const now = performance.now();
      if (now - last > 80) { buf = ""; first = now; }
      last = now;
      if (e.key === "Enter") {
        const code = buf;
        buf = "";
        if (code.length >= 6 && (now - first) / code.length < 40) {
          e.preventDefault(); e.stopPropagation();
          const el = document.activeElement;
          if (el instanceof HTMLInputElement && el.value.endsWith(code)) {
            // take the scanned digits back out of whatever box had focus
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, el.value.slice(0, -code.length));
            el.dispatchEvent(new Event("input", { bubbles: true }));
          }
          cb.current(code);
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) buf += e.key;
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [on]);
}
