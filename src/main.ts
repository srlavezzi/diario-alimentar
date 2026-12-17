import "./style.css";
import type { Entry, Names, Person, Store } from "./store";
import { firebaseStore } from "./firebase-store";
import { demoStore } from "./demo-store";

const M: [string, string, string][] = [
  ["pa", "Pequeno-almoço", "Ex.: 1 iogurte natural, 30 g de aveia, 1 banana"],
  ["al", "Almoço", "Ex.: sopa de legumes, frango grelhado, arroz, salada"],
  ["la", "Lanche", "Ex.: 1 maçã, 2 tostas integrais com queijo fresco"],
  ["ja", "Jantar", "Ex.: peixe ao forno, batata cozida, brócolos"],
  ["ce", "Ceia", "Ex.: chá, 1 iogurte"],
];
const P: Person[] = ["a", "b"];
const other = (p: Person): Person => (p === "a" ? "b" : "a");
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ta = (p: Person, m: string) => $<HTMLTextAreaElement>(`t-${p}-${m}`);
const hr = (p: Person, m: string) => $<HTMLInputElement>(`h-${p}-${m}`);
const st = (p: Person, m: string) => $(`s-${p}-${m}`);
const cp = (p: Person, m: string) => $<HTMLButtonElement>(`c-${p}-${m}`);

const store: Store = new URLSearchParams(location.search).has("demo") ? demoStore() : firebaseStore();

let names: Names = { a: "Ele", b: "Ela" };
let ready = false, unsub: (() => void) | null = null, weekText = "";
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const hm = (ts: number) => { const d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
let day = iso(new Date());
const timers: Record<string, number> = {}, queue: Record<string, Promise<unknown>> = {}, dirty: Record<string, boolean> = {};

// Uma linha por refeição, com um cartão por pessoa: em "Ambos" ficam lado a lado.
$("grid").innerHTML = `<h2 id="who"></h2>` + M.map(([m, l, ph]) =>
  `<section class="mrow"><h3>${l}</h3><div class="pair">` + P.map(p =>
    `<div class="meal" data-p="${p}">` +
      `<div class="hd"><b class="pn" id="pn-${p}-${m}"></b><small id="s-${p}-${m}"></small></div>` +
      `<div class="ctl"><label class="tm" id="tm-${p}-${m}"><input type="time" id="h-${p}-${m}" data-p="${p}" data-m="${m}" disabled><span>Hora</span></label>` +
      `<button class="cp" id="c-${p}-${m}" data-p="${p}" data-m="${m}" disabled></button></div>` +
      `<textarea id="t-${p}-${m}" data-p="${p}" data-m="${m}" placeholder="${ph}" rows="2" disabled></textarea>` +
    `</div>`).join("") + `</div></section>`).join("");

function copyLabel(p: Person, m: string) {
  const b = cp(p, m), n = names[other(p)];
  b.classList.remove("warn");
  b.innerHTML = `<span class="lg"></span><span class="sh"></span>`;
  (b.firstChild as HTMLElement).textContent = "Copiar para " + n;
  (b.lastChild as HTMLElement).textContent = "➜ " + n;
  b.setAttribute("aria-label", "Copiar para " + n);
}
function showNames() {
  for (const p of P) {
    $(`s-${p}`).textContent = names[p];
    for (const [m, l] of M) {
      $(`pn-${p}-${m}`).textContent = names[p];
      hr(p, m).setAttribute("aria-label", `Hora do ${l.toLowerCase()} de ${names[p]}`);
      ta(p, m).setAttribute("aria-label", `${l} de ${names[p]}`);
      copyLabel(p, m);
    }
  }
  const s = $("grid").dataset.show as string;
  $("who").textContent = s === "a" || s === "b" ? names[s] : "";
}

function setShow(s: string) {
  $("grid").dataset.show = s;
  for (const k of ["a", "b", "both"]) $(`s-${k}`).setAttribute("aria-pressed", String(k === s));
  try { localStorage.setItem("show2", s); } catch {}
  showNames();
  document.querySelectorAll("textarea").forEach(grow);
}
let savedShow: string | null = null; try { savedShow = localStorage.getItem("show2"); } catch {}
setShow(savedShow || "both");
document.querySelectorAll<HTMLButtonElement>(".seg button").forEach(b => b.addEventListener("click", () => setShow(b.dataset.s!)));

function tmark(p: Person, m: string) { $(`tm-${p}-${m}`).classList.toggle("has", !!hr(p, m).value); }
function grow(t: HTMLTextAreaElement) {
  t.style.height = "";
  if (t.value) t.style.height = Math.max(t.offsetHeight, t.scrollHeight + 2) + "px";
}

const growAll = () => document.querySelectorAll("textarea").forEach(grow);
document.fonts?.ready.then(growAll);
addEventListener("resize", growAll);

function msg(t = "") { $("msg").textContent = t; $("msg").classList.toggle("on", !!t); }
function label() {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const d = parse(day), short = d.toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
  $("dlabel").textContent = day === iso(new Date()) ? "Hoje, " + short : day === iso(y) ? "Ontem, " + short
    : d.toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" });
}

const filled = (p: Person, m: string) => !!(ta(p, m).value.trim() || hr(p, m).value);
function syncCopy(p: Person, m: string) { cp(p, m).disabled = !ready || !filled(p, m); }

function fill(p: Person, m: string, e: Entry | null) {
  const t = ta(p, m), h = hr(p, m), s = st(p, m), k = p + "_" + m;
  const focused = document.activeElement === t || document.activeElement === h;
  if (!focused && !dirty[k]) { t.value = e ? e.text : ""; h.value = e?.time || ""; grow(t); tmark(p, m); }
  if (!dirty[k]) { s.className = ""; s.textContent = e && e.at ? "escrito às " + hm(e.at) : ""; }
  syncCopy(p, m);
}
function enable(on: boolean) { document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea,.ctl input").forEach(t => (t.disabled = !on)); }

function subscribe() {
  unsub?.(); ready = false; enable(false);
  for (const p of P) for (const [m] of M) fill(p, m, null);
  const myDay = day;
  const tm = setTimeout(() => msg("Sem ligação. O que escreveres grava quando a internet voltar."), 10000);
  unsub = store.watchDay(myDay, (list, fromCache) => {
    if (myDay !== day) return;
    if (!fromCache) { clearTimeout(tm); msg(); }
    const by = new Map(list.map(e => [e.p + "_" + e.m, e]));
    if (!ready) { ready = true; enable(true); }
    for (const p of P) for (const [m] of M) fill(p, m, by.get(p + "_" + m) ?? null);
  }, e => { clearTimeout(tm); console.error(e); msg("Sem acesso aos dados. Confirma que entraste com a conta certa."); enable(false); });
}

function save(p: Person, m: string, date: string, text: string, time: string, note = "guardado") {
  const k = p + "_" + m;
  const run = () => (text.trim() || time ? store.put({ date, p, m, text, time, at: Date.now() }) : store.del(date, p, m));
  queue[k] = (queue[k] || Promise.resolve()).then(run).then(() => {
    if (date === day) { delete dirty[k]; const s = st(p, m); s.className = "ok"; s.textContent = text.trim() || time ? `${note} ${hm(Date.now())}` : ""; }
  }, e => { console.error(e); if (date === day) { delete dirty[k]; st(p, m).textContent = "erro ao guardar"; } });
}

function edited(e: Event) {
  const t = e.target as HTMLElement;
  if (!(t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type === "time")) || !ready) return;
  const p = t.dataset.p as Person, m = t.dataset.m!, k = p + "_" + m, date = day;
  if (t instanceof HTMLTextAreaElement) grow(t); else tmark(p, m);
  dirty[k] = true; st(p, m).className = ""; st(p, m).textContent = "a escrever…";
  syncCopy(p, m);
  clearTimeout(timers[k]);
  timers[k] = window.setTimeout(() => { delete timers[k]; save(p, m, date, ta(p, m).value, hr(p, m).value); }, t instanceof HTMLInputElement ? 300 : 700);
}
document.addEventListener("input", edited);
document.addEventListener("change", edited);

// Copiar a refeição (texto e hora) para o outro: fica um documento separado, cada um edita o seu.
document.addEventListener("click", e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".cp");
  if (!b || b.disabled) return;
  const p = b.dataset.p as Person, m = b.dataset.m!, o = other(p);
  const text = ta(p, m).value, time = hr(p, m).value, dest = ta(o, m);
  if (filled(o, m) && (dest.value !== text || hr(o, m).value !== time) && !b.classList.contains("warn")) {
    b.classList.add("warn"); b.textContent = "Substituir?";
    setTimeout(() => b.classList.contains("warn") && copyLabel(p, m), 4000);
    return;
  }
  const ko = o + "_" + m;
  clearTimeout(timers[ko]); delete timers[ko];
  dest.value = text; hr(o, m).value = time; grow(dest); tmark(o, m); dirty[ko] = true;
  save(o, m, day, text, time, "copiado");
  syncCopy(o, m);
  b.classList.remove("warn"); b.textContent = "Copiado ✓"; setTimeout(() => copyLabel(p, m), 1500);
});

function flush() {
  for (const k in timers) {
    clearTimeout(timers[k]); delete timers[k];
    const [p, m] = k.split("_") as [Person, string];
    if (dirty[k]) save(p, m, day, ta(p, m).value, hr(p, m).value);
  }
}
function goTo(d: string) { flush(); for (const k in dirty) delete dirty[k]; day = d; label(); subscribe(); }
$("prev").addEventListener("click", () => { const d = parse(day); d.setDate(d.getDate() - 1); goTo(iso(d)); });
$("next").addEventListener("click", () => { const d = parse(day); d.setDate(d.getDate() + 1); goTo(iso(d)); });
$("today").addEventListener("click", () => goTo(iso(new Date())));
addEventListener("pagehide", flush);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flush();
  else if (started) label();
});

const dlg = $<HTMLDialogElement>("dlg");
$("names").addEventListener("click", () => { $<HTMLInputElement>("na").value = names.a; $<HTMLInputElement>("nb").value = names.b; dlg.showModal(); });
$("ncancel").addEventListener("click", () => dlg.close());
$("nf").addEventListener("submit", e => {
  e.preventDefault();
  names = { a: $<HTMLInputElement>("na").value.trim() || "Pessoa 1", b: $<HTMLInputElement>("nb").value.trim() || "Pessoa 2" };
  dlg.close(); showNames();
  store.setNames(names).catch(() => msg("Não foi possível guardar os nomes."));
});

$("wk").addEventListener("click", async () => {
  const d = parse(day); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return iso(x); });
  const long = (s: string) => parse(s).toLocaleDateString("pt-PT", { day: "numeric", month: "long" });
  $("wk").textContent = "A carregar…";
  try {
    const by = new Map((await store.week(days[0], days[6])).map(e => [`${e.date}_${e.p}_${e.m}`, e]));
    let out = `Semana de ${long(days[0])} a ${long(days[6])}\n`;
    for (const p of P) {
      out += `\n=== ${names[p]} ===\n`;
      for (const dd of days) {
        const rows = M.map(([m, l]) => {
          const e = by.get(`${dd}_${p}_${m}`);
          return e ? `  ${l}${e.time ? ` (${e.time})` : ""}: ${e.text.replace(/\n+/g, "; ") || "—"}` : "";
        }).filter(Boolean);
        out += `\n${parse(dd).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "short" })}\n` + (rows.length ? rows.join("\n") : "  (sem registos)") + "\n";
      }
    }
    weekText = out; $("wout").textContent = out; $("wout").hidden = false; $("copy").hidden = false;
  } catch (e) { console.error(e); msg("Não foi possível carregar a semana."); }
  $("wk").textContent = "Ver semana";
});
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(weekText); $("copy").textContent = "Copiado"; }
  catch { $("copy").textContent = "Seleciona e copia à mão"; }
  setTimeout(() => ($("copy").textContent = "Copiar texto"), 2000);
});

$("gin").addEventListener("click", () => store.signIn().catch(e => { console.error(e); msg("Não foi possível entrar. Tenta outra vez."); }));
$("out").addEventListener("click", () => store.signOut());

let started = false;
store.onUser(email => {
  $("login").hidden = !!email; $("app").hidden = !email; $("bar").hidden = !email; $("out").hidden = !email;
  if (email && !started) { started = true; label(); store.watchNames(n => { names = n; showNames(); }); subscribe(); }
  if (!email && started) { unsub?.(); unsub = null; started = false; }
});

if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});
