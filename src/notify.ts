// Notificações: cada um liga no seu telemóvel e escolhe o que quer receber. Quem envia é o programa da pasta push/.
import type { Next, Person } from "./store";
import type { Hora24 } from "./time24";
import "./time24";
import { $, M, P, ctx, esc, hiddenMeals, liters, onCtx, other, toast, today, undoToast } from "./util";
import { recent } from "./suggest";
import { waterToday } from "./water";
import { nextVisit } from "./report";
import { pushDates } from "./dates";
import { PUSH_KEY, PUSH_URL } from "./push-config";

type Own = { t: string; at: string; days: number[]; on: boolean };
type Prefs = { water: { on: boolean; from: number; to: number; every: number }; meals: { on: boolean; at: string }; visit: boolean; dates: boolean; react: boolean; shop: boolean; own: Own[] };
type Kind = "water" | "meals" | "visit" | "dates" | "react" | "shop" | "own";
let prefs: Prefs = { water: { on: false, from: 10, to: 20, every: 2 }, meals: { on: false, at: "21:30" }, visit: true, dates: true, react: true, shop: false, own: [] };
let sub: PushSubscription | null = null, busy = false, show: Kind = "water", days = [0, 1, 2, 3, 4, 5, 6], note = "";
const demo = new URLSearchParams(location.search).has("demo");
export const hasPush = !!PUSH_URL || demo;
const KEY = "avisos"; // o que ficou escolhido, para a página abrir logo certa
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
const can = () => demo || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);

async function call(body: object, keepalive = false): Promise<any> {
  if (demo) { ((window as any).__push ??= []).push(body); return { any: true, sent: 1, prefs: (body as any).prefs ?? prefs, on: !!sub }; }
  const token = await ctx.store.idToken(); if (!token || !PUSH_URL) throw new Error("sem sessão");
  const r = await fetch(PUSH_URL, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive });
  if (!r.ok) throw new Error("avisos " + r.status);
  return r.json();
}

// ---- como vai o dia: só segue quando muda, e só se um dos dois tiver notificações ligadas
let lastSent = "", stateT = 0, skipDay = "";
const missing = (p: Person) => { const h = hiddenMeals(), t = today(); return M.filter(([m]) => m !== "ce" && !h.has(m) && !recent.has(`${t}_${p}_${m}`)).map(([, l]) => l.toLowerCase()); };
function state() {
  const one = (p: Person) => { const w = waterToday(p); return { ...("at" in w ? { ml: w.ml, goal: w.goal, at: w.at } : {}), ...(recent.size ? { miss: missing(p) } : {}) }; };
  return { op: "state", day: today(), a: one("a"), b: one("b"), next: nextVisit() as Next | undefined, dates: pushDates() };
}
function sendState(leaving = false) {
  clearTimeout(stateT); stateT = 0;
  if (!hasPush || !document.body.classList.contains("in") || !navigator.onLine || skipDay === today()) return;
  const s = state(), k = JSON.stringify(s); if (k === lastSent) return;
  lastSent = k;
  call(s, leaving).then(r => { if (r.any === false && !sub) skipDay = today(); }, () => { lastSent = ""; });
}
export function noteState() { if (!stateT) stateT = window.setTimeout(sendState, 4000); }
// avisar o outro na hora: reagi à refeição dele, ou juntei compras
export function tell(kind: "react" | "shop", t: string, b: string) { if (hasPush) call({ op: "event", kind, t, b }).catch(() => {}); }

export const pushOn = () => !!sub;
export const sendPill = (x: object) => call({ op: "pill", ...x });

// ---- ligar e desligar
const reg = () => navigator.serviceWorker.ready;
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function turnOn() {
  busy = true; note = ""; draw();
  try {
    if (demo) sub = { endpoint: "demo" } as PushSubscription;
    else {
      const perm = await Notification.requestPermission(); // tem de ser logo a seguir ao toque
      if (perm !== "granted") { note = perm === "denied" ? DENIED : ""; return; }
      const got = await (await reg()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(PUSH_KEY) });
      await call({ op: "on", sub: got.toJSON() }); sub = got;
    }
    skipDay = ""; lastSent = "";
    await call({ op: "prefs", prefs }); remember(); sendState();
  } catch (e) { console.error(e); note = "Não deu para ligar. Confirma que tens internet e tenta outra vez."; }
  finally { busy = false; draw(); }
}
async function turnOff() {
  const s = sub; sub = null; draw(); remember();
  try { await call({ op: "off", endpoint: s?.endpoint }); if (!demo) await s?.unsubscribe(); }
  catch (e) { console.error(e); sub = s; remember(); note = "Não deu para desligar. Tenta outra vez com internet."; draw(); }
}
const DENIED = ios ? "O iPhone está a bloquear. Abre Definições, Notificações, Diário e liga Permitir notificações." : "As notificações desta página estão bloqueadas. Liga-as nas definições do navegador.";
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ on: !!sub, prefs })); } catch {} document.dispatchEvent(new Event("pushchange")); };
let saveT = 0;
function save() { remember(); draw(); clearTimeout(saveT); saveT = window.setTimeout(() => { if (sub) call({ op: "prefs", prefs }).catch(e => { console.error(e); toast("Não foi possível guardar. Tenta com internet."); }); }, 500); }

// Ao abrir a app: confirma que este telemóvel continua ligado (o iPhone pode trocar o endereço sozinho).
export async function startNotify() {
  if (!hasPush) return;
  let on = false; try { const x = JSON.parse(localStorage.getItem(KEY) || "{}"); on = !!x.on; if (x.prefs) prefs = { ...prefs, ...x.prefs }; } catch {}
  noteState(); if (demo || !can() || !on) return;
  try {
    const m = (await reg()).pushManager; sub = await m.getSubscription();
    if (!sub && Notification.permission === "granted") sub = await m.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(PUSH_KEY) });
    if (!sub) { remember(); draw(); return; }
    const r = await call({ op: "get", endpoint: sub.endpoint }); prefs = r.prefs;
    if (!r.on) await call({ op: "on", sub: sub.toJSON() });
    remember(); draw();
  } catch (e) { console.error(e); }
}
// Sair da conta: este telemóvel deixa de receber.
export async function stopNotify() { if (sub) await Promise.race([turnOff(), new Promise(r => setTimeout(r, 2500))]); try { localStorage.removeItem(KEY); } catch {} lastSent = ""; }

// ---- a página
const DAY = ["S", "T", "Q", "Q", "S", "S", "D"], DAYN = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const when = (d: number[]) => d.length === 7 ? "Todos os dias" : d.join() === "0,1,2,3,4" ? "Dias de semana" : d.join() === "5,6" ? "Fim de semana" : d.map(i => DAYN[i]).join(", ").replace(/^./, c => c.toUpperCase());
// O exemplo usa os vossos nomes e a água de hoje: é o mesmo texto que vai chegar.
function sample(k: Kind): [string, string, string] {
  const o = ctx.names[other(ctx.me)], w = waterToday(ctx.me), hh = (n: number) => `${String(n).padStart(2, "0")}:00`, v = nextVisit();
  if (k === "water") { const full = w.ml >= w.goal; return ["Beber água", w.ml && !full ? `Já bebeste ${liters(w.ml)}. Faltam ${liters(w.goal - w.ml)} para a meta.` : full ? `Já bebeste 1 L. Faltam ${liters(Math.max(250, w.goal - 1000))} para a meta.` : `Ainda não marcaste água hoje. A meta é ${liters(w.goal)}.`, hh(Math.min(prefs.water.to, prefs.water.from + prefs.water.every))]; }
  if (k === "meals") { const l = missing(ctx.me), x = l.length ? l : ["jantar"]; return ["Refeições por escrever", `${x.length > 1 ? "Faltam" : "Falta"} ${x.length > 1 ? x.slice(0, -1).join(", ") + " e " + x.at(-1) : x[0]}.`, prefs.meals.at]; }
  if (k === "visit") return ["Consulta amanhã", `Às ${v?.time || "10:30"}.`, "19:00"];
  if (k === "dates") return [`${o} faz anos hoje`, "Não te esqueças dos parabéns.", "09:00"];
  if (k === "react") return [`${o} reagiu ao teu almoço`, "😋", "13:40"];
  if (k === "shop") return [`${o} juntou às compras`, "Ovos, leite", "18:10"];
  const r = prefs.own.at(-1); return [r?.t || "Levar a marmita", "O teu lembrete", r?.at || "08:00"];
}
function draw() {
  const box = $("ntbody"); if (!hasPush || !box || $("ntpage").hidden) return;
  if (box.contains(document.activeElement) && document.activeElement!.id === "ownt") return; // a escrever um lembrete: não mexer
  const on = !!sub, tog = (k: Kind, t: string, s: string, v: boolean) => `<button type="button" class="mtog" data-k="${k}" aria-pressed="${v}"><span>${esc(t)}<small>${esc(s)}</small></span><i></i></button>`;
  const opt = (l: [number, string][], v: number) => l.map(([n, t]) => `<option value="${n}"${n === v ? " selected" : ""}>${t}</option>`).join(""), hours = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, `${a + i}h`] as [number, string]);
  const o = ctx.names[other(ctx.me)], w = prefs.water, [st, sb, sh] = sample(show);
  const need = !can() || (ios && !installed() && !demo);
  const master = need
    ? `<div class="card ntinfo"><b>Falta pôr a app no ecrã principal</b><p>${ios ? "O iPhone só deixa enviar notificações a apps no ecrã principal. No Safari, toca em Partilhar, depois em Adicionar ao ecrã principal, e abre a app por aí." : "Este navegador não recebe notificações."}</p></div>`
    : `<button type="button" class="mtog ntmain" id="ntmain" aria-pressed="${on}" ${busy ? "disabled" : ""}><span>Notificações neste telemóvel<small>${busy ? "A ligar…" : on ? "Ligadas" : "Desligadas. Liga para escolheres."}</small></span><i></i></button>`;
  box.innerHTML = master + (note ? `<p class="note ntbad" role="status">${esc(note)}</p>` : "") +
    `<h3 class="sec">Como vai aparecer</h3><div class="ntprev"><img src="icon-192.png" alt="" width="38" height="38"><div><b>${esc(st)}</b><p>${esc(sb)}</p></div><time>${sh}</time></div>` +
    `<div class="chips" role="group" aria-label="Ver exemplo de">${([["water", "Água"], ["meals", "Refeições"], ["visit", "Consulta"], ["dates", "Datas"], ["react", "Reações"], ["shop", "Compras"], ["own", "Lembrete"]] as [Kind, string][]).map(([k, t]) => `<button type="button" class="chip${k === show ? " on" : ""}" data-s="${k}" aria-pressed="${k === show}">${t}</button>`).join("")}</div>` +
    (on ? `<button type="button" class="ghost wide" id="nttest">Mandar este exemplo para o telemóvel</button>` : "") +
    `<fieldset ${on ? "" : "disabled"}><h3 class="sec">O que queres receber</h3>` +
    tog("water", "Beber água", "Só enquanto não chegas à meta", w.on) +
    (w.on ? `<div class="card ntsub"><label>Das<select data-w="from">${opt(hours(6, 21), w.from)}</select></label><label>Até às<select data-w="to">${opt(hours(w.from + 1, 23), w.to)}</select></label><label>De<select data-w="every">${opt([[1, "1 em 1 h"], [2, "2 em 2 h"], [3, "3 em 3 h"], [4, "4 em 4 h"]], w.every)}</select></label></div>` : "") +
    tog("meals", "Refeições por escrever", "Se faltar alguma à hora que escolheres", prefs.meals.on) +
    (prefs.meals.on ? `<div class="card ntsub one"><span>A que horas</span><hora-24 class="tm has" id="ntmeal"></hora-24></div>` : "") +
    tog("visit", "Consulta", "Na véspera às 19h e uma hora antes", prefs.visit) +
    tog("dates", "Datas especiais", "Anos, namoro e outras, no dia às 9h", prefs.dates) +
    tog("react", `Quando ${o} reage`, "Às tuas refeições", prefs.react) +
    tog("shop", `Quando ${o} junta compras`, "Com o que juntou", prefs.shop) +
    `<h3 class="sec">Os teus lembretes</h3>` +
    (prefs.own.length ? `<ul class="card list ntown">${prefs.own.map((r, i) => `<li><button type="button" class="mtog" data-o="${i}" aria-pressed="${r.on}"><span>${esc(r.t)}<small>${r.at}, ${esc(when(r.days).toLowerCase())}</small></span><i></i></button><button type="button" class="x" data-x="${i}" aria-label="Apagar ${esc(r.t)}">×</button></li>`).join("")}</ul>` : "") +
    (prefs.own.length < 12 ? `<form class="card form" id="ownf"><label>Lembrar de<input id="ownt" maxlength="80" autocomplete="off" placeholder="Ex.: Tomar a vitamina" enterkeyhint="done"></label><div class="ntsub one bare"><span>A que horas</span><hora-24 class="tm" id="ownat"></hora-24></div><div class="ntdays" role="group" aria-label="Dias">${DAY.map((d, i) => `<button type="button" data-d="${i}" aria-label="${DAYN[i]}" aria-pressed="${days.includes(i)}">${d}</button>`).join("")}</div><p class="note" id="ownmsg" role="status"></p><button class="primary wide" type="submit">Juntar lembrete</button></form>` : "") +
    `</fieldset><p class="note">Cada um escolhe as suas, no seu telemóvel.</p>`;
  const h = document.getElementById("ntmeal") as Hora24 | null; if (h) h.value = prefs.meals.at;
  const a = document.getElementById("ownat") as Hora24 | null; if (a) { a.value = ownAt; a.classList.toggle("has", !!ownAt); a.disabled = !on; }
}
let ownAt = "";
export function initNotify() {
  $("ntgo").hidden = !hasPush; if (!hasPush) return;
  const box = $("ntbody");
  document.addEventListener("setpage", e => { if ((e as CustomEvent).detail === "notif") { note = !demo && can() && Notification.permission === "denied" ? DENIED : ""; draw(); } });
  box.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return;
    const d = b.dataset;
    if (b.id === "ntmain") { if (sub) turnOff(); else turnOn(); }
    else if (b.id === "nttest") {
      const [t, x] = sample(show); b.disabled = true; b.textContent = "A enviar…";
      call({ op: "test", t, b: x, endpoint: sub?.endpoint }).then(r => toast(r.sent ? "Enviado. Deve aparecer dentro de segundos." : "O telemóvel não aceitou. Desliga e volta a ligar."), () => toast("Não deu para enviar. Confirma a internet.")).finally(draw);
    }
    else if (d.s) { show = d.s as Kind; draw(); }
    else if (d.k) {
      const k = show = d.k as Exclude<Kind, "own">;
      if (k === "water" || k === "meals") prefs[k].on = !prefs[k].on; else prefs[k] = !prefs[k];
      save();
    }
    else if (d.o) { const r = prefs.own[+d.o]; r.on = !r.on; save(); }
    else if (d.x) { const i = +d.x, r = prefs.own[i]; prefs.own = prefs.own.filter(y => y !== r); save(); undoToast(`"${r.t}" apagado`, () => { prefs.own.splice(i, 0, r); save(); }); }
    else if (d.d) { const n = +d.d; days = days.includes(n) ? days.filter(x => x !== n) : [...days, n].sort(); b.setAttribute("aria-pressed", String(days.includes(n))); }
  });
  box.addEventListener("change", e => {
    const t = e.target as HTMLElement;
    if (t instanceof HTMLSelectElement) { prefs.water[t.dataset.w as "from"] = +t.value; if (prefs.water.to <= prefs.water.from) prefs.water.to = Math.min(23, prefs.water.from + 1); show = "water"; save(); }
    if (t.id === "ntmeal") { const v = (t as Hora24).value; if (v) prefs.meals.at = v; show = "meals"; save(); }
    if (t.id === "ownat") { ownAt = (t as Hora24).value; t.classList.toggle("has", !!ownAt); }
  });
  box.addEventListener("submit", e => {
    e.preventDefault(); const i = $<HTMLInputElement>("ownt"), t = i.value.trim(), bad = !t ? "Escreve do que te queres lembrar." : !ownAt ? "Escolhe a hora." : !days.length ? "Escolhe pelo menos um dia." : "";
    if (bad) { $("ownmsg").textContent = bad; return; }
    prefs.own.push({ t, at: ownAt, days: [...days], on: true }); ownAt = ""; days = [0, 1, 2, 3, 4, 5, 6]; show = "own"; i.blur(); save();
  });
  document.addEventListener("water", noteState); document.addEventListener("dates", noteState); onCtx(noteState);
  document.addEventListener("visibilitychange", () => { if (document.hidden && stateT) sendState(true); });
  navigator.serviceWorker?.addEventListener("message", e => { const v = e.data?.ir; if (typeof v === "string" && document.body.classList.contains("in")) { document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(d => d.close()); location.hash = "#" + v; } });
}
