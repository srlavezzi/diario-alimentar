// Refeições favoritas: só sugere, nunca escreve sozinho.
import type { Person } from "./store";
import { addDays, ctx, today } from "./util";

// Refeições que partilham sugestões: almoço com jantar, pequeno-almoço com lanche.
const GROUP: Record<string, string> = { pa: "pl", la: "pl", al: "aj", ja: "aj", ce: "ce" };

const idx = new Map<string, Map<string, number>>(); // "p_grupo" -> texto -> vezes
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

export async function loadSuggest() {
  try {
    const list = await ctx.store.range(addDays(today(), -90), today());
    idx.clear();
    for (const e of list) {
      const t = e.text.trim(); if (!t) continue;
      const k = e.p + "_" + (GROUP[e.m] ?? e.m), m = idx.get(k) ?? new Map<string, number>();
      m.set(t, (m.get(t) ?? 0) + 1); idx.set(k, m);
    }
  } catch (e) { console.error(e); }
}

// Só aparece depois de escrever pelo menos uma letra. "F" mostra Filetes e Frango; "Fr" só Frango.
export function suggestions(p: Person, m: string, typed: string): string[] {
  const q = norm(typed);
  if (!/[a-z]/.test(q)) return [];
  const g = GROUP[m] ?? m, seen = new Set<string>(), out: [string, number][] = [];
  for (const [who, bonus] of [[p, 1000], [p === "a" ? "b" : "a", 0]] as const) {
    for (const [t, n] of idx.get(who + "_" + g) ?? []) {
      const nt = norm(t);
      if (seen.has(nt) || nt === q) continue;
      // primeiro o que começa pelo que escreveste, depois o que tem uma palavra a começar assim
      const rank = nt.startsWith(q) ? 2000 : (" " + nt.replace(/[,;.+/()-]/g, " ")).includes(" " + q) ? 0 : -1;
      if (rank < 0) continue;
      seen.add(nt); out.push([t, n + bonus + rank]);
    }
  }
  return out.sort((x, y) => y[1] - x[1]).slice(0, 4).map(x => x[0]);
}
