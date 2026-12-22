// Acertar a foto de perfil: arrastar, zoom com dois dedos (ou barra, ou roda do rato). O círculo mostra o que fica.
import { $ } from "./util";
import { bitmap } from "./photo";

const MAX = 5, OUT = 400;
let src: HTMLCanvasElement | null = null, z = 1, x = 0, y = 0; // x,y: desvio do centro da foto, em px do ecrã
let finish: ((data: string | null) => void) | null = null;
const pts = new Map<number, { x: number; y: number }>();

const side = () => $("crop").clientWidth;
const scale = () => (side() / Math.min(src!.width, src!.height)) * z; // z = 1 enche o círculo
function render() {
  if (!src) return;
  const k = scale(), mx = (src.width * k - side()) / 2, my = (src.height * k - side()) / 2; // nunca deixa cantos vazios
  x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
  src.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${k})`;
  $<HTMLInputElement>("czoom").value = String(Math.log(z) / Math.log(MAX));
}
// Zoom à volta de um ponto (medido a partir do centro), para o que está debaixo dos dedos não fugir.
function zoomTo(n: number, fx = 0, fy = 0) {
  n = Math.max(1, Math.min(MAX, n));
  x = fx - (fx - x) * (n / z); y = fy - (fy - y) * (n / z); z = n; render();
}

export function initCrop() {
  const box = $("crop"), dlg = $<HTMLDialogElement>("crdlg");
  const rel = (e: { clientX: number; clientY: number }) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
  const two = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  box.addEventListener("pointerdown", e => { if (pts.size >= 2) return; box.setPointerCapture(e.pointerId); pts.set(e.pointerId, rel(e)); });
  box.addEventListener("pointermove", e => {
    const old = pts.get(e.pointerId); if (!old || !src) return;
    const now = rel(e);
    if (pts.size === 1) { pts.set(e.pointerId, now); x += now.x - old.x; y += now.y - old.y; render(); return; }
    const a = two(); pts.set(e.pointerId, now); const b = two();
    x += b.x - a.x; y += b.y - a.y; zoomTo(z * b.d / a.d, b.x, b.y);
  });
  for (const ev of ["pointerup", "pointercancel"] as const) box.addEventListener(ev, e => pts.delete(e.pointerId));
  box.addEventListener("wheel", e => { e.preventDefault(); const p = rel(e); zoomTo(z * Math.exp(-e.deltaY / 400), p.x, p.y); }, { passive: false });
  box.addEventListener("keydown", e => {
    const d = ({ ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] } as Record<string, number[]>)[e.key];
    if (d) { e.preventDefault(); x += d[0]; y += d[1]; render(); }
  });
  $("czoom").addEventListener("input", () => zoomTo(MAX ** Number($<HTMLInputElement>("czoom").value)));
  $("crok").addEventListener("click", () => {
    if (!src) return;
    const k = scale(), s = side() / k, c = document.createElement("canvas"); c.width = c.height = OUT;
    c.getContext("2d")!.drawImage(src, src.width / 2 - x / k - s / 2, src.height / 2 - y / k - s / 2, s, s, 0, 0, OUT, OUT);
    const f = finish; finish = null; f?.(c.toDataURL("image/jpeg", 0.85)); dlg.close();
  });
  $("crno").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => { const f = finish; finish = null; f?.(null); src?.remove(); src = null; pts.clear(); });
}

// Abre o ecrã e devolve a foto já cortada, ou null se cancelar.
export async function crop(file: File): Promise<string | null> {
  const c = await bitmap(file);
  src?.remove(); src = c; z = 1; x = y = 0;
  $("crop").prepend(c); $<HTMLDialogElement>("crdlg").showModal(); render();
  return new Promise(r => (finish = r));
}
