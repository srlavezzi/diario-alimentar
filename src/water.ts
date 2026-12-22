// Água: um cartão por pessoa, +250 ml / −, barra até à meta. A meta fica gravada em cada dia.
import type { Person, Water } from "./store";
import { $, P, ctx, liters, msg, onCtx, today } from "./util";

const STEP = 250;
const cur: Record<Person, Water | null> = { a: null, b: null };
const unsent: Record<string, Water> = {}; // "data_p" -> última escrita que ainda não chegou ao servidor
let unsub: (() => void) | null = null, goalFor: Person = "a";

export function initWater() {
  $("water").innerHTML = P.map(p =>
    `<div class="card wcard" data-p="${p}">` +
      `<div class="whd"><span class="lbl">Água · <b id="wn-${p}"></b></span><button class="link" id="wg-${p}" data-p="${p}"></button></div>` +
      `<div class="wrow"><span class="big" id="wv-${p}">0 L</span>` +
        `<div class="wbtns"><button class="wb" id="wm-${p}" data-p="${p}" data-d="-1" aria-label="Menos 250 ml">−</button>` +
        `<button class="wb on" id="wp-${p}" data-p="${p}" data-d="1" aria-label="Mais 250 ml">+250 ml</button></div></div>` +
      `<div class="bar"><i id="wb-${p}"></i></div>` +
    `</div>`).join("");
  // Carregar sem largar no "+250 ml" abre +500 ml, +750 ml e +1 L.
  let hold = 0, held = false;
  const closeMore = () => document.querySelectorAll(".wmore").forEach(x => x.remove());
  $("water").addEventListener("pointerdown", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".wb.on"); held = false; if (!b) return;
    hold = window.setTimeout(() => {
      held = true; closeMore(); navigator.vibrate?.(10);
      const p = b.dataset.p!;
      b.closest(".wcard")!.insertAdjacentHTML("beforeend", `<div class="wmore">${[500, 750, 1000].map(ml => `<button type="button" data-p="${p}" data-ml="${ml}">+${ml < 1000 ? ml + " ml" : "1 L"}</button>`).join("")}</div>`);
    }, 450);
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) $("water").addEventListener(ev, () => clearTimeout(hold));
  $("water").addEventListener("contextmenu", e => e.preventDefault());
  document.addEventListener("click", e => { if (!(e.target as HTMLElement).closest(".wmore, .wb.on")) closeMore(); });
  $("water").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return;
    const p = b.dataset.p as Person;
    if (b.dataset.ml) { bump(p, Number(b.dataset.ml)); closeMore(); return; }
    if (held) { held = false; return; } // foi carregar sem largar: o menu já abriu
    if (b.dataset.d) bump(p, Number(b.dataset.d) * STEP);
    else openGoal(p);
  });
  $("gf").addEventListener("submit", e => {
    e.preventDefault();
    const l = parseFloat($<HTMLInputElement>("gl").value.replace(",", "."));
    $<HTMLDialogElement>("gdlg").close();
    if (!(l > 0 && l <= 10)) return;
    const ml = Math.round(l * 1000);
    ctx.goals = { ...ctx.goals, [goalFor]: ml };
    ctx.store.setGoals(ctx.goals).catch(console.error);
    // a meta nova vale de hoje em diante: só mexe no registo de hoje
    const w = cur[goalFor];
    if (ctx.day === today() && w) write({ ...w, goal: ml, at: Date.now() });
    render();
  });
  $("gcancel").addEventListener("click", () => $<HTMLDialogElement>("gdlg").close());
  onCtx(render);
}

const goalOf = (p: Person) => cur[p]?.goal ?? ctx.goals[p];

export function openGoal(p: Person) {
  goalFor = p;
  $("gtitle").textContent = "Meta de água de " + ctx.names[p];
  $<HTMLInputElement>("gl").value = String(ctx.goals[p] / 1000).replace(".", ",");
  $<HTMLDialogElement>("gdlg").showModal();
}

function bump(p: Person, d: number) {
  const ml = Math.max(0, Math.min(10000, (cur[p]?.ml ?? 0) + d));
  if (ml === (cur[p]?.ml ?? 0)) return;
  write({ date: ctx.day, p, ml, goal: goalOf(p), at: Date.now() });
}
function write(w: Water) {
  const k = `${w.date}_${w.p}`;
  cur[w.p] = w; unsent[k] = w; render();
  ctx.store.putWater(w)
    .catch(e => { console.error(e); msg("Não foi possível guardar a água."); })
    .finally(() => { if (unsent[k] === w) delete unsent[k]; });
}

export function watchWaterDay() {
  document.querySelectorAll(".wmore").forEach(x => x.remove());
  unsub?.();
  const day = ctx.day;
  for (const p of P) cur[p] = unsent[`${day}_${p}`] ?? null;
  render();
  unsub = ctx.store.watchWater(day, list => {
    if (day !== ctx.day) return;
    for (const p of P) {
      const w = list.find(x => x.p === p) ?? null, u = unsent[`${day}_${p}`];
      cur[p] = u && (!w || w.at < u.at) ? u : w; // um aviso atrasado não apaga o toque mais recente
    }
    render();
  });
}

export const waterLeft = (p: Person) => Math.max(0, goalOf(p) - (cur[p]?.ml ?? 0));
function render() {
  document.dispatchEvent(new Event("water"));
  for (const p of P) {
    const ml = cur[p]?.ml ?? 0, goal = goalOf(p);
    $(`wn-${p}`).textContent = ctx.names[p];
    $(`wv-${p}`).textContent = liters(ml);
    $(`wg-${p}`).textContent = "meta " + liters(goal);
    $(`wg-${p}`).setAttribute("aria-label", `Mudar a meta de água de ${ctx.names[p]}, agora ${liters(goal)}`);
    $(`wb-${p}`).style.width = Math.min(100, (ml / goal) * 100) + "%";
    $(`wb-${p}`).parentElement!.classList.toggle("done", ml >= goal);
    $<HTMLButtonElement>(`wm-${p}`).disabled = ml <= 0;
  }
}
