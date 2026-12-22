// Puxar para atualizar (separador Dia): a colher e o garfo juntam-se com o dedo, brindam e rodam enquanto a app
// volta a pedir o dia e procura uma versão nova. O desenho e as animações estão em css/pull.css.
import "./css/pull.css";
import { $, ctx, today } from "./util";
import { refreshDay, flush } from "./day";
import { tick } from "./sound";
import { buzz } from "./feel";

const HOLD = 82, TURN = 900, GIVE_UP = 6000; // px que o conteúdo desce; ms de cada volta; ms até desistir
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
// Resistência como no iPhone: quanto mais se puxa, menos anda.
const pulled = (y: number) => { const f = Math.max(0, y) * 0.72 / 300; return 300 * f / (f + 1); };

let box: HTMLElement, wrap: HTMLElement, mark: HTMLElement, page: HTMLElement, backT = 0, busy = false, touched = false;

function move(d: number) {
  page.style.transform = wrap.style.transform = d ? `translateY(${d}px)` : "";
  mark.style.transform = `translateY(${(14 - d) / 2}px)`; // sempre a meio do espaço que se abriu
}
const state = (s: string) => { box.className = s; };
function slide(d: number, ms: number) {
  for (const el of [page, wrap, mark]) el.style.transition = `transform ${ms}ms cubic-bezier(.25,1.2,.45,1)`;
  move(d);
}
function still() { for (const el of [page, wrap, mark]) el.style.transition = ""; }
function back() {
  slide(0, 420); box.classList.add("bye"); clearTimeout(backT);
  backT = window.setTimeout(() => { still(); state(""); box.style.removeProperty("--p"); page.classList.remove("pulled"); $("pullt").textContent = ""; busy = false; }, 440);
}

async function refresh() {
  busy = true; touched = false; const t0 = performance.now();
  slide(HOLD, 260); state("spin");
  let ok = false, neu = false;
  if (navigator.onLine) {
    const end = wait(GIVE_UP), day = refreshDay().then(v => { ok = v; }), ver = newVersion().then(v => { neu = v; }, () => {});
    await Promise.race([Promise.all([day, ver]), end]);
  } else flush();
  const t = performance.now() - t0; // acaba sempre a volta, para não parar a meio
  await wait(Math.max(1, Math.ceil(t / TURN)) * TURN - t);
  if (!busy) return; // mudou de separador entretanto
  neu &&= ok && canReload();
  $("pullt").textContent = neu ? "Versão nova" : ok ? "" : navigator.onLine ? "Sem resposta. Tenta outra vez." : "Sem internet";
  state(ok ? neu ? "done say" : "done" : "fail say");
  await wait(ok ? neu ? 900 : 620 : 1700);
  if (!busy) return;
  if (neu && canReload()) {
    try { if (ctx.day !== today()) sessionStorage.setItem("pullday", ctx.day); } catch {}
    location.reload(); return;
  }
  back();
}

// Versão nova. O sw.js novo toma conta da página sozinho; aqui só se dá por isso, e só se recarrega depois de puxar.
let ctl: ServiceWorker | null = null, newer = false, asked = false, sure = false, onNew: (() => void) | null = null;
function watchVersion() {
  const sw = navigator.serviceWorker; if (!sw) return;
  ctl = sw.controller;
  sw.addEventListener("controllerchange", () => {
    if (ctl) { newer = true; sure ||= asked; onNew?.(); } // sem ctl é a primeira instalação: a página já é a certa
    ctl = sw.controller;
  });
}
// A página aberta já pode ser a nova (vem primeiro da rede): compara os ficheiros dela com os da versão guardada.
async function stale() {
  const html = await (await caches.match(import.meta.env.BASE_URL, { ignoreVary: true }))?.text();
  return !!html && [...document.querySelectorAll<HTMLScriptElement>("script[type=module][src]")].some(s => !html.includes(s.getAttribute("src")!));
}
async function newVersion() {
  if (!ctl) return false;
  if (sure || (newer && await stale())) return true;
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL); if (!reg) return false;
  asked = true; await reg.update();
  const w = reg.installing ?? reg.waiting; if (sure || !w) return sure;
  return new Promise<boolean>(r => { onNew = () => r(true); w.addEventListener("statechange", () => { if (w.state === "redundant") r(false); }); });
}
// Só recarrega se não se mexeu em nada desde que se largou, e se não há nada por gravar noutro sítio.
const canReload = () => !touched && document.body.dataset.view === "dia" && !document.querySelector("dialog[open]") && !$<HTMLInputElement>("sin").value
  && ![...document.querySelectorAll("#grid .hd small")].some(s => s.textContent!.startsWith("a preparar"));

export function initPull() {
  page = document.querySelector("main")!;
  page.insertAdjacentHTML("beforebegin", `<div id="pull"><div class="pw"><div class="pm"><svg viewBox="-60 -60 1144 1144" aria-hidden="true">
    <g class="pring"><path class="pa" pathLength="100" d="M512 1032A520 520 0 0 1 512 -8"/><path class="pb" pathLength="100" d="M512 1032A520 520 0 0 0 512 -8"/></g>
    <g class="pcut"><g class="pspoon"><ellipse cx="400" cy="370" rx="100" ry="140"/><rect x="378" y="480" width="44" height="330" rx="22"/></g>
    <g class="pfork"><rect x="545" y="230" width="26" height="190" rx="13"/><rect x="595" y="230" width="26" height="190" rx="13"/><rect x="645" y="230" width="26" height="190" rx="13"/><rect x="695" y="230" width="26" height="190" rx="13"/><path d="M545 400H721V430A88 88 0 0 1 545 430Z"/><rect x="611" y="480" width="44" height="330" rx="22"/></g></g>
    <path class="pspark" d="M522 190V90M452 205L395 125M592 205L649 125"/><path class="pcheck" pathLength="100" d="M300 530L455 685L735 365"/>
  </svg><p id="pullt" role="status"></p></div></div></div>`);
  box = $("pull"); wrap = box.querySelector(".pw")!; mark = box.querySelector(".pm")!;
  watchVersion();
  // depois de recarregar, volta ao dia que estava aberto
  try { const d = sessionStorage.getItem("pullday"); sessionStorage.removeItem("pullday"); if (d) ctx.day = d; } catch {}
  for (const ev of ["pointerdown", "input", "keydown"]) document.addEventListener(ev, () => { touched = true; }, true);
  addEventListener("hashchange", () => { if (busy || phase === 2) { phase = 0; clearTimeout(backT); back(); busy = false; } });

  // Ao voltar à app: se já há versão nova e não se está a mexer em nada, entra logo nela, sem ser preciso puxar.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || busy || !navigator.onLine) return;
    touched = false;
    newVersion().then(v => {
      if (!v || busy || document.visibilityState !== "visible" || !canReload() || !$("undo").hidden || document.activeElement instanceof HTMLTextAreaElement) return;
      flush(); try { if (ctx.day !== today()) sessionStorage.setItem("pullday", ctx.day); } catch {}
      location.reload();
    }, () => {});
  });

  // 0: este toque não conta; 1: ainda não se sabe; 2: a puxar
  let phase = 0, x = 0, y = 0, y0 = 0, more = 0, ticked = false, from: EventTarget | null = null;
  const menus = () => document.querySelectorAll(".wmore, #rxpop:not([hidden])").length;
  const stop = (e: Event) => { if (phase === 2) e.stopPropagation(); }; // a puxar, o deslizar entre dias não ouve
  document.addEventListener("touchstart", e => {
    if (phase === 2) { phase = 0; back(); return; } // segundo dedo: desiste
    phase = 0;
    const el = e.target as HTMLElement, t = e.touches[0], ta = el.closest?.("textarea");
    if (busy || e.touches.length > 1 || scrollY >= 1 || document.body.dataset.view !== "dia" || !document.body.classList.contains("in")) return;
    if (document.querySelector("dialog[open], #splash") || !el.closest("main, header, #msg") || getSelection()?.toString()) return;
    if (ta && (ta === document.activeElement || ta.scrollTop > 0)) return; // a escrever: o dedo é da caixa
    phase = 1; x = t.clientX; y = t.clientY; more = menus(); ticked = false; from = e.target;
  }, { passive: true, capture: true });
  document.addEventListener("touchmove", e => {
    if (!phase) return;
    const t = e.touches[0], dx = Math.abs(t.clientX - x), dy = t.clientY - y;
    if (phase === 1) {
      if (Math.max(dx, Math.abs(dy)) < 3) return;
      // para o lado, para cima, já a deslizar, ou um menu aberto por carregar sem largar: não é connosco
      if (dy <= dx || !e.cancelable || scrollY >= 1 || menus() > more) { phase = 0; return; }
      e.preventDefault(); // já, senão o iPhone começa a esticar a página
      if (dy < 10) return;
      phase = 2; y0 = t.clientY; clearTimeout(backT); still(); page.classList.add("pulled"); state("pull");
      from?.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true })); // pára os "carregar sem largar"
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    const d = pulled(t.clientY - y0), p = Math.min(1, d / HOLD), on = p === 1;
    move(d); box.style.setProperty("--p", p.toFixed(3));
    if (on !== box.classList.contains("on")) {
      box.classList.toggle("on", on);
      if (on && !ticked) { ticked = true; buzz(); if (navigator.userActivation?.hasBeenActive !== false) tick(1); }
    }
  }, { passive: false, capture: true });
  document.addEventListener("touchend", e => {
    stop(e); const was = phase; phase = 0; if (was !== 2) return;
    if (box.classList.contains("on")) void refresh(); else back();
  }, { passive: true, capture: true });
  document.addEventListener("touchcancel", e => { stop(e); if (phase === 2) back(); phase = 0; }, { passive: true, capture: true });
}
