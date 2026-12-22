// Datas especiais: no próprio dia, o topo da app muda (nome da data e bandeirinhas nas vossas cores).
import type { Special } from "./store";
import { $, ctx, fmtDay, msg, parse, today } from "./util";

let list: Special[] = [];
export const special = () => list.filter(x => x.d === today().slice(5)).map(x => x.t).join(" e ");
// Dias que faltam até à próxima vez.
function left(d: string) {
  const t = today(), y = +t.slice(0, 4), next = `${d >= t.slice(5) ? y : y + 1}-${d}`;
  return Math.round((+parse(next) - +parse(t)) / 864e5);
}
export function drawSpecial() {
  const t = special(), h = $("flags");
  if (document.body.dataset.view === "dia") $("title").textContent = t || "Diário";
  h.hidden = !t;
  if (t && !h.innerHTML) h.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="background:var(--${["ca", "mut", "cb"][i % 3]});animation-delay:${i * 18}ms"></i>`).join("");
}
function draw() {
  const ul = $("dlist"); drawSpecial();
  ul.replaceChildren(...[...list].sort((a, b) => left(a.d) - left(b.d)).map(x => {
    const li = document.createElement("li"), s = document.createElement("span"), sm = document.createElement("small"), b = document.createElement("button"), n = left(x.d);
    s.className = "t"; s.textContent = x.t; sm.textContent = fmtDay(`2024-${x.d}`, { day: "numeric", month: "long" }) + (n === 0 ? ", é hoje" : n === 1 ? ", é amanhã" : `, daqui a ${n} dias`); s.append(sm);
    b.type = "button"; b.className = "x"; b.textContent = "×"; b.setAttribute("aria-label", "Apagar " + x.t); b.addEventListener("click", () => save(list.filter(y => y !== x)));
    li.append(s, b); return li;
  }));
  ul.hidden = !list.length;
}
function save(l: Special[]) { list = l; draw(); ctx.store.setDates(l).catch(e => { console.error(e); msg("Não foi possível guardar a data."); }); }

export function initDates() {
  const dlg = $<HTMLDialogElement>("ddlg");
  $("dates").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); draw(); dlg.showModal(); });
  $("dclose").addEventListener("click", () => dlg.close());
  $("df").addEventListener("submit", e => {
    e.preventDefault();
    const t = $<HTMLInputElement>("dt").value.trim(), d = $<HTMLInputElement>("dd").value;
    if (!t || !d || list.length >= 40) return;
    save([...list, { d: d.slice(5), t }]); $<HTMLFormElement>("df").reset();
  });
}
export const watchDates = () => ctx.store.watchDates(l => { list = l; draw(); });
