// Noites: a que horas cada um se deitou e acordou, e as fases de uma noite. Vive por baixo do gráfico do sono, no Perfil.
import type { Person } from "./store";
import { $, addDays, ctx, esc, fmtDay, order, other, pad, parse, today } from "./util";
import { asleep, hhmm, nightOf, PHASES, type Night } from "./health";
import "./css/watch.css";

let both = false, end = "", sel = "", who: Person = "a", sig = "";
const rel = (t: number, day: string) => (t - +parse(day)) / 3600_000; // horas desde a meia-noite desse dia: -1 = 23:00 da véspera
const clock = (t: number) => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const hour = (h: number) => { const m = ((Math.round(h * 60) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); };
const week = () => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

export function initSleep() {
  $("bsleep").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return;
    if (b.dataset.d) sel = b.dataset.d;
    else if (b.dataset.v) both = b.dataset.v === "2";
    else { end = addDays(end, Number(b.dataset.w) * 7); if (end > today()) end = today(); sel = ""; }
    drawSleep(who);
  });
}

// Uma noite: uma faixa por fase, da hora de adormecer à de acordar.
function phases(n: Night) {
  const len = n.b - n.a, pc = (v: number) => (v / len * 100).toFixed(2) + "%", sum = [0, 0, 0, 0];
  for (const [a, b, k] of n.segs) sum[k] += (b - a) / 60_000;
  return `<div class="hyp" role="img" aria-label="${PHASES.map((l, k) => `${l} ${hhmm(sum[k])}`).join(", ")}">${PHASES.map((l, k) => `<span class="hl">${l}</span><span class="ht">${n.segs.filter(s => s[2] === k).map(([a, b]) => `<i class="p${k}" style="left:${pc(a - n.a)};width:${pc(b - a)}"></i>`).join("")}</span>`).join("")}` +
    `<span></span><span class="hx2"><span>${clock(n.a)}</span><span>${clock(n.b)}</span></span></div>` +
    `<div class="hsum">${[3, 2, 1, 0].map(k => `<span><small>${PHASES[k]}</small><b>${hhmm(sum[k])}</b></span>`).join("")}</div>`;
}

export function drawSleep(p: Person) {
  const box = $("bsleep");
  if (p !== who) { sel = ""; end = ""; }
  who = p;
  if (!end) end = today();
  const ps = both ? order() : [who], days = week();
  const has = (d: string) => ps.some(x => nightOf(x, d));
  if (!sel || !days.includes(sel)) sel = [...days].reverse().find(has) ?? "";
  const ns = days.flatMap(d => ps.map(x => ({ d, x, n: nightOf(x, d) }))).filter((o): o is { d: string; x: Person; n: Night } => !!o.n);
  const older = Array.from({ length: 30 }, (_, i) => addDays(days[0], -1 - i)).some(has);
  let lo = Math.min(...ns.map(o => rel(o.n.a, o.d))), hi = Math.max(...ns.map(o => rel(o.n.b, o.d)));
  if (!ns.length) { lo = -1; hi = 9; }
  lo = Math.floor(lo - .3); hi = Math.ceil(hi + .3);
  const y = (h: number) => ((h - lo) / (hi - lo) * 100).toFixed(2) + "%";
  const marks: number[] = []; for (let h = lo; h <= hi; h++) if ((h + 24) % 3 === 0) marks.push(h);
  const avg = (f: (o: typeof ns[number]) => number) => ns.reduce((s, o) => s + f(o), 0) / ns.length;
  const one = nightOf(who, sel);
  const title = (d: string) => fmtDay(d, { weekday: "long", day: "numeric", month: "long" });
  const row = (x: Person, n?: Night) => `<div class="nr"><b data-p="${x}">${esc(ctx.names[x])}</b><span>${n ? `${clock(n.a)} às ${clock(n.b)}` : "sem dados"}</span><b>${n ? hhmm(asleep(n)) : ""}</b></div>`;
  const html = `<div class="nhead"><button class="icon" type="button" data-w="-1" aria-label="Semana anterior" ${older ? "" : "disabled"}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>` +
    `<b>${end === today() ? "Últimas 7 noites" : `${fmtDay(days[0], { day: "numeric", month: "short" })} a ${fmtDay(end, { day: "numeric", month: "short" })}`.replace(/\./g, "")}</b>` +
    `<button class="icon" type="button" data-w="1" aria-label="Semana seguinte" ${end < today() ? "" : "disabled"}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>` +
    `<div class="seg"><button type="button" data-v="1" aria-pressed="${!both}">${esc(ctx.names[who])}</button><button type="button" data-v="2" aria-pressed="${both}">Os dois</button></div>` +
    `<div class="nights"><div class="ngrid" aria-hidden="true">${marks.map(h => `<span style="top:${y(h)}">${(h + 24) % 24}h</span>`).join("")}</div>` +
    days.map(d => `<button type="button" class="nc" data-d="${d}" aria-pressed="${d === sel}" ${has(d) ? "" : "disabled"} aria-label="${esc(title(d))}"><span class="nt">${ps.map(x => { const n = nightOf(x, d); return `<i data-p="${x}" class="${both && x !== ps[0] ? "o2" : ""}" ${n ? `style="top:${y(rel(n.a, d))};height:${((n.b - n.a) / 3600_000 / (hi - lo) * 100).toFixed(2)}%"` : "hidden"}></i>`; }).join("")}</span><small>${fmtDay(d, { weekday: "short" }).slice(0, 3)}</small></button>`).join("") + `</div>` +
    (both ? `<div class="nleg">${ps.map((x, i) => `<span><i data-p="${x}" class="${i ? "o2" : ""}"></i>${esc(ctx.names[x])}</span>`).join("")}</div>`
      : ns.length ? `<div class="nr"><span>Em média</span><b>${hour(avg(o => rel(o.n.a, o.d)))} às ${hour(avg(o => rel(o.n.b, o.d)))}</b></div>` : "") +
    (!ns.length ? `<p class="note pad">Sem noites registadas nestes dias.</p>` : `<h4>Noite até ${esc(title(sel))}</h4>` +
      (both ? row(ps[0], nightOf(ps[0], sel)) + row(other(ps[0]), nightOf(other(ps[0]), sel)) : one ? row(who, one) + phases(one) : ""));
  if (html === sig) return;
  box.innerHTML = sig = html;
}
