// Pílula e período: só a pessoa b os tem e só ela mexe; a outra pode ver. Os avisos saem do programa da pasta push/, só para ela.
import "./css/pill.css";
import "./time24";
import type { Hora24 } from "./time24";
import type { Person, PillDay, PillPlan } from "./store";
import { $, addDays, ctx, esc, fmtDay, hm, onCtx, other, parse, toast, today, undoToast } from "./util";
import { hasPush, pushOn, sendPill } from "./notify";
import { openSettings } from "./settings";

const OWNER: Person = "b", PACK = 28;
let plan: PillPlan | null = null, days: Record<string, PillDay> = {}, loaded = false;
let sel = "", back = 0, setup = false, draft: PillPlan & { when: "now" | "next" } | null = null;
const mine = () => ctx.me === OWNER, dlg = () => $<HTMLDialogElement>("pildlg");
const diff = (a: string, b: string) => Math.round((+parse(a) - +parse(b)) / 864e5);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const long = (d: string) => fmtDay(d, { weekday: "long", day: "numeric", month: "long" });

// Dia da cartela (1 a 28); 0 = ainda não começou.
const nth = (d: string) => { const n = plan ? diff(d, plan.start) : -1; return n < 0 ? 0 : n % PACK + 1; };
const pause = (d: string) => nth(d) > plan!.len;
const packStart = (d: string) => addDays(d, 1 - nth(d));
const hour = (d: string) => plan!.nextAt && plan!.nextFrom && d >= plan!.nextFrom ? plan!.nextAt : plan!.at;
const took = (d: string) => { const t = days[d]?.t; return !!t && t !== "no"; };
const rel = (t: string) => (+t.slice(0, 2) * 60 + +t.slice(3) - 300 + 1440) % 1440; // minutos desde as 05:00, quando muda o dia do diário
const isDue = () => rel(hm(Date.now())) >= rel(hour(today()));
const untold = (d: string) => !days[d]?.t && d >= plan!.since && nth(d) > 0 && !pause(d); // dias antes de ligar isto não contam como falha

// ---- gravar (só ela)
function setDay(d: string, x: PillDay, text = "") {
  if (!mine()) return;
  const old = { t: days[d]?.t ?? "", p: !!days[d]?.p };
  const put = (v: PillDay) => { days[d] = { ...days[d], ...v }; ctx.store.setPillDay(d, v).catch(e => { console.error(e); toast("Não foi possível guardar."); }); sync(); draw(); };
  put(x);
  if (x.t && d === today()) clearShown();
  if (text) undoToast(text, () => put(old));
}
// já marcou: o aviso que ficou no ecrã deixa de fazer falta
const clearShown = () => { navigator.serviceWorker?.getRegistration().then(r => r?.getNotifications({ tag: "pilula" })).then(l => l?.forEach(n => n.close())).catch(() => {}); };
// O programa dos avisos fica a saber o plano e o que já foi marcado; se não houver rede, segue quando ela voltar.
let sent = "";
function sync() {
  if (!loaded || !mine() || !hasPush || !plan) return;
  const t = today(), body = { ...plan, done: [-1, 0, 1].map(n => addDays(t, n)).filter(d => days[d]?.t) }, k = JSON.stringify(body);
  if (k === sent) return;
  sent = k; sendPill(body).catch(() => { if (sent === k) sent = ""; });
}

// ---- cartão no Dia, só para ela
function drawCard() {
  const box = $("pillc"), t = today(); box.hidden = !(loaded && mine() && plan?.on && ctx.day === t); if (box.hidden) return;
  const n = nth(t), y = addDays(t, -1), at = days[t]?.t;
  const card = (c: string, b: string, s: string, btn = "") => `<div class="card pillc ${c}"><button type="button" class="pillo" data-a="open"><b>${b}</b><small>${s}</small></button>${btn}</div>`;
  let h = "";
  if (untold(y)) h += `<div class="card pillc ask"><b>Ontem ficou a pílula por marcar</b><div class="two"><button type="button" class="ghost" data-a="ytook">Tomei</button><button type="button" class="ghost" data-a="yno">Não tomei</button></div></div>`;
  else if (days[y]?.t === "no") h += `<div class="card pillc ask"><b>Ontem falhou uma</b><p>${LEAF}</p></div>`;
  if (!n) h += card("", `A cartela começa ${diff(plan!.start, t) === 1 ? "amanhã" : "a " + fmtDay(plan!.start, { day: "numeric", month: "long" })}`, `Pílula às ${hour(plan!.start)}`);
  else if (pause(t)) h += card("", `Pausa, dia ${n - plan!.len} de ${PACK - plan!.len}`, n === PACK ? "Cartela nova amanhã" : `Cartela nova ${fmtDay(addDays(packStart(t), PACK), { weekday: "long" })}`, `<button type="button" class="ghost" data-a="per" aria-pressed="${!!days[t]?.p}">${days[t]?.p ? "Período ✓" : "Período"}</button>`);
  else if (took(t)) h += card("", "Pílula tomada", `${/:/.test(at!) ? `Às ${at}, dia` : "Dia"} ${n} de ${plan!.len}`);
  else if (at === "no") h += card("", "Hoje não tomaste", `Dia ${n} de ${plan!.len}`, `<button type="button" class="ghost" data-a="took">Tomei</button>`);
  else if (isDue()) h += card("due", "Falta a pílula", `Era às ${hour(t)}, dia ${n} de ${plan!.len}`, `<button type="button" data-a="took">Tomei</button>`);
  else h += card("", `Pílula às ${hour(t)}`, `Dia ${n} de ${plan!.len}`, `<button type="button" class="ghost" data-a="took">Tomei</button>`);
  if (box.innerHTML !== h) box.innerHTML = h;
}
const LEAF = "O que fazer depende da tua pílula e das horas que passaram. Vê o folheto, pergunta na farmácia ou liga para o SNS 24: 808 24 24 24.";

// ---- linha no Perfil dela
export function drawPillRow(who: Person) {
  const r = $("pillrow"); r.hidden = !(loaded && who === OWNER && (mine() || plan?.on)); if (r.hidden) return;
  const t = today(), n = plan?.on ? nth(t) : 0;
  $("pillv").textContent = !plan?.on ? "Ligar" : !n ? "Por começar" : pause(t) ? `Pausa, dia ${n - plan.len}` : took(t) ? `Dia ${n}, tomada` : `Dia ${n} de ${plan.len}`;
}

// ---- períodos: dias seguidos marcados (um dia em branco pelo meio não separa)
type Run = { from: string; to: string };
function runs(): Run[] {
  const o: Run[] = [];
  for (const d of Object.keys(days).filter(d => days[d].p).sort()) { const l = o.at(-1); if (l && diff(d, l.to) <= 2) l.to = d; else o.push({ from: d, to: d }); }
  return o;
}
function usual() {
  const l = runs().map(r => ((diff(r.from, plan!.start) % PACK) + PACK) % PACK + 1 - plan!.len).filter(n => n > 0).slice(-6).sort((a, b) => a - b);
  return l.length < 2 ? "Costuma vir na pausa." : `Costuma vir ao dia ${l[Math.floor(l.length / 2)]} da pausa.`;
}
const DROP = `<svg class="drop" viewBox="0 0 15 17" aria-hidden="true"><path d="M7.500 1.500C10 5 12.500 7.500 12.500 10.500a5 5 0 0 1-10 0C2.500 7.500 5 5 7.500 1.500Z"/></svg>`;

// ---- a página
function openPill() { sel = ""; back = 0; setup = !plan?.on; draft = null; const d = dlg(); draw(); if (!d.open) d.showModal(); $("pilb").scrollTop = 0; }
function view() {
  const t = today(), cur = nth(t) ? packStart(t) : plan!.start, start = addDays(cur, -PACK * back), d = sel || (diff(t, start) >= 0 && diff(t, start) < PACK ? t : start), me = mine(), o = ctx.names[OWNER];
  const cells = Array.from({ length: PACK }, (_, i) => {
    const x = addDays(start, i), v = days[x]?.t, rest = i >= plan!.len, c = rest ? "rest" : v === "no" || (untold(x) && x < t) ? "no" : v ? "ok" : x < t ? "unk" : "";
    const say = rest ? "pausa" : c === "ok" ? "tomada" : c === "no" ? "falhou" : c === "unk" ? "sem registo" : "por tomar";
    return `<button type="button" class="pc ${c}${x === t ? " now" : ""}" data-d="${x}" aria-pressed="${x === d}" aria-label="${long(x)}, ${say}${days[x]?.p ? ", período" : ""}">${parse(x).getDate()}${days[x]?.p ? DROP : ""}</button>`;
  }).join("");
  const wd = Array.from({ length: 7 }, (_, i) => `<span>${fmtDay(addDays(start, i), { weekday: "short" }).charAt(0).toUpperCase()}</span>`).join("");
  const v = days[d]?.t, p = !!days[d]?.p, n = diff(d, start) + 1, rest = n > plan!.len, fut = d > t;
  const state = rest ? `Pausa, dia ${n - plan!.len} de ${PACK - plan!.len}` : v === "no" ? "Não tomada" : v ? (/:/.test(v) ? `Tomada às ${v}` : "Tomada") : fut ? `Às ${hour(d)}` : d === t ? `Às ${hour(d)}, ainda por marcar` : untold(d) ? "Ficou por marcar" : "Sem registo";
  const first = Object.keys(days).filter(x => days[x].t || days[x].p).sort()[0] ?? t, older = first < start;
  const acts = me && !fut ? `<div class="pilact">${rest ? "" : `<button type="button" class="ghost" data-a="d-took" aria-pressed="${!!v && v !== "no"}">Tomei</button><button type="button" class="ghost" data-a="d-no" aria-pressed="${v === "no"}">Não tomei</button>`}<button type="button" class="ghost" data-a="d-per" aria-pressed="${p}">Período</button></div>` : "";
  const l = runs().slice(-6).reverse(), left = Array.from({ length: plan!.len }, (_, i) => addDays(cur, i)).filter(x => x >= t && !days[x]?.t).length;
  return `<div class="pilnav"><button type="button" class="icon" data-a="older" aria-label="Cartela anterior"${older ? "" : " disabled"}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b>${fmtDay(start, { day: "numeric", month: "short" })} a ${fmtDay(addDays(start, PACK - 1), { day: "numeric", month: "short" })}</b><button type="button" class="icon" data-a="newer" aria-label="Cartela seguinte"${back ? "" : " disabled"}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>` +
    `<div class="card pilpack"><div class="pcs">${wd}${cells}</div><div class="pleg"><span><i class="pc ok"></i>Tomada</span><span><i class="pc no"></i>Falhou</span><span><i class="pc rest"></i>Pausa</span><span>${DROP}Período</span></div></div>` +
    `<div class="card pilsel"><b>${cap(long(d))}</b><small>${state}${p ? ", com período" : ""}</small>${acts}${me && v === "no" ? `<p>${LEAF}</p>` : ""}</div>` +
    `<div class="card pilsel"><b>${!nth(t) ? "Ainda não começou" : pause(t) ? `Pausa, dia ${nth(t) - plan!.len} de ${PACK - plan!.len}` : left === 1 ? "Falta 1 comprimido" : left ? `Faltam ${left} comprimidos` : "Cartela acabada"}</b><small>Cartela nova ${nth(t) ? long(addDays(cur, PACK)) : long(plan!.start)}, às ${hour(addDays(cur, nth(t) ? PACK : 0))}</small></div>` +
    `<h3 class="sec">Período</h3><div class="card pilsel"><small>${usual()}</small>${l.length ? `<ul>${l.map(r => { const k = diff(r.to, r.from) + 1; return `<li><span>${fmtDay(r.from, { day: "numeric", month: "long" })}${k > 1 ? ` a ${fmtDay(r.to, { day: "numeric", month: "long" })}` : ""}</span><b>${k} ${k === 1 ? "dia" : "dias"}</b></li>`; }).join("")}</ul>` : ""}</div>` +
    (me ? `<button type="button" class="ghost wide" data-a="setup">Mudar hora e avisos</button><p class="note">${esc(ctx.names[other(OWNER)])} pode ver isto, mas só tu mudas.</p>` : `<p class="note">Só ${esc(o)} pode mudar isto.</p>`);
}
function form() {
  const on = !!plan?.on, x = draft ??= { ...(plan ?? { on: true, start: today(), len: 21, at: "21:00", every: 30, show: false, since: today() }), ...(plan && nth(today()) ? { start: packStart(today()) } : {}), when: "now" };
  const cur = on ? hour(today()) : "", moved = on && x.at !== cur;
  const pend = on && plan!.nextAt && plan!.nextFrom! > today() ? `<p class="note">A partir de ${long(plan!.nextFrom!)} passa para as ${plan!.nextAt}.</p>` : "";
  return (on ? "" : `<p class="pilint">Um aviso à tua hora, que insiste até marcares que tomaste. Na pausa cala-se sozinho.</p>`) +
    `<div class="card pilform"><div class="pilhr"><span>Hora da pílula</span><hora-24 class="tm" id="pilat" no-now></hora-24></div>` + pend +
    (moved ? `<div class="pcol"><span>Passar para as ${x.at}</span><div class="seg" role="group" aria-label="Quando muda"><button type="button" data-w="now" aria-pressed="${x.when === "now"}">Já</button><button type="button" data-w="next" aria-pressed="${x.when === "next"}">Na próxima cartela</button></div></div>` : "") +
    `<label class="pcol"><span>Primeiro dia da cartela${on ? "" : " que estás a tomar"}</span><input type="date" id="pilstart" value="${x.start}" min="${addDays(today(), -400)}" max="${addDays(today(), 35)}"></label>` +
    `<div class="pcol"><span>Cartela</span><div class="seg" role="group" aria-label="Cartela">${[[21, "21 e 7 de pausa"], [24, "24 e 4 de pausa"]].map(([n, s]) => `<button type="button" data-l="${n}" aria-pressed="${x.len === n}">${s}</button>`).join("")}</div></div></div>` +
    `<h3 class="sec">Avisos</h3><div class="card pilform"><div class="pcol"><span>Se não marcares, repete até 3 vezes</span><div class="seg" role="group" aria-label="Repetir">${[[15, "15 min"], [30, "30 min"], [60, "1 hora"]].map(([n, s]) => `<button type="button" data-e="${n}" aria-pressed="${x.every === n}">${s}</button>`).join("")}</div></div></div>` +
    `<button type="button" class="mtog" data-a="show" aria-pressed="${x.show}"><span>Dizer "pílula" no aviso<small>${x.show ? "Lê-se: Hora da pílula" : `Discreto. Lê-se: Lembrete das ${x.at}`}</small></span><i></i></button>` +
    (hasPush && !pushOn() ? `<button type="button" class="todo" data-a="push">As notificações estão desligadas neste telemóvel. Toca para ligar.</button>` : "") +
    `<button type="button" class="primary wide" data-a="save">${on ? "Guardar" : "Ligar"}</button>` + (on ? `<button type="button" class="ghost wide" data-a="off">Desligar pílula e período</button>` : "") +
    `<p class="note">${esc(ctx.names[other(OWNER)])} pode ver a cartela e o período, mas só tu mudas. Os avisos vão só para ti.</p>`;
}
function draw() {
  drawCard(); document.dispatchEvent(new Event("pillrow"));
  const d = dlg(), b = $("pilb"); if (!d.open && !b.isConnected) return;
  if (!plan?.on && !mine()) { if (d.open) d.close(); return; }
  if (!plan?.on) setup = true;
  if (setup && !mine()) setup = false;
  $("pilback").hidden = !(setup && plan?.on); $("pilt").textContent = setup && plan?.on ? "Hora e avisos" : "Pílula e período";
  b.innerHTML = setup ? form() : view();
  if (setup) { const h = $<Hora24>("pilat"); h.value = draft!.at; }
}
function saveSetup() {
  const x = draft!, t = today(), on = !!plan?.on; if (!/^\d{4}-\d\d-\d\d$/.test(x.start)) { toast("Escolhe o primeiro dia da cartela."); return; }
  const { when, ...p } = x, cur = on ? hour(t) : "", next: PillPlan = { on: true, start: on && diff(p.start, plan!.start) % PACK === 0 ? plan!.start : p.start, // a mesma contagem: guarda-se o início antigo
     len: p.len, at: p.at, every: p.every, show: p.show, since: on ? plan!.since : t };
  if (on && p.at !== cur && when === "next") {
    let from = p.start; while (from <= t) from = addDays(from, PACK);
    next.at = cur; next.nextAt = p.at; next.nextFrom = from;
  } else if (on && p.at === cur && plan!.nextAt && plan!.nextFrom! > t) { next.nextAt = plan!.nextAt; next.nextFrom = plan!.nextFrom; } // não mexeu na hora: a troca marcada mantém-se
  const later = next.nextFrom ? `Guardado. Muda para as ${next.nextAt} ${long(next.nextFrom)}.` : on ? "Guardado" : "Ligado";
  setPlan(next); setup = false; draft = null; back = 0; sel = ""; draw(); $("pilb").scrollTop = 0; toast(later);
}
function setPlan(p: PillPlan) { plan = p; ctx.store.setPillPlan(p).catch(e => { console.error(e); toast("Não foi possível guardar."); }); sync(); }

export function initPill() {
  $("pillrow").addEventListener("click", openPill);
  $("pilx").addEventListener("click", () => dlg().close());
  $("pilback").addEventListener("click", () => { setup = false; draft = null; draw(); });
  $("pillc").addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a, t = today(), y = addDays(t, -1); if (!a) return;
    if (a === "open") openPill();
    else if (a === "took") setDay(t, { t: hm(Date.now()) }, "Pílula tomada");
    else if (a === "ytook") setDay(y, { t: "sim" }, "Ontem: tomada");
    else if (a === "yno") setDay(y, { t: "no" }, "Ontem: não tomada");
    else if (a === "per") setDay(t, { p: !days[t]?.p }, days[t]?.p ? "Período tirado de hoje" : "Período marcado hoje");
  });
  const b = $("pilb");
  b.addEventListener("click", e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!el) return;
    const s = el.dataset, x = draft, d = b.querySelector<HTMLElement>(".pc[aria-pressed=true]")?.dataset.d;
    if (s.d) sel = s.d;
    else if (s.w && x) x.when = s.w as "now"; else if (s.l && x) x.len = +s.l; else if (s.e && x) x.every = +s.e;
    else if (s.a === "show" && x) x.show = !x.show;
    else if (s.a === "older") { back++; sel = ""; } else if (s.a === "newer") { back--; sel = ""; }
    else if (s.a === "setup") { setup = true; draft = null; b.scrollTop = 0; }
    else if (s.a === "save") { saveSetup(); return; }
    else if (s.a === "push") { dlg().close(); openSettings("notif"); return; }
    else if (s.a === "off" && plan) { const old = plan; setPlan({ ...old, on: false }); dlg().close(); draw(); undoToast("Desligado. O que marcaste fica guardado.", () => { setPlan(old); draw(); }); return; }
    else if (d && s.a === "d-took") { setDay(d, { t: took(d) ? "" : d === today() ? hm(Date.now()) : "sim" }); return; }
    else if (d && s.a === "d-no") { setDay(d, { t: days[d]?.t === "no" ? "" : "no" }); return; }
    else if (d && s.a === "d-per") { setDay(d, { p: !days[d]?.p }); return; }
    else return;
    draw();
  });
  b.addEventListener("change", e => {
    const t = e.target as HTMLElement; if (!draft) return;
    if (t.id === "pilat") { const v = (t as Hora24).value; if (v) draft.at = v; draw(); }
    if (t.id === "pilstart") { const v = (t as HTMLInputElement).value; if (v) draft.start = v; }
  });
  onCtx(draw); document.addEventListener("pushchange", draw);
  addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { sync(); drawCard(); } });
  setInterval(() => { if (!document.hidden) drawCard(); }, 30_000); // à hora certa o cartão muda sozinho
}
export function watchPillData() {
  loaded = false; sent = "";
  const stop = ctx.store.watchPill(x => { plan = x.plan; days = x.days; loaded = true; sync(); draw(); });
  return () => { stop(); plan = null; days = {}; loaded = false; if (dlg().open) dlg().close(); drawCard(); };
}
