// Procurar um alimento nas refeições já escritas. Usa o que já está em memória (últimos 120 dias): 0 leituras.
// "Procurar mais atrás" lê o resto do diário uma só vez, e só se for pedido.
import type { Entry } from "./store";
import { $, M, addDays, ctx, esc, fmtDay, onCtx, order, today } from "./util";
import { RANGE, recent } from "./suggest";

let older: Entry[] | null = null, limit = 40;
const LABEL = Object.fromEntries(M.map(([m, l]) => [m, l]));

// Sem acentos nem maiúsculas, mas a saber a que letra do original corresponde cada uma (para sublinhar no sítio certo).
function fold(s: string) {
  let t = ""; const at: number[] = [];
  for (let i = 0; i < s.length; i++) for (const c of s[i].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")) { t += c; at.push(i); }
  at.push(s.length);
  return { t, at };
}
// Onde aparece, só no início de palavras ("ovo" não apanha "novo").
function hits(s: string, q: string): [number, number][] {
  const { t, at } = fold(s), out: [number, number][] = [];
  for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) if (!i || !/[a-z0-9]/.test(t[i - 1])) out.push([at[i], at[i + q.length]]);
  return out;
}
function mark(s: string, h: [number, number][]) {
  let o = "", p = 0;
  for (const [a, b] of h) { o += esc(s.slice(p, a)) + "<mark>" + esc(s.slice(a, b)) + "</mark>"; p = b; }
  return o + esc(s.slice(p));
}

export function initSearch(open: (d: string) => void) {
  const dlg = $<HTMLDialogElement>("qdlg"), inp = $<HTMLInputElement>("qin");
  $("find").addEventListener("click", () => { inp.value = ""; limit = 40; draw(); dlg.showModal(); inp.focus(); });
  $("qclose").addEventListener("click", () => dlg.close());
  inp.addEventListener("input", () => { limit = 40; draw(); });
  inp.addEventListener("keydown", e => { if (e.key === "Enter") inp.blur(); });
  $("qres").addEventListener("click", async e => {
    const t = e.target as HTMLElement, row = t.closest<HTMLElement>("button[data-d]");
    if (row) { dlg.close(); open(row.dataset.d!); return; }
    if (t.closest("#qmore")) { limit += 40; draw(); return; }
    const old = t.closest<HTMLButtonElement>("#qold"); if (!old) return;
    old.disabled = true; old.textContent = "A procurar…";
    try { older = await ctx.store.range("2000-01-01", addDays(today(), -RANGE - 1)); draw(); }
    catch (err) { console.error(err); old.disabled = false; old.textContent = "Não deu. Tentar outra vez"; }
  });
  onCtx(() => { if (dlg.open) draw(); });
}

function draw() {
  const q = fold($<HTMLInputElement>("qin").value.trim()).t, box = $("qres");
  if (q.length < 2) { box.innerHTML = `<p class="note pad">Escreve um alimento para ver em que dias o comeram.</p>`; return; }
  const pos = Object.fromEntries(M.map(([m], i) => [m, i]));
  const found = [...recent.values(), ...(older ?? [])].filter(e => !e.skip).map(e => ({ e, h: hits(e.text, q) })).filter(x => x.h.length)
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || pos[a.e.m] - pos[b.e.m]);
  const n = (p: string) => found.filter(x => x.e.p === p).length, vez = (k: number) => `${k} ${k === 1 ? "vez" : "vezes"}`;
  const more = found.length > limit ? `<button class="ghost wide" id="qmore">Mostrar mais</button>` : "";
  const old = older ? "" : `<p class="note qend">A procura vê os últimos 4 meses. <button class="link" id="qold">Procurar mais atrás</button></p>`;
  box.innerHTML = (found.length
    ? `<div class="qsum">${order().map(p => `<span>${esc(ctx.names[p])} <b>${vez(n(p))}</b></span>`).join("")}</div><ul class="card list qlist">` +
      found.slice(0, limit).map(({ e, h }) => `<li><button data-d="${esc(e.date)}"><span class="qd">${esc(fmtDay(e.date, { weekday: "short", day: "numeric", month: "short" }))}<small>${LABEL[e.m] ?? ""}, ${esc(ctx.names[e.p])}</small></span><span class="qt">${mark(e.text, h)}</span></button></li>`).join("") + `</ul>`
    : `<p class="note pad">Nenhuma refeição com esse alimento.</p>`) + more + old;
}
