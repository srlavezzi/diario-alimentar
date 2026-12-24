// Reagir à refeição do outro: carregar sem largar no cartão (ou "Reagir" com ele aberto).
import type { Person } from "./store";
import { $, M, ctx, msg } from "./util";
import { buzz } from "./feel";
import { tell } from "./notify";

const FACES: [string, string][] = [["❤️", "Adoro"], ["👏", "Boa"], ["😋", "Que bom aspeto"], ["💪", "Força"]];
let reacts: Record<string, string> = {}, unsub: (() => void) | null = null, open: { p: Person; m: string; day: string } | null = null;
const cards = () => document.querySelectorAll<HTMLElement>("#grid .rx");

function draw() {
  cards().forEach(b => {
    const e = reacts[b.dataset.k!] ?? ""; if (b.textContent === e) return;
    b.textContent = e; b.hidden = !e; b.setAttribute("aria-label", e ? "Reação " + e : "");
    b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  });
}
export function watchReactDay(keep = false) {
  unsub?.(); if (!keep) { reacts = {}; close(); draw(); }
  const day = ctx.day;
  unsub = ctx.store.watchReacts(day, l => { if (day !== ctx.day) return; reacts = Object.fromEntries(l.map(r => [r.p + "_" + r.m, r.e])); draw(); });
}
// A refeição mudou de sítio: a reação vai com ela. Se passou para a outra pessoa sai, para ninguém ficar com uma reação sua na própria refeição.
export function moveReact(p: Person, m: string, q: Person, n: string): () => void {
  const day = ctx.day, a = p + "_" + m, b = q + "_" + n, was: [Person, string, string][] = [[p, m, reacts[a] ?? ""], [q, n, reacts[b] ?? ""]];
  const put = (x: Person, y: string, e: string) => {
    if (day === ctx.day) { if (e) reacts[x + "_" + y] = e; else delete reacts[x + "_" + y]; }
    (e ? ctx.store.putReact({ date: day, p: x, m: y, e, at: Date.now() }) : ctx.store.delReact(day, x, y)).catch(console.error);
  };
  if (!was[0][2] && !was[1][2]) return () => {};
  put(p, m, p === q ? was[1][2] : ""); put(q, n, p === q ? was[0][2] : ""); draw();
  return () => { for (const w of was) put(...w); draw(); };
}
function close() { open = null; $("rxpop").hidden = true; }
export function openReact(p: Person, m: string, card: HTMLElement) {
  open = { p, m, day: ctx.day };
  const box = $("rxpop"), now = reacts[p + "_" + m];
  box.innerHTML = FACES.map(([f, l]) => `<button type="button" data-e="${f}" aria-label="${l}" aria-pressed="${f === now}">${f}</button>`).join("");
  box.hidden = false;
  const r = card.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  box.style.top = Math.max(8, r.top - h - 6) + "px";
}
export function initReact() {
  const grid = $("grid"); let t = 0, held = false, x = 0, y = 0;
  grid.addEventListener("pointerdown", e => {
    const el = e.target as HTMLElement, card = el.closest<HTMLElement>(".meal.full");
    clearTimeout(t); if (!card || card.dataset.p === ctx.me || el.closest("button, textarea, input")) return;
    x = e.clientX; y = e.clientY;
    t = window.setTimeout(() => { held = true; buzz(10); openReact(card.dataset.p as Person, card.closest<HTMLElement>(".mrow")!.dataset.m!, card); }, 450);
  });
  grid.addEventListener("pointermove", e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) clearTimeout(t); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) grid.addEventListener(ev, () => clearTimeout(t));
  grid.addEventListener("contextmenu", e => { if (held) e.preventDefault(); });
  // o toque que abriu o menu não conta como toque no cartão; e tocar fora fecha o menu
  document.addEventListener("pointerdown", e => { held = false; if (open && !(e.target as HTMLElement).closest("#rxpop")) close(); }, true);
  document.addEventListener("click", e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener("scroll", () => { if (open) close(); }, { passive: true });
  $("rxpop").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-e]"), o = open; if (!b || !o) return;
    const k = o.p + "_" + o.m, f = b.dataset.e!, off = reacts[k] === f; close();
    if (off) delete reacts[k]; else { reacts[k] = f; const l = M.find(x => x[0] === o.m)![1].toLowerCase(); tell("react", `${ctx.names[ctx.me]} reagiu ${l === "ceia" ? "à tua" : "ao teu"} ${l}`, f); }
    draw();
    (off ? ctx.store.delReact(o.day, o.p, o.m) : ctx.store.putReact({ date: o.day, p: o.p, m: o.m, e: f, at: Date.now() })).catch(err => { console.error(err); msg("Não foi possível guardar a reação."); });
  });
}
