// Separador Perfil: uma pessoa de cada vez, escolhida pela foto. Números grandes que escolhem o gráfico, lista de consultas.
import { BODY_FIELDS, type Body, type BodyField, type Person } from "./store";
import { $, P, avatar, order, changed, ctx, esc, fmtDay, liters, localOk, onCtx, today } from "./util";
import { nextDate } from "./report";
import { editProfile } from "./profile";
import { openGoal } from "./water";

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
const MAIN: BodyField[] = ["kg", "fat", "waist"];
const MORE: BodyField[] = ["muscle", "bmi", "visceral", "chest", "belly", "hip"];

let list: Body[] = [], metric: BodyField = "kg", who: Person = "a", chose = false, openRow = "", moreOpen = false, allRows = false;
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
  
  const inp = (f: BodyField) => `<label>${FIELD[f].l}${unit(f) ? ` (${unit(f)})` : ""}<input id="b-${f}" inputmode="decimal" autocomplete="off" placeholder="Ex.: ${FIELD[f].ph}"></label>`;
  $("bform").innerHTML = `<div class="mgrid">${inp("kg")}${inp("waist")}</div>` +
    `<details class="more" id="bdet"><summary>Mais medidas</summary><div class="mgrid">${["bmi", "fat", "muscle", "visceral", "chest", "belly", "hip"].map(f => inp(f as BodyField)).join("")}</div></details>`;

  $("bwho").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-p]"); if (!b) return;
    const p = b.dataset.p as Person;
    if (p === who) { editProfile(p); return; } // tocar na foto de quem já está escolhido: mudar a foto
    who = p; chose = true; openRow = ""; allRows = false;
    draw();
    const v = $("pbody"); v.classList.remove("swap"); void v.offsetWidth; v.classList.add("swap");
  });
  // os dois botões criam-se uma vez, para o tamanho das fotos mudar com suavidade
  $("bwho").innerHTML = P.map(p => `<button type="button" data-p="${p}"><span class="pfpic"></span><span class="pfn"></span></button>`).join("");
  $("pgoal").addEventListener("click", () => openGoal(who));
  $("ball").addEventListener("click", () => { allRows = !allRows; draw(); });
  // passar o dedo no gráfico mostra o valor e a data de cada medição
  const ch = $("bchart");
  const scrub = (e: PointerEvent) => { if (e.pointerType !== "mouse" || e.type === "pointermove") probe(e.clientX - ch.getBoundingClientRect().left); };
  ch.addEventListener("pointerdown", scrub); ch.addEventListener("pointermove", scrub);
  for (const ev of ["pointerleave", "pointercancel"]) ch.addEventListener(ev, () => probe(null));
  $("bstats").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]"); if (!b) return;
    if (b.dataset.f === "more") { moreOpen = !moreOpen; draw(); return; }
    metric = b.dataset.f as BodyField; if (MAIN.includes(metric)) moreOpen = false; draw();
  });
  $("bmore").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]"); if (!b) return;
    metric = b.dataset.f as BodyField; moreOpen = false; draw();
  });
  $("blist").addEventListener("click", e => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLButtonElement>("button.del");
    if (del) {
      if (del.classList.contains("warn")) { ctx.store.delBody(del.dataset.d!, who).catch(console.error); openRow = ""; }
      else { del.classList.add("warn"); del.textContent = "Tens a certeza? Apagar"; setTimeout(() => { del.classList.remove("warn"); del.textContent = "Apagar esta medição"; }, 3500); }
      return;
    }
    const row = t.closest<HTMLButtonElement>("button.rowbtn");
    if (row) { openRow = openRow === row.dataset.d ? "" : row.dataset.d!; draw(); }
  });

  const dlg = $<HTMLDialogElement>("bdlg");
  $("bnew").addEventListener("click", () => {
    $("btitle").textContent = "Nova medição · " + ctx.names[who];
    $<HTMLInputElement>("bdate").value = today();
    for (const f of BODY_FIELDS) $<HTMLInputElement>(`b-${f}`).value = "";
    $<HTMLDetailsElement>("bdet").open = false; $("bmsg").textContent = "";
    dlg.showModal();
  });
  const place = (home: boolean) => $("bplace").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.h === "1") === home)));
  // no dia da consulta marcada já vem "Na consulta"
  const guess = () => place($<HTMLInputElement>("bdate").value !== nextDate());
  $("bnew").addEventListener("click", guess);
  $("bdate").addEventListener("change", guess);
  $("bplace").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-h]"); if (b) place(b.dataset.h === "1"); });
  $("bcancel").addEventListener("click", () => dlg.close());
  $("bf").addEventListener("submit", e => { e.preventDefault(); save(); });

  const ro = new ResizeObserver(() => drawChart()); ro.observe($("bchart"));
  onCtx(draw);
}

export function watchBodyData() { return ctx.store.watchBody(l => { list = l.sort((x, y) => x.date.localeCompare(y.date)); changed(); }); } // changed() redesenha o Peso e a próxima consulta

const n = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) ? v : undefined; };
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
  const prev = list.find(b => b.date === date && b.p === who); // juntar ao que já havia nesse dia
  const merged: Body = { date, p: who, at: Date.now() };
  for (const f of BODY_FIELDS) merged[f] = vals[f] ?? prev?.[f];
  // uma medição de consulta continua a ser de consulta, mesmo que se junte outra feita em casa
  if ($("bplace").querySelector("[aria-pressed=true]")?.getAttribute("data-h") === "1" && !(prev && !prev.home)) merged.home = true;
  try { await localOk(ctx.store.putBody(merged)); $<HTMLDialogElement>("bdlg").close(); openRow = date; }
  catch (e) { console.error(e); $("bmsg").textContent = "Não foi possível guardar."; }
}

const mine = () => list.filter(b => b.p === who);

function draw() {
  if (!chose) who = ctx.me; // abre sempre em mim; troca só se eu escolher
  $("bwho").querySelectorAll<HTMLButtonElement>("button").forEach(b => {
    const p = b.dataset.p as Person, pic = b.querySelector(".pfpic")!, h = avatar(p), on = p === who;
    b.style.order = String(order().indexOf(p));
    if (pic.getAttribute("data-k") !== h) { pic.innerHTML = h; pic.setAttribute("data-k", h); }
    b.querySelector(".pfn")!.textContent = ctx.names[p];
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? `${ctx.names[p]}. Mudar foto` : `Ver o perfil de ${ctx.names[p]}`);
  });
  $("pgoalv").textContent = liters(ctx.goals[who]);

  const rec = mine();
  const tile = (f: BodyField, extraCls = "") => {
    const ps = rec.filter(b => b[f] !== undefined), last = ps.at(-1), first = ps[0];
    return `<button class="stat${f === metric ? " on" : ""}${extraCls}" data-f="${f}" aria-pressed="${f === metric}">` +
      `<span class="lbl">${FIELD[f].l}</span>` +
      `<span class="big">${last ? num(f, last[f]!) : "—"}<small>${last ? unit(f) : ""}</small></span>` +
      `<span class="sub">${last && first && last !== first ? `${delta(f, first[f]!, last[f]!)} desde ${short(first.date)}` : last ? "uma medição" : "sem dados"}</span></button>`;
  };
  const extra = MORE.includes(metric) ? tile(metric, " pick") : `<button class="stat more${moreOpen ? " open" : ""}" data-f="more" aria-expanded="${moreOpen}"><span class="lbl">Mais</span><span class="big">+</span><span class="sub">outras medidas</span></button>`;
  $("bstats").innerHTML = MAIN.map(f => tile(f)).join("") + extra;
  const mb = $("bmore");
  mb.hidden = !moreOpen && !MORE.includes(metric);
  mb.innerHTML = MORE.map(f => `<button class="chip${f === metric ? " on" : ""}" data-f="${f}" ${rec.some(b => b[f] !== undefined) ? "" : "disabled"}>${FIELD[f].l}</button>`).join("");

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
      `<button class="del" data-d="${esc(b.date)}">Apagar esta medição</button>` : "";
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
  const s = spots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  c.querySelector("line")!.setAttribute("x1", String(s.x)); c.querySelector("line")!.setAttribute("x2", String(s.x));
  c.querySelector("circle")!.setAttribute("cx", String(s.x)); c.querySelector("circle")!.setAttribute("cy", String(s.y));
  t.innerHTML = `<b>${esc(s.v)}</b> ${esc(s.d)}`;
}

function drawChart() {
  const box = $("bchart"), f = metric, pts = mine().filter(b => b[f] !== undefined);
  const w = Math.max(260, box.clientWidth - 2), h = 210;
  spots = []; box.classList.remove("probing");
  if (pts.length < 2) { box.innerHTML = `<p class="note pad">${pts.length ? "Com mais uma medição aparece aqui o gráfico." : "Ainda não há dados para esta medida."}</p>`; return; }
  const ys = pts.map(b => b[f]!), mn = Math.min(...ys), mx = Math.max(...ys), span = Math.max(0.5, mx - mn);
  const lo = mn - span * 0.2, hi = mx + span * 0.2, L = 44, R = 16, T = 30, B = 28;
  const t0 = +new Date(pts[0].date), t1 = +new Date(pts.at(-1)!.date);
  const X = (b: Body) => L + ((+new Date(b.date) - t0) / Math.max(1, t1 - t0)) * (w - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  spots = pts.map(b => ({ x: X(b), y: Y(b[f]!), v: fmt(f, b[f]!), d: fmtDay(b.date, { day: "numeric", month: "long", year: "numeric" }) })); rest = FIELD[f].l;
  const path = pts.map((b, i) => `${i ? "L" : "M"}${X(b).toFixed(1)} ${Y(b[f]!).toFixed(1)}`).join(" ");
  const last = pts.at(-1)!, lx = X(last), ly = Y(last[f]!);
  const grid = [mx, mn].map(v => `<line x1="${L}" x2="${w - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${esc(num(f, v))}</text>`).join("");
  box.innerHTML = `<div class="chd"><span class="lbl cht">${esc(rest)}</span><span class="lbl">${pts.length} medições</span></div>` +
    `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução de ${esc(FIELD[f].l.toLowerCase())} de ${esc(ctx.names[who])}">${grid}` +
    `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
    pts.slice(0, -1).map(b => `<circle cx="${X(b).toFixed(1)}" cy="${Y(b[f]!).toFixed(1)}" r="3" fill="currentColor" stroke="none"/>`).join("") +
    `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6" fill="var(--card)" stroke="currentColor" stroke-width="3"/>` +
    `<text x="${Math.min(lx, w - R).toFixed(1)}" y="${(pts.at(-2)![f]! > last[f]! ? ly + 22 : ly - 14).toFixed(1)}" text-anchor="end" class="lv">${esc(fmt(f, last[f]!))}</text>` +
    `<text x="${L}" y="${h - 6}">${esc(short(pts[0].date))}</text><text x="${w - R}" y="${h - 6}" text-anchor="end">${esc(short(last.date))}</text><g class="cur"><line y1="${T}" y2="${h - B}"/><circle r="6"/></g></svg>`;
}
