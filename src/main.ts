import "./style.css";
import type { Store } from "./store";
import { firebaseStore } from "./firebase-store";
import { demoStore } from "./demo-store";
import { $, changed, ctx, msg, today } from "./util";
import { initDay, label, subscribe, goTo, flush } from "./day";
import { initMonth, loadMonth } from "./month";
import { initBody, watchBodyData } from "./body";
import { initShop, watchShopData } from "./shop";
import { initReport, watchNextData, drawNext } from "./report";
import { loadSuggest } from "./suggest";

const store: Store = new URLSearchParams(location.search).has("demo") ? demoStore() : firebaseStore();
ctx.store = store;

const VIEWS: Record<string, string> = { dia: "Hoje", mes: "Mês", peso: "Peso", compras: "Compras", consulta: "Consulta" };

initDay();
initMonth(d => { location.hash = "#dia"; goTo(d); });
initBody();
initShop();
initReport();

function route() {
  const v = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : "dia";
  if (document.body.dataset.view === "dia" && v !== "dia") flush();
  document.body.dataset.view = v;
  $("title").textContent = v === "dia" ? "Diário" : VIEWS[v];
  document.querySelectorAll<HTMLAnchorElement>("#tabs a").forEach(a => a.toggleAttribute("aria-current", a.dataset.v === v));
  if (v === "mes") loadMonth();
  if (v === "consulta") drawNext();
  if (v === "dia") label();
  try { localStorage.setItem("view", v); } catch {}
  scrollTo(0, 0);
}
addEventListener("hashchange", route);
if (!location.hash) { let v: string | null = null; try { v = localStorage.getItem("view"); } catch {} if (v && v in VIEWS) history.replaceState(null, "", location.pathname + location.search + "#" + v); }

const dlg = $<HTMLDialogElement>("dlg");
$("more").addEventListener("click", () => $<HTMLDialogElement>("odlg").showModal());
$("names").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); $<HTMLInputElement>("na").value = ctx.names.a; $<HTMLInputElement>("nb").value = ctx.names.b; dlg.showModal(); });
$("ncancel").addEventListener("click", () => dlg.close());
$("nf").addEventListener("submit", e => {
  e.preventDefault();
  ctx.names = { a: $<HTMLInputElement>("na").value.trim() || "Pessoa 1", b: $<HTMLInputElement>("nb").value.trim() || "Pessoa 2" };
  dlg.close(); changed();
  store.setNames(ctx.names).catch(() => msg("Não foi possível guardar os nomes."));
});

$("gin").addEventListener("click", () => store.signIn().catch(e => { console.error(e); msg("Não foi possível entrar. Tenta outra vez."); }));
$("out").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); store.signOut(); });

let started = false, stops: (() => void)[] = [];
store.onUser(email => {
  $("login").hidden = !!email;
  for (const id of ["tabs", "daybar", "more"]) $(id).hidden = !email;
  document.body.classList.toggle("in", !!email);
  if (email && !started) {
    started = true;
    route();
    store.getPeople().then(pp => {
      const e = email.toLowerCase();
      ctx.me = pp.b?.toLowerCase() === e ? "b" : "a";
      document.body.dataset.me = ctx.me; changed();
    }).catch(console.error);
    store.watchNames(n => { ctx.names = n; changed(); });
    watchNextData();
    store.watchGoals(g => { ctx.goals = g; changed(); });
    subscribe();
    stops = [watchBodyData(), watchShopData()];
    loadSuggest();
  }
  if (!email && started) { stops.forEach(f => f()); started = false; }
});

// Ao voltar à app noutro dia, "Hoje" passa a ser o dia novo e as sugestões atualizam.
let lastDay = today();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !started) return;
  if (today() === lastDay) return;
  if (ctx.day === lastDay) goTo(today());
  lastDay = today();
  loadSuggest(); // só uma vez por dia: reler 120 dias cada vez que a app abre gastava leituras
});

if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});

// Sem zoom no iPhone: o Safari ignora "user-scalable=no", por isso bloqueia-se o gesto de beliscar.
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
