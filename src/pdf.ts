// Resumo em PDF para a nutricionista: capa com o logótipo, um cartão por dia com as refeições
// dos dois lado a lado (eu | o outro), hora em etiqueta, fotos e água em barra.
import { jsPDF } from "jspdf";
import type { Entry, Photo, Water } from "./store";
import { M, ctx, fmtDay, liters, order } from "./util";

export type Data = { from: string; to: string; days: string[]; L: Map<string, Entry>; W: Map<string, Water>; F: Map<string, Photo>; next?: string };

// As letras do PDF só têm o alfabeto latino (acentos e ç incluídos); emojis e afins saem.
const safe = (s: string) => s.replace(/[\u2028\u2029]/g, "\n").replace(/[→⇒➜]/g, "-").replace(/[^\n\x20-\x7E\xA0-\xFF€–—‘’“”•…]/g, "")
  .replace(/[ \t]+/g, " ").replace(/ ([,.;:!?])/g, "$1").trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// cores (monocromático, como a app)
type RGB = [number, number, number];
const INK: RGB = [17, 17, 17], MUT: RGB = [118, 118, 118], LINE: RGB = [228, 228, 228], SOFT: RGB = [244, 244, 244], WHITE: RGB = [255, 255, 255];

export function makePdf(d: Data): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const PW = 210, PH = 297, MX = 14, CW = PW - MX * 2, PAD = 5, bottom = PH - 16;
  const who = order(), labelW = 30, gap = 6, colW = (CW - PAD * 2 - labelW - gap) / 2, lh = 4.5, maxPh = 34;
  const colX = (i: number) => MX + PAD + labelW + i * (colW + gap);
  const fill = (c: RGB) => doc.setFillColor(...c), draw = (c: RGB) => doc.setDrawColor(...c), color = (c: RGB) => doc.setTextColor(...c);
  const font = (style: "normal" | "bold", size: number, c: RGB = INK) => { doc.setFont("helvetica", style); doc.setFontSize(size); color(c); };
  const period = `${fmtDay(d.from, { day: "numeric", month: "long" })} a ${fmtDay(d.to, { day: "numeric", month: "long", year: "numeric" })}`;
  const names = `${ctx.names[who[0]]} e ${ctx.names[who[1]]}`;

  // logótipo: colher e garfo brancos num quadrado preto arredondado (igual ao ícone da app)
  const logo = (x: number, y: number, s: number) => {
    const u = s / 1024; fill(INK); doc.roundedRect(x, y, s, s, s * 0.22, s * 0.22, "F"); fill(WHITE);
    doc.ellipse(x + 400 * u, y + 370 * u, 100 * u, 140 * u, "F");
    doc.roundedRect(x + 378 * u, y + 480 * u, 44 * u, 330 * u, 22 * u, 22 * u, "F");
    for (const tx of [545, 595, 645, 695]) doc.roundedRect(x + tx * u, y + 230 * u, 26 * u, 190 * u, 13 * u, 13 * u, "F");
    doc.roundedRect(x + 545 * u, y + 400 * u, 176 * u, 80 * u, 40 * u, 40 * u, "F");
    doc.roundedRect(x + 611 * u, y + 470 * u, 44 * u, 340 * u, 22 * u, 22 * u, "F");
  };

  // capa: faixa preta com o logótipo, título, nomes e período
  let y = 14;
  fill(INK); doc.roundedRect(MX, y, CW, 38, 5, 5, "F");
  draw(WHITE); doc.setLineWidth(0.3);
  logo(MX + 7, y + 7, 24);
  doc.setDrawColor(70, 70, 70); doc.roundedRect(MX + 7, y + 7, 24, 24, 24 * 0.22, 24 * 0.22, "S");
  font("bold", 21, WHITE); doc.text("Diário alimentar", MX + 37, y + 16);
  font("normal", 11, [205, 205, 205]); doc.text(safe(names), MX + 37, y + 23.5);
  font("normal", 9.5, [160, 160, 160]); doc.text(safe(cap(period)), MX + 37, y + 29.5);
  if (d.next) { font("bold", 8, [160, 160, 160]); doc.text("PRÓXIMA CONSULTA", MX + CW - 7, y + 14, { align: "right" }); font("bold", 11, WHITE); doc.text(safe(d.next), MX + CW - 7, y + 20, { align: "right" }); }
  y += 46;

  // cabeçalho pequeno nas outras páginas
  const newPage = () => {
    doc.addPage(); y = 12;
    logo(MX, y, 7);
    font("bold", 9.5); doc.text("Diário alimentar", MX + 9.5, y + 3.2);
    font("normal", 8.5, MUT); doc.text(safe(names), MX + 9.5, y + 6.6);
    doc.text(safe(cap(period)), PW - MX, y + 4.8, { align: "right" });
    draw(LINE); doc.setLineWidth(0.25); doc.line(MX, y + 10, PW - MX, y + 10);
    y += 15;
  };

  // medir uma célula (hora + texto + foto) antes de desenhar
  type Cell = { time: string; tw: number; lines: string[]; f?: Photo; pw: number; ph: number; h: number };
  const measure = (e?: Entry, f?: Photo): Cell => {
    if (e?.skip) return { time: "", tw: 0, lines: [], pw: 0, ph: 0, h: 0 }; // saltada: não aparece
    const time = e?.time ?? "";
    font("bold", 8.5); const tw = time ? doc.getTextWidth(time) + 4 : 0; // largura da etiqueta da hora
    font("normal", 10);
    // a hora fica à esquerda na primeira linha; o texto começa a seguir e continua por baixo
    let lines: string[] = [];
    const txt = e?.text.trim() ? safe(e.text) : "";
    if (txt) {
      const first = (doc.splitTextToSize(txt, colW - (tw ? tw + 2 : 0)) as string[])[0];
      const rest = txt.slice(txt.indexOf(first) + first.length).replace(/^[ \n]+/, "");
      lines = [first, ...(rest ? (doc.splitTextToSize(rest, colW) as string[]) : [])];
    }
    let pw = 0, ph = 0;
    if (f) { const p = doc.getImageProperties(f.data); ph = Math.min(maxPh, colW * p.height / p.width); pw = ph * p.width / p.height; }
    const textH = Math.max(lines.length * lh, time ? 5 : 0);
    const h = textH + (f ? ph + (textH ? 2 : 0) : 0);
    return { time, tw, lines, f, pw, ph, h };
  };

  const dayHeadH = 17, waterH = 12;
  for (const day of d.days) {
    const rows = M.map(([m, l]) => {
      const cells = who.map(p => measure(d.L.get(`${day}_${p}_${m}`), d.F.get(`${day}_${p}_${m}`)));
      return { l, cells, h: Math.max(...cells.map(c => c.h)) };
    }).filter(r => r.h > 0);
    const water = who.map(p => d.W.get(`${day}_${p}`)), hasWater = water.some(w => w && w.ml > 0);
    const empty = !rows.length && !hasWater;
    const bodyH = empty ? 9 : rows.reduce((s, r) => s + r.h + 5, 0) + (hasWater ? waterH : 0);
    const total = dayHeadH + bodyH + 4;
    // um dia que cabe numa página nunca se parte: passa inteiro para a seguinte
    const fresh = bottom - 27;
    if (y + total > bottom && (total <= fresh || y + dayHeadH + (rows[0]?.h ?? 9) + 10 > bottom)) newPage();

    // cartão do dia: desenha-se a moldura em cada página por onde passa
    let top = y;
    const frame = (y1: number) => { draw(LINE); doc.setLineWidth(0.3); doc.roundedRect(MX, top, CW, y1 - top, 3.5, 3.5, "S"); };
    const head = (cont: boolean) => {
      fill(SOFT); doc.roundedRect(MX, y, CW, 11, 3.5, 3.5, "F"); doc.rect(MX, y + 6, CW, 5, "F");
      const t = fmtDay(day, { weekday: "long" }), dd = fmtDay(day, { day: "numeric", month: "long" });
      font("bold", 12); doc.text(safe(cap(t)), MX + PAD, y + 7.4);
      const tw = doc.getTextWidth(safe(cap(t)));
      font("normal", 10.5, MUT); doc.text(safe(dd + (cont ? " (continuação)" : "")), MX + PAD + tw + 2.5, y + 7.4);
      y += 11;
      font("bold", 7.5, MUT);
      who.forEach((p, i) => doc.text(safe(ctx.names[p]).toUpperCase(), colX(i), y + 4.6));
      y += 6;
    };
    head(false);
    if (empty) { font("normal", 9.5, MUT); doc.text("Sem registos neste dia.", MX + PAD, y + 4.5); y += 9; }

    rows.forEach((r, ri) => {
      if (y + r.h + 5 > bottom) { y += 1; frame(y); newPage(); top = y; head(true); }
      y += 2.5;
      font("bold", 9.5); doc.text(r.l, MX + PAD, y + 3.6);
      r.cells.forEach((c, i) => {
        const x = colX(i); let yy = y;
        if (!c.h) { font("normal", 10, [190, 190, 190]); doc.text("—", x, yy + 3.6); return; }
        if (c.time) { font("bold", 8.5); fill(SOFT); doc.roundedRect(x, yy - 0.3, c.tw, 4.8, 2.4, 2.4, "F"); doc.text(c.time, x + 2, yy + 3.15); }
        if (c.lines.length) {
          font("normal", 10);
          doc.text(c.lines[0], x + (c.tw ? c.tw + 2 : 0), yy + 3.4);
          if (c.lines.length > 1) doc.text(c.lines.slice(1), x, yy + 3.4 + lh, { lineHeightFactor: 1.27 });
        }
        yy += Math.max(c.lines.length * lh, c.time ? 5 : 0);
        if (c.f) {
          if (c.lines.length || c.time) yy += 2;
          doc.addImage(c.f.data, "JPEG", x, yy, c.pw, c.ph, `${c.f.date}_${c.f.p}_${c.f.m}`, "FAST");
          draw(LINE); doc.setLineWidth(0.3); doc.roundedRect(x, yy, c.pw, c.ph, 1.5, 1.5, "S");
        }
      });
      y += r.h + 2.5;
      if (ri < rows.length - 1 || hasWater) { draw(LINE); doc.setLineWidth(0.2); doc.line(MX + PAD, y, MX + CW - PAD, y); }
    });

    if (hasWater) {
      if (y + waterH > bottom) { y += 1; frame(y); newPage(); top = y; head(true); }
      y += 3;
      font("bold", 9.5); doc.text("Água", MX + PAD, y + 3.6);
      water.forEach((w, i) => {
        const x = colX(i);
        if (!w || w.ml <= 0) { font("normal", 10, [190, 190, 190]); doc.text("—", x, y + 3.6); return; }
        const bw = colW * 0.5, k = Math.min(1, w.ml / Math.max(1, w.goal));
        fill(SOFT); doc.roundedRect(x, y + 1.6, bw, 2.6, 1.3, 1.3, "F");
        if (k > 0) { fill(INK); doc.roundedRect(x, y + 1.6, Math.max(2.6, bw * k), 2.6, 1.3, 1.3, "F"); }
        font("normal", 9.5); doc.text(safe(`${liters(w.ml)} de ${liters(w.goal)}`), x + bw + 3, y + 3.9);
      });
      y += waterH - 3;
    }
    y += 2; frame(y); y += 6;
  }

  // rodapé com o número da página
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); font("normal", 8, MUT);
    doc.text("Diário alimentar", MX, PH - 8);
    doc.text(`Página ${i} de ${n}`, PW - MX, PH - 8, { align: "right" });
  }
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

// Pré-visualização: desenha as páginas do PDF dentro da app (pdf.js).
export async function previewPdf(blob: Blob, box: HTMLElement) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  box.replaceChildren();
  const width = Math.min(box.clientWidth || 360, 820), dpr = Math.min(window.devicePixelRatio || 1, 3);
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    const c = document.createElement("canvas");
    c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
    c.style.width = Math.floor(vp.width) + "px"; c.style.height = Math.floor(vp.height) + "px";
    c.className = "pdfpage"; c.setAttribute("aria-label", `Página ${i} de ${pdf.numPages}`);
    box.append(c);
    await page.render({ canvas: c, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
  }
  await pdf.cleanup?.();
}
