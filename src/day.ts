// Separador Dia: refeições de cada um, com hora, copiar para o outro e sugestões.
import type { Entry, Person, Photo } from "./store";
import type { Hora24 } from "./time24";
import "./time24";
import { shrink } from "./photo";
import { openPhoto } from "./viewer";
import { $, M, P, avatar, other, ctx, changed, hiddenMeals, setHiddenMeals, hm, localOk, msg, parse, iso, today, undoToast, onCtx, fullDay } from "./util";
import { suggestions, applySuggestion, noteDay, noteSaved, lastBefore, recent, recentReady, RANGE } from "./suggest";
import { moveReact, openReact, watchReactDay } from "./react";
import { openTools } from "./mealtools";
import { noteState } from "./notify";
import { after, drawRings, progress } from "./ring";
import { initWater, watchWaterDay } from "./water";
import { SFX } from "./sound";
import { buzz } from "./feel";
import { catDo } from "./cat";

const ta = (p: Person, m: string) => $<HTMLTextAreaElement>(`t-${p}-${m}`);
const hr = (p: Person, m: string) => $<Hora24>(`h-${p}-${m}`);
const st = (p: Person, m: string) => $(`s-${p}-${m}`);
const cp = (p: Person, m: string) => $<HTMLButtonElement>(`c-${p}-${m}`);
const sg = (p: Person, m: string) => $(`g-${p}-${m}`);

let ready = false, unsub: (() => void) | null = null;
const OUT: Record<string, string> = { al: "Almoçar fora", ja: "Jantar fora" }; // nas outras: "Comer fora"
const ATE: Record<string, [string, string]> = { al: ["almoçou", "almoçaram"], ja: ["jantou", "jantaram"] };
const ate = (m: string, n: 0 | 1) => (ATE[m] ?? ["comeu", "comeram"])[n] + " fora";
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const CUTLERY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fk" d="M5 3v5a3 3 0 0 0 6 0V3M8 3v18"/><path class="kn" d="M17 21V3c-2.5 1.5-3.5 5-3.5 10H17"/></svg>`;
const timers: Record<string, number> = {}, dirty: Record<string, boolean> = {}, skip: Record<string, boolean> = {}, out: Record<string, boolean> = {}, photos: Record<string, string> = {};
let unsubPh: (() => void) | null = null, phTarget: [Person, string] | null = null;

export function initDay() {
  $("grid").innerHTML = M.map(([m, l, ph]) =>
    `<section class="mrow" data-m="${m}"><h3>${l}${m === "ce" ? ` <small class="hint">depois da meia-noite conta aqui</small>` : ""}<button class="jbtn" id="j-${m}" data-m="${m}" type="button" hidden>Comemos juntos</button><button class="fbtn" id="fo-${m}" data-m="${m}" type="button" hidden>${OUT[m] ?? "Comer fora"}</button></h3><div class="pair">` + P.map(p =>
      `<div class="card meal" data-p="${p}">` +
        `<div class="hd"><b class="pn" id="pn-${p}-${m}"></b><small id="s-${p}-${m}"></small><button class="fold" type="button" aria-label="Fechar refeição"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button></div>` +
        `<div class="ctl"><hora-24 class="tm" id="h-${p}-${m}" data-p="${p}" data-m="${m}"></hora-24>` +
        `<button class="cp" id="c-${p}-${m}" data-p="${p}" data-m="${m}" disabled></button></div>` +
        `<textarea id="t-${p}-${m}" data-p="${p}" data-m="${m}" placeholder="${ph}" rows="2" disabled></textarea>` +
        `<div class="sug" id="g-${p}-${m}" hidden></div>` +
        `<div class="phbox" id="f-${p}-${m}" hidden><button class="phimg" type="button" data-p="${p}" data-m="${m}" aria-label="Ver foto"><img alt=""></button><button class="phx" type="button" data-p="${p}" data-m="${m}" aria-label="Tirar foto">×</button></div>` +
        `<div class="mbtns"><button class="skipb" id="k-${p}-${m}" data-p="${p}" data-m="${m}" type="button">Não comi</button>` +
        `<button class="phb" id="pb-${p}-${m}" data-p="${p}" data-m="${m}" type="button" aria-label="Foto"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg><span>Foto</span></button><button class="outb clrb" id="x-${p}-${m}" data-p="${p}" data-m="${m}" type="button" hidden>Limpar</button>` +
        `<button class="outb" id="o-${p}-${m}" data-p="${p}" data-m="${m}" type="button" hidden>Fora de casa</button><button class="rxb" id="r-${p}-${m}" data-p="${p}" data-m="${m}" type="button" hidden>Reagir</button><button class="outb morb" id="mo-${p}-${m}" data-p="${p}" data-m="${m}" type="button" hidden>Mais</button></div>` +
        `<small class="outtag" id="ot-${p}-${m}" hidden>${CUTLERY}<span>${cap(ate(m, 0))}</span></small><span class="rx" data-k="${p}_${m}" role="img" hidden></span>` +
        `<div class="skipped"><span>Não comeu</span><button class="undo" data-p="${p}" data-m="${m}" type="button">Desfazer</button></div>` +
      `</div>`).join("") + `</div></section>`).join("");

  $("restno").insertAdjacentHTML("afterend", `<button class="link mpick" id="mpick" type="button">Escolher refeições que aparecem</button>`);
  $("mpick").addEventListener("click", openMeals);
  // Em "Ambos", num ecrã estreito, o exemplo comprido não cabe: fica só "Escrever…".
  const phs = () => { const short = document.body.dataset.show === "both" && innerWidth <= 480;
    document.querySelectorAll<HTMLTextAreaElement>("#grid textarea").forEach(t => { t.dataset.ph ??= t.placeholder; t.placeholder = short ? "Escrever…" : t.dataset.ph; }); };
  new MutationObserver(phs).observe(document.body, { attributes: true, attributeFilter: ["data-show"] });
  addEventListener("resize", phs); phs();
  // tocar no ✓ mostra quando foi escrito
  $("grid").addEventListener("click", e => { const s = (e.target as HTMLElement).closest<HTMLElement>(".hd small.ok, .hd small.done"); s?.classList.toggle("open"); });
  // Deslizar o dedo para o lado muda de dia.
  let sx = 0, sy = 0, st0 = 0, skipSwipe = false;
  const v = $("v-dia");
  v.addEventListener("touchstart", e => {
    const t = e.touches[0], el = e.target as HTMLElement;
    skipSwipe = e.touches.length > 1 || !!el.closest("textarea, select, input, .sug, .wmore, dialog") || !!window.getSelection()?.toString();
    sx = t.clientX; sy = t.clientY; st0 = Date.now();
  }, { passive: true });
  v.addEventListener("touchend", e => {
    if (skipSwipe) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - st0 > 700) return;
    swipeTo(dx < 0 ? 1 : -1);
  }, { passive: true });
  $("mlist").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-m]"); if (!b) return;
    const h = hiddenMeals(), m = b.dataset.m!;
    if (h.has(m)) h.delete(m); else if (h.size < M.length - 1) h.add(m); // fica sempre pelo menos uma
    setHiddenMeals(h); applyHidden(); openMeals();
  });
  $("mclose").addEventListener("click", () => $<HTMLDialogElement>("mdlg").close());
  $("todono").addEventListener("click", skipYesterday);
  $("restno").addEventListener("click", skipRest);
  $("week").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (b && b.dataset.d !== ctx.day) goTo(b.dataset.d!); });
  onCtx(drawWeek); document.addEventListener("recent", drawWeek);
  $("todogo").addEventListener("click", () => {
    const m = $("todoy").dataset.m!.split(",")[0]; goTo(addDayFrom(today(), -1));
    setTimeout(() => document.querySelector(`.mrow[data-m="${m}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { yesterday(); drawRest(); } });
  applyHidden();
  initWater();
  document.querySelectorAll<HTMLButtonElement>("#daybar .seg button").forEach(b => b.addEventListener("click", () => setShow(b.dataset.s as typeof ctx.show)));
  let saved: string | null = null; try { saved = localStorage.getItem("show2"); } catch {}
  setShow(saved === "a" || saved === "b" ? saved : "both");

  $("v-dia").addEventListener("input", edited);
  $("v-dia").addEventListener("change", edited);
  $("v-dia").addEventListener("click", onCopy);
  $("grid").addEventListener("focusin", e => { if (e.target instanceof HTMLTextAreaElement) setOpen(e.target.closest<HTMLElement>(".meal")); });
  document.addEventListener("click", e => {
    const t = e.target as HTMLElement; if (t.closest("dialog") || !t.isConnected) return;
    const card = t.closest<HTMLElement>(".meal");
    if (!card) { if (!document.querySelector(".meal.open")?.contains(document.activeElement)) setOpen(null); }
    else if (t.closest(".fold") || (card.matches(".full.open, .away.open") && !t.closest("button, textarea, small"))) { // seta, ou tocar outra vez no cartão: fecha
      if (card.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      setOpen(null);
    } else if (!t.closest("button")) setOpen(card);
  });
  // "Não comi" e "Foto" não mexem no foco: senão o cartão muda de altura a meio do toque e o toque perde-se
  $("grid").addEventListener("mousedown", e => { if ((e.target as HTMLElement).closest(".mbtns button")) e.preventDefault(); });
  $("grid").addEventListener("click", onSkip);
  $("grid").addEventListener("click", onPhoto);
  $("grid").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".jbtn, .fbtn, .outb, .rxb"); if (!b || !ready) return;
    const p = b.dataset.p as Person, m = b.dataset.m!;
    if (b.classList.contains("morb")) { flush(); return openTools(p, m); }
    if (b.classList.contains("clrb")) { before = null; return clearMeal(p, m); }
    if (b.classList.contains("jbtn")) startJoint(m);
    else if (b.classList.contains("rxb")) openReact(p, m, b.closest<HTMLElement>(".meal")!);
    else if (b.classList.contains("fbtn")) {
      const ps = heads(m); if (ps.length) markOut(ps, m, !ps.every(x => out[x + "_" + m]));
    } else markOut([p], m, !out[p + "_" + m]);
  });
  // apagar o texto todo de uma refeição: dá para desfazer
  let before: { k: string; s: Snap; day: string } | null = null;
  $("grid").addEventListener("focusin", e => { const t = e.target; if (t instanceof HTMLTextAreaElement) { const p = t.dataset.p as Person, m = t.dataset.m!; before = { k: p + "_" + m, s: snap(p, m), day: ctx.day }; } });
  $("grid").addEventListener("focusout", e => {
    const t = e.target, b = before; if (!(t instanceof HTMLTextAreaElement) || !b) return;
    const p = t.dataset.p as Person, m = t.dataset.m!; before = null;
    if (b.k === p + "_" + m && b.day === ctx.day && b.s.text.trim().length > 2 && !t.value.trim() && !skip[b.k]) undoToast("Refeição apagada", () => restore(b.day, p, m, b.s));
  });
  $("phin").addEventListener("change", addPhoto);
  $("v-dia").addEventListener("focusin", e => { const t = e.target; if (t instanceof HTMLTextAreaElement) showSug(t.dataset.p as Person, t.dataset.m!); });
  $("v-dia").addEventListener("focusout", e => { const t = e.target; if (t instanceof HTMLTextAreaElement) { const p = t.dataset.p as Person, m = t.dataset.m!; setTimeout(() => { if (document.activeElement !== t) sg(p, m).hidden = true; }, 200); } });
  // tocar numa sugestão não tira o foco da caixa
  $("grid").addEventListener("pointerdown", e => { if ((e.target as HTMLElement).closest(".sug button")) e.preventDefault(); });
  $("grid").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".sug button"); if (!b) return;
    const box = b.parentElement!, p = box.dataset.p as Person, m = box.dataset.m!, t = ta(p, m);
    t.value = applySuggestion(t.value, b.textContent || ""); grow(t); t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
    t.dispatchEvent(new Event("input", { bubbles: true }));
    box.hidden = true;
  });

  $("prev").addEventListener("click", () => goTo(addDay(-1)));
  $("next").addEventListener("click", () => goTo(addDay(1)));
  $("today").addEventListener("click", () => goTo(today()));
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); else label(); });
  document.fonts?.ready.then(growAll);
  addEventListener("resize", growAll);
  onCtx(showNames);
}

const addDay = (n: number) => { const d = parse(ctx.day); d.setDate(d.getDate() + n); return iso(d); };

// Um cartão aberto de cada vez: aberto mostra copiar e foto; fechado, só a hora e o texto.
// Ao abrir um, o anterior fecha; a página acerta-se para o cartão tocado não fugir do dedo.
function setOpen(card: HTMLElement | null) {
  const was = document.querySelector<HTMLElement>(".meal.open"); if (was === card) return;
  if (joint && card !== ta(ctx.me, joint.m).closest(".meal")) endJoint();
  const y = card?.getBoundingClientRect().top;
  was?.classList.remove("open"); card?.classList.add("open");
  for (const c of [was, card]) { const t = c?.querySelector("textarea"); if (t) grow(t); }
  if (card && y !== undefined) scrollBy(0, card.getBoundingClientRect().top - y);
}

function setOut(p: Person, m: string, v: boolean) {
  const k = p + "_" + m; clearTimeout(timers[k]); delete timers[k];
  out[k] = v; dirty[k] = true; save(p, m, ctx.day, ta(p, m).value, hr(p, m).value); syncCopy(p, m);
}

// Marcar "fora": fecha logo o cartão, que passa a dizer "Almoçou fora"; tocar nele abre-o para escrever o que se comeu.
function markOut(ps: Person[], m: string, v: boolean) {
  const day = ctx.day;
  if (v) { (document.activeElement as HTMLElement | null)?.blur(); setOpen(null); }
  const old = ps.filter(p => !!out[p + "_" + m] !== v).map(p => [p, snap(p, m)] as const);
  for (const [p] of old) {
    setOut(p, m, v);
    const c = ta(p, m).closest(".meal")!; c.classList.remove("outpop"); if (v) { void (c as HTMLElement).offsetWidth; c.classList.add("outpop"); }
  }
  if (!v || !old.length) return;
  undoToast(ps.length > 1 ? `${cap(ate(m, 1))} os dois` : `${ctx.names[ps[0]]} ${ate(m, 0)}`, () => {
    for (const [p, s] of old) if (day === ctx.day) setOut(p, m, false); else restore(day, p, m, s); // no mesmo dia não mexe no que se escreveu entretanto
  });
}

// "Comemos juntos": um só cartão para os dois; o que se escreve nele grava-se nas duas refeições.
// Só arranca com as duas vazias, e nunca escreve por cima do que o outro entretanto escreveu.
let joint: { m: string; last: string } | null = null;
const sig = (p: Person, m: string) => JSON.stringify([ta(p, m).value, hr(p, m).value, !!skip[p + "_" + m]]);
function startJoint(m: string) {
  setOpen(null); const me = ctx.me;
  if (written(me, m) || written(other(me), m)) return;
  setOpen(ta(me, m).closest<HTMLElement>(".meal")); // abrir antes de juntar: um cartão escondido não tem posição e a página saltava
  joint = { m, last: sig(other(me), m) };
  ta(me, m).closest(".mrow")!.classList.add("joint"); showNames();
  if (out[me + "_" + m] || out[other(me) + "_" + m]) setOut(me, m, true); // já estava marcada como fora: fica para os dois
  ta(me, m).focus();
}
function endJoint() {
  const j = joint, me = ctx.me; if (!j) return;
  const k = me + "_" + j.m;
  if (timers[k]) { clearTimeout(timers[k]); delete timers[k]; save(me, j.m, ctx.day, ta(me, j.m).value, hr(me, j.m).value, "guardado", !!skip[k]); }
  joint = null; ta(me, j.m).closest(".mrow")!.classList.remove("joint"); showNames(); growAll();
}
function mirror(p: Person, m: string) {
  const o = other(p), k = p + "_" + m, ko = o + "_" + m; if (!joint || sig(o, m) !== joint.last) return;
  ta(o, m).value = ta(p, m).value; hr(o, m).value = hr(p, m).value; skip[ko] = !!skip[k]; out[ko] = !!out[k]; tmark(o, m); dirty[ko] = true;
  joint.last = sig(o, m);
  save(o, m, ctx.day, ta(o, m).value, hr(o, m).value, "guardado", skip[ko]); syncCopy(o, m);
}

// Desfazer: guarda como estava a refeição e volta a pô-la, mesmo que já se esteja noutro dia.
type Snap = { text: string; time: string; skip: boolean; out: boolean; photo?: string };
const snap = (p: Person, m: string): Snap => { const k = p + "_" + m; return { text: ta(p, m).value, time: hr(p, m).value, skip: !!skip[k], out: !!out[k], photo: photos[k] }; };
function restore(date: string, p: Person, m: string, s: Snap) {
  const k = p + "_" + m;
  if (s.photo) ctx.store.putPhoto({ date, p, m, data: s.photo, at: Date.now() }).catch(console.error);
  if (date !== ctx.day && !(s.text.trim() || s.time || s.skip || s.out || s.photo)) { noteSaved({ date, p, m }); ctx.store.del(date, p, m).catch(console.error); return; } // estava vazia
  if (date !== ctx.day) { const e: Entry = { date, p, m, text: s.text, time: s.time, skip: s.skip || undefined, out: s.out || undefined, at: Date.now() }; noteSaved(e); ctx.store.put(e).catch(console.error); return; }
  clearTimeout(timers[k]); delete timers[k];
  ta(p, m).value = s.text; hr(p, m).value = s.time; skip[k] = s.skip; out[k] = s.out; if (s.photo) photos[k] = s.photo; tmark(p, m); dirty[k] = true;
  save(p, m, date, s.text, s.time, "reposto", s.skip); syncCopy(p, m);
}

export function setShow(s: typeof ctx.show) {
  ctx.show = s;
  document.body.dataset.show = s;
  for (const k of ["a", "b", "both"]) $(`s-${k}`).setAttribute("aria-pressed", String(k === s));
  try { localStorage.setItem("show2", s); } catch {}
  showNames(); growAll(); drawWeek(); drawRest();
}

function copyLabel(p: Person, m: string) {
  const b = cp(p, m), n = ctx.names[other(p)];
  b.classList.remove("warn");
  b.innerHTML = `<span class="lg"></span><span class="sh"></span>`;
  (b.firstChild as HTMLElement).textContent = "Copiar para " + n;
  (b.lastChild as HTMLElement).textContent = "➜ " + n;
  b.setAttribute("aria-label", "Copiar para " + n);
}
function showNames() {
  for (const p of P) {
    $(`s-${p}`).innerHTML = (ctx.avatars[p] ? avatar(p) : "") + "<span></span>"; $(`s-${p}`).lastElementChild!.textContent = ctx.names[p];
    for (const [m, l] of M) {
      $(`pn-${p}-${m}`).textContent = joint?.m === m ? `${ctx.names[ctx.me]} e ${ctx.names[other(ctx.me)]}` : ctx.names[p];
      if (ready) syncCopy(p, m);
      hr(p, m).setAttribute("aria-label", `Hora do ${l.toLowerCase()} de ${ctx.names[p]}`);
      ta(p, m).setAttribute("aria-label", `${l} de ${ctx.names[p]}`);
      copyLabel(p, m);
    }
  }
}

function tmark(p: Person, m: string) { hr(p, m).classList.toggle("has", !!hr(p, m).value); }
function grow(t: HTMLTextAreaElement) { t.style.height = ""; if (t.value && t.offsetParent) /* escondido mede 0: acerta-se ao mostrar (growAll) */ t.style.height = Math.max(t.offsetHeight, t.scrollHeight + 2) + "px"; }
export const growAll = () => document.querySelectorAll("textarea").forEach(grow);

export function label() {
  const short = parse(ctx.day).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
  $("today").hidden = ctx.day === today();
  $("dlabel").textContent = ctx.day === today() ? "Hoje, " + short : ctx.day === addDayFrom(today(), -1) ? "Ontem, " + short
    : parse(ctx.day).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" });
}
const addDayFrom = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

const written = (p: Person, m: string) => !!(skip[p + "_" + m] || photos[p + "_" + m] || ta(p, m).value.trim() || hr(p, m).value);
const filled = (p: Person, m: string) => written(p, m) || !!out[p + "_" + m]; // "fora" sem texto também é um registo
// de quem é o botão ao lado do nome da refeição: em "Ambos" é dos dois, menos de quem não comeu
const heads = (m: string): Person[] => (ctx.show === "both" || joint ? P : [ctx.show]).filter(p => !skip[p + "_" + m]);
function syncCopy(p: Person, m: string) {
  cp(p, m).disabled = !ready || !filled(p, m);
  const k = p + "_" + m, card = ta(p, m).closest(".meal")!;
  card.classList.toggle("skip", !!skip[k]);
  card.classList.toggle("full", ready && !skip[k] && written(p, m)); // escrita: fechada mostra só hora e texto
  card.classList.toggle("empty", ready && !filled(p, m)); // vazio: só a caixa de texto
  const on = ready && !skip[k] && filled(p, m);
  card.classList.toggle("away", on && !!out[k] && !written(p, m)); // só "fora": fechada diz "Almoçou fora"
  $(`o-${p}-${m}`).hidden = !on || ctx.show !== "both" || !!joint; // em "Ambos", para mudar só um
  $(`o-${p}-${m}`).setAttribute("aria-pressed", String(!!out[k])); $(`ot-${p}-${m}`).hidden = !on || !out[k];
  $(`mo-${p}-${m}`).hidden = !on || !written(p, m) || !!joint;
  $(`r-${p}-${m}`).hidden = !on || p === ctx.me;
  const f = $(`fo-${m}`), ps = heads(m); f.hidden = !ready || !ps.length; f.setAttribute("aria-pressed", String(ps.length > 0 && ps.every(x => out[x + "_" + m])));
  $(`j-${m}`).hidden = !ready || !!joint || written("a", m) || written("b", m);
  $(`k-${p}-${m}`).hidden = !ready || filled(p, m) || !!photos[k]; // "Não comi" só com a refeição vazia
  $(`x-${p}-${m}`).hidden = !ready || !!skip[k] || !(ta(p, m).value.trim() || hr(p, m).value); // "Limpar" só com texto ou hora
  $(`pb-${p}-${m}`).hidden = !ready || !!skip[k] || !!photos[k];
  const box = $(`f-${p}-${m}`); box.hidden = !photos[k] || !!skip[k];
  const img = box.querySelector("img")!; if (photos[k] && img.getAttribute("src") !== photos[k]) img.src = photos[k];
  drawRest();
  grow(ta(p, m)); // a largura do texto muda com o cartão aberto ou fechado
}

function fill(p: Person, m: string, e: Entry | null) {
  const t = ta(p, m), h = hr(p, m), s = st(p, m), k = p + "_" + m;
  const focused = document.activeElement === t || document.activeElement === h;
  if (!focused && !dirty[k]) { t.value = e ? e.text : ""; h.value = e?.time || ""; skip[k] = !!e?.skip; out[k] = !!e?.out; grow(t); tmark(p, m); }
  if (!dirty[k]) { s.className = e?.at ? "done" : ""; s.textContent = e && e.at ? (e.skip ? "marcado às " : "escrito às ") + hm(e.at) : ""; }
  syncCopy(p, m);
}
function enable(on: boolean) { document.querySelectorAll<HTMLTextAreaElement | Hora24>("#grid textarea, #grid hora-24").forEach(t => (t.disabled = !on)); }

const OFF = "Sem ligação. O que escreveres fica no telemóvel e segue quando a internet voltar.";
let offT = 0, fresh: ((ok: boolean) => void) | null = null;
// Puxar para atualizar: grava o que falta e volta a pedir o mesmo dia, sem esvaziar nem fechar cartões.
// Acaba com true quando chegam os dados do servidor.
export const refreshDay = () => new Promise<boolean>(r => { flush(); fresh?.(false); fresh = r; subscribe(ready); });
export function subscribe(keep = false) {
  unsub?.(); unsubPh?.(); unsubPh = null; clearTimeout(offT);
  if (!keep) {
    ready = false; enable(false);
    // apagar as fotos do dia anterior ANTES de encher os cartões; senão ficam à vista até a internet responder
    for (const k in photos) delete photos[k];
    for (const p of P) for (const [m] of M) fill(p, m, null);
  }
  const myDay = ctx.day;
  const tm = offT = window.setTimeout(() => msg(OFF), 10000);
  // sem rede, um dia que nunca foi aberto não responde: deixa escrever na mesma
  setTimeout(() => { if (myDay === ctx.day && !ready && !navigator.onLine) { ready = true; enable(true); for (const p of P) for (const [m] of M) syncCopy(p, m); msg(OFF); } }, 1500);
  unsub = ctx.store.watchDay(myDay, (list, fromCache) => {
    if (myDay !== ctx.day) return;
    if (!fromCache) { clearTimeout(tm); msg(); noteDay(myDay, list); drawRings(); drawWeek(); fresh?.(true); fresh = null; }
    const by = new Map(list.map(e => [e.p + "_" + e.m, e]));
    if (!ready || keep) { ready = true; enable(true); }
    for (const p of P) for (const [m] of M) fill(p, m, by.get(p + "_" + m) ?? null);
  }, e => { clearTimeout(tm); console.error(e); msg("Sem acesso aos dados. Confirma que entraste com a conta certa."); enable(false); fresh?.(false); fresh = null; });
  unsubPh = ctx.store.watchPhotos(myDay, list => {
    if (myDay !== ctx.day) return;
    for (const k in photos) delete photos[k];
    for (const ph of list) photos[ph.p + "_" + ph.m] = ph.data;
    for (const p of P) for (const [m] of M) syncCopy(p, m);
  });
  watchWaterDay(keep);
  watchReactDay(keep);
  if (!keep) yesterday();
  drawRest();
}

const k1 = (date: string, p: Person, m: string) => `${date}_${p}_${m}`;
const k0 = (p: Person, m: string) => p + "_" + m;
const seq: Record<string, number> = {}; // só a última gravação mexe no estado do cartão
function save(p: Person, m: string, date: string, text: string, time: string, note = "guardado", sk = false) {
  // uma refeição só com foto também fica registada (texto vazio), para contar no dia
  const k = p + "_" + m, has = sk || !!(text.trim() || time || (date === ctx.day && (photos[k0(p, m)] || out[k])));
  if (date === ctx.day && (!has || sk)) out[k] = false;
  const e: Entry = { date, p, m, text: sk ? "" : text, time: sk ? "" : time, skip: sk || undefined, out: (date === ctx.day && out[k]) || undefined, at: Date.now() };
  const my = (seq[k] = (seq[k] ?? 0) + 1), mine = () => date === ctx.day && seq[k] === my && !timers[k];
  if (has && !sk && text.trim() && !recent.get(k1(date, p, m))?.text?.trim()) catDo("eat"); // refeição acabada de escrever: o gato também come
  const was = progress(p);
  noteSaved(has ? e : { date, p, m }); after(p, was); drawWeek(); noteState();
  const w = has ? ctx.store.put(e) : ctx.store.del(date, p, m);
  const show = (t: string) => { if (!mine()) return; delete dirty[k]; const s = st(p, m); s.className = has ? "ok" : ""; s.textContent = has ? `${t} ${hm(Date.now())}` : ""; };
  localOk(w).then(ok => { if (!ok) show("guardado no telemóvel"); }, () => {});
  w.then(() => show(note), err => {
    console.error(err); msg("Não foi possível guardar uma refeição. Confirma e escreve outra vez.");
    if (mine()) { delete dirty[k]; st(p, m).className = ""; st(p, m).textContent = "erro ao guardar"; }
  });
  if (joint?.m === m && p === ctx.me && date === ctx.day) mirror(p, m);
}

function showSug(p: Person, m: string) {
  const box = sg(p, m), list = suggestions(p, m, ta(p, m).value);
  box.dataset.p = p; box.dataset.m = m;
  box.replaceChildren(...list.map(t => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; return b; }));
  box.hidden = !list.length || !ready;
}

function edited(e: Event) {
  const t = ((e.target as HTMLElement).closest("hora-24") ?? e.target) as HTMLElement;
  if (e.type === "input" && t.tagName === "HORA-24") return; // a hora grava no "change"
  if (!(t instanceof HTMLTextAreaElement || t.tagName === "HORA-24") || !ready || !t.closest("#grid")) return;
  const p = t.dataset.p as Person, m = t.dataset.m!, k = p + "_" + m, date = ctx.day;
  if (t instanceof HTMLTextAreaElement) { grow(t); if (e.type === "input") showSug(p, m); } else tmark(p, m);
  dirty[k] = true; st(p, m).className = ""; st(p, m).textContent = "a escrever…";
  syncCopy(p, m);
  clearTimeout(timers[k]);
  timers[k] = window.setTimeout(() => { delete timers[k]; save(p, m, date, ta(p, m).value, hr(p, m).value); }, t.tagName === "HORA-24" ? 300 : 700);
}

// Copiar a refeição (texto e hora) para o outro: fica um documento separado, cada um edita o seu.
function onCopy(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".cp");
  if (!b || b.disabled) return;
  const p = b.dataset.p as Person, m = b.dataset.m!, o = other(p);
  const text = ta(p, m).value, time = hr(p, m).value, dest = ta(o, m), sk = !!skip[p + "_" + m];
  if (filled(o, m) && (dest.value !== text || hr(o, m).value !== time || !!skip[o + "_" + m] !== sk) && !b.classList.contains("warn")) {
    b.classList.add("warn"); b.textContent = "Substituir?";
    setTimeout(() => b.classList.contains("warn") && copyLabel(p, m), 4000);
    return;
  }
  const ko = o + "_" + m, old = filled(o, m) ? snap(o, m) : null, day = ctx.day;
  clearTimeout(timers[ko]); delete timers[ko];
  dest.value = sk ? "" : text; hr(o, m).value = sk ? "" : time; skip[ko] = sk; out[ko] = !sk && !!out[p + "_" + m]; grow(dest); tmark(o, m); dirty[ko] = true;
  const ph = photos[p + "_" + m];
  if (ph && !sk) photos[ko] = ph; // antes de gravar, para contar mesmo sem texto
  save(o, m, ctx.day, dest.value, hr(o, m).value, "copiado", sk);
  if (ph && !sk) { ctx.store.putPhoto({ date: ctx.day, p: o, m, data: ph, at: Date.now() }).catch(console.error); }
  syncCopy(o, m);
  if (old && (old.text !== dest.value || old.time !== hr(o, m).value || old.skip !== sk)) undoToast(`Refeição de ${ctx.names[o]} substituída`, () => restore(day, o, m, old));
  b.classList.remove("warn"); b.textContent = "Copiado"; setTimeout(() => copyLabel(p, m), 1500);
}

export function flush() {
  for (const k in timers) {
    clearTimeout(timers[k]); delete timers[k];
    const [p, m] = k.split("_") as [Person, string];
    if (dirty[k]) save(p, m, ctx.day, ta(p, m).value, hr(p, m).value, "guardado", !!skip[k]);
  }
}
// "Não comi" marca a refeição como saltada; "Desfazer" volta a deixá-la vazia. Grava logo.
function onSkip(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".skipb, .undo");
  if (!b || !ready) return;
  setSkip(b.dataset.p as Person, b.dataset.m!, b.classList.contains("skipb"));
}
function setSkip(p: Person, m: string, on: boolean) {
  const k = p + "_" + m;
  clearTimeout(timers[k]); delete timers[k];
  skip[k] = on; ta(p, m).value = ""; hr(p, m).value = ""; grow(ta(p, m)); tmark(p, m); dirty[k] = true;
  sg(p, m).hidden = true;
  save(p, m, ctx.day, "", "", on ? "marcado" : "guardado", on);
  syncCopy(p, m);
}
// "O resto não comi": a partir da hora de jantar, marca de uma vez as minhas refeições que ficaram vazias.
const missing = () => { const h = hiddenMeals(); return M.map(x => x[0]).filter(m => !h.has(m) && !filled(ctx.me, m)); };
function drawRest() {
  const h = new Date().getHours(), l = ready && ctx.day === today() && (h >= 19 || h < 5) && !joint && ctx.show !== other(ctx.me) ? missing() : [];
  $("restno").hidden = !l.length || l.length >= M.length - hiddenMeals().size; // sem nada escrito, não é "o resto"
}
function skipRest() {
  const day = ctx.day, me = ctx.me, old = missing().map(m => [m, snap(me, m)] as const); if (!ready || !old.length) return;
  setOpen(null);
  for (const [m] of old) setSkip(me, m, true);
  undoToast(old.length === 1 ? "1 refeição marcada" : `${old.length} refeições marcadas`, () => { for (const [m, s] of old) restore(day, me, m, s); });
}

// Semana do dia aberto: mostra quais ficaram por acabar (do escolhido, ou os meus em "Ambos") e salta para qualquer um.
function drawWeek() {
  const t = today(), p = ctx.show === "both" ? ctx.me : ctx.show, mon = addDayFrom(ctx.day, -((parse(ctx.day).getDay() + 6) % 7)), old = addDayFrom(t, -RANGE);
  $("week").innerHTML = ["S", "T", "Q", "Q", "S", "S", "D"].map((l, i) => {
    const d = addDayFrom(mon, i), n = M.filter(([m]) => recent.has(`${d}_${p}_${m}`)).length, miss = fullDay() - n;
    const s = d > t || d < old ? "" : miss <= 0 ? "Feito" : d === t ? "Hoje" : !recentReady ? "" : n ? `Falta${miss > 1 ? "m" : ""} ${miss}` : "Vazio";
    return `<button type="button" data-d="${d}" class="${d > t ? "fut" : ""}${d === t ? "now" : ""}" aria-pressed="${d === ctx.day}" aria-label="${parse(d).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" })}${s ? ", " + s : ""}">${l}<b>${parse(d).getDate()}</b><span>${s || "&nbsp;"}</span></button>`;
  }).join("");
}

// "Limpar": tira o texto e a hora e deixa o cartão aberto para escrever de novo. A foto e o "fora" têm os seus botões. Dá para desfazer.
function clearMeal(p: Person, m: string) {
  const day = ctx.day, k = p + "_" + m, both = joint?.m === m && p === ctx.me && sig(other(p), m) === joint.last;
  const old = (both ? [p, other(p)] : [p]).map(x => [x, snap(x, m)] as const);
  clearTimeout(timers[k]); delete timers[k];
  ta(p, m).value = ""; hr(p, m).value = ""; grow(ta(p, m)); tmark(p, m); sg(p, m).hidden = true; dirty[k] = true;
  save(p, m, day, "", ""); syncCopy(p, m);
  undoToast("Texto e hora apagados", () => { for (const [x, s] of old) restore(day, x, m, s); });
}
// Foto opcional: "Foto" abre a câmara ou a galeria; tocar na foto mostra-a grande; × tira-a.
function onPhoto(e: Event) {
  const t = e.target as HTMLElement;
  const add = t.closest<HTMLButtonElement>(".phb"), view = t.closest<HTMLButtonElement>(".phimg"), rm = t.closest<HTMLButtonElement>(".phx");
  if (add && ready) { phTarget = [add.dataset.p as Person, add.dataset.m!]; const i = $<HTMLInputElement>("phin"); i.value = ""; i.click(); }
  if (view) { const p = view.dataset.p as Person, m = view.dataset.m!; openPhoto(view, `${M.find(x => x[0] === m)![1]}, ${ctx.names[p]}`, hr(p, m).value); }
  if (rm) {
    const p = rm.dataset.p as Person, m = rm.dataset.m!, old = snap(p, m), day = ctx.day;
    delete photos[p + "_" + m]; syncCopy(p, m);
    ctx.store.delPhoto(ctx.day, p, m).catch(console.error);
    if (!filled(p, m)) save(p, m, ctx.day, "", ""); // era só a foto: a refeição volta a vazia
    undoToast("Foto tirada", () => restore(day, p, m, old));
  }
}
async function addPhoto() {
  const f = $<HTMLInputElement>("phin").files?.[0], tg = phTarget; if (!f || !tg) return;
  const [p, m] = tg, date = ctx.day, k = p + "_" + m, o = joint?.m === m && p === ctx.me ? other(p) : null; // foto dos dois
  st(p, m).className = ""; st(p, m).textContent = "a preparar foto…";
  try {
    const data = await shrink(f);
    const ph: Photo = { date, p, m, data, at: Date.now() };
    if (date === ctx.day) {
      const bare = !ta(p, m).value.trim() && !hr(p, m).value;
      photos[k] = data; if (o) photos[o + "_" + m] = data;
      syncCopy(p, m);
      if (bare) save(p, m, date, "", "");
    } else if (!(await ctx.store.range(date, date)).some(e => e.p === p && e.m === m)) ctx.store.put({ date, p, m, text: "", time: "", at: Date.now() }).catch(console.error);
    if (o) ctx.store.putPhoto({ ...ph, p: o }).catch(console.error);
    const ok = await localOk(ctx.store.putPhoto(ph), 6000);
    if (date === ctx.day) { st(p, m).className = "ok"; st(p, m).textContent = (ok ? "foto guardada " : "foto no telemóvel ") + hm(Date.now()); }
  } catch (err) { console.error(err); if (date === ctx.day) st(p, m).textContent = "não deu para guardar a foto"; }
}
// Esconder refeições (só neste telemóvel).
export function openMeals() {
  const h = hiddenMeals();
  $("mlist").innerHTML = M.map(([m, l]) => `<button type="button" class="mtog" data-m="${m}" aria-pressed="${!h.has(m)}"><span>${l}</span><i></i></button>`).join("");
  const d = $<HTMLDialogElement>("mdlg"); if (!d.open) d.showModal();
}
function applyHidden() {
  const h = hiddenMeals();
  document.querySelectorAll<HTMLElement>(".mrow[data-m]").forEach(s => (s.hidden = h.has(s.dataset.m!)));
  yesterday(); changed();
}

// Para a janela "Mais" (mealtools.ts): ler, mudar o texto, copiar só uma parte e passar a refeição para outro sítio.
export const mealText = (p: Person, m: string) => ta(p, m).value;
export const mealFilled = (p: Person, m: string) => filled(p, m) && !skip[p + "_" + m];
export function setMealText(p: Person, m: string, text: string) {
  const k = p + "_" + m; clearTimeout(timers[k]); delete timers[k];
  ta(p, m).value = text; dirty[k] = true; sg(p, m).hidden = true; save(p, m, ctx.day, text, hr(p, m).value); syncCopy(p, m);
}
// põe a refeição exatamente como "s", foto incluída
function putSnap(date: string, p: Person, m: string, s: Snap) {
  if (!s.photo && (date !== ctx.day || photos[p + "_" + m])) { if (date === ctx.day) delete photos[p + "_" + m]; ctx.store.delPhoto(date, p, m).catch(console.error); }
  restore(date, p, m, s);
}
const NONE: Snap = { text: "", time: "", skip: false, out: false };
export function copyTo(p: Person, m: string, text: string) {
  const o = other(p), day = ctx.day, old = snap(o, m); if (!ready) return;
  setOpen(null);
  putSnap(day, o, m, { ...old, text: text[0].toUpperCase() + text.slice(1), time: hr(p, m).value, skip: false, out: !!out[p + "_" + m] });
  undoToast(`Copiado para ${ctx.names[o]}`, () => putSnap(day, o, m, old));
}
export function moveMeal(p: Person, m: string, q: Person, n: string) {
  if (!ready) return;
  const day = ctx.day, from = snap(p, m), to = snap(q, n), swap = mealFilled(q, n);
  setOpen(null);
  putSnap(day, p, m, swap ? to : NONE); putSnap(day, q, n, from);
  const undoRx = moveReact(p, m, q, n), name = M.find(x => x[0] === n)![1];
  undoToast(swap ? "Refeições trocadas" : `Passou para ${name.toLowerCase()} de ${ctx.names[q]}`, () => { putSnap(day, p, m, from); putSnap(day, q, n, to); undoRx(); });
}

// Marcar de uma vez as minhas refeições que faltam num dia que já passou.
export function skipDay(date: string, ms: string[], redraw: () => void) {
  const p = ctx.me;
  for (const m of ms) { const e: Entry = { date, p, m, text: "", time: "", skip: true, at: Date.now() }; noteSaved(e); ctx.store.put(e).catch(err => { console.error(err); msg("Não foi possível guardar esse dia."); }); }
  drawWeek(); redraw();
  undoToast(ms.length === 1 ? "1 refeição marcada" : `${ms.length} refeições marcadas`, () => {
    for (const m of ms) { noteSaved({ date, p, m }); ctx.store.del(date, p, m).catch(console.error); }
    drawWeek(); redraw();
  });
}

// Aviso do dia anterior: ao passar o dia, lembra as refeições de ontem que ficaram por escrever (minhas).
let ydone = 0;
export async function yesterday() {
  const box = $("todoy"), id = ++ydone;
  if (!unsub) return; // ainda sem sessão
  if (ctx.day !== today()) { box.hidden = true; return; }
  const y = addDayFrom(today(), -1), me = ctx.me, h = hiddenMeals();
  // só avisa se o diário já tinha começado (registos meus nos últimos 30 dias); no primeiro dia não há aviso
  if (lastBefore[me] < addDayFrom(y, -30)) { box.hidden = true; return; }
  try {
    const list = (await ctx.store.range(y, y)).filter(e => e.p === me);
    if (id !== ydone || ctx.day !== today()) return;
    const have = new Set(list.map(e => e.m));
    const miss = M.filter(([m]) => !h.has(m) && !have.has(m));
    if (!miss.length) { box.hidden = true; return; }
    const names = miss.map(([m, l]) => `${m === "ce" ? "a" : "o"} ${l.toLowerCase()}`);
    const lst = names.length > 1 ? names.slice(0, -1).join(", ") + " e " + names.at(-1) : names[0];
    $("todot").textContent = `Ontem ficou por escrever ${lst}.`;
    $("todono").textContent = miss.length > 1 ? "Não comi nenhuma" : "Não comi";
    box.dataset.m = miss.map(x => x[0]).join(","); box.dataset.d = y; box.hidden = false;
  } catch (e) { console.error(e); }
}
// Responder sem sair de hoje: marca as refeições de ontem que faltavam como "Não comi".
function skipYesterday() {
  const box = $("todoy"), date = box.dataset.d!, p = ctx.me, ms = box.dataset.m!.split(","); ydone++;
  box.hidden = true;
  for (const m of ms) { const e: Entry = { date, p, m, text: "", time: "", skip: true, at: Date.now() }; noteSaved(e); ctx.store.put(e).catch(err => { console.error(err); msg("Não foi possível guardar o dia de ontem."); }); }
  drawWeek();
  undoToast(ms.length === 1 ? "Ontem ficou completo" : `${ms.length} refeições de ontem marcadas`, () => {
    Promise.all(ms.map(m => { noteSaved({ date, p, m }); return ctx.store.del(date, p, m); })).catch(console.error);
    drawWeek(); box.hidden = ctx.day !== today();
  });
}

function swipeTo(n: number) {
  buzz(); SFX.step(n); // no iPhone deslizar não vibra: o interruptor nativo só reage a um toque (ver feel.ts)
  const g = $("v-dia");
  g.classList.remove("swl", "swr"); void g.offsetWidth; g.classList.add(n > 0 ? "swl" : "swr");
  goTo(addDayFrom(ctx.day, n));
}
export function goTo(d: string) { flush(); setOpen(null); for (const k in dirty) delete dirty[k]; ctx.day = d; label(); subscribe(); changed(); }
