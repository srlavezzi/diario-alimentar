// Armazenamento em memória só para testar a interface localmente (?demo).
import { docId, type Entry, type Names, type Store } from "./store";

export function demoStore(): Store {
  const data = new Map<string, Entry>();
  const subs = new Set<() => void>();
  let names: Names = { a: "Ele", b: "Ela" };
  const today = new Date(); const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const seed: Entry[] = [
    { date: t, p: "a", m: "pa", text: "Iogurte natural, 30 g de aveia, 1 banana", at: Date.now(), time: "08:15" },
    { date: t, p: "b", m: "pa", text: "Torrada integral com queijo fresco, café", at: Date.now() },
    { date: t, p: "a", m: "al", text: "Sopa de legumes, frango grelhado, arroz", at: Date.now(), time: "13:05" },
  ];
  seed.forEach(e => data.set(docId(e.date, e.p, e.m), e));
  const fire = () => subs.forEach(f => f());
  return {
    onUser: cb => setTimeout(() => cb("demo@local"), 0),
    signIn: async () => {}, signOut: async () => {},
    watchDay: (date, cb) => { const f = () => cb([...data.values()].filter(e => e.date === date), false); subs.add(f); setTimeout(f, 50); return () => subs.delete(f); },
    put: async e => { data.set(docId(e.date, e.p, e.m), e); fire(); },
    del: async (d, p, m) => { data.delete(docId(d, p, m)); fire(); },
    week: async (from, to) => [...data.values()].filter(e => e.date >= from && e.date <= to),
    watchNames: cb => cb(names),
    setNames: async n => { names = n; },
  };
}
