import "./style.css";
import "./css/extra.css";
import type { Store } from "./store";
import { firebaseStore } from "./firebase-store";
import { demoStore } from "./demo-store";
import { $, changed, ctx, msg, onCtx, sendFile, today } from "./util";
import { initDay, label, subscribe, goTo, flush, growAll, yesterday } from "./day";
import { initMonth, loadMonth } from "./month";
import { initBody, watchBodyData } from "./body";
import { clearHist, initHealth, watchHealthData } from "./health";
import { initSleep } from "./sleep";
import { initShop, watchShopData } from "./shop";
import { initPill, watchPillData } from "./pill";
import { initReport, watchNextData, drawNext } from "./report";
import { loadSuggest } from "./suggest";
import { applyLook, initLook } from "./look";
import { drawSpecial, initDates, watchDates } from "./dates";
import { festBye, festExtra, festNames, forgetFest } from "./special";
import { initReact } from "./react";
import { drawRings } from "./ring";
import { initSearch } from "./search";
import { drawTab, initProfile, watchAvatars } from "./profile";
import { initPull } from "./pull";
import { initRestore } from "./backup";
import { initMarket } from "./market";
import { initFeel } from "./feel";
import { initSky } from "./sky";
import { initSettings } from "./settings";
import { initTools } from "./mealtools";
import { initNotify, noteState, startNotify, stopNotify } from "./notify";

const store: Store = new URLSearchParams(location.search).has("demo") ? demoStore() : firebaseStore();
ctx.store = store;

const VIEWS: Record<string, string> = { dia: "Hoje", mes: "Mês", compras: "Compras", consulta: "Consulta", perfil: "Perfil" };

initLook();
initSky();
initDay();
initReact();
initDates();
initMonth(d => { location.hash = "#dia"; goTo(d); });
initBody();
initHealth();
initSleep();
initShop();
initPill();
initMarket();
initRestore();
initReport();
initProfile(); onCtx(drawTab);
initSearch(d => { location.hash = "#dia"; goTo(d); });
initPull();
initFeel();
initSettings();
initTools();
initNotify();

function route() {
  const v = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : "dia";
  if (document.body.dataset.view === "dia" && v !== "dia") flush();
  const ks = Object.keys(VIEWS), from = ks.indexOf(document.body.dataset.view ?? ""), to = ks.indexOf(v);
  document.body.dataset.view = v;
  if (started && from !== to) { const el = $("v-" + v); el.classList.remove("vl", "vr"); void el.offsetWidth; el.classList.add(to > from ? "vl" : "vr"); setTimeout(() => el.classList.remove("vl", "vr"), 260); }
  $("title").textContent = v === "dia" ? "Diário" : VIEWS[v]; drawSpecial();
  document.querySelectorAll<HTMLAnchorElement>("#tabs a").forEach(a => a.toggleAttribute("aria-current", a.dataset.v === v));
  if (v === "mes") loadMonth();
  if (v === "consulta") drawNext();
  if (v === "dia") { label(); growAll(); }
  scrollTo(0, 0);
}
addEventListener("hashchange", route);
// Ao abrir, sempre no Dia. Só um recarregar a meio (versão nova, puxar) fica onde estava.
if (location.hash && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type !== "reload") history.replaceState(null, "", location.pathname + location.search);
// Tocar numa notificação com a app fechada abre logo o separador dela.
const ir = new URLSearchParams(location.search).get("ir");
if (ir !== null) { const q = new URLSearchParams(location.search); q.delete("ir"); history.replaceState(null, "", location.pathname + (q.size ? "?" + q : "") + (ir in VIEWS ? "#" + ir : "")); }
// O iPhone deixa a app parada em vez de a fechar: ao fim de 15 minutos fora conta como aberta de novo. Menos do que isso não, para não sair das compras a meio.
let leftAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  if (!started || !leftAt || Date.now() - leftAt < 15 * 60e3 || document.querySelector("dialog[open]")) return;
  if (document.body.dataset.view !== "dia") location.hash = "#dia";
  if (ctx.day !== today()) goTo(today());
});

const dlg = $<HTMLDialogElement>("dlg");
for (const id of ["names", "names2"]) $(id).addEventListener("click", () => { $<HTMLDialogElement>("pfdlg").close(); $<HTMLInputElement>("na").value = ctx.names.a; $<HTMLInputElement>("nb").value = ctx.names.b; dlg.showModal(); });
$("ncancel").addEventListener("click", () => dlg.close());
$("nf").addEventListener("submit", e => {
  e.preventDefault();
  ctx.names = { ...ctx.names, a: $<HTMLInputElement>("na").value.trim() || "Pessoa 1", b: $<HTMLInputElement>("nb").value.trim() || "Pessoa 2" };
  dlg.close(); changed();
  store.setNames(ctx.names).catch(() => msg("Não foi possível guardar os nomes."));
});

$("gin").addEventListener("click", () => store.signIn().catch(e => { console.error(e); msg("Não foi possível entrar. Tenta outra vez."); }));
$("out").addEventListener("click", async () => { $<HTMLDialogElement>("odlg").close(); try { localStorage.removeItem("hello"); } catch {} helloOk = false; forgetFest(); clearHist(); await stopNotify(); store.signOut(); });

// Cópia de segurança: junta tudo num ficheiro e só depois se escolhe onde o guardar.
let copyFile: Blob | null = null;
$("backup").addEventListener("click", async () => {
  $<HTMLDialogElement>("cdlg").showModal();
  const t = $("ctext"), b = $<HTMLButtonElement>("csave");
  copyFile = null; b.disabled = true; t.textContent = "A juntar tudo…";
  try {
    const d = await store.exportAll(), n = (k: string) => Object.keys(d[k] ?? {}).length;
    copyFile = new Blob([JSON.stringify({ app: "diario-alimentar", savedAt: new Date().toISOString(), ...d })], { type: "application/json" });
    t.textContent = `Pronta: ${n("log")} refeições, ${n("water")} registos de água, ${n("body")} medições e ${Object.keys(d.photo ?? {}).filter(k => !k.startsWith("avatar")).length} fotos (${(copyFile.size / 1e6).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} MB).`;
    b.disabled = false;
  } catch (e) { console.error(e); t.textContent = "Não foi possível fazer a cópia. Confirma que tens internet."; }
});
$("csave").addEventListener("click", () => { if (copyFile) sendFile(copyFile, `diario-alimentar_copia_${today()}.json`); });
$("cclose").addEventListener("click", () => $<HTMLDialogElement>("cdlg").close());

// Abertura: a animação está no style.css; sai quando acaba e já se sabe quem entrou. Um toque salta-a.
const splash = document.getElementById("splash"), CALM = matchMedia("(prefers-reduced-motion:reduce)").matches;
function openSplash() { if (!splash || splash.classList.contains("bye")) return; splash.classList.add("bye"); setTimeout(() => splash.remove(), festBye()); }
let known = false;
function endSplash() { if (known) return; known = true; setTimeout(openSplash, Math.max(0, (CALM ? 500 : 1650) + festExtra - (performance.now() - ((window as any).sp0 ?? 0)))); }
splash?.addEventListener("click", () => { if (known) openSplash(); });
onCtx(() => { if (started && helloOk) try { localStorage.setItem("hello", ctx.names[ctx.me]); } catch {} if (started && helloOk) festNames(); });

let helloOk = false; // só depois de saber quem sou e os nomes verdadeiros
let started = false, stops: (() => void)[] = [];
store.onUser(email => {
  endSplash();
  $("login").hidden = !!email;
  for (const id of ["tabs", "daybar", "more", "find"]) $(id).hidden = !email;
  document.body.classList.toggle("in", !!email);
  if (email && !started) {
    started = true;
    route();
    let named = false, who = false;
    // sem rede não dá para perguntar quem é: usa o que ficou da última vez
    const e = email.toLowerCase(), setMe = (p: "a" | "b") => { ctx.me = p; document.body.dataset.me = p; changed(); yesterday(); };
    try { if (localStorage.getItem("me:" + e) === "b") setMe("b"); } catch {}
    store.getPeople().then(pp => {
      const p = pp.b?.toLowerCase() === e ? "b" : "a";
      who = true; helloOk = named; setMe(p); try { localStorage.setItem("me:" + e, p); } catch {}
    }).catch(console.error);
    store.watchNames(n => { ctx.names = n; named = true; helloOk = who; changed(); });
    watchNextData();
    watchDates();
    store.watchLook(l => { applyLook(l); changed(); });
    store.watchGoals(g => { ctx.goals = g; changed(); });
    subscribe();
    stops = [watchBodyData(), watchShopData(), watchAvatars(), watchHealthData(), watchPillData()];
    loadSuggest().then(() => { yesterday(); drawRings(); noteState(); });
    startNotify();
  }
  if (!email && started) { stops.forEach(f => f()); started = false; }
});

// Ao voltar à app noutro dia, "Hoje" passa a ser o dia novo e as sugestões atualizam.
let lastDay = today();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !started) return;
  if (today() === lastDay) return;
  if (ctx.day === lastDay) goTo(today());
  lastDay = today(); drawSpecial();
  loadSuggest().then(yesterday); // só uma vez por dia: reler 120 dias cada vez que a app abre gastava leituras
});

if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});

// Sem zoom no iPhone: o Safari ignora "user-scalable=no", por isso bloqueia-se o gesto de beliscar.
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, e => e.preventDefault(), { passive: false });

// Com uma janela aberta, a página de trás não desliza: só se deixa deslizar o que tem scroll dentro da janela.
document.addEventListener("touchmove", e => {
  const d = document.querySelector("dialog[open]") && ((e.target as Element).closest?.("dialog[open]") ?? document.querySelector("dialog[open]")); if (!d || !e.cancelable) return;
  for (let el = e.target as Element | null; el && d.contains(el); el = el.parentElement)
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
  e.preventDefault();
}, { passive: false });
