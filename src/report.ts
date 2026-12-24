// Separador Consulta: resumo de um intervalo de datas para mostrar à nutricionista.
import { $, M, P, order, fullDay, addDays, copy, ctx, fmtDay, liters, msg, sendFile, share, today, parse, onCtx } from "./util";
import { bodyList } from "./body";
import type { Next } from "./store";
import type { Data } from "./pdf";

let text = "";
// O que vai no resumo (fica guardado neste telemóvel).
type Opt = { who: "both" | "a" | "b"; photos: boolean; water: boolean; times: boolean };
let opt: Opt = { who: "both", photos: true, water: true, times: true };
try { opt = { ...opt, ...JSON.parse(localStorage.getItem("ropt") || "{}") }; } catch {}
const people = () => order().filter(p => opt.who === "both" || opt.who === p);
function drawOpt() {
  $("rwho").innerHTML = (["both", ...order()] as const).map(k => `<button type="button" data-w="${k}" aria-pressed="${opt.who === k}"></button>`).join("");
  $("rwho").querySelectorAll("button").forEach(b => (b.textContent = b.dataset.w === "both" ? "Os dois" : "Só " + ctx.names[b.dataset.w as "a" | "b"]));
  $("ropt").querySelectorAll<HTMLElement>("button").forEach(b => b.setAttribute("aria-pressed", String(opt[b.dataset.o as "photos"])));
}
// Escrever o dia e a hora à mão: só algarismos, a barra e os dois pontos entram sozinhos.
const digits = (i: HTMLInputElement, sep: string) => { const d = i.value.replace(/\D/g, "").slice(0, 4); i.value = d.length > 2 ? d.slice(0, 2) + sep + d.slice(2) : d; };
function readDay(v: string) {
  const m = v.match(/^(\d\d)\/(\d\d)$/); if (!m) return "";
  const t = today(), y = +t.slice(0, 4);
  for (const k of [y, y + 1]) { const s = `${k}-${m[2]}-${m[1]}`; if (s >= t) { const d = parse(s); return d.getDate() === +m[1] && d.getMonth() + 1 === +m[2] ? s : ""; } }
  return "";
}

export function initReport() {
  preset(7); drawOpt();
  const keepOpt = () => { try { localStorage.setItem("ropt", JSON.stringify(opt)); } catch {} drawOpt(); $("rout").hidden = $("ract").hidden = true; };
  $("rwho").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b) { opt.who = b.dataset.w as Opt["who"]; keepOpt(); } });
  $("ropt").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b) { const k = b.dataset.o as "photos"; opt[k] = !opt[k]; keepOpt(); } });
  onCtx(drawOpt);
  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach(b => b.addEventListener("click", () => preset(Number(b.dataset.preset))));
  $("rgo").addEventListener("click", build);
  $("rpdf").addEventListener("click", pdf);
  $("pclose").addEventListener("click", () => $<HTMLDialogElement>("pdlg").close());
  $("pshare").addEventListener("click", () => { if (pdfBlob) sendFile(pdfBlob, pdfName); });
  $("rshare").addEventListener("click", () => share("Diário alimentar", text, $<HTMLButtonElement>("rshare")));
  $("rcopy").addEventListener("click", () => copy(text, $<HTMLButtonElement>("rcopy")));
  $("rlast").addEventListener("click", () => { const l = lastVisit(); if (!l) return; $<HTMLInputElement>("rfrom").value = l; $<HTMLInputElement>("rto").value = today(); });
  // Calendário: tocar no dia, depois escolher a hora.
  const dlg = $<HTMLDialogElement>("ndlg");
  $("nedit").addEventListener("click", () => {
    pick = next.date && next.date >= today() ? next.date : "";
    const base = parse(pick || today()); cm = new Date(base.getFullYear(), base.getMonth(), 1);
    $<HTMLInputElement>("ntime").value = pick ? next.time : ""; dayText();
    const wk = lastVisit() ? addDays(lastVisit(), 7) : ""; $("nweek").hidden = !!pick || !wk || wk < today(); $("nweek").dataset.d = wk;
    if (wk) $("nweek").textContent = "Uma semana depois da última: " + fmtDay(wk, { weekday: "long", day: "numeric", month: "long" });
    $("nclear").hidden = !next.date; $("nmsg").textContent = "";
    drawCal(); dlg.showModal();
  });
  $("nday").addEventListener("input", () => {
    const i = $<HTMLInputElement>("nday"); digits(i, "/"); pick = readDay(i.value);
    $("nmsg").textContent = i.value.length === 5 && !pick ? "Esse dia não existe. Escreve o dia e o mês, por exemplo 31/12." : "";
    if (pick) { const b = parse(pick); cm = new Date(b.getFullYear(), b.getMonth(), 1); $("ntime").focus(); }
    drawCal();
  });
  $("ntime").addEventListener("input", () => { digits($<HTMLInputElement>("ntime"), ":"); $("nmsg").textContent = ""; });
  $("nweek").addEventListener("click", () => { pick = $("nweek").dataset.d!; const b = parse(pick); cm = new Date(b.getFullYear(), b.getMonth(), 1); dayText(); drawCal(); $("ntime").focus(); });
  $("nprev").addEventListener("click", () => { cm.setMonth(cm.getMonth() - 1); drawCal(); });
  $("nnext").addEventListener("click", () => { cm.setMonth(cm.getMonth() + 1); drawCal(); });
  $("ncal").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (!b || b.disabled) return;
    pick = b.dataset.d!; $("nmsg").textContent = ""; dayText(); drawCal();
    if (!$<HTMLInputElement>("ntime").value) $("ntime").focus();
  });
  $("nics").addEventListener("click", () => {
    const at = new Date(`${next.date}T${next.time || "09:00"}`), z = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
    // aviso na véspera e uma hora antes; o iPhone abre o ficheiro no Calendário
    const alarm = (t: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Consulta de nutrição", `TRIGGER:${t}`, "END:VALARM"];
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Diario alimentar//PT", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:consulta-${next.date}@diario-alimentar`, `DTSTAMP:${z(new Date())}`,
      `DTSTART:${z(at)}`, `DTEND:${z(new Date(+at + 3600_000))}`, "SUMMARY:Consulta de nutrição", ...alarm("-P1D"), ...alarm("-PT1H"), "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "consulta.ics";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  });
  $("nxcancel").addEventListener("click", () => dlg.close());
  $("nclear").addEventListener("click", () => { dlg.close(); setNext({ date: "", time: "" }); });
  $("nxf").addEventListener("submit", e => {
    e.preventDefault(); if (!pick) return;
    const raw = $<HTMLInputElement>("ntime").value.replace(/\D/g, ""), d = raw.length < 3 ? raw.padStart(2, "0") + "00" : raw.padStart(4, "0"), time = d.slice(0, 2) + ":" + d.slice(2); // "9" = 09:00, "930" = 09:30
    if (!raw || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { $("nmsg").textContent = raw ? "Essa hora não existe. Escreve por exemplo 10:30." : "Escreve a hora da consulta."; $("ntime").focus(); return; }
    dlg.close(); setNext({ date: pick, time });
  });
  onCtx(drawNext);
}

// Próxima consulta: dias que faltam e como está o diário desde a última.
let known = false, next: Next = { date: "", time: "" }, pick = "", cm = new Date();
export function watchNextData() { ctx.store.watchNext(n => { next = n; known = true; drawNext(); }); }
function setNext(n: Next) { next = n; drawNext(); ctx.store.setNext(n).catch(e => { console.error(e); msg("Não foi possível guardar a consulta."); }); }

const dayText = () => { $<HTMLInputElement>("nday").value = pick ? `${pick.slice(8)}/${pick.slice(5, 7)}` : ""; };
function drawCal() {
  const y = cm.getFullYear(), m = cm.getMonth(), days = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, t = today();
  const ml = cm.toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
  $("nmlabel").textContent = ml.charAt(0).toUpperCase() + ml.slice(1);
  $<HTMLButtonElement>("nprev").disabled = y * 12 + m <= +t.slice(0, 4) * 12 + +t.slice(5, 7) - 1;
  let h = ["S", "T", "Q", "Q", "S", "S", "D"].map(d => `<span class="wd">${d}</span>`).join("") + "<span></span>".repeat(lead);
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    h += `<button type="button" data-d="${ds}" class="${ds === pick ? "sel" : ""}${ds === t ? " today" : ""}" ${ds < t ? "disabled" : ""} aria-pressed="${ds === pick}">${d}</button>`;
  }
  $("ncal").innerHTML = h;
  $("nchosen").textContent = pick ? cap(fmtDay(pick, { weekday: "long", day: "numeric", month: "long" })) : "";
  $<HTMLButtonElement>("nsave").disabled = !pick;
}
export const nextDate = () => next.date;
export const nextVisit = () => known ? next : undefined;
const lastVisit = () => bodyList().filter(b => !b.home).map(b => b.date).filter(d => d <= today()).sort().at(-1) ?? "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const daysBetween = (a: string, b: string) => Math.round((+parse(b) - +parse(a)) / 864e5);
let drawing = 0, tick = 0;
function countdown(when: Date) {
  const s = Math.floor((+when - Date.now()) / 1000);
  if (s <= 0) { clearInterval(tick); drawNext(); return; }
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  $("nbig").textContent = (h ? `${h} h ` : "") + `${String(m).padStart(h ? 2 : 1, "0")} min ${String(ss).padStart(2, "0")} s`;
}
export async function drawNext() {
  const t = today(), last = lastVisit();
  $("rlast").hidden = !last;
  clearInterval(tick);
  const when = next.date ? new Date(`${next.date}T${next.time || "23:59"}`) : null;
  $("nics").hidden = !when || +when < Date.now();
  if (!when || +when < Date.now()) {
    $("nbig").textContent = "Sem data";
    $("nsub").textContent = "Toca em \"Marcar\" e escolhe o dia e a hora.";
    $("nedit").textContent = "Marcar";
  } else {
    const n = daysBetween(t, next.date);
    $("nbig").textContent = n === 1 ? "Amanhã" : `Faltam ${n} dias`;
    if (n === 0) { countdown(when); clearInterval(tick); tick = window.setInterval(() => countdown(when), 1000); } // no próprio dia: horas, minutos e segundos
    $("nsub").textContent = fmtDay(next.date, { weekday: "long", day: "numeric", month: "long" }) + (next.time ? ` às ${next.time}` : "");
    $("nedit").textContent = "Mudar";
  }
  if (document.body.dataset.view !== "consulta") return; // só lê a base de dados com o separador à vista
  if (!last || last >= t) { $("nprog").innerHTML = ""; return; }
  const id = ++drawing, from = addDays(last, 1), total = daysBetween(last, t);
  try {
    const log = await ctx.store.range(from, t);
    if (id !== drawing) return;
    const cnt = new Map<string, number>();
    for (const e of log) cnt.set(e.date + e.p, (cnt.get(e.date + e.p) ?? 0) + 1);
    const head = `<span class="lbl">Desde a última consulta (${fmtDay(last, { day: "numeric", month: "short" })}), dias com o diário completo</span>`;
    $("nprog").innerHTML = head + order().map(p => {
      let full = 0; for (let d = from; d <= t; d = addDays(d, 1)) if ((cnt.get(d + p) ?? 0) >= fullDay()) full++;
      return `<div class="nrow"><span class="who" data-p="${p}"></span><span class="bar"><i style="width:${Math.round(full / total * 100)}%"></i></span><b>${full} de ${total}</b></div>`;
    }).join("");
    $("nprog").querySelectorAll<HTMLElement>(".who").forEach(el => (el.textContent = ctx.names[el.dataset.p as "a" | "b"]));
  } catch (e) { console.error(e); }
}
function preset(n: number) { $<HTMLInputElement>("rto").value = today(); $<HTMLInputElement>("rfrom").value = addDays(today(), -(n - 1)); }

// Junta tudo do período escolhido (refeições, água e fotos).
async function gather(withPhotos: boolean): Promise<Data | null> {
  let from = $<HTMLInputElement>("rfrom").value, to = $<HTMLInputElement>("rto").value;
  if (!from || !to) return null;
  if (from > to) [from, to] = [to, from];
  const [log, water, photos] = await Promise.all([ctx.store.range(from, to), opt.water ? ctx.store.waterRange(from, to) : Promise.resolve([]), withPhotos && opt.photos ? ctx.store.photoRange(from, to) : Promise.resolve([])]);
  const days: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const L = new Map(log.map(e => [`${e.date}_${e.p}_${e.m}`, e]));
  // Ceia mais cedo do que o jantar (ou antes das 05:00) foi depois da meia-noite: fica no mesmo dia, mas diz-se.
  for (const [k, e] of L) if (e.m === "ce" && e.time) {
    const ja = L.get(k.replace(/_ce$/, "_ja"))?.time;
    if (e.time < "05:00" || (ja && e.time < ja)) L.set(k, { ...e, time: `${e.time}, dia seguinte` });
  }
  if (!opt.times) for (const [k, e] of L) L.set(k, { ...e, time: "" });
  return {
    from, to, days, L, who: people(),
    W: new Map(water.map(w => [`${w.date}_${w.p}`, w])),
    F: new Map(photos.map(f => [`${f.date}_${f.p}_${f.m}`, f])),
  };
}

async function build() {
  $("rgo").textContent = "A preparar…";
  try {
    const d = await gather(false); if (!d) return;
    const long = (s: string) => fmtDay(s, { day: "numeric", month: "long" });
    let out = `Diário alimentar: ${long(d.from)} a ${long(d.to)}\n`;
    for (const p of d.who) {
      out += `\n=== ${ctx.names[p]} ===\n`;
      for (const day of d.days) {
        const rows = M.map(([m, l]) => { const e = d.L.get(`${day}_${p}_${m}`); if (!e || e.skip) return ""; return `  ${l}${e.time ? ` (${e.time})` : ""}: ${e.text.trim().replace(/\n+/g, "; ") || (e.out ? "(fora de casa)" : e.time ? "—" : "(só foto)")}`; }).filter(Boolean);
        const w = d.W.get(`${day}_${p}`);
        out += `\n${fmtDay(day, { weekday: "long", day: "numeric", month: "short" })}\n` + (rows.length ? rows.join("\n") : "  (sem registos)") + "\n" + (w ? `  Água: ${liters(w.ml)} de ${liters(w.goal)}\n` : "");
      }
    }
    text = out; $("rout").textContent = out; $("rout").hidden = false; $("ract").hidden = false;
  } catch (e) { console.error(e); msg("Não foi possível preparar o resumo."); }
  finally { $("rgo").textContent = "Ver em texto"; }
}

// "Ver PDF": cria o PDF e mostra-o primeiro; só se manda ao tocar em "Partilhar".
let pdfBlob: Blob | null = null, pdfName = "";
async function pdf() {
  const b = $<HTMLButtonElement>("rpdf"), dlg = $<HTMLDialogElement>("pdlg"), box = $("ppages");
  b.disabled = true; b.textContent = "A criar PDF…";
  try {
    const d = await gather(true); if (!d) return;
    if (next.date && next.date >= today()) d.next = fmtDay(next.date, { weekday: "short", day: "numeric", month: "short" }).replace(".", "") + (next.time ? ` · ${next.time}` : "");
    const { makePdf, previewPdf } = await import("./pdf"); // só carrega a parte do PDF quando é preciso
    const f = (s: string) => s.slice(8, 10) + "-" + s.slice(5, 7);
    pdfBlob = makePdf(d); pdfName = `diario-alimentar_${f(d.from)}_a_${f(d.to)}.pdf`;
    box.innerHTML = `<p class="note pad">A preparar a pré-visualização…</p>`;
    dlg.showModal(); box.scrollTop = 0;
    await previewPdf(pdfBlob, box);
  } catch (e) { console.error(e); msg("Não foi possível criar o PDF."); dlg.close(); }
  finally { b.disabled = false; b.textContent = "Ver PDF"; }
}
