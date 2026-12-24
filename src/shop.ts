// Separador Compras: lista partilhada em tempo real.
import type { ShopItem } from "./store";
import { $, ctx, other, share, toast, today, undoToast } from "./util";
import { drawMarket } from "./market";
import { tell } from "./notify";
import { buzz } from "./feel";
import { SFX } from "./sound";
import "./css/motion.css";

let items: ShopItem[] = [], editing = "", wasEditing = "";
// O lápis abre o nome e uma nota curta ("marca X", "só para mim"): grava ao sair das caixas ou com Enter.
function saveEdit() {
  const id = editing, li = rows.get(id); if (!id || !li) return; // já gravado: as caixas estão só a sair do ecrã
  const it = items.find(x => x.id === id), v = li.querySelector<HTMLInputElement>(".nin")!.value.trim().slice(0, 110), t = li.querySelector<HTMLInputElement>(".nit")!.value.trim().slice(0, 190);
  editing = "";
  if (it && t && t !== it.text) { it.text = t; ctx.store.setShopText(id, t).catch(console.error); }
  if (it && (it.note ?? "") !== v) { it.note = v; ctx.store.setShopNote(id, v).catch(console.error); }
  draw();
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
// "Leite, ovos, pão" são três compras; a vírgula de "1,5 L de leite" não separa.
export const split = (t: string) => t.replace(/(\d),(\d)/g, "$1\u0001$2").split(/[,;\n]+/).map(x => x.replace(/\u0001/g, ",").replace(/^\s*[-•*]\s+/, "").trim().slice(0, 190)).filter(Boolean);
// A quantidade vive no fim do nome ("Iogurtes x6"), para a lista continuar igual em telemóveis com a versão antiga. "6 iogurtes" também se percebe.
const UNIT = "kg|g|gr|grs|gramas?|l|lt|ml|cl|dl|litros?|quilos?|em|x|%";
export function qty(t: string): { name: string; n: number } {
  const b = t.match(/^(.*\S)\s*[x×]\s?(\d{1,2})$/i); if (b && +b[2]) return { name: b[1], n: +b[2] };
  const a = t.match(new RegExp(`^(\\d{1,2})\\s+(?!(?:${UNIT})(?:[\\s.]|$))(\\p{L}.*)$`, "iu")); if (a && +a[1]) return { name: a[2][0].toUpperCase() + a[2].slice(1), n: +a[1] };
  return { name: t, n: 1 };
}
const withQty = (name: string, n: number) => n > 1 ? `${name} x${n}` : name;
function step(it: ShopItem, d: number) {
  const q = qty(it.text), n = Math.min(99, Math.max(1, q.n + d)); if (n === q.n) return;
  it.text = withQty(q.name, n); ctx.store.setShopText(it.id, it.text).catch(console.error); draw();
}

// Novo na lista: o que o outro juntou desde a última vez que vi as compras (guardado só neste telemóvel).
const SEEN = "shopseen", mineAt = new Set<number>();
let seen: Set<string> | null = null;
const loadSeen = () => { try { const s = localStorage.getItem(SEEN); seen = s ? new Set(JSON.parse(s)) : null; } catch { seen = null; } };
const isNew = (it: ShopItem) => !!seen && !it.done && !seen.has(it.id);
function markSeen() {
  if (!loaded) return;
  seen = new Set(items.map(x => x.id)); try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch {}
}

// Riscados limpam-se sozinhos: cada telemóvel aponta o dia em que viu a compra riscada; no dia seguinte sai.
const DONE = "shopdone";
export const autoClear = () => { try { return localStorage.getItem("shopauto") !== "off"; } catch { return true; } };
export const setAutoClear = (on: boolean) => { try { localStorage.setItem("shopauto", on ? "on" : "off"); } catch {} };
function clearOld() {
  let was: Record<string, string> = {}; try { was = JSON.parse(localStorage.getItem(DONE) || "{}"); } catch {}
  const t = today(), now = Object.fromEntries(items.filter(x => x.done).map(x => [x.id, was[x.id] ?? t]));
  const old = autoClear() && document.body.dataset.view === "compras" && !document.hidden ? items.filter(x => x.done && now[x.id] < t) : [];
  for (const x of old) now[x.id] = t; // se carregar em Desfazer, ficam até amanhã
  try { localStorage.setItem(DONE, JSON.stringify(now)); } catch {}
  if (old.length) remove(old, old.length === 1 ? "1 riscado saiu da lista" : `${old.length} riscados saíram da lista`);
}

// O que já está na lista não se repete; se estava riscado, volta a ficar por comprar.
function addAll(l: string[]) {
  const setText = (it: ShopItem, t: string) => { it.text = t; ctx.store.setShopText(it.id, t).catch(console.error); }, more: string[] = [], added: string[] = [];
  const have = new Map(items.map(x => [norm(qty(x.text).name), x])), dup: string[] = [], back: string[] = [], twice = new Set<string>(); let at = Date.now();
  for (const t of l) {
    const k = norm(qty(t).name), it = have.get(k); if (twice.has(k)) continue; twice.add(k);
    if (!it) { mineAt.add(at); added.push(qty(t).name); ctx.store.addShop(t, at++).catch(err => { console.error(err); toast(`Não foi possível juntar "${t}"`); }); }
    else if (it.done) { back.push(qty(it.text).name); ctx.store.setShopDone(it.id, false).catch(console.error); if (qty(t).n > 1) setText(it, t); }
    else if (qty(t).n > 1 && qty(t).n !== qty(it.text).n) { setText(it, withQty(qty(it.text).name, qty(t).n)); more.push(it.text); }
    else dup.push(qty(it.text).name);
  }
  if (added.length) tell("shop", `${ctx.names[ctx.me]} juntou às compras`, added.join(", "));
  if (dup.length) toast(dup.length === 1 ? `${dup[0]} já está na lista` : `${dup.length} já estavam na lista`);
  else if (more.length) toast(more.length === 1 ? `Quantidade mudada: ${qty(more[0]).name}, ${qty(more[0]).n}` : `${more.length} quantidades mudadas`);
  else if (back.length) toast(back.length === 1 ? `${back[0]} voltou à lista` : `${back.length} voltaram à lista`);
}

// Apaga logo, mas dá uns segundos para desfazer (volta com a mesma nota e no mesmo sítio).
function remove(list: ShopItem[], text: string) {
  if (!list.length) return;
  for (const it of list) ctx.store.delShop(it.id).catch(console.error);
  undoToast(text, () => { for (const it of list) ctx.store.putShop(it).catch(console.error); });
}

// ---- Arrumar pela ordem da loja: cada compra arrasta-se pela pega. O lugar é o "at", o mesmo para os dois.
let sorting = false;
type Drag = { id: string; li: HTMLElement; ptr: number; y: number; cy: number; scroll: number; from: number; to: number; rows: { li: HTMLElement; id: string; y: number; h: number }[]; raf: number };
let drag: Drag | null = null;
const open = () => items.filter(x => !x.done).sort((a, b) => a.at - b.at);
function setSorting(on: boolean) {
  if (on === sorting) return;
  if (on) saveEdit(); else endDrag(false);
  sorting = on; draw();
}
// Põe a compra logo a seguir a "after" (ou em primeiro). Só ela muda de número; se já não houver espaço entre as vizinhas, numeram-se todas de novo.
function moveAfter(id: string, after: string | null) {
  const it = items.find(x => x.id === id); if (!it || it.done) return;
  const l = open().filter(x => x !== it), i = after === null ? 0 : l.findIndex(x => x.id === after) + 1; if (after !== null && !i) return;
  const a = l[i - 1]?.at, b = l[i]?.at; let put = [it];
  if (a === undefined && b === undefined) return;
  if (a === undefined) it.at = b! - 1000; else if (b === undefined) it.at = Math.max(a + 1, Math.min(Date.now(), a + 1000));
  else if (b - a > .01) it.at = (a + b) / 2;
  else { l.splice(i, 0, it); const t = Date.now(); l.forEach((x, n) => { x.at = t - (l.length - n) * 1000; }); put = l; }
  ctx.store.setShopOrder(put.map(x => ({ id: x.id, at: x.at }))).catch(e => { console.error(e); toast("Não foi possível guardar a ordem."); });
}
function dragTo() {
  const d = drag!, me = d.rows[d.from], top = d.rows[0].y, end = d.rows.at(-1)!;
  const dy = Math.min(end.y + end.h - me.h - me.y, Math.max(top - me.y, d.cy - d.y + scrollY - d.scroll));
  d.li.style.transform = `translateY(${dy}px) scale(1.02)`;
  const head = me.y + dy, foot = head + me.h; let to = d.from; // troca quando a borda passa o meio da vizinha
  while (to < d.rows.length - 1 && foot > d.rows[to + 1].y + d.rows[to + 1].h / 2) to++;
  while (to > 0 && head < d.rows[to - 1].y + d.rows[to - 1].h / 2) to--;
  if (to === d.to) return;
  SFX.step(to > d.to ? 1 : -1); buzz(6); d.to = to;
  d.rows.forEach((r, i) => { if (i !== d.from) r.li.style.transform = i > d.from && i <= to ? `translateY(${-me.h}px)` : i < d.from && i >= to ? `translateY(${me.h}px)` : ""; });
}
// Perto do topo ou do fundo do ecrã, a página anda sozinha.
function edge() {
  const d = drag; if (!d) return;
  const hi = 110, lo = innerHeight - 130, v = d.cy < hi ? (d.cy - hi) / 7 : d.cy > lo ? (d.cy - lo) / 7 : 0, was = scrollY;
  if (v) { scrollBy(0, Math.max(-14, Math.min(14, v))); if (scrollY !== was) dragTo(); }
  d.raf = requestAnimationFrame(edge);
}
function endDrag(keep: boolean) {
  const d = drag; if (!d) return; drag = null; cancelAnimationFrame(d.raf);
  const ul = $("slist"), y0 = d.li.getBoundingClientRect().top;
  ul.classList.remove("moving"); d.rows.forEach(r => { r.li.style.transform = ""; });
  if (keep && d.to !== d.from) {
    const ids = d.rows.map(r => r.id).filter(x => x !== d.id);
    moveAfter(d.id, d.to ? ids[d.to - 1] : null);
  }
  place(false); draw(); // as outras já estão no sítio à vista: só a que vinha no dedo é que assenta
  if (d.li.isConnected && !calm.matches) {
    const y = y0 - d.li.getBoundingClientRect().top, up = { zIndex: 3, backgroundColor: "var(--lift)", borderRadius: "12px" };
    d.li.animate([{ ...up, transform: `translateY(${y}px) scale(1.02)`, boxShadow: "0 0 0 7px var(--lift), 0 6px 22px 8px var(--shade)" }, { ...up, transform: "none", boxShadow: "0 0 0 0 var(--lift), 0 0 0 0 transparent" }], { duration: 200, easing: EASE }).onfinish = () => d.li.classList.remove("drag");
  } else d.li.classList.remove("drag");
}
function initSort() {
  const ul = $("slist");
  $("ssort").addEventListener("click", () => setSorting(!sorting));
  ul.addEventListener("pointerdown", e => {
    const g = (e.target as HTMLElement).closest<HTMLElement>(".grip"), li = g?.closest<HTMLElement>("li[data-id]"); if (!sorting || drag || !g || !li || (e.pointerType === "mouse" && e.button)) return;
    e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch {}
    ul.querySelectorAll("li").forEach(x => x.getAnimations().forEach(a => a.finish()));
    const rs = open().map(x => rows.get(x.id)!).map(x => ({ li: x as HTMLElement, id: x.dataset.id!, y: x.offsetTop, h: x.offsetHeight })), from = rs.findIndex(r => r.li === li); if (from < 0) return;
    drag = { id: li.dataset.id!, li, ptr: e.pointerId, y: e.clientY, cy: e.clientY, scroll: scrollY, from, to: from, rows: rs, raf: 0 };
    ul.classList.add("moving"); li.classList.add("drag"); buzz(); dragTo(); drag.raf = requestAnimationFrame(edge);
  });
  ul.addEventListener("pointermove", e => { if (drag?.ptr === e.pointerId) { drag.cy = e.clientY; dragTo(); } });
  ul.addEventListener("pointerup", e => { if (drag?.ptr === e.pointerId) endDrag(true); });
  for (const ev of ["pointercancel", "lostpointercapture"] as const) ul.addEventListener(ev, e => { if (drag?.ptr === e.pointerId) endDrag(false); });
  ul.addEventListener("keydown", e => {
    const g = (e.target as HTMLElement).closest<HTMLElement>(".grip"), k = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!sorting || drag || !g || !k) return;
    e.preventDefault(); const id = g.closest("li")!.dataset.id!, l = open(), i = l.findIndex(x => x.id === id), j = i + k; if (j < 0 || j >= l.length) return;
    moveAfter(id, k > 0 ? l[j].id : l[j - 1]?.id ?? null); draw(); g.focus();
  });
}

export function initShop() {
  loadSeen(); initSort();
  $("ssend").addEventListener("click", () => {
    const l = items.filter(x => !x.done).sort((a, b) => a.at - b.at).map(x => { const q = qty(x.text); return `- ${q.name}${q.n > 1 ? ` (${q.n})` : ""}${x.note ? `, ${x.note}` : ""}`; });
    share("Compras", "Compras:\n" + l.join("\n"), $<HTMLButtonElement>("ssend"));
  });
  $("snewb").addEventListener("click", () => { markSeen(); draw(); });
  // sair das compras (ou da app) com elas à vista: o que lá estava já foi visto
  let here = location.hash === "#compras";
  addEventListener("hashchange", () => { const v = location.hash === "#compras"; if (here && !v) { setSorting(false); markSeen(); draw(); } here = v; if (v) clearOld(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (here) markSeen(); } else if (loaded) { clearOld(); draw(); } });
  $("sform").addEventListener("submit", e => {
    e.preventDefault();
    const i = $<HTMLInputElement>("sin"), l = split(i.value);
    if (!l.length) return;
    i.value = ""; addAll(l);
  });
  // colar uma lista com uma compra por linha: a caixa só tem uma linha, por isso as quebras passam a vírgulas
  $("sin").addEventListener("paste", e => {
    const t = e.clipboardData?.getData("text") ?? ""; if (!/\n/.test(t.trim())) return;
    e.preventDefault(); const i = $<HTMLInputElement>("sin");
    i.setRangeText(split(t).join(", "), i.selectionStart ?? i.value.length, i.selectionEnd ?? i.value.length, "end");
  });
  // carregar no lápis com a nota aberta fecha-a primeiro (perde o foco): o clique que vem a seguir não a pode abrir outra vez
  $("slist").addEventListener("pointerdown", () => { wasEditing = editing; });
  $("slist").addEventListener("click", e => {
    if (sorting) return; // a arrumar, um toque ao lado da pega não risca nada
    const li = (e.target as HTMLElement).closest<HTMLElement>("li[data-id]"); if (!li) return;
    const id = li.dataset.id!, it = items.find(x => x.id === id); if (!it) return;
    const t = e.target as HTMLElement;
    if (t.closest(".ned")) return;
    const qb = t.closest<HTMLElement>(".qs button"); if (qb) { step(it, qb.classList.contains("qm") ? -1 : 1); return; }
    if (t.closest(".qs")) return;
    if (t.closest(".x")) remove([it], `"${qty(it.text).name}" apagado`);
    else if (t.closest(".nb")) {
      const same = editing === id || wasEditing === id;
      saveEdit();
      wasEditing = "";
      if (!same) { editing = id; draw(); rows.get(id)?.querySelector<HTMLInputElement>(".nit")?.focus(); }
    }
    else ctx.store.setShopDone(id, !it.done).catch(console.error);
  });
  $("slist").addEventListener("keydown", e => { const t = e.target as HTMLInputElement; if (t.closest(".ned") && e.key === "Enter") { e.preventDefault(); t.blur(); } });
  $("slist").addEventListener("focusout", e => { const t = e.target as HTMLInputElement; if (t.closest(".ned") && !(e.relatedTarget as HTMLElement | null)?.closest?.(".ned")) saveEdit(); });
  $("sclear").addEventListener("click", () => { const d = items.filter(x => x.done); remove(d, d.length === 1 ? "1 riscado apagado" : `${d.length} riscados apagados`); });
}

export function watchShopData() {
  loaded = false;
  return ctx.store.watchShop(l => {
    items = l;
    if (!seen) { seen = new Set(l.map(x => x.id)); try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch {} } // primeira vez: nada é novo
    for (const x of l) if (mineAt.has(x.at)) seen.add(x.id);
    draw(); loaded = true; clearOld();
  });
}

// A lista guarda as linhas por id e só mexe no que mudou, para um aviso da base de dados a meio não cortar as animações.
// rank = se a linha está no grupo dos riscados. Muda um pouco depois do visto: primeiro risca-se, depois a linha desliza.
// Enquanto se marcam vários seguidos nada sai do sítio, para o dedo não acertar no item errado.
const rows = new Map<string, HTMLLIElement>(), rank = new Map<string, boolean>(), gone = new Set<string>();
const calm = matchMedia("(prefers-reduced-motion:reduce)");
const SETTLE = 480, MOVE = 400, EASE = "cubic-bezier(.3,.85,.25,1)", GLIDE = "cubic-bezier(.45,.05,.15,1)";
let loaded = false, settleT = 0, layout = "", grow: Animation | undefined;

function newRow(it: ShopItem) {
  const li = document.createElement("li"); li.dataset.id = it.id;
  li.innerHTML = `<button class="chk"></button><span class="t"><span><span class="tx"></span></span></span><span class="qs"><button type="button" class="qm" aria-label="Menos">−</button><b></b><button type="button" class="qp" aria-label="Mais">+</button></span>` +
    `<button class="nb"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button><button class="x">×</button><span class="grip" role="button" tabindex="0"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg></span>`;
  return li;
}
function paint(li: HTMLLIElement, it: ShopItem, anim: boolean) {
  const q = <T extends HTMLElement>(s: string) => li.querySelector<T>(s), chk = q(".chk")!, tx = q(".tx")!, sp = q(".t")!, nb = q(".nb")!;
  if (li.classList.contains("done") !== it.done) {
    li.classList.toggle("done", it.done);
    li.classList.remove("tk");
    if (anim) { void li.offsetWidth; li.classList.add("tk"); }
  }
  chk.setAttribute("aria-label", it.done ? "Desmarcar" : "Marcar como comprado"); chk.setAttribute("aria-pressed", String(it.done));
  const { name, n } = qty(it.text), qb = q(".qs b")!;
  if (tx.textContent !== name) tx.textContent = name;
  if (qb.textContent !== String(n)) qb.textContent = String(n);
  q(".qs")!.classList.toggle("one", n < 2); q<HTMLButtonElement>(".qm")!.disabled = n < 2; q(".qm")!.setAttribute("aria-label", "Menos " + name); q(".qp")!.setAttribute("aria-label", "Mais " + name);
  const edit = editing === it.id, inp = q(".ned"), nw = isNew(it), nt = q(".newt");
  if (!nw) nt?.remove(); else if (!nt) { const s = document.createElement("small"); s.className = "newt"; s.textContent = "Novo"; sp.prepend(s); }
  const note = edit ? "" : it.note ?? "", sn = q(".sn");
  if (!note) sn?.remove();
  else if (sn) { if (sn.textContent !== note) sn.textContent = note; }
  else { const n = document.createElement("small"); n.className = "sn"; n.textContent = note; sp.append(n); }
  if (!edit) inp?.remove();
  else if (!inp) {
    const box = document.createElement("div"); box.className = "ned";
    for (const [c, v, ph, max] of [["nit", it.text, "Nome", 190], ["nin", it.note ?? "", "Nota: marca, quantidade, só para mim…", 110]] as const) {
      const i = document.createElement("input"); i.className = c; i.value = v; i.placeholder = ph; i.maxLength = max; i.enterKeyHint = "done"; i.autocomplete = "off"; i.setAttribute("aria-label", c === "nit" ? "Nome" : "Nota");
      box.append(i);
    }
    sp.append(box);
  }
  li.classList.toggle("edit", edit);
  nb.className = "nb" + (it.note ? " has" : ""); nb.setAttribute("aria-label", "Editar " + it.text);
  q(".x")!.setAttribute("aria-label", "Apagar " + it.text); q(".grip")!.setAttribute("aria-label", `Mover ${name}, com as setas para cima e para baixo`);
}

function draw() {
  if (drag) return; // com uma compra no dedo nada se mexe; ao largar desenha-se tudo
  if (sorting && items.filter(x => !x.done).length < 2) sorting = false;
  $("slist").classList.toggle("sorting", sorting); $("ssorth").hidden = !sorting;
  const sb = $<HTMLButtonElement>("ssort"), st = sorting ? "Pronto" : "Arrumar"; if (sb.textContent !== st) sb.textContent = st;
  sb.setAttribute("aria-pressed", String(sorting)); sb.disabled = items.filter(x => !x.done).length < 2;
  const ul = $("slist"), ids = new Set(items.map(x => x.id));
  // sem animação ao abrir a app, com o separador escondido, ou quando a lista chega toda de uma vez
  const anim = loaded && !calm.matches && !document.hidden && ul.offsetWidth > 0 && (rank.size > 0 || items.filter(x => !gone.has(x.id)).length < 2);
  if (editing && !ids.has(editing)) editing = "";
  let wait = false;
  for (const it of items) if (!rank.has(it.id) || !anim) rank.set(it.id, it.done); else if (rank.get(it.id) !== it.done) wait = true;
  const toggled = items.some(it => rows.get(it.id)?.classList.contains("done") === !it.done);
  if (wait && toggled) { clearTimeout(settleT); settleT = window.setTimeout(settle, SETTLE); }
  place(anim);
  const done = items.filter(x => x.done).length;
  $("scount").textContent = items.length ? `${items.length - done} por comprar${done ? ` · ${done} riscado${done > 1 ? "s" : ""}` : ""}` : "";
  $<HTMLButtonElement>("sclear").disabled = !done;
  const nw = items.filter(isNew).length; $("snew").hidden = !nw; $("snewt").textContent = `${ctx.names[other(ctx.me)]} juntou ${nw === 1 ? "1 compra" : `${nw} compras`}`;
  $("sbtns").hidden = !items.some(x => !x.done);
  drawMarket(items);
}
// Acabou de riscar: as linhas marcadas vão para o seu lugar.
function settle() {
  if (drag) { settleT = window.setTimeout(settle, SETTLE); return; }
  const mv = new Set(items.filter(it => rank.get(it.id) !== it.done).map(it => it.id));
  for (const it of items) rank.set(it.id, it.done);
  rows.forEach(li => li.classList.remove("tk")); // senão o salto do círculo repetia-se ao voltar ao separador
  place(!calm.matches && !document.hidden && $("slist").offsetWidth > 0, mv);
}

function place(anim: boolean, movers = new Set<string>()) {
  const ul = $("slist");
  const sorted = [...items].sort((a, b) => Number(rank.get(a.id)) - Number(rank.get(b.id)) || a.at - b.at);
  const now = JSON.stringify([editing, sorted.map(it => [it.id, qty(it.text).name, it.note ?? "", isNew(it)])]);
  if (now === layout) { for (const it of sorted) paint(rows.get(it.id)!, it, anim); return; } // nada muda de sítio
  layout = now;

  // onde estava cada linha
  const old = [...ul.querySelectorAll<HTMLLIElement>("li:not(.off)")], was = new Map(old.map(li => [li, { y: li.offsetTop, h: li.offsetHeight }])), h0 = ul.offsetHeight;
  grow?.cancel();
  const want = sorted.map(it => {
    let li = rows.get(it.id);
    if (!li) { li = [...ul.querySelectorAll<HTMLLIElement>("li.off")].find(x => x.dataset.id === it.id) ?? newRow(it); rows.set(it.id, li); }
    if (li.classList.contains("off")) { li.getAnimations().forEach(a => a.cancel()); li.classList.remove("off"); li.inert = false; li.style.top = ""; } // "Desfazer" ainda a meio de sair
    paint(li, it, anim && was.has(li)); return li;
  });
  if (!want.length) { const li = old.find(x => x.classList.contains("empty")) ?? document.createElement("li"); li.className = "empty"; li.textContent = "A lista está vazia."; want.push(li); }
  const keep = new Set(want), out = old.filter(li => !keep.has(li));
  for (const li of out) {
    const id = li.dataset.id;
    if (id) { rows.delete(id); rank.delete(id); gone.add(id); }
    if (!anim) { li.remove(); continue; }
    li.querySelector<HTMLInputElement>(".ned :focus")?.blur();
    li.classList.add("off"); li.inert = true; li.style.top = was.get(li)!.y + "px"; ul.prepend(li);
  }
  // a linha com a nota aberta nunca sai do sítio no documento (perdia o foco e o teclado fechava): são as outras que se arrumam à volta
  const k = Math.max(0, sorted.findIndex(it => it.id === editing));
  if (want[k].parentNode !== ul) ul.append(want[k]);
  for (let i = k - 1; i >= 0; i--) if (want[i].nextElementSibling !== want[i + 1]) ul.insertBefore(want[i], want[i + 1]);
  for (let i = k + 1; i < want.length; i++) if (want[i - 1].nextElementSibling !== want[i]) want[i - 1].after(want[i]);
  if (!anim) return;

  const T = movers.size ? { duration: 520, easing: GLIDE } : { duration: MOVE, easing: EASE }, h1 = ul.offsetHeight, at = new Map(want.map(li => [li, { y: li.offsetTop, h: li.offsetHeight }]));
  if (h0 !== h1) grow = ul.animate({ height: [h0 + "px", h1 + "px"], overflow: ["clip", "clip"] }, T);
  // os deslizes somam-se: se a lista mudar outra vez a meio, a linha segue da posição em que vai, sem saltos
  const slide = (li: HTMLElement, from: string) => li.animate({ transform: [from, "none"] }, { ...T, composite: "add" });
  let y = 0; // fundo da linha anterior, no sítio antigo
  for (const li of want) {
    const a = was.get(li), b = at.get(li)!;
    if (!a) { // nova: abre-se o espaço e ela entra
      const back = gone.delete(li.dataset.id ?? "");
      slide(li, `translate(${back ? -28 : 0}px,${y - b.y - (back ? 0 : 12)}px)`);
      li.animate({ opacity: [0, 1] }, { duration: MOVE * .8, delay: 60, easing: "ease-out", fill: "backwards" });
      li.animate({ clipPath: ["inset(0 -14px 100%)", "inset(0 -14px 0%)"] }, T);
      continue;
    }
    y = a.y + a.h;
    if (a.y === b.y) continue;
    slide(li, `translateY(${a.y - b.y}px)`);
    if (!movers.has(li.dataset.id!)) continue; // a que foi riscada levanta-se e passa por cima das outras
    li.animate({ transform: ["none", "scale(1.025)", "none"] }, { duration: 520, easing: "ease-in-out", composite: "add" });
    li.animate({ zIndex: [2, 2], borderRadius: ["12px", "12px"], backgroundColor: ["var(--card)", "var(--lift)", "var(--lift)", "var(--card)"], boxShadow: ["0 0 0 0 transparent", "0 6px 22px 2px var(--shade)", "0 0 0 0 transparent"] }, { duration: 520, easing: "ease-in-out" });
  }
  y = 0; // fundo da linha anterior, no sítio novo: é para aí que as apagadas se fecham
  for (const li of old) {
    const b = at.get(li);
    if (b) { y = b.y + b.h; continue; }
    const F = { ...T, fill: "forwards" as const };
    li.animate({ transform: ["none", `translate(-28px,${y - was.get(li)!.y}px)`] }, { ...F, composite: "add" });
    li.animate({ opacity: [1, 0] }, { ...F, duration: MOVE * .55 });
    li.animate({ clipPath: ["inset(0 -14px 0%)", "inset(0 -14px 100%)"] }, F).onfinish = () => { if (li.classList.contains("off")) li.remove(); };
  }
}
