// Separador Mês: calendário com o estado de cada dia para os dois.
import type { Entry, Water } from "./store";
import { healthSeries, hhmm, loadOlder } from "./health";
import { recent } from "./suggest";
import { skipDay } from "./day";
import { $, M, addDays, hiddenMeals, order, esc, fmtDay, fullDay, ctx, iso, liters, pad, today, onCtx } from "./util";

let ym = today().slice(0, 7), log: Entry[] = [], water: Water[] = [], loading = 0, sel = "";
// O que as barras do calendário mostram; "cheia" é o que faz uma barra cheia.
type View = "food" | "water" | "steps" | "sleep";
const VIEWS: [View, string][] = [["food", "Refeições"], ["water", "Água"], ["steps", "Passos"], ["sleep", "Sono"]];
const FULL: Record<View, string> = { food: "dia completo", water: "meta de água cumprida", steps: "10 mil passos", sleep: "8 horas de sono" };
let view: View = "food", allTodo = false;
let open: (d: string) => void = () => {};

export function initMonth(onOpen: (d: string) => void) {
  open = onOpen;
  $("mprev").addEventListener("click", () => { shift(-1); });
  $("mnext").addEventListener("click", () => { shift(1); });
  $("mview").innerHTML = VIEWS.map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join("");
  $("mview").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-k]"); if (!b) return;
    view = b.dataset.k as View; draw();
    if (view === "steps" || view === "sleep") older();
  });
  $("mtodo").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    if (b.id === "mtall") { allTodo = !allTodo; drawTodo(); return; }
    const d = b.dataset.d!;
    if (b.classList.contains("primary")) open(d); else skipDay(d, missing(d), () => { drawTodo(); loadMonth(); });
  });
  $("mcal").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (!b) return;
    sel = sel === b.dataset.d ? "" : b.dataset.d!; draw();
    $("msum").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("msum").addEventListener("click", e => {
    const t = e.target as HTMLElement, s = t.closest<HTMLElement>("button[data-n]");
    if (t.closest("#mopen")) open(sel);
    if (!s) return;
    const n = Number(s.dataset.n), y = $("msum").getBoundingClientRect().top;
    sel = addDays(sel, n);
    if (sel.slice(0, 7) !== ym) { ym = sel.slice(0, 7); loadMonth(); } else draw();
    scrollBy(0, $("msum").getBoundingClientRect().top - y); // meses com mais ou menos semanas: as setas não fogem do dedo
    $("msum").querySelector<HTMLElement>(`button[data-n="${n}"]`)?.focus({ preventScroll: true });
  });
  onCtx(draw); document.addEventListener("recent", draw);
}
// passos e sono com mais de um mês só se leem quando é preciso
const older = () => { if (ym < addDays(today(), -29).slice(0, 7) || +today().slice(8) < 30) loadOlder().then(draw).catch(console.error); };

// Dias por acabar: os meus, das últimas duas semanas.
const missing = (d: string) => { const h = hiddenMeals(); return M.map(x => x[0]).filter(m => !h.has(m) && !recent.has(`${d}_${ctx.me}_${m}`)); };
function drawTodo() {
  const t = today(), l: string[] = [], has = (d: string) => M.filter(([m]) => recent.has(`${d}_${ctx.me}_${m}`)).length;
  let first = ""; for (const e of recent.values()) if (e.p === ctx.me && (!first || e.date < first)) first = e.date;
  for (let i = 1; i <= 14 && first; i++) { const d = addDays(t, -i); if (d < first) break; if (has(d) < fullDay()) l.push(d); }
  const box = $("mtodo"); box.hidden = !l.length || ym !== t.slice(0, 7); if (box.hidden) return;
  const name = (m: string) => M.find(x => x[0] === m)![1].toLowerCase(), cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  box.innerHTML = `<h3>${l.length === 1 ? "1 dia por acabar" : `${l.length} dias por acabar`}</h3><ul>` + (allTodo ? l : l.slice(0, 3)).map(d => {
    const ms = missing(d), n = ms.map(name), what = has(d) ? `Falta: ${n.length > 1 ? n.slice(0, -1).join(", ") + " e " + n.at(-1) : n[0]}` : "Sem nada escrito";
    return `<li><b>${cap(fmtDay(d, { weekday: "long", day: "numeric", month: "long" }))}</b><p>${what}</p><div class="two"><button type="button" class="ghost" data-d="${d}">${ms.length > 1 ? "Não comi nenhuma" : "Não comi"}</button><button type="button" class="primary" data-d="${d}">Escrever</button></div></li>`;
  }).join("") + `</ul>` + (l.length > 3 ? `<button type="button" class="link" id="mtall">${allTodo ? "Mostrar menos" : `Mostrar os ${l.length}`}</button>` : "");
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
    log = l; water = w; draw(); if (view === "steps" || view === "sleep" || sel) older();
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
  const hv = (f: "steps" | "sleep") => who.map(p => healthSeries(p, f).find(x => x.date === sel)?.v), st = hv("steps"), sl = hv("sleep");
  const body = (st.some(Boolean) ? `<h4>Passos</h4>` + st.map(v => cell(v ? v.toLocaleString("pt-PT") : "")).join("") : "") + (sl.some(Boolean) ? `<h4>Sono</h4>` + sl.map(v => cell(v ? hhmm(v) : "")).join("") : "");
  const arrow = (n: number, l: string, d: string, off = false) => `<button type="button" class="icon" data-n="${n}" aria-label="${l}" ${off ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`;
  box.innerHTML = `<div class="mshd">${arrow(-1, "Dia anterior", "M15 5l-7 7 7 7")}<b>${esc(t.charAt(0).toUpperCase() + t.slice(1))}</b>${arrow(1, "Dia seguinte", "M9 5l7 7-7 7", sel >= today())}</div>` +
    (rows || wet || body ? `<div class="msg2">${who.map(p => `<span class="who" data-p="${p}">${esc(ctx.names[p])}</span>`).join("")}${rows}${wet}${body}</div>` : `<p class="note">Sem registos neste dia.</p>`) + `<button class="ghost" id="mopen" type="button">Abrir dia</button>`;
}

function draw() {
  const [y, m] = ym.split("-").map(Number), days = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Map<string, number>(), wet = new Set<string>();
  for (const e of log) if (e.date.startsWith(ym)) count.set(e.date + e.p, (count.get(e.date + e.p) ?? 0) + 1);
  for (const w of water) if (w.date.startsWith(ym) && w.ml >= w.goal) wet.add(w.date + w.p);
  const t = today();
  let cells = ["S", "T", "Q", "Q", "S", "S", "D"].map(d => `<span class="wd">${d}</span>`).join("") + "<span></span>".repeat(lead);
  const out = (p: string) => log.filter(e => e.p === p && e.out && e.date.startsWith(ym)).length;
  $("mview").querySelectorAll<HTMLElement>("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === view)));
  const vals = new Map<string, [number, string]>(), seen: Record<string, number[]> = { a: [], b: [] }; // [cheia de 0 a 1, texto]
  if (view === "water") for (const w of water) { if (w.date.startsWith(ym) && w.ml > 0) { vals.set(w.date + w.p, [w.ml / Math.max(1, w.goal), liters(w.ml)]); seen[w.p].push(w.ml); } }
  if (view === "steps" || view === "sleep") for (const p of order()) for (const x of healthSeries(p, view)) if (x.date.startsWith(ym)) { vals.set(x.date + p, [x.v / (view === "steps" ? 10000 : 480), view === "steps" ? x.v.toLocaleString("pt-PT") + " passos" : hhmm(x.v)]); seen[p].push(x.v); }
  const stats = { a: { full: 0, water: 0 }, b: { full: 0, water: 0 } };
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${pad(d)}`;
    const dots = order().map(p => {
      const n = count.get(ds + p) ?? 0;
      if (n >= fullDay()) stats[p].full++;
      if (wet.has(ds + p)) stats[p].water++;
      return `<i data-p="${p}" style="--v:${Math.round(Math.min(1, view === "food" ? n / fullDay() : vals.get(ds + p)?.[0] ?? 0) * 100)}%"></i>`;
    }).join("");
    cells += `<button data-d="${ds}" aria-pressed="${ds === sel}" class="${ds === t ? "now" : ""}${ds === sel ? " sel" : ""}${ds > t ? " fut" : ""}" aria-label="${d}, ${order().map(p => `${ctx.names[p]} ${view === "food" ? `${count.get(ds + p) ?? 0} refeições` : vals.get(ds + p)?.[1] ?? "sem dados"}`).map(esc).join(", ")}"><span>${d}</span><span class="hb">${dots}</span></button>`;
  }
  $("mcal").innerHTML = cells;
  drawSum(); drawTodo();
  $("mstats").innerHTML = order().map(p =>
    `<div class="card tile"><span class="big">${stats[p].full}</span><span class="lbl"></span><span class="sub"></span></div>`).join("");
  $("mstats").querySelectorAll(".tile").forEach((el, i) => {
    const p = order()[i], l = seen[p];
    if (view !== "food") {
      const avg = l.length ? Math.round(l.reduce((s, v) => s + v, 0) / l.length) : 0, full = [...vals].filter(([k, v]) => k.endsWith(p) && v[0] >= 1).length;
      el.querySelector(".big")!.textContent = !l.length ? "—" : view === "water" ? liters(avg) : view === "sleep" ? hhmm(avg) : avg.toLocaleString("pt-PT");
      el.querySelector(".lbl")!.textContent = `média por ${view === "sleep" ? "noite" : "dia"}, ${ctx.names[p]}`;
      el.querySelector(".sub")!.textContent = l.length ? `${view === "water" ? "meta cumprida" : view === "steps" ? "10 mil passos ou mais" : "8 horas ou mais"} em ${full} de ${l.length} ${view === "sleep" ? (l.length === 1 ? "noite" : "noites") : l.length === 1 ? "dia" : "dias"}` : "sem dados neste mês";
      return;
    }
    el.querySelector(".lbl")!.textContent = `dias completos · ${ctx.names[p]}`;
    el.querySelector(".sub")!.textContent = `meta de água cumprida em ${stats[p].water} dia${stats[p].water === 1 ? "" : "s"}${out(p) ? `, ${out(p)} ${out(p) === 1 ? "refeição" : "refeições"} fora de casa` : ""}`;
  });
  $("mlegend").textContent = `À esquerda ${ctx.names[order()[0]]}, à direita ${ctx.names[order()[1]]}. Barra cheia: ${FULL[view]}.`;
}
