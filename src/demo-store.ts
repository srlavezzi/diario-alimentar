// Armazenamento em memória só para testar a interface localmente (?demo).
import { docId, type Body, type Entry, type Goals, type Photo, type React, type Special, type Names, type ShopItem, type Store, type Water } from "./store";
import { DAY_START_H } from "./util";

export function demoStore(): Store {
  const pad = (n: number) => String(n).padStart(2, "0");
  const ago = (n: number) => { const d = new Date(Date.now() - DAY_START_H * 3600_000); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const log = new Map<string, Entry>(), water = new Map<string, Water>(), body = new Map<string, Body>(), shop = new Map<string, ShopItem>(), photo = new Map<string, Photo>();
  let next = { date: (() => { const d = new Date(); d.setDate(d.getDate() + 14); return d.toISOString().slice(0, 10); })(), time: "10:30" };
  let names: Names = { a: "Ele", b: "Ela" }, goals: Goals = { a: 2500, b: 2000 };
  const react = new Map<string, React>(); let dates: Special[] = [];
  let look = { a: "", b: "" };
  const subs = new Set<() => void>();
  const fire = () => subs.forEach(f => f());
  const sub = (f: () => void) => { subs.add(f); setTimeout(f, 30); return () => { subs.delete(f); }; };

  const meals: [string, string, string][] = [
    ["pa", "Iogurte natural, 30 g de aveia, 1 banana", "08:15"],
    ["al", "Sopa de legumes, frango grelhado, arroz", "13:05"],
    ["la", "Sandes de fiambre e queijo", "16:30"],
    ["ja", "Peixe ao forno, batata cozida, brócolos", "20:10"],
  ];
  for (let i = 1; i < 20; i++) for (const p of ["a", "b"] as const) {
    if ((i + (p === "b" ? 1 : 0)) % 5 === 0) continue;
    meals.slice(0, i % 3 === 0 ? 2 : 4).forEach(([m, text, time]) => log.set(docId(ago(i), p, m), { date: ago(i), p, m, text: i % 4 === 0 && m === "la" ? "Sandes de fiambre" : text, time, at: Date.now() }));
    water.set(`${ago(i)}_${p}`, { date: ago(i), p, ml: 250 * ((i * 3 + (p === "a" ? 2 : 0)) % 11), goal: 2000, at: Date.now() });
    if (i % 4 === 0) body.set(`${ago(i)}_${p}`, { date: ago(i), p, kg: p === "a" ? 82 - i * 0.1 : 61 - i * 0.05, waist: p === "a" ? 92 - i / 8 : 74, fat: p === "a" ? 25 + i / 10 : 30, muscle: 36 - i / 20, visceral: 8, bmi: 26, chest: 97, belly: 92, at: Date.now() });
  }
  log.set(docId(ago(0), "a", "pa"), { date: ago(0), p: "a", m: "pa", text: "Iogurte natural, 30 g de aveia, 1 banana", time: "08:15", at: Date.now() });
  log.set(docId(ago(1), "b", "pa"), { date: ago(1), p: "b", m: "pa", text: "", time: "", skip: true, at: Date.now() });
  log.set(docId(ago(0), "b", "pa"), { date: ago(0), p: "b", m: "pa", text: "Torrada integral com queijo fresco, café", time: "08:40", at: Date.now() });
  water.set(`${ago(0)}_a`, { date: ago(0), p: "a", ml: 1250, goal: 2500, at: Date.now() });
  ["Aveia", "Iogurtes naturais x6", "Bananas", "Peito de frango"].forEach((t, i) => shop.set("s" + i, { id: "s" + i, text: t, done: i === 2, at: Date.now() + i }));

  const inRange = <T extends { date: string }>(m: Map<string, T>, from: string, to: string) => [...m.values()].filter(e => e.date >= from && e.date <= to);
  return {
    onUser: cb => setTimeout(() => cb("demo@local"), 0),
    signIn: async () => {}, signOut: async () => {},
    watchDay: (date, cb) => sub(() => cb([...log.values()].filter(e => e.date === date), false)),
    put: async e => { log.set(docId(e.date, e.p, e.m), e); fire(); },
    del: async (d, p, m) => { log.delete(docId(d, p, m)); fire(); },
    watchPhotos: (date, cb) => sub(() => cb([...photo.values()].filter(x => x.date === date))),
    putPhoto: async ph => { photo.set(docId(ph.date, ph.p, ph.m), ph); fire(); },
    delPhoto: async (d, p, m) => { photo.delete(docId(d, p, m)); fire(); },
    photoRange: async (f, t) => inRange(photo, f, t),
    range: async (f, t) => inRange(log, f, t),
    getPeople: async () => (new URLSearchParams(location.search).get("me") === "b" ? { a: "outro@local", b: "demo@local" } : { a: "demo@local", b: "outro@local" }),
    watchNames: cb => cb(names),
    setNames: async n => { names = { ...names, ...n }; fire(); },
    setCat: async cat => { names = { ...names, cat }; fire(); },
    watchNext: cb => { sub(() => cb(next)); },
    setNext: async d => { next = d; fire(); },
    watchGoals: cb => { sub(() => cb(goals)); },
    watchReacts: (date, cb) => sub(() => cb([...react.values()].filter(x => x.date === date))),
    putReact: async r => { react.set(docId(r.date, r.p, r.m), r); fire(); },
    delReact: async (d, p, m) => { react.delete(docId(d, p, m)); fire(); },
    watchDates: cb => { sub(() => cb(dates)); },
    setDates: async l => { dates = l; fire(); },
    watchLook: cb => { sub(() => cb(look)); },
    setLook: async l => { look = l; fire(); },
    setGoals: async g => { goals = g; fire(); },
    watchWater: (date, cb) => sub(() => cb([...water.values()].filter(w => w.date === date))),
    putWater: async w => { water.set(`${w.date}_${w.p}`, w); fire(); },
    waterRange: async (f, t) => inRange(water, f, t),
    watchBody: cb => sub(() => cb([...body.values()])),
    putBody: async b => { body.set(`${b.date}_${b.p}`, b); fire(); },
    delBody: async (d, p) => { body.delete(`${d}_${p}`); fire(); },
    watchHealth: (_f, cb) => sub(() => cb((["a", "b"] as const).map(p => {
      const n = [...Array(14).keys()], k = p === "a" ? 0 : 3;
      return { date: ago(0), p, raw: ["#passos", ...n.map(ago), "#", ...n.map(i => String(i ? 6200 + ((i + k) * 1733) % 6100 : 4312)),
        "#sono", ...n.map(i => ago(i + 1) + "T23:40"), "#", ...n.map(i => ago(i) + "T0" + (6 + (i + k) % 3) + ":" + (10 + (i * 7) % 40)), "#", ...n.map(() => "Principal"),
        ...(p === "a" ? ["#calorias", ...n.map(ago), "#", ...n.map(i => String(i ? 380 + (i * 173) % 420 : 214) + ",4"), "#repouso", ...n.map(ago), "#", ...n.map(i => String(i ? 1810 + (i * 7) % 30 : 1240))] : [])].join("|") };
    }))),
    getHealthKey: async () => ({ a: "demo", b: "demo" }),
    watchShop: cb => sub(() => cb([...shop.values()])),
    addShop: async text => { const id = "s" + Date.now(); shop.set(id, { id, text, done: false, at: Date.now() }); fire(); },
    setShopDone: async (id, done) => { const s = shop.get(id); if (s) shop.set(id, { ...s, done }); fire(); },
    setShopNote: async (id, note) => { const s = shop.get(id); if (s) shop.set(id, { ...s, note }); fire(); },
    delShop: async id => { shop.delete(id); fire(); },
    putShop: async it => { shop.set(it.id, it); fire(); },
    exportAll: async () => ({ log: Object.fromEntries(log), water: Object.fromEntries(water), body: Object.fromEntries(body), shop: Object.fromEntries(shop), photo: Object.fromEntries(photo), react: Object.fromEntries(react), config: { names, goals, next, look, dates: { list: dates } } }),
  };
}
