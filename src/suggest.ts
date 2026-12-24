// Sugestões: só sugere, nunca escreve sozinho.
// Guarda cada prato, bebida ou alimento em separado (não a refeição inteira) e ignora quantidades:
// "2 filetes, copo de sumo" vira "filetes" e "copo de sumo". Escrever "1 fi" sugere "filetes" e fica "1 filetes".
// Um alimento novo passa a ser sugerido logo depois de gravado (não é preciso reabrir a app).
import type { Entry, Person } from "./store";
import { addDays, ctx, today } from "./util";

// Refeições que partilham sugestões: almoço com jantar, pequeno-almoço com lanche.
const GROUP: Record<string, string> = { pa: "pl", la: "pl", al: "aj", ja: "aj", ce: "ce" };

const idx = new Map<string, Map<string, { t: string; n: number }>>(); // "p_grupo" -> item normalizado -> {texto, vezes}
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// Separa uma refeição em itens só por vírgula e por linha ("pão com queijo e fiambre" fica inteiro).
const SPLIT = /\n|,/;
// Quantidade no início: "2", "1/2", "½", "30 g de", "2x", "200ml de"... fica de fora.
const QTY = /^(?:\d+(?:[.,/]\d+)?|[½¼¾⅓])\s*(?:x|un|unid\.?|uni|g|gr|grs|gramas?|kg|ml|cl|dl|l|lt|litros?)?\.?\s*(?:de\s+)?/i;
const TAILQTY = /\s*(?:x\s*\d+|\d+\s*x|\(\s*\d+[^)]*\))\s*$/i;
export const splitQty = (seg: string) => {
  const lead = seg.match(/^\s*/)![0], rest = seg.slice(lead.length), q = rest.match(QTY)?.[0] ?? "";
  return { prefix: lead + q, item: rest.slice(q.length) };
};
const clean = (seg: string) => splitQty(seg).item.replace(TAILQTY, "").replace(/[.\s]+$/, "").trim();

// Último dia com registos antes de hoje, para o aviso de ontem (sem leituras a mais).
export const lastBefore: Record<Person, string> = { a: "", b: "" };

// Refeições dos últimos 120 dias, em memória, para a procura.
export const RANGE = 120;
export const recent = new Map<string, Entry>();
export let recentReady = false; // antes disto, um dia sem refeições aqui pode só ainda não ter chegado
// O que se vê de um dia aberto também atualiza as sugestões e a procura (ex.: o que o outro acabou de escrever).
export function noteDay(date: string, list: Entry[]) {
  const now = new Set(list.map(ekey));
  for (const e of [...recent.values()]) if (e.date === date && !now.has(ekey(e))) noteSaved({ date, p: e.p, m: e.m });
  for (const e of list) { const old = recent.get(ekey(e)); if (!old || old.text !== e.text || !!old.skip !== !!e.skip) noteSaved(e); }
}

export async function loadSuggest() {
  try {
    const list = await ctx.store.range(addDays(today(), -RANGE), today());
    idx.clear(); byEntry.clear(); recent.clear();
    for (const p of ["a", "b"] as const) lastBefore[p] = list.filter(e => e.p === p && e.date < today()).map(e => e.date).sort().at(-1) ?? "";
    for (const e of list) add(e);
    recentReady = true; document.dispatchEvent(new Event("recent"));
  } catch (e) { console.error(e); }
}

// O que cada refeição pôs no índice, para a poder tirar quando muda (sem reler a base de dados).
const byEntry = new Map<string, { k: string; items: string[] }>();
const ekey = (e: { date: string; p: string; m: string }) => `${e.date}_${e.p}_${e.m}`;
function add(e: Entry) {
  recent.set(ekey(e), e);
  if (e.skip || !e.text.trim()) return;
  const k = e.p + "_" + (GROUP[e.m] ?? e.m), m = idx.get(k) ?? new Map(), items: string[] = [];
  for (const seg of e.text.split(SPLIT)) {
    const t = clean(seg), nt = norm(t);
    if (nt.length < 2 || !/[a-z]/.test(nt)) continue;
    const cur = m.get(nt); m.set(nt, { t: cur?.t ?? t.charAt(0).toUpperCase() + t.slice(1), n: (cur?.n ?? 0) + 1 });
    items.push(nt);
  }
  idx.set(k, m); byEntry.set(ekey(e), { k, items });
}
function remove(key: string) {
  recent.delete(key);
  const old = byEntry.get(key); if (!old) return;
  const m = idx.get(old.k);
  for (const nt of old.items) { const c = m?.get(nt); if (!c) continue; if (c.n <= 1) m!.delete(nt); else c.n--; }
  byEntry.delete(key);
}
// Chamado depois de gravar uma refeição: só atualiza essa (0 leituras).
export function noteSaved(e: Entry | { date: string; p: string; m: string }) { remove(ekey(e)); if ("text" in e) add(e); }

// O pedaço que está a ser escrito agora: o que vem depois da última separação.
function current(text: string) {
  let start = 0;
  const re = new RegExp(SPLIT.source, "gi"); let mm: RegExpExecArray | null;
  while ((mm = re.exec(text))) start = mm.index + mm[0].length;
  return { start, seg: text.slice(start) };
}

// Só aparece depois de escrever pelo menos uma letra do alimento (os números não contam).
export function suggestions(p: Person, m: string, typed: string): string[] {
  const q = norm(splitQty(current(typed).seg).item);
  if (!/[a-z]/.test(q)) return [];
  const g = GROUP[m] ?? m, seen = new Set<string>(), out: [string, number][] = [];
  for (const [who, bonus] of [[p, 1000], [p === "a" ? "b" : "a", 0]] as const) {
    for (const [nt, { t, n }] of idx.get(who + "_" + g) ?? []) {
      if (seen.has(nt) || nt === q) continue;
      // primeiro o que começa pelo que escreveste, depois o que tem uma palavra a começar assim
      const rank = nt.startsWith(q) ? 2000 : (" " + nt.replace(/[,;.+/()-]/g, " ")).includes(" " + q) ? 0 : -1;
      if (rank < 0) continue;
      seen.add(nt); out.push([t, n + bonus + rank]);
    }
  }
  return out.sort((x, y) => y[1] - x[1]).slice(0, 5).map(x => x[0]);
}

// Tocar numa sugestão troca só o alimento que estavas a escrever; a quantidade e o resto ficam.
export function applySuggestion(text: string, item: string) {
  const { start, seg } = current(text), { prefix } = splitQty(seg);
  const keepCase = start > 0 || prefix.trim() ? item.charAt(0).toLowerCase() + item.slice(1) : item;
  return text.slice(0, start) + prefix + keepCase;
}

