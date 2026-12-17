// Separador Peso: peso e cintura, um gráfico por pessoa e a lista de registos.
import type { Body, Person } from "./store";
import { $, P, ctx, esc, fmtDay, onCtx, today } from "./util";

let list: Body[] = [];
export const bodyList = () => list;

export function initBody() {
  $<HTMLInputElement>("bdate").value = today();
  $("bform").innerHTML = P.map(p =>
    `<fieldset class="bp"><legend id="bl-${p}"></legend>` +
    `<label>Peso (kg)<input id="bk-${p}" inputmode="decimal" autocomplete="off" placeholder="Ex.: 72,5"></label>` +
    `<label>Cintura (cm)<input id="bw-${p}" inputmode="decimal" autocomplete="off" placeholder="Ex.: 80"></label></fieldset>`).join("");
  $("bsave").addEventListener("click", save);
  $("blist").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (!b) return;
    if (b.classList.contains("warn")) ctx.store.delBody(b.dataset.d!, b.dataset.p as Person).catch(console.error);
    else { b.classList.add("warn"); b.textContent = "Apagar?"; setTimeout(() => { b.classList.remove("warn"); b.textContent = "×"; }, 3000); }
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
    const kg = n($<HTMLInputElement>(`bk-${p}`).value), waist = n($<HTMLInputElement>(`bw-${p}`).value);
    if (kg === undefined && waist === undefined) continue;
    if ((kg !== undefined && (kg < 20 || kg > 400)) || (waist !== undefined && (waist < 30 || waist > 300))) { $("bmsg").textContent = "Confirma os números: peso em kg, cintura em cm."; return; }
    const prev = list.find(b => b.date === date && b.p === p); // juntar ao que já havia nesse dia
    jobs.push(ctx.store.putBody({ date, p, kg: kg ?? prev?.kg, waist: waist ?? prev?.waist, at: Date.now() }));
  }
  if (!jobs.length) { $("bmsg").textContent = "Escreve pelo menos um valor."; return; }
  try {
    await Promise.all(jobs);
    for (const p of P) { $<HTMLInputElement>(`bk-${p}`).value = ""; $<HTMLInputElement>(`bw-${p}`).value = ""; }
    $("bmsg").textContent = "Guardado.";
  } catch (e) { console.error(e); $("bmsg").textContent = "Não foi possível guardar."; }
  setTimeout(() => ($("bmsg").textContent = ""), 2500);
}

const kgf = (v: number) => v.toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function draw() {
  for (const p of P) $(`bl-${p}`).textContent = ctx.names[p];
  const box = $("bcharts"), w = Math.max(240, box.clientWidth / (box.clientWidth > 640 ? 2 : 1) - 8);
  box.innerHTML = P.map(p => {
    const pts = list.filter(b => b.p === p && b.kg !== undefined);
    const last = pts.at(-1), first = pts[0];
    const head = `<div class="tile"><span class="big">${last ? kgf(last.kg!) + " kg" : "—"}</span><span class="lbl">${esc(ctx.names[p])}</span>` +
      `<span class="sub">${last && first && last !== first ? `${Math.abs(last.kg! - first.kg!) < 0.05 ? "igual" : `${last.kg! - first.kg! > 0 ? "+" : "−"}${kgf(Math.abs(last.kg! - first.kg!))} kg`} desde ${fmtDay(first.date, { day: "numeric", month: "short" })}` : pts.length ? "primeiro registo" : "ainda sem registos"}</span></div>`;
    if (pts.length < 2) return `<div class="card chart">${head}</div>`;
    const h = 120, padX = 8, ys = pts.map(b => b.kg!), lo = Math.min(...ys) - 0.5, hi = Math.max(...ys) + 0.5;
    const t0 = +new Date(pts[0].date), t1 = +new Date(pts.at(-1)!.date) || t0 + 1;
    const X = (b: Body) => padX + ((+new Date(b.date) - t0) / Math.max(1, t1 - t0)) * (w - padX * 2);
    const Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (h - 16);
    const path = pts.map((b, i) => `${i ? "L" : "M"}${X(b).toFixed(1)} ${Y(b.kg!).toFixed(1)}`).join(" ");
    return `<div class="card chart">${head}<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução do peso de ${esc(ctx.names[p])}">` +
      `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
      pts.map(b => `<circle cx="${X(b).toFixed(1)}" cy="${Y(b.kg!).toFixed(1)}" r="3.5" fill="currentColor"/>`).join("") + `</svg></div>`;
  }).join("");
  const rows = [...list].reverse().slice(0, 30);
  $("blist").innerHTML = rows.length ? rows.map(b =>
    `<li><span class="d">${fmtDay(b.date, { day: "numeric", month: "short", year: "2-digit" })}</span><span class="who">${esc(ctx.names[b.p])}</span>` +
    `<span class="v">${b.kg !== undefined ? kgf(b.kg) + " kg" : ""}${b.kg !== undefined && b.waist !== undefined ? " · " : ""}${b.waist !== undefined ? kgf(b.waist) + " cm" : ""}</span>` +
    `<button class="x" data-d="${esc(b.date)}" data-p="${b.p}" aria-label="Apagar registo">×</button></li>`).join("") : `<li class="empty">Ainda sem registos.</li>`;
}
