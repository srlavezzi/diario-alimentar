// Separador Peso: peso e medidas de cada um, gráfico com seletor e lista de registos.
import { BODY_FIELDS, type Body, type BodyField, type Person } from "./store";
import { $, P, ctx, esc, fmtDay, onCtx, today } from "./util";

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
const MORE: BodyField[] = ["bmi", "fat", "muscle", "visceral", "chest", "belly", "hip"];
const CHART: BodyField[] = ["kg", "waist", "fat", "muscle"];

let list: Body[] = [], metric: BodyField = "kg", openRow = "";
export const bodyList = () => list;

export const fmt = (f: BodyField, v: number) =>
  v.toLocaleString("pt-PT", { minimumFractionDigits: f === "visceral" ? 0 : 1, maximumFractionDigits: 1 }) + (FIELD[f].u ? (FIELD[f].u === "%" ? "%" : " " + FIELD[f].u) : "");

export function initBody() {
  $<HTMLInputElement>("bdate").value = today();
  const inp = (p: Person, f: BodyField) => `<label>${FIELD[f].l}${FIELD[f].u ? ` (${FIELD[f].u})` : ""}<input id="b-${f}-${p}" inputmode="decimal" autocomplete="off" placeholder="Ex.: ${FIELD[f].ph}"></label>`;
  $("bform").innerHTML = P.map(p =>
    `<fieldset class="bp"><legend id="bl-${p}"></legend>${inp(p, "kg")}${inp(p, "waist")}` +
    `<details class="more"><summary>Mais medidas</summary><div class="mgrid">${MORE.map(f => inp(p, f)).join("")}</div></details></fieldset>`).join("");
  $("bmetric").innerHTML = CHART.map(f => `<button data-f="${f}" aria-pressed="${f === metric}">${FIELD[f].s}</button>`).join("");
  $("bmetric").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]"); if (!b) return;
    metric = b.dataset.f as BodyField;
    $("bmetric").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    draw();
  });
  $("bsave").addEventListener("click", save);
  $("blist").addEventListener("click", e => {
    const t = e.target as HTMLElement;
    const x = t.closest<HTMLButtonElement>("button.x");
    if (x) {
      if (x.classList.contains("warn")) ctx.store.delBody(x.dataset.d!, x.dataset.p as Person).catch(console.error);
      else { x.classList.add("warn"); x.textContent = "Apagar?"; setTimeout(() => { x.classList.remove("warn"); x.textContent = "×"; }, 3000); }
      return;
    }
    const row = t.closest<HTMLButtonElement>("button.rowbtn");
    if (row) { openRow = openRow === row.dataset.k ? "" : row.dataset.k!; draw(); }
  });
  const ro = new ResizeObserver(draw); ro.observe($("bcharts"));
  onCtx(draw);
}

export function watchBodyData() { return ctx.store.watchBody(l => { list = l.sort((x, y) => x.date.localeCompare(y.date)); draw(); }); }

const n = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) ? v : undefined; };
async function save() {
  const date = $<HTMLInputElement>("bdate").value || today();
  const jobs: Promise<void>[] = [];
  for (const p of P) {
    const vals: Partial<Record<BodyField, number>> = {};
    for (const f of BODY_FIELDS) {
      const v = n($<HTMLInputElement>(`b-${f}-${p}`).value);
      if (v === undefined) continue;
      if (v < FIELD[f].lo || v > FIELD[f].hi) { $("bmsg").textContent = `Confirma ${FIELD[f].l.toLowerCase()} de ${ctx.names[p]}.`; return; }
      vals[f] = v;
    }
    if (!Object.keys(vals).length) continue;
    const prev = list.find(b => b.date === date && b.p === p); // juntar ao que já havia nesse dia
    const merged: Body = { date, p, at: Date.now() };
    for (const f of BODY_FIELDS) merged[f] = vals[f] ?? prev?.[f];
    jobs.push(ctx.store.putBody(merged));
  }
  if (!jobs.length) { $("bmsg").textContent = "Escreve pelo menos um valor."; return; }
  try {
    await Promise.all(jobs);
    for (const p of P) for (const f of BODY_FIELDS) $<HTMLInputElement>(`b-${f}-${p}`).value = "";
    $("bmsg").textContent = "Guardado.";
  } catch (e) { console.error(e); $("bmsg").textContent = "Não foi possível guardar."; }
  setTimeout(() => ($("bmsg").textContent = ""), 2500);
}

function delta(f: BodyField, a: number, b: number) {
  const d = b - a;
  if (Math.abs(d) < 0.05) return "igual";
  return (d > 0 ? "+" : "−") + fmt(f, Math.abs(d));
}

function draw() {
  for (const p of P) $(`bl-${p}`).textContent = ctx.names[p];
  const box = $("bcharts"), w = Math.max(240, box.clientWidth / (box.clientWidth > 640 ? 2 : 1) - 2);
  box.innerHTML = P.map(p => {
    const mine = list.filter(b => b.p === p);
    const pts = mine.filter(b => b[metric] !== undefined);
    const last = pts.at(-1), first = pts[0];
    const minis = (["fat", "muscle", "waist"] as BodyField[]).filter(f => f !== metric).map(f => {
      const ps = mine.filter(b => b[f] !== undefined); const l = ps.at(-1);
      return l ? `<span><b>${fmt(f, l[f]!)}</b> ${FIELD[f].s.toLowerCase()}${ps.length > 1 ? ` (${delta(f, ps[0][f]!, l[f]!)})` : ""}</span>` : "";
    }).join("");
    const head = `<div class="tile"><span class="lbl">${esc(ctx.names[p])} · ${FIELD[metric].l.toLowerCase()}</span><span class="big">${last ? fmt(metric, last[metric]!) : "—"}</span>` +
      `<span class="sub">${last && first && last !== first ? `${delta(metric, first[metric]!, last[metric]!)} desde ${fmtDay(first.date, { day: "numeric", month: "short" })}` : pts.length ? "primeiro registo" : "ainda sem registos"}</span>` +
      (minis ? `<div class="minis">${minis}</div>` : "") + `</div>`;
    if (pts.length < 2) return `<div class="card chart">${head}</div>`;
    const h = 130, px = 12, ys = pts.map(b => b[metric]!), span = Math.max(1, Math.max(...ys) - Math.min(...ys));
    const lo = Math.min(...ys) - span * 0.15, hi = Math.max(...ys) + span * 0.15;
    const t0 = +new Date(pts[0].date), t1 = +new Date(pts.at(-1)!.date);
    const X = (b: Body) => px + ((+new Date(b.date) - t0) / Math.max(1, t1 - t0)) * (w - px * 2);
    const Y = (v: number) => 10 + (1 - (v - lo) / (hi - lo)) * (h - 30);
    const path = pts.map((b, i) => `${i ? "L" : "M"}${X(b).toFixed(1)} ${Y(b[metric]!).toFixed(1)}`).join(" ");
    const axis = `<text x="${px}" y="${h - 4}">${esc(fmtDay(pts[0].date, { day: "numeric", month: "short" }))}</text><text x="${w - px}" y="${h - 4}" text-anchor="end">${esc(fmtDay(pts.at(-1)!.date, { day: "numeric", month: "short" }))}</text>`;
    return `<div class="card chart">${head}<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução de ${FIELD[metric].l.toLowerCase()} de ${esc(ctx.names[p])}">` +
      `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
      pts.map(b => `<circle cx="${X(b).toFixed(1)}" cy="${Y(b[metric]!).toFixed(1)}" r="3.5" fill="currentColor" stroke="none"/>`).join("") + axis + `</svg></div>`;
  }).join("");

  const rows = [...list].reverse();
  $("blist").innerHTML = rows.length ? rows.map(b => {
    const k = b.date + b.p, open = k === openRow;
    const det = open ? `<div class="det">${BODY_FIELDS.filter(f => b[f] !== undefined).map(f => `<span><small>${FIELD[f].l}</small><b>${fmt(f, b[f]!)}</b></span>`).join("")}</div>` : "";
    return `<li class="${open ? "open" : ""}"><div class="rowline"><button class="rowbtn" data-k="${esc(k)}" aria-expanded="${open}">` +
      `<span class="d">${fmtDay(b.date, { day: "numeric", month: "short", year: "2-digit" })}</span><span class="who">${esc(ctx.names[b.p])}</span>` +
      `<span class="v">${[b.kg !== undefined ? fmt("kg", b.kg) : "", b.waist !== undefined ? fmt("waist", b.waist) : ""].filter(Boolean).join(" · ")}</span></button>` +
      `<button class="x" data-d="${esc(b.date)}" data-p="${b.p}" aria-label="Apagar registo">×</button></div>${det}</li>`;
  }).join("") : `<li class="empty">Ainda sem registos.</li>`;
}
