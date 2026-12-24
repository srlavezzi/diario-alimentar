// O que há para avisar num certo minuto. Só contas: não envia nada, para se poder testar.
const pad = n => String(n).padStart(2, "0");
const L = ml => (ml / 1000).toLocaleString("pt-PT", { maximumFractionDigits: 2 }) + " L";
const list = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0];
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

// Hora de Lisboa, com a mudança da hora incluída. "day" é o dia do diário, que só muda às 05:00.
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function clock(ms) {
  const g = x => Object.fromEntries(fmt.formatToParts(x).map(p => [p.type, p.value])), n = g(ms), d = g(ms - 5 * 3600e3);
  return { date: `${n.year}-${n.month}-${n.day}`, time: `${n.hour}:${n.minute}`, day: `${d.year}-${d.month}-${d.day}` };
}
const addDays = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const DEFAULTS = { water: { on: false, from: 10, to: 20, every: 2 }, meals: { on: false, at: "21:30" }, visit: true, dates: true, react: true, shop: false, own: [] };
// Nunca confiar no que chega: só passam os campos conhecidos, com tamanhos e horas válidos.
export function cleanPrefs(x) {
  const h = (v, d) => Number.isInteger(v) && v >= 0 && v <= 23 ? v : d, w = x?.water ?? {}, m = x?.meals ?? {};
  return {
    water: { on: w.on === true, from: h(w.from, 10), to: h(w.to, 20), every: [1, 2, 3, 4].includes(w.every) ? w.every : 2 },
    meals: { on: m.on === true, at: HM.test(m.at) ? m.at : "21:30" }, visit: x?.visit !== false, dates: x?.dates !== false, react: x?.react !== false, shop: x?.shop === true,
    own: (Array.isArray(x?.own) ? x.own : []).filter(r => typeof r?.t === "string" && r.t.trim() && HM.test(r.at) && Array.isArray(r.days)).slice(0, 12)
      .map(r => ({ t: r.t.trim().slice(0, 80), at: r.at, days: [...new Set(r.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort(), on: r.on !== false })).filter(r => r.days.length),
  };
}

// Pílula: start = 1.º dia de uma cartela de 28; os comprimidos são os primeiros "len", o resto é pausa.
const DAY = /^\d{4}-\d\d-\d\d$/;
export function cleanPill(x) {
  if (!DAY.test(x?.start) || !HM.test(x.at)) return null;
  return { on: x.on === true, start: x.start, len: x.len === 24 ? 24 : 21, at: x.at, every: [15, 30, 60].includes(x.every) ? x.every : 30, show: x.show === true,
    ...(HM.test(x.nextAt) && DAY.test(x.nextFrom) ? { nextAt: x.nextAt, nextFrom: x.nextFrom } : {}), done: (Array.isArray(x.done) ? x.done : []).filter(d => DAY.test(d)).slice(0, 5) };
}
const since5 = t => (mins(t) - 300 + 1440) % 1440; // minutos desde as 05:00, quando muda o dia do diário
export function pillDue(ms, x) {
  if (!x?.on) return [];
  const { time, day } = clock(ms), n = Math.round((Date.parse(day) - Date.parse(x.start)) / 864e5); if (n < -1) return [];
  const c = n < 0 ? 28 : n % 28 + 1, at = x.nextAt && day >= x.nextFrom ? x.nextAt : x.at, late = since5(time) - since5(at), m = (t, b) => [{ t, b, tag: "pilula", v: "dia" }];
  if (c > x.len) return c === 28 && late === 0 ? (x.show ? m("Cartela nova amanhã", n < 0 ? "Amanhã é o primeiro comprimido." : "Hoje é o último dia da pausa.") : m("Recomeça amanhã", "Abre o diário para ver.")) : [];
  if (x.done.includes(day) || late < 0 || late % x.every || late > 3 * x.every) return [];
  if (late) return x.show ? m("Já tomaste a pílula?", "Ainda não está marcada.") : m("Ainda por marcar", "Abre o diário quando puderes.");
  return x.show ? m("Hora da pílula", c === x.len ? "É a última da cartela. Amanhã começa a pausa." : `Dia ${c} de ${x.len}.`) : m("Lembrete das " + at, "Abre o diário.");
}

export function waterMsg(w) { const ml = w?.ml ?? 0, goal = w?.goal ?? 2000; return { t: "Beber água", b: ml ? `Já bebeste ${L(ml)}. Faltam ${L(goal - ml)} para a meta.` : `Ainda não marcaste água hoje. A meta é ${L(goal)}.`, tag: "agua", v: "dia" }; }
// Datas especiais. k: "a" ou "b" = anos dessa pessoa (t é o nome), "n" = namoro; sem k é uma data vossa.
const MD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const cleanDates = l => l.filter(x => MD.test(x?.d) && typeof x.t === "string" && x.t.trim()).slice(0, 45)
  .map(x => ({ d: x.d, t: x.t.trim().slice(0, 60), ...(["a", "b", "n"].includes(x.k) && Number.isInteger(x.y) ? { k: x.k, y: x.y } : {}) }));
const leap = y => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;
const falls = (d, date) => date.slice(5) === (d === "02-29" && !leap(+date.slice(0, 4)) ? "02-28" : d);
export function dateMsg(x, p, year) {
  const n = x.k ? year - x.y : 0, anos = `${n} ${n === 1 ? "ano" : "anos"}`;
  const [t, b] = x.k === "n" ? [n > 0 ? `${anos} de namoro` : "Namoro", "É hoje. Feliz dia aos dois!"] : x.k === p ? [`Parabéns, ${x.t}!`, n > 0 ? `Hoje fazes ${anos}.` : "É hoje."]
    : x.k ? [`${x.t} faz anos hoje`, n > 0 ? `Faz ${anos}. Não te esqueças dos parabéns.` : "Não te esqueças dos parabéns."] : [x.t, "É hoje."];
  return { t, b, tag: "data" + (x.k ?? x.d + x.t), v: "dia" };
}
export function due(ms, p, prefs, state) {
  const { date, time, day } = clock(ms), now = mins(time), out = [], st = state.day === day ? state[p] ?? {} : {};
  const w = prefs.water, goal = state[p]?.goal; // a meta de ontem serve enquanto a de hoje não chega
  if (w.on && now % 60 === 0) {
    const h = now / 60;
    const full = { ml: st.ml ?? 0, goal: st.goal ?? goal ?? 2000 };
    if (h >= w.from && h <= w.to && (h - w.from) % w.every === 0 && full.ml < full.goal && !(st.at && ms - st.at < 30 * 60e3)) out.push(waterMsg(full)); // quem bebeu há menos de meia hora não precisa
  }
  if (prefs.meals.on && time === prefs.meals.at) {
    const miss = st.miss; // sem notícias de hoje: ninguém escreveu nada
    if (!miss) out.push({ t: "Refeições por escrever", b: "Ainda não escreveste nada hoje.", tag: "refeicoes", v: "dia" });
    else if (miss.length) out.push({ t: "Refeições por escrever", b: `Falta ${list(miss)}.`.replace("Falta ", miss.length > 1 ? "Faltam " : "Falta "), tag: "refeicoes", v: "dia" });
  }
  const n = state.next;
  if (prefs.visit && n?.date) {
    if (n.date === addDays(date, 1) && time === "19:00") out.push({ t: "Consulta amanhã", b: n.time ? `Às ${n.time}.` : "Vê a hora na app.", tag: "consulta", v: "consulta" });
    if (n.date === date && n.time && mins(n.time) - now === 60) out.push({ t: "Consulta daqui a 1 hora", b: `Às ${n.time}.`, tag: "consulta", v: "consulta" });
  }
  if (prefs.dates && time === "09:00") for (const x of state.dates ?? []) if (falls(x.d, date)) out.push(dateMsg(x, p, +date.slice(0, 4)));
  const wd = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7; // 0 = segunda
  prefs.own.forEach((r, i) => { if (r.on && r.at === time && r.days.includes(wd)) out.push({ t: r.t, b: "O teu lembrete", tag: "meu" + i, v: "dia" }); });
  return out;
}
