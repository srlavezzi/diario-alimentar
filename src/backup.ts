// Repor uma cópia guardada: mostra o que falta na app e junta só isso. Nunca apaga nem escreve por cima.
// As compras, os nomes e as metas ficam de fora: o que se riscou ou mudou de propósito não deve voltar.
import { $, ctx } from "./util";

const PARTS: [string, string][] = [["log", "Refeições"], ["water", "Dias de água"], ["body", "Medições"], ["photo", "Fotos"], ["react", "Reações"]];
type Row = [string, string, object];
let todo: Row[] = [];

export function initRestore() {
  const inp = $<HTMLInputElement>("rsin"), dlg = $<HTMLDialogElement>("rsdlg"), go = $<HTMLButtonElement>("rsgo"), note = $("rsnote"), list = $("rslist");
  $("restore").addEventListener("click", () => { $<HTMLDialogElement>("odlg").close(); inp.value = ""; inp.click(); });
  $("rsclose").addEventListener("click", () => dlg.close());
  inp.addEventListener("change", async () => {
    const f = inp.files?.[0]; if (!f) return;
    todo = []; go.hidden = true; list.innerHTML = ""; $("rstitle").textContent = "Repor cópia"; note.textContent = "A comparar com o que está na app…"; dlg.showModal();
    let d: Record<string, unknown>;
    try { d = JSON.parse(await f.text()); if (d?.app !== "diario-alimentar") throw new Error("outro ficheiro"); }
    catch { note.textContent = "Este ficheiro não é uma cópia do diário. Escolhe um que comece por diario-alimentar_copia."; return; }
    try {
      const now = await ctx.store.exportAll();
      list.innerHTML = PARTS.map(([k, l]) => {
        const miss = Object.entries((d[k] ?? {}) as object).filter(([id, v]) => /^[\w-]{1,60}$/.test(id) && v && typeof v === "object" && !(id in (now[k] ?? {})));
        for (const [id, v] of miss) todo.push([k, id, v]);
        return `<li><span class="t">${l} em falta</span><b>${miss.length}</b></li>`;
      }).join("");
      const at = new Date(String(d.savedAt));
      if (!isNaN(+at)) $("rstitle").textContent = "Cópia de " + at.toLocaleDateString("pt-PT");
      note.textContent = todo.length ? "Junta só o que falta. O que já está na app não muda. Refeições apagadas de propósito depois da cópia também voltam." : "Não falta nada: está tudo na app.";
      go.hidden = !todo.length; go.disabled = false;
    } catch (e) { console.error(e); note.textContent = "Não foi possível comparar. Confirma que tens internet."; }
  });
  go.addEventListener("click", async () => {
    go.disabled = true; let ok = 0; const bad: Row[] = [];
    for (let i = 0; i < todo.length; i += 20) {
      note.textContent = `A juntar ${Math.min(i + 20, todo.length)} de ${todo.length}…`;
      const part = todo.slice(i, i + 20), r = await Promise.allSettled(part.map(([c, id, v]) => ctx.store.addMissing(c, id, v)));
      r.forEach((x, j) => { if (x.status === "fulfilled") ok++; else { console.error(x.reason); bad.push(part[j]); } });
    }
    todo = bad; go.hidden = !bad.length; go.disabled = false; list.innerHTML = "";
    note.textContent = bad.length ? `Juntei ${ok}. Ficaram ${bad.length} por juntar: tenta outra vez.` : `Feito: ${ok} ${ok === 1 ? "registo voltou" : "registos voltaram"} à app.`;
  });
}
