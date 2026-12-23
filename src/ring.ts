// Anel do dia: fecha com as refeições escritas hoje e com a água (que vale o mesmo que uma refeição).
import type { Person } from "./store";
import { $, M, ctx, fullDay, liters, today } from "./util";
import { recent } from "./suggest";
import { waterToday } from "./water";
import { chord } from "./sound";
import { check, due } from "./duo";
import { catDo } from "./cat";

export const ring = (p: Person) => `<svg class="ring" data-p="${p}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="rf" cx="50" cy="50" r="46" pathLength="100"/></svg>`;
const meals = (p: Person) => M.filter(([m]) => recent.has(`${today()}_${p}_${m}`)).length;
export function progress(p: Person) {
  const full = fullDay(), w = waterToday(p);
  return (Math.min(full, meals(p)) + Math.min(1, w.ml / Math.max(1, w.goal))) / (full + 1);
}
export const todayText = (p: Person) => { const n = meals(p), w = waterToday(p); return `Hoje: ${n} ${n === 1 ? "refeição" : "refeições"} e ${liters(w.ml)} de água`; };

export function drawRings() {
  document.querySelectorAll<SVGElement>(".ring").forEach(r => {
    const v = progress(r.dataset.p as Person) * 100;
    const f = r.querySelector<SVGElement>(".rf")!; f.style.strokeDasharray = `${v} 100`; f.style.opacity = v > 0 ? "1" : "0";
    r.classList.toggle("whole", v >= 99.9);
  });
  check();
}

// Festa: só quando sou eu a fechar o meu dia, neste telemóvel, e uma vez por dia.
export function after(p: Person, before: number) {
  drawRings();
  if (p !== ctx.me || before >= 0.999 || progress(p) < 0.999) return;
  // no fim deste toque: "Comemos juntos" fecha os dois de uma vez, e então só toca o coração dos dois
  queueMicrotask(() => { if (!due()) party(p); setTimeout(() => catDo("party"), 2300); });
}
function party(p: Person) {
  try { if (localStorage.getItem("party") === today()) return; localStorage.setItem("party", today()); } catch {}
  const box = $("party");
  box.dataset.p = p;
  box.innerHTML = `<div class="pyc"><svg viewBox="0 0 100 100"><circle class="pr" cx="50" cy="50" r="44" pathLength="100"/><path class="pk" d="M33 51l12 12 23-25" pathLength="100"/></svg>` +
    Array.from({ length: 16 }, (_, i) => `<i style="--a:${i * 22.5}deg;--d:${i % 2 ? 120 : 160}px"></i>`).join("") + `<b>Dia completo</b></div>`;
  box.hidden = false; chord();
  setTimeout(() => { box.hidden = true; box.innerHTML = ""; }, 2200);
}
