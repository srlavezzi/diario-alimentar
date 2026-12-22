// Datas especiais: no próprio dia, o topo da app muda (nome da data e bandeirinhas nas vossas cores).
import type { Special } from "./store";
import { $, ctx, fmtDay, msg, onCtx, parse, today } from "./util";

type Fixed = "a" | "b" | "n";
const FIXED: Fixed[] = ["a", "b", "n"];
let list: Special[] = [];
const leap = (y: number) => new Date(y, 1, 29).getMonth() === 1;
const on = (d: string, y: number) => `${y}-${d === "02-29" && !leap(y) ? "02-28" : d}`; // 29 de fevereiro festeja-se a 28 nos outros anos
const nextOn = (d: string) => { const t = today(), y = +t.slice(0, 4); return on(d, y) >= t ? on(d, y) : on(d, y + 1); };
const left = (d: string) => Math.round((+parse(nextOn(d)) - +parse(today())) / 864e5); // dias que faltam
const when = (d: string) => { const n = left(d); return n === 0 ? "é hoje" : n === 1 ? "é amanhã" : `daqui a ${n} dias`; };
const years = (x: Special) => +nextOn(x.d).slice(0, 4) - (x.y ?? 0);
const anos = (n: number) => `${n} ${n === 1 ? "ano" : "anos"}`;
const title = (x: Special) => (x.k === "n" ? (years(x) > 0 ? `${anos(years(x))} de namoro` : "Namoro") : x.k ? `Parabéns, ${ctx.names[x.k]}` : x.t);
export const special = () => list.filter(x => left(x.d) === 0).map(title).join(" e ");
export function drawSpecial() {
  const t = special(), h = $("flags");
  if (document.body.dataset.view === "dia") $("title").textContent = t || "Diário";
  h.hidden = !t;
  if (t && !h.innerHTML) h.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="background:var(--${["ca", "mut", "cb"][i % 3]});animation-delay:${i * 18}ms"></i>`).join("");
}
function draw() {
  const ul = $("dlist"), rest = list.filter(x => !x.k); drawSpecial();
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
  $("dates").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); draw(); dlg.showModal(); });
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
export const watchDates = () => ctx.store.watchDates(l => { list = l; draw(); });
