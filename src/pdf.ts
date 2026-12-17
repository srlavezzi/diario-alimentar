// Resumo em PDF para mostrar à nutricionista: um bloco por dia, refeições lado a lado (eu | o outro), com fotos.
import { jsPDF } from "jspdf";
import type { Entry, Photo, Water } from "./store";
import { M, ctx, fmtDay, liters, order } from "./util";

export type Data = { from: string; to: string; days: string[]; L: Map<string, Entry>; W: Map<string, Water>; F: Map<string, Photo> };

// As letras normais do PDF só têm o alfabeto latino (acentos e ç incluídos); emojis e afins saem.
const safe = (s: string) => s.replace(/[\u2028\u2029]/g, "\n").replace(/[→⇒➜]/g, "-").replace(/[^\n\x20-\x7E\xA0-\xFF€–—‘’“”•…]/g, "")
  .replace(/[ \t]+/g, " ").replace(/ ([,.;:!?])/g, "$1").trim();

export function makePdf(d: Data): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, H = 297, MX = 14, top = 16, bottom = H - 14;
  const who = order(), labelW = 33, colW = (W - MX * 2 - labelW - 4) / 2, lh = 4.3, ph = 26;
  const ink = () => doc.setTextColor(20, 20, 20), mut = () => doc.setTextColor(115, 115, 115);
  let y = top;

  // cabeçalho
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); ink();
  doc.text("Diário alimentar", MX, y + 4);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); mut();
  const yr = (s: string) => fmtDay(s, { day: "numeric", month: "long", year: "numeric" });
  doc.text(safe(`${ctx.names[who[0]]} e ${ctx.names[who[1]]} · ${fmtDay(d.from, { day: "numeric", month: "long" })} a ${yr(d.to)}`), MX, y + 10);
  y += 17;

  const cell = (e: Entry | undefined, f: Photo | undefined) => {
    const lines = e && !e.skip && e.text.trim() ? (doc.setFontSize(9.5), doc.splitTextToSize(safe(e.text), colW - 2) as string[]) : [];
    const time = e && !e.skip && e.time ? e.time : "";
    let pw = 0, phh = 0;
    if (f) { const p = doc.getImageProperties(f.data); phh = ph; pw = Math.min(colW - 2, ph * p.width / p.height); }
    const h = (time ? lh : 0) + lines.length * lh + (f ? phh + 1.5 : 0);
    return { lines, time, f, pw, phh, h };
  };

  const dayHead = (day: string, cont = false) => {
    doc.setFillColor(242, 242, 242); doc.roundedRect(MX, y, W - MX * 2, 8, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); ink();
    const t = fmtDay(day, { weekday: "long", day: "numeric", month: "long" });
    doc.text(safe(t.charAt(0).toUpperCase() + t.slice(1) + (cont ? " (cont.)" : "")), MX + 2.5, y + 5.4);
    y += 10.5;
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); mut(); // nomes por cima de cada coluna
    who.forEach((p, i) => doc.text(safe(ctx.names[p]).toUpperCase(), MX + labelW + 2 + i * (colW + 2), y + 1.5));
    y += 5;
  };
  const room = (h: number, day: string) => { if (y + h > bottom) { doc.addPage(); y = top; dayHead(day, true); } };

  for (const day of d.days) {
    const rows = M.map(([m, l]) => {
      const cells = who.map(p => cell(d.L.get(`${day}_${p}_${m}`), d.L.get(`${day}_${p}_${m}`)?.skip ? undefined : d.F.get(`${day}_${p}_${m}`)));
      return { l, cells, h: Math.max(...cells.map(c => c.h)) };
    }).filter(r => r.h > 0);
    const water = who.map(p => d.W.get(`${day}_${p}`));
    const hasWater = water.some(w => w && w.ml > 0);
    if (y + 15.5 + (rows[0]?.h ?? 6) + 4 > bottom) { doc.addPage(); y = top; }
    dayHead(day);
    if (!rows.length && !hasWater) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(9.5); mut();
      doc.text("Sem registos.", MX + 2.5, y + 3); y += 8; continue;
    }
    for (const r of rows) {
      room(r.h + 3, day);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); ink();
      doc.text(r.l, MX + 2.5, y + 3.2);
      r.cells.forEach((c, i) => {
        const x = MX + labelW + 2 + i * (colW + 2); let yy = y + 3.2;
        if (c.time) { doc.setFont("helvetica", "bold"); doc.setFontSize(9); mut(); doc.text(c.time, x, yy); yy += lh; }
        if (c.lines.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); ink(); doc.text(c.lines, x, yy, { lineHeightFactor: 1.2 }); yy += c.lines.length * lh; }
        if (c.f) doc.addImage(c.f.data, "JPEG", x, yy - 2.4, c.pw, c.phh, `${c.f.date}_${c.f.p}_${c.f.m}`, "FAST");
        if (!c.h) { doc.setFont("helvetica", "normal"); mut(); doc.text("—", x, y + 3.2); }
      });
      y += r.h + 2.5;
      doc.setDrawColor(230, 230, 230); doc.setLineWidth(0.2); doc.line(MX + 2.5, y - 1, W - MX - 2.5, y - 1);
      y += 1;
    }
    if (hasWater) {
      room(7, day);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); ink(); doc.text("Água", MX + 2.5, y + 3.2);
      doc.setFont("helvetica", "normal");
      water.forEach((w, i) => { const x = MX + labelW + 2 + i * (colW + 2); if (w && w.ml > 0) doc.text(safe(`${liters(w.ml)} de ${liters(w.goal)}`), x, y + 3.2); else { mut(); doc.text("—", x, y + 3.2); ink(); } });
      y += 7;
    }
    y += 4;
  }

  // número das páginas
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); mut(); doc.text(`${i} / ${n}`, W - MX, H - 7, { align: "right" }); }
  return doc.output("blob");
}

// Partilhar o PDF (no iPhone abre a folha de partilha: WhatsApp, Mail, Ficheiros...). Senão, descarrega.
export async function sendPdf(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Diário alimentar" }); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

