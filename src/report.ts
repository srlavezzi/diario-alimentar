// Separador Consulta: resumo de um intervalo de datas para mostrar à nutricionista.
import { $, M, P, order, addDays, copy, ctx, fmtDay, liters, msg, share, today, parse, onCtx } from "./util";
import { bodyList } from "./body";
import type { Next } from "./store";

let text = "";

export function initReport() {
  preset(7);
  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach(b => b.addEventListener("click", () => { preset(Number(b.dataset.preset)); build(); }));
  $("rgo").addEventListener("click", build);
  $("rshare").addEventListener("click", () => share("Diário alimentar", text, $<HTMLButtonElement>("rshare")));
  $("rcopy").addEventListener("click", () => copy(text, $<HTMLButtonElement>("rcopy")));
  $("rlast").addEventListener("click", () => { const l = lastVisit(); if (!l) return; $<HTMLInputElement>("rfrom").value = l; $<HTMLInputElement>("rto").value = today(); build(); });
  // Calendário: tocar no dia, depois escolher a hora.
  const dlg = $<HTMLDialogElement>("ndlg");
  $("nedit").addEventListener("click", () => {
    pick = next.date && next.date >= today() ? next.date : "";
    const base = parse(pick || today()); cm = new Date(base.getFullYear(), base.getMonth(), 1);
    $<HTMLInputElement>("ntime").value = pick ? next.time : "";
    $("nclear").hidden = !next.date; $("nmsg").textContent = "";
    drawCal(); dlg.showModal();
  });
  $("nprev").addEventListener("click", () => { cm.setMonth(cm.getMonth() - 1); drawCal(); });
  $("nnext").addEventListener("click", () => { cm.setMonth(cm.getMonth() + 1); drawCal(); });
  $("ncal").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-d]"); if (!b || b.disabled) return;
    pick = b.dataset.d!; drawCal();
    if (!$<HTMLInputElement>("ntime").value) $<HTMLInputElement>("ntime").focus();
  });
  $("nxcancel").addEventListener("click", () => dlg.close());
  $("nclear").addEventListener("click", () => { dlg.close(); setNext({ date: "", time: "" }); });
  $("nxf").addEventListener("submit", e => {
    e.preventDefault(); if (!pick) return;
    const time = $<HTMLInputElement>("ntime").value;
    if (!time) { $("nmsg").textContent = "Escolhe a hora da consulta."; return; }
    dlg.close(); setNext({ date: pick, time });
  });
  onCtx(drawNext);
}

// Próxima consulta: dias que faltam e como está o diário desde a última.
let next: Next = { date: "", time: "" }, pick = "", cm = new Date();
export function watchNextData() { ctx.store.watchNext(n => { next = n; drawNext(); }); }
function setNext(n: Next) { next = n; drawNext(); ctx.store.setNext(n).catch(e => { console.error(e); msg("Não foi possível guardar a consulta."); }); }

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
  $("ntimew").hidden = !pick;
  $("nchosen").textContent = pick ? fmtDay(pick, { weekday: "long", day: "numeric", month: "long" }) : "";
  $<HTMLButtonElement>("nsave").disabled = !pick;
}
const lastVisit = () => bodyList().map(b => b.date).filter(d => d <= today()).sort().at(-1) ?? "";
const daysBetween = (a: string, b: string) => Math.round((+parse(b) - +parse(a)) / 864e5);
let drawing = 0;
export async function drawNext() {
  const t = today(), last = lastVisit();
  $("rlast").hidden = !last;
  const when = next.date ? new Date(`${next.date}T${next.time || "23:59"}`) : null;
  if (!when || +when < Date.now()) {
    $("nbig").textContent = "Sem data";
    $("nsub").textContent = "Toca em \"Marcar\" e escolhe o dia e a hora.";
    $("nedit").textContent = "Marcar";
  } else {
    const n = daysBetween(t, next.date), hrs = Math.floor((+when - Date.now()) / 36e5);
    $("nbig").textContent = n === 0 ? (hrs >= 1 ? `Faltam ${hrs} h` : "É já a seguir") : n === 1 ? "Amanhã" : `Faltam ${n} dias`;
    $("nsub").textContent = fmtDay(next.date, { weekday: "long", day: "numeric", month: "long" }) + (next.time ? ` às ${next.time}` : "");
    $("nedit").textContent = "Mudar";
  }
  if (!last || last >= t) { $("nprog").innerHTML = ""; return; }
  const id = ++drawing, from = addDays(last, 1), total = daysBetween(last, t);
  try {
    const log = await ctx.store.range(from, t);
    if (id !== drawing) return;
    const cnt = new Map<string, number>();
    for (const e of log) if (e.skip || e.text.trim() || e.time) cnt.set(e.date + e.p, (cnt.get(e.date + e.p) ?? 0) + 1);
    const head = `<span class="lbl">Desde a última consulta (${fmtDay(last, { day: "numeric", month: "short" })}), dias com o diário completo</span>`;
    $("nprog").innerHTML = head + order().map(p => {
      let full = 0; for (let d = from; d <= t; d = addDays(d, 1)) if ((cnt.get(d + p) ?? 0) >= 4) full++;
      return `<div class="nrow"><span class="who" data-p="${p}"></span><span class="bar"><i style="width:${Math.round(full / total * 100)}%"></i></span><b>${full} de ${total}</b></div>`;
    }).join("");
    $("nprog").querySelectorAll<HTMLElement>(".who").forEach(el => (el.textContent = ctx.names[el.dataset.p as "a" | "b"]));
  } catch (e) { console.error(e); }
}
function preset(n: number) { $<HTMLInputElement>("rto").value = today(); $<HTMLInputElement>("rfrom").value = addDays(today(), -(n - 1)); }

async function build() {
  let from = $<HTMLInputElement>("rfrom").value, to = $<HTMLInputElement>("rto").value;
  if (!from || !to) return;
  if (from > to) [from, to] = [to, from];
  $("rgo").textContent = "A preparar…";
  try {
    const [log, water] = await Promise.all([ctx.store.range(from, to), ctx.store.waterRange(from, to)]);
    const L = new Map(log.map(e => [`${e.date}_${e.p}_${e.m}`, e])), W = new Map(water.map(w => [`${w.date}_${w.p}`, w]));
    const days: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    const long = (s: string) => fmtDay(s, { day: "numeric", month: "long" });
    let out = `Diário alimentar: ${long(from)} a ${long(to)}\n`;
    for (const p of order()) {
      out += `\n=== ${ctx.names[p]} ===\n`;
      let full = 0, wet = 0;
      for (const d of days) {
        const rows = M.map(([m, l]) => { const e = L.get(`${d}_${p}_${m}`); if (e?.skip) return ""; return e && (e.text.trim() || e.time) ? `  ${l}${e.time ? ` (${e.time})` : ""}: ${e.text.replace(/\n+/g, "; ") || "—"}` : ""; }).filter(Boolean);
        if (rows.length >= 4) full++;
        const w = W.get(`${d}_${p}`);
        if (w && w.ml >= w.goal) wet++;
        out += `\n${fmtDay(d, { weekday: "long", day: "numeric", month: "short" })}\n` + (rows.length ? rows.join("\n") : "  (sem registos)") + "\n" + (w ? `  Água: ${liters(w.ml)} de ${liters(w.goal)}\n` : "");
      }
      out += `\nDias com 4 ou mais refeições registadas: ${full} de ${days.length}. Meta de água cumprida: ${wet} de ${days.length}.\n`;
    }
    text = out; $("rout").textContent = out; $("rout").hidden = false; $("ract").hidden = false;
  } catch (e) { console.error(e); msg("Não foi possível preparar o resumo."); }
  $("rgo").textContent = "Preparar resumo";
}
