import type { Weave } from "@/lib/types";
import { cx } from "./ui";

/** A piece of the actual cloth: its colours and its weave. */
export function Swatch({ colors, weave, image, pinked, className }: { colors: string[]; weave: Weave; image?: string | null; pinked?: boolean; className?: string }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/media/${image}`} alt="" loading="lazy" className={cx("object-cover", className)} />;
  }
  const c = [...new Set(colors)].slice(0, 4);
  return <div aria-hidden className={cx("cloth", `w-${weave}`, pinked && "pinked", className)}><i>{c.map((x) => <b key={x} style={{ background: x }} />)}</i></div>;
}
