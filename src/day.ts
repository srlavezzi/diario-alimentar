// Separador Dia: refeições de cada um, com hora, copiar para o outro e sugestões.
import type { Entry, Person } from "./store";
import { $, M, P, other, ctx, hm, msg, enqueue, parse, iso, today, onCtx } from "./util";
import { suggestions } from "./suggest";
import { initWater, watchWaterDay } from "./water";

const ta = (p: Person, m: string) => $<HTMLTextAreaElement>(`t-${p}-${m}`);
const hr = (p: Person, m: string) => $<HTMLInputElement>(`h-${p}-${m}`);
const st = (p: Person, m: string) => $(`s-${p}-${m}`);
const cp = (p: Person, m: string) => $<HTMLButtonElement>(`c-${p}-${m}`);
const sg = (p: Person, m: string) => $(`g-${p}-${m}`);

let ready = false, unsub: (() => void) | null = null;
const timers: Record<string, number> = {}, dirty: Record<string, boolean> = {}, skip: Record<string, boolean> = {};

export function initDay() {
  $("grid").innerHTML = M.map(([m, l, ph]) =>
    `<section class="mrow"><h3>${l}</h3><div class="pair">` + P.map(p =>
      `<div class="card meal" data-p="${p}">` +
        `<div class="hd"><b class="pn" id="pn-${p}-${m}"></b><small id="s-${p}-${m}"></small></div>` +
        `<div class="ctl"><label class="tm" id="tm-${p}-${m}"><input type="time" id="h-${p}-${m}" data-p="${p}" data-m="${m}" disabled><span>Hora</span></label>` +
        `<button class="cp" id="c-${p}-${m}" data-p="${p}" data-m="${m}" disabled></button></div>` +
        `<textarea id="t-${p}-${m}" data-p="${p}" data-m="${m}" placeholder="${ph}" rows="2" disabled></textarea>` +
        `<div class="sug" id="g-${p}-${m}" hidden></div>` +
        `<button class="skipb" id="k-${p}-${m}" data-p="${p}" data-m="${m}" type="button">Não comi</button>` +
        `<div class="skipped"><span>Não comeu</span><button class="undo" data-p="${p}" data-m="${m}" type="button">Desfazer</button></div>` +
      `</div>`).join("") + `</div></section>`).join("");

  initWater();
  document.querySelectorAll<HTMLButtonElement>(".seg button").forEach(b => b.addEventListener("click", () => setShow(b.dataset.s as typeof ctx.show)));
  let saved: string | null = null; try { saved = localStorage.getItem("show2"); } catch {}
  setShow((saved as typeof ctx.show) || "both");

  $("v-dia").addEventListener("input", edited);
  $("v-dia").addEventListener("change", edited);
  $("v-dia").addEventListener("click", onCopy);
  $("grid").addEventListener("click", onSkip);
  $("v-dia").addEventListener("focusin", e => { const t = e.target; if (t instanceof HTMLTextAreaElement) showSug(t.dataset.p as Person, t.dataset.m!); });
  $("v-dia").addEventListener("focusout", e => { const t = e.target; if (t instanceof HTMLTextAreaElement) { const p = t.dataset.p as Person, m = t.dataset.m!; setTimeout(() => { if (document.activeElement !== t) sg(p, m).hidden = true; }, 200); } });
  // tocar numa sugestão não tira o foco da caixa
  $("grid").addEventListener("pointerdown", e => { if ((e.target as HTMLElement).closest(".sug button")) e.preventDefault(); });
  $("grid").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".sug button"); if (!b) return;
    const box = b.parentElement!, p = box.dataset.p as Person, m = box.dataset.m!, t = ta(p, m);
    t.value = b.textContent || ""; grow(t); t.focus();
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

export function setShow(s: typeof ctx.show) {
  ctx.show = s;
  document.body.dataset.show = s;
  for (const k of ["a", "b", "both"]) $(`s-${k}`).setAttribute("aria-pressed", String(k === s));
  try { localStorage.setItem("show2", s); } catch {}
  showNames(); growAll();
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
    $(`s-${p}`).textContent = ctx.names[p];
    for (const [m, l] of M) {
      $(`pn-${p}-${m}`).textContent = ctx.names[p];
      hr(p, m).setAttribute("aria-label", `Hora do ${l.toLowerCase()} de ${ctx.names[p]}`);
      ta(p, m).setAttribute("aria-label", `${l} de ${ctx.names[p]}`);
      copyLabel(p, m);
    }
  }
}

function tmark(p: Person, m: string) { $(`tm-${p}-${m}`).classList.toggle("has", !!hr(p, m).value); }
function grow(t: HTMLTextAreaElement) { t.style.height = ""; if (t.value) t.style.height = Math.max(t.offsetHeight, t.scrollHeight + 2) + "px"; }
const growAll = () => document.querySelectorAll("textarea").forEach(grow);

export function label() {
  const short = parse(ctx.day).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
  $("dlabel").textContent = ctx.day === today() ? "Hoje, " + short : ctx.day === addDayFrom(today(), -1) ? "Ontem, " + short
    : parse(ctx.day).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" });
}
const addDayFrom = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

const filled = (p: Person, m: string) => !!(skip[p + "_" + m] || ta(p, m).value.trim() || hr(p, m).value);
function syncCopy(p: Person, m: string) {
  cp(p, m).disabled = !ready || !filled(p, m);
  const k = p + "_" + m, card = ta(p, m).closest(".meal")!;
  card.classList.toggle("skip", !!skip[k]);
  $(`k-${p}-${m}`).hidden = !ready || filled(p, m); // "Não comi" só com a refeição vazia
}

function fill(p: Person, m: string, e: Entry | null) {
  const t = ta(p, m), h = hr(p, m), s = st(p, m), k = p + "_" + m;
  const focused = document.activeElement === t || document.activeElement === h;
  if (!focused && !dirty[k]) { t.value = e ? e.text : ""; h.value = e?.time || ""; skip[k] = !!e?.skip; grow(t); tmark(p, m); }
  if (!dirty[k]) { s.className = ""; s.textContent = e && e.at ? (e.skip ? "marcado às " : "escrito às ") + hm(e.at) : ""; }
  syncCopy(p, m);
}
function enable(on: boolean) { document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("#grid textarea, #grid .ctl input").forEach(t => (t.disabled = !on)); }

export function subscribe() {
  unsub?.(); ready = false; enable(false);
  for (const p of P) for (const [m] of M) fill(p, m, null);
  const myDay = ctx.day;
  const tm = setTimeout(() => msg("Sem ligação. O que escreveres grava quando a internet voltar."), 10000);
  unsub = ctx.store.watchDay(myDay, (list, fromCache) => {
    if (myDay !== ctx.day) return;
    if (!fromCache) { clearTimeout(tm); msg(); }
    const by = new Map(list.map(e => [e.p + "_" + e.m, e]));
    if (!ready) { ready = true; enable(true); }
    for (const p of P) for (const [m] of M) fill(p, m, by.get(p + "_" + m) ?? null);
  }, e => { clearTimeout(tm); console.error(e); msg("Sem acesso aos dados. Confirma que entraste com a conta certa."); enable(false); });
  watchWaterDay();
}

function save(p: Person, m: string, date: string, text: string, time: string, note = "guardado", sk = false) {
  const k = p + "_" + m, has = sk || !!(text.trim() || time);
  enqueue("log_" + date + "_" + k, () => (has ? ctx.store.put({ date, p, m, text: sk ? "" : text, time: sk ? "" : time, skip: sk || undefined, at: Date.now() }) : ctx.store.del(date, p, m))).then(() => {
    if (date === ctx.day) { delete dirty[k]; const s = st(p, m); s.className = "ok"; s.textContent = has ? `${note} ${hm(Date.now())}` : ""; }
  }, e => { console.error(e); if (date === ctx.day) { delete dirty[k]; st(p, m).textContent = "erro ao guardar"; } });
}

function showSug(p: Person, m: string) {
  const box = sg(p, m), list = suggestions(p, m, ta(p, m).value);
  box.dataset.p = p; box.dataset.m = m;
  box.replaceChildren(...list.map(t => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; return b; }));
  box.hidden = !list.length || !ready;
}

function edited(e: Event) {
  const t = e.target as HTMLElement;
  if (!(t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type === "time")) || !ready || !t.closest("#grid")) return;
  const p = t.dataset.p as Person, m = t.dataset.m!, k = p + "_" + m, date = ctx.day;
  if (t instanceof HTMLTextAreaElement) { grow(t); if (e.type === "input") showSug(p, m); } else tmark(p, m);
  dirty[k] = true; st(p, m).className = ""; st(p, m).textContent = "a escrever…";
  syncCopy(p, m);
  clearTimeout(timers[k]);
  timers[k] = window.setTimeout(() => { delete timers[k]; save(p, m, date, ta(p, m).value, hr(p, m).value); }, t instanceof HTMLInputElement ? 300 : 700);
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
  const ko = o + "_" + m;
  clearTimeout(timers[ko]); delete timers[ko];
  dest.value = sk ? "" : text; hr(o, m).value = sk ? "" : time; skip[ko] = sk; grow(dest); tmark(o, m); dirty[ko] = true;
  save(o, m, ctx.day, dest.value, hr(o, m).value, "copiado", sk);
  syncCopy(o, m);
  b.classList.remove("warn"); b.textContent = "Copiado ✓"; setTimeout(() => copyLabel(p, m), 1500);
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
  const p = b.dataset.p as Person, m = b.dataset.m!, k = p + "_" + m, on = b.classList.contains("skipb");
  clearTimeout(timers[k]); delete timers[k];
  skip[k] = on; ta(p, m).value = ""; hr(p, m).value = ""; grow(ta(p, m)); tmark(p, m); dirty[k] = true;
  sg(p, m).hidden = true;
  save(p, m, ctx.day, "", "", on ? "marcado" : "guardado", on);
  syncCopy(p, m);
}
export function goTo(d: string) { flush(); for (const k in dirty) delete dirty[k]; ctx.day = d; label(); subscribe(); }
