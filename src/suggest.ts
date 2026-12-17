// Refeições favoritas: só sugere, nunca escreve sozinho.
import type { Person } from "./store";
import { addDays, ctx, today } from "./util";

const idx = new Map<string, Map<string, number>>(); // "p_m" -> texto -> vezes
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

export async function loadSuggest() {
  try {
    const list = await ctx.store.range(addDays(today(), -90), today());
    idx.clear();
    for (const e of list) {
      const t = e.text.trim(); if (!t) continue;
      const k = e.p + "_" + e.m, m = idx.get(k) ?? new Map<string, number>();
      m.set(t, (m.get(t) ?? 0) + 1); idx.set(k, m);
    }
  } catch (e) { console.error(e); }
}

export function suggestions(p: Person, m: string, typed: string): string[] {
  const q = norm(typed), seen = new Set<string>(), out: [string, number][] = [];
  for (const [who, bonus] of [[p, 1000], [p === "a" ? "b" : "a", 0]] as const) {
    for (const [t, n] of idx.get(who + "_" + m) ?? []) {
      const nt = norm(t);
      if (seen.has(nt) || nt === q || (q && !nt.includes(q))) continue;
      seen.add(nt); out.push([t, n + bonus]);
    }
  }
  return out.sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0]);
}
