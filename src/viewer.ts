// Foto em grande: cresce a partir da miniatura, arrasta-se para fechar, belisca-se ou toca-se duas vezes para ampliar.
import "./css/viewer.css";

// Tudo o que se mexe é uma mola com um destino; o dedo escreve por cima e a mola continua de onde ficou.
// x,y: centro da foto a partir do centro do ecrã; s: escala (1 = cabe no ecrã); c: recorte (1 = quadrado da miniatura);
// r: cantos em px; b: fundo; a: opacidade da foto.
const K = ["x", "y", "s", "c", "r", "b", "a"] as const;
type Key = (typeof K)[number]; type Pose = Record<Key, number>;
const REST: Pose = { x: 0, y: 0, s: 1, c: 0, r: 0, b: 1, a: 1 };
const MAX = 5, DOUBLE = 260, calm = matchMedia("(prefers-reduced-motion:reduce)");

let dlg: HTMLDialogElement, bg: HTMLElement, box: HTMLElement, img: HTMLImageElement;
let state: "off" | "wait" | "open" | "closing" = "off", src: HTMLElement | null = null, since = 0;
let SW = 0, SH = 0, W = 1, H = 1; // ecrã e foto à escala 1
const cur = { ...REST }, vel = { ...REST }, to = { ...REST };
const spring = {} as Record<Key, [speed: number, damp: number]>;
let raf = 0, last = 0, tapT = 0, tapX = 0, tapY = 0, bars: [HTMLMetaElement, string][] = [];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// Para lá do limite a foto ainda cede, cada vez menos.
const rubber = (v: number, a: number, b: number, d: number) => { const l = clamp(v, a, b), o = Math.abs(v - l); return l + Math.sign(v - l) * (1 - 1 / (o * 0.55 / d + 1)) * d; };
const limit = (s: number) => ({ x: Math.max(0, (W * s - SW) / 2), y: Math.max(0, (H * s - SH) / 2) });

function render() {
  const { x, y, s, c, r, b, a } = cur, m = Math.min(W, H), ix = Math.max(0, c * (W - m) / 2), iy = Math.max(0, c * (H - m) / 2);
  box.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${s})`;
  box.style.clipPath = c > 0.001 || r > 0.05 ? `inset(${iy}px ${ix}px round ${Math.max(0, r) / s}px)` : "none";
  box.style.opacity = String(clamp(a, 0, 1)); bg.style.opacity = String(clamp(b, 0, 1));
}
function step(now: number) {
  let dt = Math.min(0.034, (now - last) / 1000), moving = false; last = now;
  for (; dt > 0; dt -= 0.004) for (const k of K) {
    const h = Math.min(dt, 0.004), [w, d] = spring[k];
    vel[k] += (w * w * (to[k] - cur[k]) - 2 * d * w * vel[k]) * h; cur[k] += vel[k] * h;
  }
  for (const k of K) {
    const px = k === "s" ? Math.max(W, H) : k === "x" || k === "y" || k === "r" ? 1 : 120;
    if (Math.abs(to[k] - cur[k]) * px > 0.4 || Math.abs(vel[k]) * px > 8) moving = true; else { cur[k] = to[k]; vel[k] = 0; }
  }
  render();
  if (moving) raf = requestAnimationFrame(step); else { raf = 0; if (state === "closing") finish(); }
}
function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
function go(t: Partial<Pose>, speed: number, damp = 1, v?: Partial<Pose>) {
  for (const k in t) { const q = k as Key; to[q] = t[q]!; spring[q] = [speed, damp]; }
  Object.assign(vel, v); run();
}
// Pôr já num sítio (o dedo a mandar), sem mola.
function hold(t: Partial<Pose>) { for (const k in t) { const q = k as Key; cur[q] = to[q] = t[q]!; vel[q] = 0; } run(); }

function layout() {
  SW = dlg.clientWidth; SH = dlg.clientHeight;
  const w = img.naturalWidth || 1, h = img.naturalHeight || 1, k = Math.min(SW / w, SH / h);
  W = w * k; H = h * k; box.style.width = W + "px"; box.style.height = H + "px";
}
// Onde está a miniatura, na mesma pose da foto; null se já não existe, mudou ou está fora do ecrã.
function thumb(): Partial<Pose> | null {
  const t = src?.querySelector("img"); if (!src?.isConnected || !t || t.getAttribute("src") !== img.getAttribute("src")) return null;
  const r = t.getBoundingClientRect(), d = dlg.getBoundingClientRect(), cy = r.top + r.height / 2, cx = r.left + r.width / 2;
  const top = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0, low = document.getElementById("tabs")?.getBoundingClientRect().top || innerHeight;
  if (!r.width || cy < top || cy > low || cx < 0 || cx > innerWidth) return null;
  return { x: cx - d.left - SW / 2, y: cy - d.top - SH / 2, s: r.width / Math.min(W, H), c: 1, r: Math.max(0, parseFloat(getComputedStyle(src).borderRadius) - 1) || 0 };
}
const ui = (on: boolean) => dlg.classList.toggle("ui", on);
const zoomed = () => to.s > 1.01;

export async function openPhoto(from: HTMLElement, title: string, time = "") {
  if (state !== "off") return;
  dlg ?? build(); state = "wait"; src = from;
  img.src = from.querySelector("img")!.src; img.alt = "Foto: " + title;
  await img.decode().catch(() => {}); // só aparece já pronta, sem piscar
  dlg.setAttribute("aria-label", title);
  dlg.querySelector(".pvcap b")!.textContent = title;
  const t = dlg.querySelector<HTMLTimeElement>(".pvcap time")!; t.textContent = time; t.hidden = !time;
  // o foco volta sempre à miniatura (e não a uma caixa de texto, que abria o teclado)
  from.focus({ preventScroll: true }); dlg.showModal(); layout();
  state = "open"; since = performance.now(); ui(true); dlg.classList.remove("zoom");
  bars = [...document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")].map(m => [m, m.content]); bars.forEach(([m]) => (m.content = "#000000"));
  const p = calm.matches ? null : thumb();
  hold({ ...REST, b: 0, ...(p ?? { a: 0 }) }); render(); if (p) src.classList.add("pvsrc");
  go({ x: 0, y: 0, s: 1 }, 15, 0.8); go({ c: 0, r: 0, b: 1, a: 1 }, 17);
}
// Volta para a miniatura com o balanço do dedo; sem miniatura à vista, desvanece.
function close(v?: Partial<Pose>) {
  if (state !== "open") return;
  state = "closing"; clearTimeout(tapT); tapT = 0; pts.clear(); mode = ""; ui(false);
  const p = calm.matches ? null : thumb();
  if (p) { go({ x: p.x, y: p.y }, 20, 0.92, v); go({ s: p.s, c: 1, r: p.r }, 20); go({ b: 0 }, 17); }
  else { src?.classList.remove("pvsrc"); go({ a: 0, b: 0 }, 24, 1, v); if (!calm.matches) go({ s: cur.s * 0.94 }, 24); }
}
function finish() {
  if (state === "off") return;
  state = "off"; cancelAnimationFrame(raf); raf = 0; clearTimeout(tapT); tapT = 0; pts.clear(); mode = "";
  src?.classList.remove("pvsrc"); bars.forEach(([m, c]) => { if (m.content === "#000000") m.content = c; }); bars = [];
  if (dlg.open) dlg.close();
  if (src?.offsetParent) src.focus({ preventScroll: true });
  src = null;
}

// Dedos: um arrasta (ou passeia pela foto ampliada), dois ampliam. "g" é o ponto da foto que ficou debaixo do dedo.
type Pt = { x: number; y: number };
const pts = new Map<number, Pt>();
let mode: "" | "tap" | "drag" | "pan" | "pinch" | "done" = "", g: Pt = { x: 0, y: 0 }, p0: Pt = g, p1: Pt = g, d0 = 1, s0 = 1, onPhoto = false, trail: (Pt & { t: number })[] = [];
const at = (e: PointerEvent): Pt => ({ x: e.clientX - SW / 2, y: e.clientY - SH / 2 });
function mid() { const [a, b = a] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; }
function grab() { const m = mid(); p0 = p1 = m; d0 = m.d; s0 = cur.s; g = { x: (m.x - cur.x) / s0, y: (m.y - cur.y) / s0 }; trail = []; }
function speed(): Pt {
  const z = trail.at(-1), a = trail.find(p => z && z.t - p.t < 90);
  if (!z || !a || z.t - a.t < 8 || performance.now() - z.t > 80) return { x: 0, y: 0 }; // parou antes de largar
  const v = (d: number) => clamp(d / (z.t - a.t) * 1000, -3500, 3500);
  return { x: v(z.x - a.x), y: v(z.y - a.y) };
}
// Zoom para a escala n, com o ponto p parado debaixo do dedo.
function zoomTo(n: number, p: Pt) {
  const q = { x: (p.x - cur.x) / cur.s, y: (p.y - cur.y) / cur.s }, l = limit(n);
  const t = { ...REST, s: n, x: clamp(p.x - q.x * n, -l.x, l.x), y: clamp(p.y - q.y * n, -l.y, l.y) };
  dlg.classList.toggle("zoom", n > 1); ui(true);
  if (calm.matches) hold(t); else { go(t, 15); }
}

function down(e: PointerEvent) {
  if (state !== "open" || (e.target as HTMLElement).closest(".pvx") || pts.size >= 2 || (e.pointerType === "mouse" && e.button)) return;
  try { dlg.setPointerCapture(e.pointerId); } catch {}
  pts.set(e.pointerId, at(e));
  if (pts.size === 2) { if (mode !== "done") { mode = "pinch"; ui(true); clearTimeout(tapT); tapT = 0; hold({ x: cur.x, y: cur.y, s: cur.s, b: cur.b }); grab(); } return; }
  mode = "tap"; onPhoto = !!(e.target as HTMLElement).closest(".pvbox");
  if (zoomed() && (Math.abs(vel.x) + Math.abs(vel.y) > 40)) { hold({ x: cur.x, y: cur.y }); mode = "pan"; } // apanha a foto a deslizar
  grab();
}
function move(e: PointerEvent) {
  if (!pts.has(e.pointerId) || state !== "open") return;
  pts.set(e.pointerId, at(e)); const m = p1 = mid();
  if (mode === "tap") {
    if (Math.hypot(m.x - p0.x, m.y - p0.y) < 7) return;
    mode = zoomed() ? "pan" : "drag"; clearTimeout(tapT); tapT = 0; grab(); if (mode === "drag") ui(false);
  }
  trail.push({ ...m, t: performance.now() }); if (trail.length > 12) trail.shift();
  if (mode === "drag") {
    const k = Math.min(1, Math.abs(m.y - p0.y) / (SH * 0.5)), s = s0 * (1 - 0.32 * k);
    hold({ s, x: m.x - g.x * s, y: m.y - g.y * s, r: 16 * Math.min(1, k * 4), b: 1 - 0.9 * k });
  } else if (mode === "pan") {
    const l = limit(cur.s); hold({ x: rubber(m.x - g.x * cur.s, -l.x, l.x, SW), y: rubber(m.y - g.y * cur.s, -l.y, l.y, SH) });
  } else if (mode === "pinch") {
    const raw = s0 * m.d / d0, s = raw > MAX ? rubber(raw, 1, MAX, 2) : raw < 1 ? rubber(raw, 1, MAX, 0.8) : raw;
    dlg.classList.toggle("zoom", s > 1.02); hold({ s, x: m.x - g.x * s, y: m.y - g.y * s, c: 0, r: 0, a: 1, b: s < 1 ? 1 - (1 - s) * 1.6 : 1 });
  }
}
function up(e: PointerEvent) {
  if (!pts.has(e.pointerId)) return;
  const v = speed(), was = mode, lost = e.type === "pointercancel", p = pts.get(e.pointerId)!; pts.delete(e.pointerId);
  if (state !== "open") return;
  if (pts.size) { // tirou um dos dois dedos: o outro passeia a foto, se ficou ampliada
    if (was !== "pinch") return;
    if (cur.s < 0.72) { close(); return; }
    if (cur.s > 1.05 && cur.s <= MAX) { mode = "pan"; grab(); } else { mode = "done"; settle({ x: 0, y: 0 }); }
    return;
  }
  mode = "";
  if (was === "drag") {
    const dy = p.y - p0.y, flick = Math.abs(v.y) > 420 && Math.abs(dy) > 16 && v.y * dy > 0, back = v.y * dy < 0 && Math.abs(v.y) > 250;
    if (!lost && (flick || (Math.abs(dy) > SH * 0.14 && !back))) close(v); else { ui(true); go({ x: 0, y: 0, s: 1 }, 17, 0.78, v); go({ r: 0, b: 1 }, 17); }
  } else if (was === "pan" || was === "pinch") settle(lost ? { x: 0, y: 0 } : v);
  else if (was === "tap") { if (!lost) tap(p); }
}
// Largar a foto ampliada: desliza com o balanço e pára nas margens.
function settle(v: Pt) {
  const n = cur.s < 1.05 ? 1 : Math.min(MAX, cur.s), l = limit(n), k = n / cur.s;
  dlg.classList.toggle("zoom", n > 1); ui(true);
  const t = { x: clamp((n < cur.s ? p1.x - (p1.x - cur.x) * k : cur.x) + v.x * 0.32, -l.x, l.x), y: clamp((n < cur.s ? p1.y - (p1.y - cur.y) * k : cur.y) + v.y * 0.32, -l.y, l.y) };
  const free = Math.hypot(v.x, v.y) > 60 && Math.abs(cur.x) <= l.x && Math.abs(cur.y) <= l.y;
  go(t, free ? 6.2 : 15, 1, v); go({ s: n, c: 0, r: 0, b: 1, a: 1 }, 15);
}
// Um toque fecha, dois ampliam. O segundo toque de quem abriu a foto com pressa não conta.
function tap(p: Pt) {
  if (performance.now() - since < 380) return;
  if (!onPhoto) { close(); return; }
  if (tapT && Math.hypot(p.x - tapX, p.y - tapY) < 44) {
    clearTimeout(tapT); tapT = 0;
    if (zoomed()) zoomTo(1, p); else zoomTo(clamp(Math.max(SW / W, SH / H), 2.5, 4), p);
    return;
  }
  clearTimeout(tapT); tapX = p.x; tapY = p.y; tapT = window.setTimeout(() => { tapT = 0; close(); }, DOUBLE);
}

function build() {
  document.body.insertAdjacentHTML("beforeend", `<dialog class="pv" id="pv"><div class="pvbg"></div><div class="pvbox" tabindex="-1" autofocus><img draggable="false" alt=""></div>` +
    `<p class="pvcap"><b></b><time></time></p><button class="pvx" type="button" aria-label="Fechar"><svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20"/></svg></button></dialog>`);
  dlg = document.getElementById("pv") as HTMLDialogElement; bg = dlg.querySelector(".pvbg")!; box = dlg.querySelector(".pvbox")!; img = box.querySelector("img")!;
  dlg.addEventListener("pointerdown", down); dlg.addEventListener("pointermove", move);
  dlg.addEventListener("pointerup", up); dlg.addEventListener("pointercancel", up);
  dlg.querySelector(".pvx")!.addEventListener("click", () => close());
  dlg.addEventListener("cancel", e => { e.preventDefault(); close(); });
  dlg.addEventListener("close", () => { if (!dlg.open) finish(); }); // o browser também a pode fechar à força
  addEventListener("resize", () => { // rodar o telemóvel
    if (state === "closing") finish();
    if (state !== "open") return;
    layout(); pts.clear(); mode = ""; dlg.classList.remove("zoom"); ui(true); hold(REST); render();
  });
}
