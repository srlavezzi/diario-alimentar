// Dados do relógio: um atalho no iPhone lê a app Saúde e manda o texto em bruto para health/{dia}_{pessoa}. Aqui é que se interpreta.
import type { HealthDoc, Person } from "./store";
import { $, addDays, changed, copy, ctx, iso, onCtx, pad, parse, today } from "./util";
import { firebaseConfig } from "./firebase-config";

export const HEALTH_FIELDS = ["steps", "sleep", "kcal"] as const; // sleep em minutos; kcal = ativas + repouso
export type HealthField = (typeof HEALTH_FIELDS)[number];
type Raw = HealthField | "rest"; // aqui kcal são só as ativas; a soma faz-se em healthSeries
// uma noite: de adormecer (a) a acordar (b), com os bocados [início, fim, fase]
export const PHASES = ["Acordado", "Leve", "REM", "Profundo"];
export type Night = { a: number; b: number; segs: [number, number, number][] };
type Day = Partial<Record<Raw, number>> & { night?: Night };
let days: Record<Person, Map<string, Day>> = { a: new Map(), b: new Map() };

const MON = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], EN: Record<string, number> = { feb: 1, apr: 3, may: 4, aug: 7, sep: 8, oct: 9, dec: 11 };
// O formato da data depende do iPhone: 2026-12-24T08:15, 24/12/2026, 08:15 ou 24 de dez. de 2026, 08:15.
export function when(s: string): Date | null {
  const h = /(\d{1,2}):(\d\d)/.exec(s), H = h ? +h[1] : 0, m = h ? +h[2] : 0;
  let r = /(\d{4})-(\d\d)-(\d\d)/.exec(s);
  if (r) return new Date(+r[1], +r[2] - 1, +r[3], H, m);
  r = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (r) return new Date(+r[3], +r[2] - 1, +r[1], H, m);
  r = /(\d{1,2})\s+(?:de\s+)?([a-zç]{3})[a-zç]*\.?\s+(?:de\s+)?(\d{4})/i.exec(s);
  if (!r) return null;
  const k = r[2].toLowerCase(), mo = MON.indexOf(k) >= 0 ? MON.indexOf(k) : EN[k];
  return mo === undefined ? null : new Date(+r[3], mo, +r[1], H, m);
}
// 8.432 são milhares, 543,218 com um máximo de 20000 são casas decimais, 1.234,5 tem as duas coisas
function value(s: string, hi: number) {
  const t = (/\d[\d.,\s]*/.exec(s)?.[0] ?? "").replace(/\s/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(t) && +t.replace(/\D/g, "") <= hi) return +t.replace(/\D/g, "");
  const i = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  return i < 0 ? parseFloat(t) : parseFloat(t.slice(0, i).replace(/\D/g, "") + "." + t.slice(i + 1));
}

// raw = "#passos|datas|#|valores|#sono|inícios|#|fins|#|fases|#calorias|datas|#|valores|#repouso|datas|#|valores", com uma linha por amostra
export function parseRaw(raw: string): Map<string, Day> {
  const out = new Map<string, Day>(), put = <K extends keyof Day>(d: string, f: K, v: Day[K]) => out.set(d, { ...out.get(d), [f]: v });
  const cut = (name: string) => {
    const l = raw.split(/[|\n]/).map(x => x.trim()), i = l.indexOf("#" + name), cols: string[][] = [[]];
    if (i < 0) return cols;
    for (const x of l.slice(i + 1)) { if (x === "#") cols.push([]); else if (x.startsWith("#")) break; else if (x) cols.at(-1)!.push(x); }
    return cols;
  };
  const daily = (name: string, f: Raw, lo: number, hi: number) => {
    const [ds, vs = []] = cut(name);
    if (ds.length !== vs.length) return; // desencontrados: mais vale nada do que valores no dia errado
    ds.forEach((d, i) => { const t = when(d), v = value(vs[i], hi); if (t && v >= lo && v <= hi) put(iso(t), f, Math.round(v)); });
  };
  daily("passos", "steps", 1, 200_000);
  daily("calorias", "kcal", 1, 20_000);
  daily("repouso", "rest", 1, 20_000);
  // sono: junta os bocados a dormir (dois aparelhos ao mesmo tempo contam uma vez); a noite pertence ao dia em que se acorda
  const [st, en = [], ph = []] = cut("sono"), seg: [number, number][] = [];
  if (st.length === en.length && st.length === ph.length) st.forEach((s, i) => {
    const a = when(s), b = when(en[i]);
    if (a && b && b > a && !/acordad|despert|awake|cama|bed/i.test(ph[i])) seg.push([+a, +b]);
  });
  const sum = new Map<string, number>(); let cur: [number, number] | null = null;
  const close = () => { if (!cur) return; const e = new Date(cur[1]), d = e.getHours() >= 20 ? addDays(iso(e), 1) : iso(e); sum.set(d, (sum.get(d) ?? 0) + (cur[1] - cur[0]) / 60_000); };
  for (const [a, b] of seg.sort((x, y) => x[0] - y[0])) if (cur && a < cur[1]) cur[1] = Math.max(cur[1], b); else { close(); cur = [a, b]; }
  close();
  sum.forEach((v, d) => { if (v >= 20 && v <= 1200) put(d, "sleep", Math.round(v)); });
  // fases: sem bocados sobrepostos; mais de 90 minutos sem nada separa a noite de uma sesta, e fica a parte com mais sono
  const all: Night["segs"] = [];
  if (st.length === en.length && st.length === ph.length) st.forEach((s, i) => {
    const a = when(s), b = when(en[i]), n = ph[i]; if (!a || !b || b <= a || /cama|bed/i.test(n)) return;
    all.push([+a, +b, /acordad|despert|awake/i.test(n) ? 0 : /rem/i.test(n) ? 2 : /profund|deep/i.test(n) ? 3 : 1]);
  });
  const groups: Night["segs"][] = []; let end = 0;
  for (const [a, b, k] of all.sort((x, y) => x[0] - y[0])) {
    if (!groups.length || a - end > 90 * 60_000) groups.push([]);
    if (b > end) { groups.at(-1)!.push([Math.max(a, end), b, k]); end = b; }
  }
  for (const g of groups) {
    while (g.length && g[0][2] === 0) g.shift(); // acordado antes de adormecer e depois de acordar não é noite
    while (g.length && g.at(-1)![2] === 0) g.pop();
    if (!g.length) continue;
    const n: Night = { a: g[0][0], b: g.at(-1)![1], segs: g }, e = new Date(n.b), d = e.getHours() >= 20 ? addDays(iso(e), 1) : iso(e), old = out.get(d)?.night;
    if (asleep(n) >= 20 && (!old || asleep(n) > asleep(old))) put(d, "night", n);
  }
  return out;
}
export const asleep = (n: Night) => n.segs.reduce((s, [a, b, k]) => s + (k ? (b - a) / 60_000 : 0), 0);
export const nightOf = (p: Person, d: string) => days[p].get(d)?.night;

// Histórico: a app só vigia os envios do último mês. Os totais de cada dia ficam neste telemóvel, e os mais antigos
// leem-se da base de dados uma vez, quando se pede 6 meses ou 1 ano.
const RAWS = ["steps", "kcal", "rest", "sleep"] as const;
const demo = () => new URLSearchParams(location.search).has("demo"); // a demonstração vive no mesmo endereço: não se misturam
let hist: Record<Person, Record<string, (number | null)[]>> = { a: {}, b: {} }, docs: HealthDoc[] = [], older: HealthDoc[] = [], full = false;
function loadHist() { try { if (!demo()) hist = { a: {}, b: {}, ...JSON.parse(localStorage.getItem("whist") ?? "{}") }; } catch {} }
function saveHist() {
  for (const p of ["a", "b"] as const) days[p].forEach((v, d) => { hist[p][d] = RAWS.map(f => v[f] ?? null); });
  try { if (!demo()) localStorage.setItem("whist", JSON.stringify(hist)); } catch {}
}
export const clearHist = () => { hist = { a: {}, b: {} }; docs = []; older = []; full = false; try { localStorage.removeItem("whist"); localStorage.removeItem("whistfull"); } catch {} };
export async function loadOlder() {
  try { full ||= !demo() && localStorage.getItem("whistfull") === "1"; } catch {}
  if (full) return;
  older = await ctx.store.healthRange(addDays(today(), -366), addDays(today(), -30));
  full = true; merge(docs); changed();
  try { if (!demo()) localStorage.setItem("whistfull", "1"); } catch {}
}

function merge(l: HealthDoc[]) {
  days = { a: new Map(), b: new Map() }; docs = l;
  for (const p of ["a", "b"] as const) for (const [d, v] of Object.entries(hist[p])) days[p].set(d, Object.fromEntries(RAWS.map((f, i) => [f, v[i] ?? undefined])));
  for (const h of [...older, ...l].sort((x, y) => x.date.localeCompare(y.date))) parseRaw(h.raw).forEach((v, d) => {
    const o = days[h.p].get(d) ?? {}, n: Day = { ...o, ...v };
    // o primeiro dia de cada envio vem cortado: fica o maior
    for (const f of [...HEALTH_FIELDS, "rest"] as const) if (o[f] !== undefined && v[f] !== undefined) n[f] = Math.max(o[f]!, v[f]!);
    if (o.night && v.night && asleep(o.night) > asleep(v.night)) n.night = o.night;
    days[h.p].set(d, n);
  });
  saveHist();
}
// depois da meia-noite e até às 05:00 ainda é o dia anterior, como no resto do diário
// calorias: com repouso, só entram os dias que têm as duas, para não misturar totais com metades; sem repouso, ficam as ativas
export const kcalTotal = (p: Person) => [...days[p].values()].some(v => v.rest !== undefined && v.kcal !== undefined);
export const healthSeries = (p: Person, f: HealthField) => {
  const sum = f === "kcal" && kcalTotal(p), get = (v: Day) => (sum ? (v.kcal !== undefined && v.rest !== undefined ? v.kcal + v.rest : undefined) : v[f]);
  return [...days[p]].filter(([d, v]) => get(v) !== undefined && d <= today()).map(([date, v]) => ({ date, v: get(v)!, move: sum ? v.kcal : undefined })).sort((x, y) => x.date.localeCompare(y.date));
};

// Aviso no Dia: 5 dias sem novidades nos passos ou no sono (os passos também vêm do telemóvel, o sono só do relógio).
const STALE = 5, WAPP: Record<Person, string> = { a: "Garmin Connect", b: "Huawei Health" };
let loaded = false;
function drawStale() {
  const box = $("wstale"), p = ctx.me, key = "watch:" + p;
  if (!loaded) return;
  let last = (["steps", "sleep"] as const).map(f => healthSeries(p, f).at(-1)?.date ?? "").filter(Boolean).sort()[0] ?? "";
  // o último dia fica no telemóvel, para o aviso não desaparecer quando os dados passam dos 30 dias
  try { if (last) localStorage.setItem(key, last); else last = localStorage.getItem(key) ?? ""; } catch {}
  const n = last ? Math.round((+parse(today()) - +parse(last)) / 86400_000) : 0;
  box.hidden = n < STALE || ctx.day !== today();
  if (!box.hidden) box.textContent = `Há ${n} dias sem dados novos do relógio. Abre a app ${WAPP[p]} e espera que sincronize.`;
}
export function watchHealthData() { loadHist(); return ctx.store.watchHealth(addDays(today(), -30), l => { merge(l); loaded = true; changed(); }); }

const TEMPLATE = "#passos\nINICIO\n#\nVALOR\n#sono\nINICIO\n#\nFIM\n#\nVALOR\n#calorias\nINICIO\n#\nVALOR\n#repouso\nINICIO\n#\nVALOR";
export function initHealth() {
  onCtx(drawStale); document.addEventListener("visibilitychange", drawStale);
  const dlg = $<HTMLDialogElement>("wdlg"), get = { url: "", body: "", tpl: TEMPLATE };
  $("wlink").addEventListener("click", async () => {
    $("wmsg").textContent = "A preparar…"; get.url = get.body = ""; dlg.showModal();
    try {
      const p = ctx.me, k = (await ctx.store.getHealthKey())[p]; if (!k) throw new Error("sem chave");
      get.url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/health/DATA_${p}`;
      get.body = JSON.stringify({ fields: { p: { stringValue: p }, k: { stringValue: k }, raw: { stringValue: "TEXTO" } } });
      $("wmsg").textContent = `Atalho de ${ctx.names[p]}. Não o partilhes: leva a tua chave.`;
    } catch (e) { console.error(e); $("wmsg").textContent = "Não foi possível preparar. Confirma que tens internet."; }
  });
  dlg.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-c]"); if (!b) return;
    const t = get[b.dataset.c as keyof typeof get]; if (t) copy(t, b);
  });
  $("wclose").addEventListener("click", () => dlg.close());
}
export const hhmm = (v: number) => `${Math.floor(v / 60)}h${pad(Math.round(v) % 60)}`;
