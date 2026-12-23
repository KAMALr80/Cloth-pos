/** Opens a print page. On a computer it prints from a hidden frame, so the cashier never leaves the bill. */
export function openPrint(path: string) {
  if (matchMedia("(pointer: coarse)").matches) { window.open(path, "_blank"); return; }
  document.getElementById("print-frame")?.remove();
  const f = document.createElement("iframe");
  f.id = "print-frame";
  f.style.cssText = "position:fixed;width:900px;height:1200px;left:-9999px;top:0;border:0";
  f.src = path;
  document.body.appendChild(f);
}
