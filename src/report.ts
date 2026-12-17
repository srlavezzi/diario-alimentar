// Separador Consulta: resumo de um intervalo de datas para mostrar à nutricionista.
import { $, M, P, addDays, copy, ctx, fmtDay, liters, msg, share, today } from "./util";
import { bodyList, FIELD, fmt } from "./body";
import type { BodyField } from "./store";

let text = "";

export function initReport() {
  preset(7);
  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach(b => b.addEventListener("click", () => { preset(Number(b.dataset.preset)); build(); }));
  $("rgo").addEventListener("click", build);
  $("rshare").addEventListener("click", () => share("Diário alimentar", text, $<HTMLButtonElement>("rshare")));
  $("rcopy").addEventListener("click", () => copy(text, $<HTMLButtonElement>("rcopy")));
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
    for (const p of P) {
      out += `\n=== ${ctx.names[p]} ===\n`;
      const mine = bodyList().filter(b => b.p === p);
      for (const f of ["kg", "waist", "fat", "muscle"] as BodyField[]) {
        const ps = mine.filter(b => b[f] !== undefined);
        const start = [...ps].reverse().find(b => b.date <= from) ?? ps.find(b => b.date >= from && b.date <= to);
        const end = [...ps].reverse().find(b => b.date <= to);
        if (!end) continue;
        const d = (b: typeof end) => fmtDay(b.date, { day: "numeric", month: "short" });
        out += start && start !== end ? `${FIELD[f].l}: ${fmt(f, start[f]!)} (${d(start)}) → ${fmt(f, end[f]!)} (${d(end)})\n` : `${FIELD[f].l}: ${fmt(f, end[f]!)} (${d(end)})\n`;
      }
      let full = 0, wet = 0;
      for (const d of days) {
        const rows = M.map(([m, l]) => { const e = L.get(`${d}_${p}_${m}`); return e && (e.text.trim() || e.time) ? `  ${l}${e.time ? ` (${e.time})` : ""}: ${e.text.replace(/\n+/g, "; ") || "—"}` : ""; }).filter(Boolean);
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
