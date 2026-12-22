// Separador Mês: calendário com o estado de cada dia para os dois.
import type { Entry, Water } from "./store";
import { $, M, P, order, esc, fmtDay, fullDay, ctx, iso, liters, pad, today, onCtx } from "./util";

let ym = today().slice(0, 7), log: Entry[] = [], water: Water[] = [], loading = 0, sel = "";
let open: (d: string) => void = () => {};

export function initMonth(onOpen: (d: string) => void) {
  open = onOpen;
  $("mprev").addEventListener("click", () => { shift(-1); });
  $("mnext").addEventListener("click", () => { shift(1); });
  $("mcal").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (!b) return;
    sel = sel === b.dataset.d ? "" : b.dataset.d!; draw();
    $("msum").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("msum").addEventListener("click", e => { if ((e.target as HTMLElement).closest("#mopen")) open(sel); });
  onCtx(draw);
}
function shift(n: number) { const [y, m] = ym.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); sel = ""; ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; loadMonth(); }

export async function loadMonth() {
  const [y, m] = ym.split("-").map(Number), from = `${ym}-01`, to = iso(new Date(y, m, 0));
  const my = ++loading;
  const ml = new Date(y, m - 1, 1).toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
  $("mlabel").textContent = ml.charAt(0).toUpperCase() + ml.slice(1);
  draw();
  try {
    const [l, w] = await Promise.all([ctx.store.range(from, to), ctx.store.waterRange(from, to)]);
    if (my !== loading) return;
    log = l; water = w; draw();
  } catch (e) { console.error(e); }
}

// Resumo do dia escolhido, por baixo do calendário (já está tudo lido: 0 leituras).
function drawSum() {
  const box = $("msum"); box.hidden = !sel; if (!sel) return;
  const who = order(), t = fmtDay(sel, { weekday: "long", day: "numeric", month: "long" });
  const cell = (s: string) => `<p${s ? "" : ` class="none"`}>${s || "—"}</p>`;
  const rows = M.map(([m, l]) => {
    const es = who.map(p => log.find(e => e.date === sel && e.p === p && e.m === m));
    if (es.every(e => !e)) return "";
    return `<h4>${l}</h4>` + es.map(e => cell(!e ? "" : e.skip ? "Não comeu" : (e.time ? `<b>${esc(e.time)}</b> ` : "") + esc(e.text.trim() || (e.time || e.out ? "" : "Só foto")) + (e.out ? ` <small>fora de casa</small>` : ""))).join("");
  }).join("");
  const ws = who.map(p => water.find(w => w.date === sel && w.p === p));
  const wet = ws.some(w => w && w.ml > 0) ? `<h4>Água</h4>` + ws.map(w => cell(w && w.ml > 0 ? `${liters(w.ml)} de ${liters(w.goal)}` : "")).join("") : "";
  box.innerHTML = `<div class="mshd"><b>${esc(t.charAt(0).toUpperCase() + t.slice(1))}</b><button class="ghost sm" id="mopen">Abrir dia</button></div>` +
    (rows || wet ? `<div class="msg2">${who.map(p => `<span class="who" data-p="${p}">${esc(ctx.names[p])}</span>`).join("")}${rows}${wet}</div>` : `<p class="note">Sem registos neste dia.</p>`);
}

function draw() {
  const [y, m] = ym.split("-").map(Number), days = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Map<string, number>(), wet = new Set<string>();
  for (const e of log) if (e.date.startsWith(ym)) count.set(e.date + e.p, (count.get(e.date + e.p) ?? 0) + 1);
  for (const w of water) if (w.date.startsWith(ym) && w.ml >= w.goal) wet.add(w.date + w.p);
  const t = today();
  let cells = ["S", "T", "Q", "Q", "S", "S", "D"].map(d => `<span class="wd">${d}</span>`).join("") + "<span></span>".repeat(lead);
  const out = (p: string) => log.filter(e => e.p === p && e.out && e.date.startsWith(ym)).length;
  const stats = { a: { full: 0, water: 0 }, b: { full: 0, water: 0 } };
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${pad(d)}`;
    const dots = order().map(p => {
      const n = count.get(ds + p) ?? 0;
      if (n >= fullDay()) stats[p].full++;
      if (wet.has(ds + p)) stats[p].water++;
      return `<i data-p="${p}" class="dot ${n >= fullDay() ? "full" : n ? "half" : ""}${wet.has(ds + p) ? " wet" : ""}"></i>`;
    }).join("");
    cells += `<button data-d="${ds}" aria-pressed="${ds === sel}" class="${ds === t ? "now" : ""}${ds === sel ? " sel" : ""}${ds > t ? " fut" : ""}" aria-label="${d}"><span>${d}</span><span class="dots">${dots}</span></button>`;
  }
  $("mcal").innerHTML = cells;
  drawSum();
  $("mstats").innerHTML = order().map(p =>
    `<div class="card tile"><span class="big">${stats[p].full}</span><span class="lbl"></span><span class="sub"></span></div>`).join("");
  $("mstats").querySelectorAll(".tile").forEach((el, i) => {
    const p = order()[i];
    el.querySelector(".lbl")!.textContent = `dias completos · ${ctx.names[p]}`;
    el.querySelector(".sub")!.textContent = `meta de água cumprida em ${stats[p].water} dia${stats[p].water === 1 ? "" : "s"}${out(p) ? `, ${out(p)} ${out(p) === 1 ? "refeição" : "refeições"} fora de casa` : ""}`;
  });
  $("mlegend").textContent = `Bolinha da esquerda: ${ctx.names[order()[0]]}. Da direita: ${ctx.names[order()[1]]}. Cheia: ${fullDay()} ou mais refeições. Meia: menos. Com aro: meta de água cumprida.`;
}
