// Separador Perfil: uma pessoa de cada vez, escolhida pela foto. Números grandes que escolhem o gráfico, lista de consultas.
import { drawPillRow } from "./pill";
import { BODY_FIELDS, type Body, type BodyField, type Person } from "./store";
import { $, P, addDays, avatar, order, changed, ctx, esc, fmtDay, liters, msg, localOk, onCtx, pad, today } from "./util";
import { nextDate } from "./report";
import { editProfile } from "./profile";
import { drawRings, ring, todayText } from "./ring";
import { openGoal, waterToday } from "./water";
import { parsePaste } from "./paste";
import { drawSleep } from "./sleep";
import { HEALTH_FIELDS, healthSeries, loadOlder, hhmm, kcalTotal, type HealthField } from "./health";

type Meta = { l: string; s: string; u: string; lo: number; hi: number; ph: string };
export const FIELD: Record<BodyField, Meta> = {
  kg: { l: "Peso", s: "Peso", u: "kg", lo: 20, hi: 400, ph: "72,5" },
  waist: { l: "Cintura", s: "Cintura", u: "cm", lo: 30, hi: 300, ph: "80" },
  bmi: { l: "IMC", s: "IMC", u: "", lo: 10, hi: 80, ph: "24,5" },
  fat: { l: "Massa gorda", s: "M. gorda", u: "%", lo: 1, hi: 80, ph: "25,0" },
  muscle: { l: "Massa muscular", s: "M. muscular", u: "%", lo: 1, hi: 80, ph: "36,0" },
  visceral: { l: "Gordura visceral", s: "G. visceral", u: "", lo: 0, hi: 60, ph: "8" },
  chest: { l: "Peito", s: "Peito", u: "cm", lo: 30, hi: 300, ph: "95" },
  belly: { l: "Barriga", s: "Barriga", u: "cm", lo: 30, hi: 300, ph: "90" },
  hip: { l: "Anca", s: "Anca", u: "cm", lo: 30, hi: 300, ph: "100" },
};
// Todas à vista, três por linha: composição, medidas de baixo, e o resto.
const TILES: BodyField[] = ["kg", "fat", "muscle", "waist", "belly", "hip", "chest", "bmi", "visceral"];

// O gráfico serve as medidas e os dados do relógio.
type Daily = HealthField | "water"; // dados de todos os dias, em barras
type Metric = BodyField | Daily;
const HEALTH: Record<Daily, { l: string; u: string }> = { water: { l: "Água", u: "" }, steps: { l: "Passos", u: "" }, sleep: { l: "Sono", u: "" }, kcal: { l: "Calorias", u: "kcal" } };
const isH = (f: Metric): f is Daily => f in HEALTH;
const name = (f: Metric) => isH(f) ? (f === "kcal" ? (kcalTotal(who) ? "Calorias do dia" : "Calorias gastas a mexer") : HEALTH[f].l) : FIELD[f].l;
const numM = (f: Metric, v: number) => isH(f) ? (f === "sleep" ? hhmm(v) : f === "water" ? liters(v) : v.toLocaleString("pt-PT")) : num(f, v);
const fmtM = (f: Metric, v: number) => isH(f) ? numM(f, v) + (HEALTH[f].u ? " " + HEALTH[f].u : "") : fmt(f, v);
type Point = { date: string; v: number; move?: number; home?: boolean; goal?: number };
// Água: lê-se só quando se abre o gráfico; o dia de hoje vem do cartão da água.
let wat: { p: Person; date: string; ml: number; goal: number }[] = [], watFrom = "";
async function loadWater() {
  const from = addDays(today(), -(perH === 30 ? 29 : perH + 31));
  if (watFrom && watFrom <= from) return;
  wat = await ctx.store.waterRange(from, today()); watFrom = from; draw();
}
function waterSeries(p: Person): Point[] {
  const t = waterToday(p), l = wat.filter(w => w.p === p && w.date !== today() && w.ml > 0).map(w => ({ date: w.date, v: w.ml, goal: w.goal }));
  if (t.ml > 0) l.push({ date: today(), v: t.ml, goal: t.goal });
  return l.sort((a, b) => a.date.localeCompare(b.date));
}
// Período do gráfico, em dias: um para o relógio, outro para as medições (0 = tudo).
const PER_H: [number, string][] = [[30, "30 dias"], [180, "6 meses"], [365, "1 ano"]], PER_B: [number, string][] = [[90, "3 meses"], [180, "6 meses"], [0, "Tudo"]];
let perH = 30, perB = 0;
const monthly = (f: Metric) => isH(f) && perH > 30;
function series(f: Metric): Point[] {
  if (!isH(f)) return mine().filter(b => b[f] !== undefined && (!perB || b.date > addDays(today(), -perB))).map(b => ({ date: b.date, v: b[f]!, home: b.home }));
  const l: Point[] = f === "water" ? waterSeries(who) : healthSeries(who, f);
  if (!monthly(f)) return l.filter(x => x.date > addDays(today(), -30));
  // 6 meses e 1 ano: a média de cada mês, sem contar o dia de hoje, que ainda vai a meio
  const by = new Map<string, Point[]>(), [y, m] = today().split("-").map(Number), from = new Date(y, m - (perH === 180 ? 6 : 12), 1), k0 = `${from.getFullYear()}-${pad(from.getMonth() + 1)}`;
  for (const x of l) if (x.date.slice(0, 7) >= k0 && (x.date !== today() || f === "sleep")) by.set(x.date.slice(0, 7), [...(by.get(x.date.slice(0, 7)) ?? []), x]);
  const mean = (a: number[]) => Math.round(a.reduce((s, v) => s + v, 0) / a.length);
  return [...by].map(([k, a]) => ({ date: k + "-01", v: mean(a.map(x => x.v)), move: a[0].move === undefined ? undefined : mean(a.map(x => x.move ?? 0)), goal: a[0].goal === undefined ? undefined : mean(a.map(x => x.goal!)) }));
}

let list: Body[] = [], metric: Metric | null = null, who: Person = "a", chose = false, openRow = "", allRows = false;
export const bodyList = () => list;

export const fmt = (f: BodyField, v: number) =>
  v.toLocaleString("pt-PT", { minimumFractionDigits: f === "visceral" ? 0 : 1, maximumFractionDigits: 1 }) + (FIELD[f].u ? (FIELD[f].u === "%" ? "%" : " " + FIELD[f].u) : "");
const num = (f: BodyField, v: number) => fmt(f, v).replace(/\s?(kg|cm|%)$/, "");
const unit = (f: BodyField) => FIELD[f].u;
const short = (s: string) => fmtDay(s, { day: "numeric", month: "short" }).replace(".", "");
function delta(f: BodyField, a: number, b: number) {
  const d = b - a;
  return Math.abs(d) < 0.05 ? "igual" : (d > 0 ? "+" : "−") + fmt(f, Math.abs(d));
}

export function initBody() {
  
  const inp = (f: BodyField) => `<label>${FIELD[f].l}${unit(f) ? ` (${unit(f)})` : ""}<input id="b-${f}" inputmode="decimal" autocomplete="off" placeholder="Ex.: ${FIELD[f].ph}"><small id="bl-${f}"></small></label>`;
  $("bform").innerHTML = `<div class="mgrid">${TILES.map(inp).join("")}</div>`;

  document.addEventListener("pillrow", () => drawPillRow(chose ? who : ctx.me));
  $("bwho").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-p]"); if (!b) return;
    const p = b.dataset.p as Person;
    if (p === who) { editProfile(p); return; } // tocar na foto de quem já está escolhido: mudar a foto
    who = p; chose = true; openRow = ""; allRows = false;
    draw();
    const v = $("pbody"); v.classList.remove("swap"); void v.offsetWidth; v.classList.add("swap");
  });
  // os dois botões criam-se uma vez, para o tamanho das fotos mudar com suavidade
  $("bwho").innerHTML = P.map(p => `<button type="button" data-p="${p}"><span class="pfpic">${ring(p)}<span class="pfin"></span></span><span class="pfn"></span></button>`).join("");
  $("pgoal").addEventListener("click", () => openGoal(who));
  $("ball").addEventListener("click", () => { allRows = !allRows; draw(); });
  // passar o dedo no gráfico mostra o valor e a data de cada medição
  const ch = $("bchart");
  let px = 0;
  const scrub = (e: PointerEvent) => {
    // gráfico ainda por desenhar (mal se vê): o dedo pode só estar a deslizar a página até ele, por isso espera-se que ande para o lado
    if (e.type === "pointerdown") px = e.clientX;
    if (anim && !anim.t0 && Math.abs(e.clientX - px) < 6) return;
    if (e.pointerType !== "mouse" || e.type === "pointermove") probe(e.clientX - ch.getBoundingClientRect().left);
  };
  ch.addEventListener("pointerdown", scrub); ch.addEventListener("pointermove", scrub);
  for (const ev of ["pointerleave", "pointercancel"]) ch.addEventListener(ev, () => probe(null));
  $("bstats").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]"); if (!b) return;
    // o gráfico muda de linha: a página acerta-se para o número tocado não fugir do dedo
    const f = b.dataset.f as Metric, y = b.getBoundingClientRect().top;
    metric = metric === f ? null : f; draw(); if (metric === "water") readWater(); // tocar outra vez no mesmo número fecha o gráfico
    scrollBy(0, $("bstats").querySelector(`[data-f=${f}]`)!.getBoundingClientRect().top - y);
    // e, se mesmo assim o gráfico ficar tapado pela barra de baixo, sobe até caber
    if (metric) reveal();
  });
  const reveal = () => {
    const over = ch.getBoundingClientRect().bottom - (innerHeight - $("tabs").offsetHeight - 8);
    if (over > 0) scrollBy({ top: over, behavior: calm.matches ? "auto" : "smooth" });
  };
  $("bper").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-n]"); if (!b || !metric) return;
    const v = Number(b.dataset.n);
    if (!isH(metric)) { perB = v; draw(); return; }
    perH = v; draw();
    if (metric === "water") { readWater(); return; }
    if (v > 30) loadOlder().catch(err => { console.error(err); msg("Não foi possível ler os meses anteriores."); });
  });
  const readWater = () => { loadWater().then(() => requestAnimationFrame(() => { if (metric === "water") reveal(); })).catch(err => { console.error(err); msg("Não foi possível ler a água dos outros dias."); }); };
  $("blist").addEventListener("click", e => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLButtonElement>("button.del");
    if (del) {
      if (del.classList.contains("warn")) { ctx.store.delBody(del.dataset.d!, who).catch(console.error); openRow = ""; }
      else { del.classList.add("warn"); del.textContent = "De certeza?"; setTimeout(() => { del.classList.remove("warn"); del.textContent = "Apagar"; }, 3500); }
      return;
    }
    const fix = t.closest<HTMLButtonElement>("button.fix"), old = fix && mine().find(b => b.date === fix.dataset.d);
    if (old) { openForm(old); return; }
    const row = t.closest<HTMLButtonElement>("button.rowbtn");
    if (row) { openRow = openRow === row.dataset.d ? "" : row.dataset.d!; draw(); }
  });

  const dlg = $<HTMLDialogElement>("bdlg");
  const openForm = (b: Body | null) => {
    fixing = b; warned = ""; $("bsave").textContent = "Guardar";
    $("btitle").textContent = b ? "Corrigir medição" : "Nova medição · " + ctx.names[who];
    $<HTMLInputElement>("bdate").value = b?.date ?? today();
    for (const f of BODY_FIELDS) $<HTMLInputElement>(`b-${f}`).value = b?.[f] === undefined ? "" : String(b[f]).replace(".", ",");
    $("bmsg").textContent = "";
    if (b) place(!!b.home);
    $("bpastew").hidden = !!b; $<HTMLTextAreaElement>("bpaste").value = ""; $("bpmsg").textContent = "No portal da nutricionista, copia a linha da consulta e cola aqui.";
    lasts(); dlg.showModal();
  };
  $("bnew").addEventListener("click", () => openForm(null));
  // mexer num valor depois do aviso volta a pedir confirmação
  $("bf").addEventListener("input", () => { if (warned) { warned = ""; $("bmsg").textContent = ""; $("bsave").textContent = "Guardar"; } });
  const place = (home: boolean) => $("bplace").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.h === "1") === home)));
  // no dia da consulta marcada já vem "Na consulta"
  const guess = () => place($<HTMLInputElement>("bdate").value !== nextDate());
  $("bnew").addEventListener("click", guess);
  $("bdate").addEventListener("change", () => { if (!fixing) guess(); lasts(); });
  $("bf").addEventListener("input", e => { if ((e.target as HTMLElement).id.startsWith("b-")) lasts(); });
  $("bpaste").addEventListener("input", () => {
    const raw = $<HTMLTextAreaElement>("bpaste").value; if (!raw.trim()) return;
    const r = parsePaste(raw), say = $("bpmsg");
    if (!r.vals) { say.textContent = `Encontrei ${r.found === 1 ? "1 valor" : `${r.found} valores`} e a linha tem nove. Copia a linha inteira da consulta.`; return; }
    for (const f of BODY_FIELDS) $<HTMLInputElement>(`b-${f}`).value = r.vals[f] === undefined ? "" : String(r.vals[f]).replace(".", ",");
    if (r.date && r.date <= today()) $<HTMLInputElement>("bdate").value = r.date;
    place(false); lasts(); $("bpaste").blur();
    say.textContent = `Nove valores no sítio${r.date && r.date <= today() ? `, com a data de ${short(r.date)}` : ""}. Confirma e guarda.`;
  });
  $("bplace").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-h]"); if (b) place(b.dataset.h === "1"); });
  $("bcancel").addEventListener("click", () => dlg.close());
  $("bf").addEventListener("submit", e => { e.preventDefault(); save(); });

  const ro = new ResizeObserver(() => drawChart()); ro.observe($("bchart"));
  dlg.addEventListener("close", () => drawChart()); // a medição nova só entra no gráfico quando a janela sai da frente
  onCtx(draw); addEventListener("hashchange", () => { if (location.hash === "#perfil") { metric = null; draw(); } }); // abre sempre sem nada escolhido, para se lerem os números todos
}

export function watchBodyData() { return ctx.store.watchBody(l => { list = l.sort((x, y) => x.date.localeCompare(y.date)); changed(); }); } // changed() redesenha o Peso e a próxima consulta

const n = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) ? v : undefined; };
// Quanto é que cada medida pode mudar desde a última vez sem parecer engano.
const JUMP: Record<BodyField, number> = { kg: 6, waist: 10, bmi: 3, fat: 6, muscle: 6, visceral: 4, chest: 10, belly: 10, hip: 10 };
let fixing: Body | null = null, warned = "";
// Por baixo de cada caixa: o valor da última vez e, ao escrever, a diferença.
function lasts() {
  const date = $<HTMLInputElement>("bdate").value || today();
  for (const f of BODY_FIELDS) {
    const l = mine().filter(b => b[f] !== undefined && b !== fixing && b.date < date).at(-1), v = n($<HTMLInputElement>(`b-${f}`).value), ok = v !== undefined && v >= FIELD[f].lo && v <= FIELD[f].hi;
    $(`bl-${f}`).innerHTML = l ? `Antes: ${esc(fmt(f, l[f]!))}${ok ? ` <b>${esc(delta(f, l[f]!, v))}</b>` : ""}` : "&nbsp;";
  }
}
function odd(vals: Partial<Record<BodyField, number>>, date: string) {
  for (const f of TILES) {
    if (vals[f] === undefined) continue;
    const l = mine().filter(b => b[f] !== undefined && b !== fixing && b.date !== date), near = l.filter(b => b.date < date).at(-1) ?? l[0];
    const d = near ? vals[f]! - near[f]! : 0;
    if (Math.abs(d) > JUMP[f]) return `${FIELD[f].l}: ${d < 0 ? "menos" : "mais"} ${fmt(f, Math.abs(d))} do que a ${short(near.date)}. Está certo?`;
  }
  return "";
}
async function save() {
  const date = $<HTMLInputElement>("bdate").value || today();
  const vals: Partial<Record<BodyField, number>> = {};
  for (const f of BODY_FIELDS) {
    const v = n($<HTMLInputElement>(`b-${f}`).value);
    if (v === undefined) continue;
    if (v < FIELD[f].lo || v > FIELD[f].hi) { $("bmsg").textContent = `Confirma o valor de ${FIELD[f].l.toLowerCase()}.`; return; }
    vals[f] = v;
  }
  if (!Object.keys(vals).length) { $("bmsg").textContent = "Escreve pelo menos um valor."; return; }
  if (fixing && date !== fixing.date && list.some(b => b.date === date && b.p === who)) { $("bmsg").textContent = "Já há uma medição nesse dia. Escolhe outra data."; return; }
  const strange = odd(vals, date), sig = JSON.stringify([vals, date]);
  if (strange && warned !== sig) { warned = sig; $("bmsg").textContent = strange; $("bsave").textContent = "Está certo"; return; }
  if (fixing) { // corrigir troca a medição toda: um campo esvaziado desaparece
    const b: Body = { date, p: who, at: Date.now(), ...vals }, was = fixing.date;
    if ($("bplace").querySelector("[aria-pressed=true]")?.getAttribute("data-h") === "1") b.home = true;
    try { await localOk(ctx.store.putBody(b)); if (was !== date) await localOk(ctx.store.delBody(was, who)); $<HTMLDialogElement>("bdlg").close(); openRow = date; draw(); }
    catch (e) { console.error(e); $("bmsg").textContent = "Não foi possível guardar."; }
    return;
  }
  const prev = list.find(b => b.date === date && b.p === who); // juntar ao que já havia nesse dia
  const merged: Body = { date, p: who, at: Date.now() };
  for (const f of BODY_FIELDS) merged[f] = vals[f] ?? prev?.[f];
  // uma medição de consulta continua a ser de consulta, mesmo que se junte outra feita em casa
  if ($("bplace").querySelector("[aria-pressed=true]")?.getAttribute("data-h") === "1" && !(prev && !prev.home)) merged.home = true;
  try { await localOk(ctx.store.putBody(merged)); $<HTMLDialogElement>("bdlg").close(); openRow = date; draw(); }
  catch (e) { console.error(e); $("bmsg").textContent = "Não foi possível guardar."; }
}

const mine = () => list.filter(b => b.p === who);

function draw() {
  drawPillRow(chose ? who : ctx.me);
  if (!chose) who = ctx.me; // abre sempre em mim; troca só se eu escolher
  $("bwho").querySelectorAll<HTMLButtonElement>("button").forEach(b => {
    const p = b.dataset.p as Person, pic = b.querySelector(".pfin")!, h = avatar(p), on = p === who;
    b.style.order = String(order().indexOf(p));
    if (pic.getAttribute("data-k") !== h) { pic.innerHTML = h; pic.setAttribute("data-k", h); }
    b.querySelector(".pfn")!.textContent = ctx.names[p];
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? `${ctx.names[p]}. Mudar foto` : `Ver o perfil de ${ctx.names[p]}`);
  });
  $("ptoday").textContent = todayText(who); drawRings();
  $("pgoalv").textContent = liters(ctx.goals[who]);

  const hs = HEALTH_FIELDS.map(f => ({ f, x: healthSeries(who, f).at(-1) })).filter(h => h.x);
  if (metric && isH(metric) && metric !== "water" && !hs.some(h => h.f === metric)) metric = null;
  const day = (d: string) => d === today() ? "hoje" : d === addDays(today(), -1) ? "ontem" : short(d);
  const watch = hs.map(({ f, x }) => `<button class="stat${f === metric ? " on" : ""}" data-f="${f}" aria-pressed="${f === metric}"><span class="lbl">${HEALTH[f].l}</span>` +
    `<span class="big">${numM(f, x!.v)}<small>${HEALTH[f].u}</small></span><span class="sub">${day(x!.date)}</span></button>`).join("");

  const wt = waterToday(who), wtile = `<button class="stat wat${metric === "water" ? " on" : ""}" data-f="water" aria-pressed="${metric === "water"}"><span class="lbl">Água</span><span class="big">${liters(wt.ml)}</span><span class="sub">hoje, meta ${liters(wt.goal)}</span></button>`;
  const rec = mine();
  const tile = (f: BodyField, i: number) => {
    const ps = rec.filter(b => b[f] !== undefined), last = ps.at(-1), first = ps[0];
    return `<button class="stat${f === metric ? " on" : ""}${i ? "" : " first"}" style="order:${2 + 2 * Math.floor(i / 3)}" data-f="${f}" ${last ? "" : "disabled"} aria-pressed="${f === metric}">` +
      `<span class="lbl">${FIELD[f].l}</span>` +
      `<span class="big">${last ? num(f, last[f]!) : "—"}<small>${last ? unit(f) : ""}</small></span>` +
      `<span class="sub">${last && first && last !== first ? delta(f, first[f]!, last[f]!) : last ? "1 medição" : "sem dados"}</span></button>`;
  };
  // só os números se redesenham; o gráfico fica no mesmo sítio da página e muda de linha com "order"
  $("bstats").querySelectorAll(".stat").forEach(b => b.remove());
  $("bchartw").insertAdjacentHTML("beforebegin", watch + wtile + TILES.map(tile).join(""));
  $("bchartw").hidden = !metric;
  const hm = !!metric && isH(metric), per = hm ? perH : perB;
  $("bchartw").style.order = String(hm ? 1 : 3 + 2 * Math.floor(TILES.indexOf(metric as BodyField) / 3));
  $("bper").innerHTML = (hm ? PER_H : PER_B).map(([v, l]) => `<button type="button" data-n="${v}" aria-pressed="${v === per}">${l}</button>`).join("");
  $("bsleep").hidden = metric !== "sleep" || perH > 30;
  if (metric === "sleep") drawSleep(who);
  $("bnote").hidden = rec.length < 2;

  drawChart();

  const all = [...rec].reverse(), rows = allRows ? all : all.slice(0, 5);
  $("ball").hidden = all.length <= 5; $("ball").textContent = allRows ? "Mostrar menos" : `Ver todas (${all.length})`;
  const kgRows = rec.filter(b => b.kg !== undefined);
  $("blist").innerHTML = rows.length ? rows.map(b => {
    const open = b.date === openRow;
    const i = kgRows.indexOf(b), prev = i > 0 ? kgRows[i - 1] : undefined;
    const d = b.kg !== undefined && prev ? b.kg - prev.kg! : undefined;
    const chg = d === undefined ? "" : Math.abs(d) < 0.05 ? "=" : `${d < 0 ? "↓" : "↑"} ${fmt("kg", Math.abs(d))}`;
    const det = open ? `<div class="det">${BODY_FIELDS.filter(f => b[f] !== undefined).map(f => `<span><small>${FIELD[f].l}</small><b>${fmt(f, b[f]!)}</b></span>`).join("")}</div>` +
      `<div class="dact"><button class="primary fix" data-d="${esc(b.date)}">Corrigir</button><button class="del" data-d="${esc(b.date)}">Apagar</button></div>` : "";
    return `<li class="${open ? "open" : ""}"><button class="rowbtn" data-d="${esc(b.date)}" aria-expanded="${open}">` +
      `<span class="d">${fmtDay(b.date, { day: "numeric", month: "short", year: "numeric" }).replace(".", "")}${b.home ? "<small>em casa</small>" : ""}</span>` +
      `<span class="v">${b.kg !== undefined ? fmt("kg", b.kg) : "—"}</span><span class="chg">${chg}</span>` +
      `<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>${det}</li>`;
  }).join("") : `<li class="empty">Ainda sem medições. Toca em "Nova medição".</li>`;
}

let spots: { x: number; y: number; v: string; d: string }[] = [], rest = "";
function probe(x: number | null) {
  const c = $("bchart").querySelector<SVGGElement>(".cur"), t = $("bchart").querySelector(".cht"); if (!c || !t || !spots.length) return;
  $("bchart").classList.toggle("probing", x !== null);
  if (x === null) { t.textContent = rest; return; }
  anim?.end(); // o dedo manda: o gráfico salta logo para o fim
  const s = spots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  c.querySelector("line")!.setAttribute("x1", String(s.x)); c.querySelector("line")!.setAttribute("x2", String(s.x));
  c.querySelector("circle")!.setAttribute("cx", String(s.x)); c.querySelector("circle")!.setAttribute("cy", String(s.y));
  t.innerHTML = `<b>${esc(s.v)}</b> ${esc(s.d)}`;
}

// ---- desenho do gráfico ----
type Pt = { t: number; x: number; y: number };
type Shown = { who: Person; f: Metric; w: number; sig: string; pts: Pt[] };
let shown: Shown | null = null, anim: { mode: "trace" | "morph"; t0: number; end(): void; stop(): void } | null = null;
const calm = matchMedia("(prefers-reduced-motion:reduce)");
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const inOut = (v: number) => { v = clamp(v); return v < .5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2; }, out3 = (v: number) => 1 - (1 - clamp(v)) ** 3;
const back = (v: number) => { v = clamp(v) - 1; return 1 + 3 * v ** 3 + 2 * v ** 2; }; // passa um pouco do tamanho e volta
// no sono, um dia sem dados parte a linha (o troço em falta desenha-se à parte, a tracejado)
let gaps = false;
const hole = (a?: { t?: number }, b?: { t?: number }) => gaps && !!a?.t && !!b?.t && b.t - a.t > 1.5 * 864e5;
const line = (ps: { x: number; y: number; t?: number }[]) => ps.map((p, i) => `${i && !hole(ps[i - 1], p) ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
// posição na linha numa certa data (antes da primeira ou depois da última: fica na ponta)
function on(ps: Pt[], t: number) {
  const i = ps.findIndex(p => p.t >= t);
  if (i <= 0) return i ? ps.at(-1)! : ps[0];
  const a = ps[i - 1], b = ps[i], k = (t - a.t) / Math.max(1, b.t - a.t);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

function drawChart() {
  const box = $("bchart"), f = metric, W = box.clientWidth;
  if (!W || !f) { anim?.stop(); shown = null; return; } // separador escondido: ao abrir, desenha-se de novo
  const pts = series(f), was = shown?.who === who && shown.f === f ? shown : null;
  if (was && $<HTMLDialogElement>("bdlg").open) return;
  const w = Math.max(260, W - 2), h = 210, sig = [who, f, w, isH(f) ? perH : perB, ...pts.map(b => `${b.date}=${b.v}=${b.move}=${b.home}`)].join("|");
  box.querySelector("svg")?.setAttribute("aria-label", `Evolução de ${name(f).toLowerCase()} de ${ctx.names[who]}`);
  if (shown?.sig === sig) return; // nada mudou aqui: não repete a animação nem tira o dedo do gráfico
  const prev = shown, run = anim; run?.stop();
  spots = []; box.classList.remove("probing");
  shown = { who, f, w, sig, pts: [] };
  gaps = f === "sleep" && !monthly(f);
  if (pts.length < 2) { box.innerHTML = `<p class="note pad">${!isH(f) && perB ? `Só há ${pts.length === 1 ? "uma medição" : "medições antigas"} neste período. Escolhe um maior.`.replace("Só há medições antigas neste", "Não há medições neste") : pts.length ? `Com mais ${monthly(f) ? "um mês" : isH(f) ? "um dia" : "uma medição"} aparece aqui o gráfico.` : "Ainda não há dados para esta medida."}</p>`; return; }
  if (isH(f) && (f !== "sleep" || monthly(f))) { drawBars(box, f, pts, w, h); return; }
  const ys = pts.map(b => b.v), mn = Math.min(...ys), mx = Math.max(...ys), span = Math.max(0.5, mx - mn);
  const lo = mn - span * 0.2, hi = mx + span * 0.2, L = 44, R = 16, T = 30, B = 28;
  const t0 = +new Date(pts[0].date), t1 = +new Date(pts.at(-1)!.date);
  const X = (b: { date: string }) => L + ((+new Date(b.date) - t0) / Math.max(1, t1 - t0)) * (w - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  spots = pts.map(b => ({ x: X(b), y: Y(b.v), v: fmtM(f, b.v), d: fmtDay(b.date, { day: "numeric", month: "long", year: "numeric" }) })); rest = name(f);
  const ps: Pt[] = shown.pts = pts.map((b, i) => ({ t: +new Date(b.date), x: spots[i].x, y: spots[i].y }));
  const last = pts.at(-1)!, lx = ps.at(-1)!.x, ly = ps.at(-1)!.y;
  const grid = [mx, mn].map(v => `<line x1="${L}" x2="${w - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text class="yv" x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${esc(numM(f, v))}</text>`).join("");
  box.innerHTML = `<div class="chd"><span class="lbl cht">${esc(rest)}</span><span class="lbl">${pts.length} ${isH(f) ? "dias" : "medições"}</span></div>` +
    `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução de ${esc(name(f).toLowerCase())} de ${esc(ctx.names[who])}">${grid}` +
    `<path class="gh" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" opacity="0"/>` +
    `<path class="gp" d="${ps.map((p, i) => i && hole(ps[i - 1], p) ? line([{ x: ps[i - 1].x, y: ps[i - 1].y }, { x: p.x, y: p.y }]) : "").join("")}"/>` +
    `<path class="ln" d="${line(ps)}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
    ps.slice(0, -1).map((p, i) => `<circle class="pt${pts[i].home ? " home" : ""}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="currentColor" stroke="none"/>`).join("") +
    `<circle class="wv" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6" fill="none" stroke="currentColor" opacity="0"/>` +
    `<circle class="pen${isH(f) || last.home ? "" : " away"}" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6" fill="var(--card)" stroke="currentColor" stroke-width="3"/>` +
    `<text x="${Math.min(lx, w - R).toFixed(1)}" y="${(pts.at(-2)!.v > last.v ? ly + 22 : ly - 14).toFixed(1)}" text-anchor="end" class="lv">${esc(fmtM(f, last.v))}</text>` +
    `<text x="${L}" y="${h - 6}">${esc(short(pts[0].date))}</text><text x="${w - R}" y="${h - 6}" text-anchor="end">${esc(short(last.date))}</text><g class="cur"><line y1="${T}" y2="${h - B}"/><circle r="6"/></g></svg>` +
    (gaps && ps.some((p, i) => hole(ps[i - 1], p)) ? `<div class="cleg">Tracejado: noites sem dados</div>` : !isH(f) && pts.some(b => b.home) ? `<div class="cleg">Ponto cheio: na consulta. Vazio: em casa.</div>` : "");

  if (calm.matches || document.hidden) return;
  const from = prev && prev.w === w && prev.who === who && prev.pts.length > 1 ? prev.pts : null;
  if (prev && prev.w !== w && prev.who === who && prev.f === f && run?.mode !== "trace") return; // só mudou a largura (rodar o telemóvel)
  if (run?.mode === "trace" && was) trace(ps, null, run.t0, false); // chegaram dados a meio: continua onde ia
  else if (was && from) morph(ps, from);
  else trace(ps, run ? null : from, 0, prev?.who === who);
}

// Passos e calorias são totais de um dia: barras, com a média a tracejado. 6 meses e 1 ano: uma barra por mês.
function drawBars(box: HTMLElement, f: Daily, pts: Point[], w: number, h: number) {
  const L = 44, R = 12, T = 30, B = 28, H = h - T - B, mon = monthly(f), t = today();
  const slot = (d: string) => mon ? +d.slice(0, 4) * 12 + +d.slice(5, 7) : Math.round(+new Date(d) / 864e5);
  const s0 = slot(pts[0].date), n = Math.max(mon ? 6 : 7, slot(pts.at(-1)!.date) - s0 + 1), sw = (w - L - R) / n, bw = Math.min(34, sw * .68);
  const split = f === "kcal" && pts.every(p => p.move !== undefined);
  // o repouso é enorme e quase igual todos os dias: encolhe para um terço da altura, senão não se via o resto
  const goal = f === "water" ? pts.at(-1)!.goal! : 0, met = (p: Point) => !!p.goal && p.v >= p.goal;
  const mx = Math.max(goal, ...pts.map(p => p.v)), rest0 = split ? Math.max(...pts.map(p => p.v - p.move!)) : 0, mv = split ? Math.max(1, ...pts.map(p => p.move!)) : 0;
  const RY = split ? H * .34 : 0, y0 = h - B, hR = (p: Point) => (p.v - p.move!) / rest0 * RY, hM = (p: Point) => split ? p.move! / mv * (H - RY) : p.v / mx * H;
  const done = pts.filter(p => mon || p.date !== t || f === "sleep"), base = done.length ? done : pts, avg = base.reduce((s, p) => s + p.v, 0) / base.length;
  const X = (p: Point) => L + (slot(p.date) - s0 + .5) * sw;
  spots = pts.map(p => ({ x: X(p), y: y0 - hM(p) - (split ? hR(p) : 0), v: fmtM(f, p.v) + (split ? `, ${p.move!.toLocaleString("pt-PT")} a mexer` : ""), d: fmtDay(p.date, mon ? { month: "long", year: "numeric" } : { day: "numeric", month: "long" }) }));
  rest = name(f);
  const rect = (c: string, x: number, y: number, hh: number) => `<rect class="${c}" x="${(x - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, hh).toFixed(1)}" rx="${Math.min(3, bw / 3).toFixed(1)}"/>`;
  const bars = pts.map((p, i) => `<g class="bg" style="animation-delay:${i * 12}ms">` + (split ? rect("bar2", X(p), y0 - hR(p), hR(p)) + rect("barm", X(p), y0 - hR(p) - hM(p), hM(p)) : rect(`bar1${(goal ? met(p) : i === pts.length - 1) ? " now" : ""}`, X(p), y0 - hM(p), hM(p))) + `</g>`).join("");
  const ya = y0 - (goal || avg) / mx * H, lab = (p: Point) => mon ? fmtDay(p.date, { month: "short" }).replace(".", "") : short(p.date);
  box.innerHTML = `<div class="chd"><span class="lbl cht">${esc(rest)}</span><span class="lbl">média ${esc(fmtM(f, Math.round(avg)))}</span></div>` +
    `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name(f))} de ${esc(ctx.names[who])}, média ${esc(fmtM(f, Math.round(avg)))}">` +
    (split ? "" : `<line x1="${L}" x2="${w - R}" y1="${T}" y2="${T}" class="gl"/><text x="${L - 6}" y="${T + 4}" text-anchor="end">${esc(numM(f, mx))}</text>`) + bars +
    (split ? "" : `<line class="av" x1="${L}" x2="${w - R}" y1="${ya.toFixed(1)}" y2="${ya.toFixed(1)}"/>`) +
    (mon ? pts.map(p => `<text x="${X(p).toFixed(1)}" y="${h - 8}" text-anchor="middle">${esc(lab(p))}</text>`).join("") : `<text x="${L}" y="${h - 8}">${esc(lab(pts[0]))}</text><text x="${(X(pts.at(-1)!) + bw / 2).toFixed(1)}" y="${h - 8}" text-anchor="end">${esc(lab(pts.at(-1)!))}</text>`) +
    `<g class="cur"><line y1="${T}" y2="${y0}"/><circle r="5"/></g></svg>` + (split ? `<div class="cleg"><span><i></i>A mexer</span><span><i class="r"></i>Repouso, encurtado para caber</span></div>` : goal ? `<div class="cleg">Barra forte: meta cumprida, ${mon ? "em média" : `${pts.filter(met).length} de ${pts.length} dias`}</div>` : "");
}

// Partes do gráfico que as animações mexem. land(k): a última bola abre, sai uma onda e o valor aparece.
function parts() {
  const svg = $("bchart").querySelector("svg")!, q = <T extends Element = SVGElement>(s: string) => svg.querySelector<T & SVGElement>(s)!;
  const set = (e: Element, o: Record<string, number | string>) => { for (const k in o) e.setAttribute(k, typeof o[k] === "number" ? (o[k] as number).toFixed(2) : o[k] as string); };
  const ln = q(".ln"), gh = q(".gh"), tip = q(".pen"), wv = q(".wv"), lv = q(".lv"), dots = [...svg.querySelectorAll(".pt")], yv = [...svg.querySelectorAll(".yv")];
  const land = (ms: number) => {
    set(tip, { r: 3 + 3 * (ms < 0 ? 0 : back(ms / 260)), "stroke-width": 3 });
    const o = (ms - 60) / 420;
    set(wv, { r: 6 + 11 * out3(o), opacity: o <= 0 || o >= 1 ? 0 : .45 * (1 - o), "stroke-width": 2 });
    set(lv, { opacity: clamp((ms + 40) / 180), transform: `translate(0 ${(7 * (1 - back((ms + 40) / 280))).toFixed(2)})` });
  };
  return { svg, set, ln, gh, tip, wv, lv, dots, yv, land };
}

// Corre frame(ms) até total, depois da abertura da app. Ao abrir o separador ou trocar de pessoa (now = false) espera também que o gráfico esteja à vista.
function play(mode: "trace" | "morph", total: number, t0: number, now: boolean, frame: (ms: number) => void) {
  const svg = $("bchart").querySelector("svg")!;
  let raf = 0, seen = now;
  const io = new IntersectionObserver(l => { seen ||= l.at(-1)!.intersectionRatio >= .45; }, { threshold: .45, rootMargin: "0px 0px -70px" });
  const me = { mode, t0, stop() { cancelAnimationFrame(raf); io.disconnect(); if (anim === me) anim = null; }, end() { frame(total); me.stop(); } };
  const tick = (ts: number) => {
    if (!me.t0 && seen && !document.getElementById("splash")) me.t0 = ts;
    const ms = me.t0 ? ts - me.t0 : 0;
    if (ms >= total) { me.end(); return; }
    frame(ms); raf = requestAnimationFrame(tick);
  };
  io.observe(svg); anim = me; frame(t0 ? performance.now() - t0 : 0); raf = requestAnimationFrame(tick);
}

// A linha traça-se da esquerda para a direita com a bola na ponta; cada ponto salta quando ela lá chega.
// ghost = a linha da medida anterior, que fica esbatida e toma a forma da nova enquanto o traço a cobre.
function trace(ps: Pt[], ghost: Pt[] | null, t0: number, now: boolean) {
  const { set, ln, gh, tip, dots, yv, land } = parts(), WAIT = ghost ? 40 : 110, DRAW = 640;
  const len = [0]; for (let i = 1; i < ps.length; i++) len.push(len[i - 1] + Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y));
  const all = len.at(-1)!, hit = new Array<number>(ps.length).fill(-1);
  for (let ms = 0, i = 0; ms <= DRAW && i < ps.length; ms += 4) while (i < ps.length && inOut(ms / DRAW) * all >= len[i] - .01) hit[i++] = ms;
  // as duas linhas dobram nos mesmos sítios, para uma se transformar na outra
  const at = (l: Pt[], x: number) => { const i = Math.max(1, l.findIndex(p => p.x >= x - .01)), a = l[i - 1], b = l[i]; return a.y + (b.y - a.y) * clamp((x - a.x) / Math.max(.01, b.x - a.x)); };
  const xs = ghost ? [...ps, ...ghost].map(p => p.x).sort((a, b) => a - b).map(x => ({ x, a: at(ghost, x), b: at(ps, x) })) : [];
  play("trace", WAIT + DRAW + 420, t0, now, t => {
    const ms = t - WAIT, d = inOut(ms / DRAW) * all, i = Math.max(1, len.findIndex(l => l >= d - .01)), k = (d - len[i - 1]) / Math.max(.01, len[i] - len[i - 1]);
    const done = ms >= DRAW, tp: Pt = done ? ps.at(-1)! : { t: ps[i].t, x: ps[i - 1].x + (ps[i].x - ps[i - 1].x) * k, y: ps[i - 1].y + (ps[i].y - ps[i - 1].y) * k };
    set(ln, { d: line(done ? ps : [...ps.slice(0, i), tp]), opacity: ms > 0 ? 1 : 0 });
    set(tip, { cx: tp.x, cy: tp.y, opacity: clamp(ms / 80 + .01) });
    dots.forEach((c, j) => set(c, { r: ms < hit[j] ? 0 : 3 * back((ms - hit[j]) / 260) }));
    yv.forEach(e => set(e, { opacity: clamp(t / 220) }));
    if (ghost) { const m = inOut(ms / 380); set(gh, { d: line(xs.map(p => ({ x: p.x, y: p.a + (p.b - p.a) * m }))), opacity: .2 * (1 - clamp((ms - 380) / 300)) }); }
    land(ms - DRAW + 60);
  });
}

// Mesma medida, medições diferentes: a linha antiga encolhe ou ajeita-se e só o troço novo é que se desenha.
function morph(ps: Pt[], old: Pt[]) {
  const { set, ln, tip, dots, yv, land } = parts(), end = old.at(-1)!.t, grew = ps.at(-1)!.t > end;
  const ts = [...new Set([...old, ...ps].map(p => p.t))].sort((a, b) => a - b), had = new Set(old.map(p => p.t));
  const M = 380, G0 = 260, G = 420, land0 = grew ? G0 + G - 60 : M;
  play("morph", land0 + 480, 0, true, ms => {
    const m = inOut(ms / M), g = inOut((ms - G0) / G);
    const pos = (t: number) => { const a = on(old, t), b = on(ps, Math.min(t, end)), x = a.x + (b.x - a.x) * m, y = a.y + (b.y - a.y) * m; if (t <= end) return { t, x, y }; const c = on(ps, t); return { t, x: x + (c.x - x) * g, y: y + (c.y - y) * g }; };
    set(ln, { d: line(ts.map(pos)) });
    dots.forEach((c, i) => { const p = pos(ps[i].t); set(c, { cx: p.x, cy: p.y, r: had.has(ps[i].t) ? 3 : 3 * back((ms - M) / 260) }); });
    const p = pos(ps.at(-1)!.t); set(tip, { cx: p.x, cy: p.y });
    yv.forEach(e => set(e, { opacity: clamp(ms / 220) }));
    land(ms - land0);
  });
}
