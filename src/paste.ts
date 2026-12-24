// Linha copiada do portal da nutricionista: os nove valores pela ordem da tabela. O portal copia também a diferença de peso para
// a consulta anterior (+0,4 ou −0,4, às vezes sem sinal): essa sai.
import type { BodyField } from "./store";

const ORDER: [BodyField, number, number][] = [["kg", 20, 400], ["bmi", 10, 80], ["fat", 1, 80], ["muscle", 1, 80], ["visceral", 0, 60], ["chest", 30, 300], ["waist", 30, 300], ["belly", 30, 300], ["hip", 30, 300]];
const MON = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export type Pasted = { date?: string; vals?: Partial<Record<BodyField, number>>; found: number };
export function parsePaste(raw: string): Pasted {
  let date: string | undefined;
  const t = raw.replace(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g, (_, d, m, y) => { date ??= `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`; return " "; })
    .replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (_, y, m, d) => { date ??= `${y}-${m}-${d}`; return " "; }).replace(/\b\d{1,2}:\d\d(:\d\d)?\b/g, " ");
  const u = t.replace(/\b(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?\s*(?:de\s+)?(\d{4})\b/gi, (_, d, m, y) => { date ??= `${y}-${String(MON.indexOf(m.toLowerCase()) + 1).padStart(2, "0")}-${d.padStart(2, "0")}`; return " "; });
  const all = [...u.matchAll(/([+\-−–±]\s*)?(\d+(?:[.,]\d+)?)/g)].map(x => ({ v: parseFloat(x[2].replace(",", ".")), s: !!x[1] })), free = all.filter(x => !x.s);
  const fits = (l: { v: number }[]) => l.length === 9 && l.every((x, i) => x.v >= ORDER[i][1] && x.v <= ORDER[i][2]);
  // sem sinal: tira-se um dos dez, a começar pelo que vem logo a seguir ao peso
  const drop = (l: typeof all) => l.length === 10 ? [1, 9, 2, 3, 4, 5, 6, 7, 8, 0].map(i => l.filter((_, j) => j !== i)).find(fits) : undefined;
  const ok = [free, all].find(fits) ?? drop(free) ?? drop(all);
  return { date, found: free.length, vals: ok && Object.fromEntries(ok.map((x, i) => [ORDER[i][0], x.v])) };
}
