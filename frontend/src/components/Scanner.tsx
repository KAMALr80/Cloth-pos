"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { Sheet } from "./ui";

/** Barcode reading with a phone, tablet or laptop camera. */
export function Scanner({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef(onScan);
  useEffect(() => { cb.current = onScan; });
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    let stop: (() => void) | undefined, gone = false, last = "", at = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setBad("The camera only works when the POS is opened over https or on this computer itself. A USB or Bluetooth scanner works everywhere."); return; }
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const c = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: "environment", width: { ideal: 1280 } } }, video.current!, (r) => {
          if (!r) return;
          const code = r.getText();
          if (code === last && Date.now() - at < 1800) return; // holding still must not add the same piece again and again
          last = code; at = Date.now();
          navigator.vibrate?.(60);
          cb.current(code);
        });
        if (gone) c.stop(); else stop = () => c.stop();
      } catch { setBad("The camera did not start. Allow camera access in the browser and try again."); }
    })();
    return () => { gone = true; stop?.(); };
  }, []);
  return (
    <Sheet title={t("Scan with camera")} onClose={onClose}>
      {bad ? <p className="py-6 text-soft">{t(bad)}</p> : <>
        <div className="relative overflow-hidden rounded-md bg-ink"><video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" /><div className="absolute inset-x-8 top-1/2 h-0.5 bg-madder" /></div>
        <p className="mt-3 text-soft">{t("Hold the barcode on the red line. Keep scanning to add more pieces.")}</p>
      </>}
    </Sheet>
  );
}
