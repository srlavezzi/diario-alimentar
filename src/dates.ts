// Datas especiais: no próprio dia, o topo da app muda (nome da data e bandeirinhas nas vossas cores).
import type { Special } from "./store";
import { $, ctx, fmtDay, msg, onCtx, parse, today } from "./util";
import { keepFest, type Fest } from "./special";
import { together } from "./together";
import { setBanner } from "./sky";

type Fixed = "a" | "b" | "n";
const CALM = matchMedia("(prefers-reduced-motion:reduce)").matches;
const FIXED: Fixed[] = ["a", "b", "n"];
let list: Special[] = [], loaded = false;
const leap = (y: number) => new Date(y, 1, 29).getMonth() === 1;
const on = (d: string, y: number) => `${y}-${d === "02-29" && !leap(y) ? "02-28" : d}`; // 29 de fevereiro festeja-se a 28 nos outros anos
const nextOn = (d: string) => { const t = today(), y = +t.slice(0, 4); return on(d, y) >= t ? on(d, y) : on(d, y + 1); };
const left = (d: string) => Math.round((+parse(nextOn(d)) - +parse(today())) / 864e5); // dias que faltam
const when = (d: string) => { const n = left(d); return n === 0 ? "é hoje" : n === 1 ? "é amanhã" : `daqui a ${n} dias`; };
const years = (x: Special, y = +nextOn(x.d).slice(0, 4)) => y - (x.y ?? 0);
const anos = (n: number) => `${n} ${n === 1 ? "ano" : "anos"}`;
const title = (x: Special, y?: number) => (x.k === "n" ? (years(x, y) > 0 ? `${anos(years(x, y))} de namoro` : "Namoro") : x.k ? `Parabéns, ${ctx.names[x.k]}` : x.t);
export const special = () => list.filter(x => left(x.d) === 0).map(x => title(x)).join(" e ");
// dias de festa deste ano e dos dois seguintes, para a abertura (special.ts)
function fest(): Fest {
  const o: Fest = {}, t = today(), y0 = +t.slice(0, 4);
  for (const y of [y0, y0 + 1, y0 + 2]) for (const x of list) {
    const d = on(x.d, y); if (d < t) continue;
    const k = parse(d).toDateString(), v = o[k]; o[k] = { t: (v ? v.t + " e " : "") + title(x, y), ...(v?.n || x.k === "n" ? { n: 1 as const } : {}) };
  }
  return o;
}
export function drawSpecial() {
  const t = special(), h = $("flags"), fly = list.some(x => x.k && left(x.d) === 0) && !CALM; // anos e namoro: o nome vai na faixa do avião
  setBanner(fly ? t : "");
  if (document.body.dataset.view === "dia") $("title").textContent = (!fly && t) || "Diário";
  h.hidden = !t;
  const n = list.find(x => x.k === "n"), j = n?.y ? together(`${n.y}-${n.d}`, today()) : "";
  $("together").hidden = !j; $("together").querySelector("span")!.textContent = j;
  if (t && !h.innerHTML) h.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="background:var(--${["ca", "mut", "cb"][i % 3]});animation-delay:${i * 18}ms"></i>`).join("");
}
function draw() {
  const ul = $("dlist"), rest = list.filter(x => !x.k); drawSpecial(); if (loaded) keepFest(fest());
  for (const k of FIXED) {
    const x = list.find(y => y.k === k), i = $<HTMLInputElement>("df-" + k), n = x ? years(x) : 0;
    $("dn-" + k).textContent = k === "n" ? "Início do namoro" : `Nascimento de ${ctx.names[k]}`;
    if (document.activeElement !== i) i.value = x ? `${x.y}-${x.d}` : "";
    $("dw-" + k).textContent = !x ? "" : (n > 0 ? `Faz ${anos(n)}, ` : "") + when(x.d);
  }
  ul.replaceChildren(...[...rest].sort((a, b) => left(a.d) - left(b.d)).map(x => {
    const li = document.createElement("li"), s = document.createElement("span"), sm = document.createElement("small"), b = document.createElement("button"), w = when(x.d);
    s.className = "t"; s.textContent = x.t; sm.textContent = fmtDay(`2024-${x.d}`, { day: "numeric", month: "long" }) + ", " + w; s.append(sm);
    b.type = "button"; b.className = "x"; b.textContent = "×"; b.setAttribute("aria-label", "Apagar " + x.t); b.addEventListener("click", () => save(list.filter(y => y !== x)));
    li.append(s, b); return li;
  }));
  ul.hidden = !rest.length;
}
function save(l: Special[]) { list = l; draw(); ctx.store.setDates(l).catch(e => { console.error(e); msg("Não foi possível guardar a data."); }); }

export function initDates() {
  const dlg = $<HTMLDialogElement>("ddlg");
  $("dates").addEventListener("click", () => { draw(); dlg.showModal(); });
  for (const k of FIXED) {
    const i = $<HTMLInputElement>("df-" + k); i.max = today();
    i.addEventListener("change", () => {
      const v = i.value; if (v && (v < "1900" || v > today())) return;
      save([...list.filter(x => x.k !== k), ...(v ? [{ k, d: v.slice(5), y: +v.slice(0, 4), t: k === "n" ? "Namoro" : "Anos" }] : [])]);
    });
    i.addEventListener("blur", draw);
  }
  onCtx(draw);
  $("dclose").addEventListener("click", () => dlg.close());
  $("df").addEventListener("submit", e => {
    e.preventDefault();
    const t = $<HTMLInputElement>("dt").value.trim(), d = $<HTMLInputElement>("dd").value;
    if (!t || !d || list.length >= 40) return;
    save([...list, { d: d.slice(5), t }]); $<HTMLFormElement>("df").reset();
  });
}
export const watchDates = () => ctx.store.watchDates(l => { list = l; loaded = true; draw(); document.dispatchEvent(new Event("dates")); });
// para as notificações: os anos levam o nome de quem os faz
export const pushDates = () => loaded ? list.map(x => ({ ...x, t: (x.k === "a" || x.k === "b" ? ctx.names[x.k] : x.t).slice(0, 60) })) : undefined;
