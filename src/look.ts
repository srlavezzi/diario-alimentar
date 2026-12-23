// Aspeto: tema e som (só neste telemóvel) e a cor de cada pessoa (partilhada).
import type { Look, Person } from "./store";
import { $, ctx, msg } from "./util";
import { setSound, soundOn, tick } from "./sound";
import { buzzOn, canBuzz, setBuzz } from "./feel";

// As cores em si estão no style.css ([data-ca], [data-cb] e .sw), com uma versão para claro e outra para escuro.
export const COLORS: [string, string][] = [["", "Preto e branco"], ["azul", "Azul"], ["turquesa", "Turquesa"], ["verde", "Verde"], ["amarelo", "Amarelo"], ["laranja", "Laranja"], ["vermelho", "Vermelho"], ["rosa", "Rosa"], ["roxo", "Roxo"]];
const known = (c: string) => (COLORS.some(([k]) => k === c) ? c : "");

export function applyLook(l: Look) {
  ctx.look = { a: known(l.a), b: known(l.b) };
  const d = document.documentElement.dataset; d.ca = ctx.look.a; d.cb = ctx.look.b;
  try { localStorage.setItem("look", JSON.stringify(ctx.look)); } catch {} // para a abertura já vir nas vossas cores
}
export function drawSwatches(p: Person) {
  $("pfsw").innerHTML = COLORS.map(([k, l]) => `<button type="button" class="sw" data-c="${k}" aria-label="${l}" aria-pressed="${ctx.look[p] === k}"></button>`).join("");
}
export function pickColor(p: Person, c: string) {
  applyLook({ ...ctx.look, [p]: c }); drawSwatches(p);
  ctx.store.setLook(ctx.look).catch(e => { console.error(e); msg("Não foi possível guardar a cor."); });
}

type Theme = "auto" | "light" | "dark";
const theme = (): Theme => { try { const t = localStorage.getItem("theme"); return t === "light" || t === "dark" ? t : "auto"; } catch { return "auto"; } };
let bar: [string, string] | null = null; // cor do céu no Dia (sky.ts)
export function setBar(c: [string, string] | null) { if (String(c) !== String(bar)) { bar = c; applyTheme(); } }
function applyTheme() {
  const t = theme(), r = document.documentElement;
  if (t === "auto") delete r.dataset.theme; else r.dataset.theme = t;
  // a barra do telemóvel em cima acompanha
  document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]").forEach(m => { const dark = t === "auto" ? m.media.includes("dark") : t === "dark"; m.content = bar ? bar[+dark] : dark ? "#111111" : "#f6f6f6"; });
}
function drawSheet() {
  $("thseg").querySelectorAll<HTMLElement>("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === theme())));
  $("sndtog").setAttribute("aria-pressed", String(soundOn()));
  $("hpttog").setAttribute("aria-pressed", String(buzzOn())); $("hpttog").hidden = !canBuzz;
}
export function initLook() {
  applyTheme();
  $("look").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); drawSheet(); $<HTMLDialogElement>("lkdlg").showModal(); });
  $("thseg").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-t]"); if (!b) return;
    try { localStorage.setItem("theme", b.dataset.t!); } catch {}
    applyTheme(); drawSheet();
  });
  $("sndtog").addEventListener("click", () => { setSound(!soundOn()); drawSheet(); tick(0.5); });
  $("hpttog").addEventListener("click", () => { setBuzz(!buzzOn()); drawSheet(); });
}
