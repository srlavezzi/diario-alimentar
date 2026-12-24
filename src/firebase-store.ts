import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, deleteDoc, updateDoc, writeBatch, addDoc, onSnapshot, query, where, getDocs, getDoc, getDocsFromServer, getDocFromServer, documentId,
} from "firebase/firestore";
import { firebaseConfig } from "./firebase-config";
import { BODY_FIELDS, docId, type Body, type Entry, type Goals, type Photo, type Names, type Person, type PillDay, type PillPlan, type ShopItem, type Store, type Water } from "./store";

const per = (x: any): Person => (x === "b" ? "b" : "a");
const num = (x: any) => (typeof x === "number" && isFinite(x) ? x : undefined);

export function firebaseStore(): Store {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  auth.languageCode = "pt";
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const log = collection(db, "log"), water = collection(db, "water"), body = collection(db, "body"), shop = collection(db, "shop"), photo = collection(db, "photo"), react = collection(db, "react"), health = collection(db, "health"), pill = collection(db, "pill");
  const entry = (x: any): Entry => ({ date: String(x.date), p: per(x.p), m: String(x.m), text: String(x.text ?? ""), at: Number(x.at) || 0, time: /^\d\d:\d\d$/.test(String(x.time ?? "")) ? String(x.time) : "", skip: x.skip === true || undefined, out: x.out === true || undefined });
  const wat = (x: any): Water => ({ date: String(x.date), p: per(x.p), ml: num(x.ml) ?? 0, goal: num(x.goal) ?? 2000, at: Number(x.at) || 0 });
  const bod = (x: any): Body => { const b: Body = { date: String(x.date), p: per(x.p), at: Number(x.at) || 0 }; for (const f of BODY_FIELDS) b[f] = num(x[f]); if (x.home === true) b.home = true; return b; };
  const between = (c: typeof log, from: string, to: string) => query(c, where("date", ">=", from), where("date", "<=", to));
  const pho = (x: any): Photo => ({ date: String(x.date), p: per(x.p), m: String(x.m), data: String(x.data ?? ""), at: Number(x.at) || 0 });
  const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return {
    onUser: cb => onAuthStateChanged(auth, u => cb(u?.email ?? null)),
    signIn: async () => { await signInWithPopup(auth, new GoogleAuthProvider()); },
    signOut: () => signOut(auth),
    idToken: async () => await auth.currentUser?.getIdToken() ?? null,
    watchDay: (date, cb, err) =>
      onSnapshot(query(log, where("date", "==", date)), { includeMetadataChanges: true },
        s => cb(s.docs.map(d => entry(d.data())), s.metadata.fromCache), err),
    put: e => setDoc(doc(log, docId(e.date, e.p, e.m)), clean(e)),
    del: (date, p, m) => deleteDoc(doc(log, docId(date, p, m))),
    watchPhotos: (date, cb) => onSnapshot(query(photo, where("date", "==", date)), s => cb(s.docs.map(d => pho(d.data()))), () => {}),
    putPhoto: ph => setDoc(doc(photo, docId(ph.date, ph.p, ph.m)), ph),
    delPhoto: (date, p, m) => deleteDoc(doc(photo, docId(date, p, m))),
    photoRange: async (from, to) => (await getDocs(between(photo, from, to))).docs.map(d => pho(d.data())),
    range: async (from, to) => (await getDocs(between(log, from, to))).docs.map(d => entry(d.data())),
    getPeople: async () => { const x = (await getDoc(doc(db, "config", "people"))).data() ?? {}; return { a: x.a ? String(x.a) : undefined, b: x.b ? String(x.b) : undefined }; },
    watchNames: cb => { onSnapshot(doc(db, "config", "names"), s => { const x = s.data(); if (x) cb({ a: String(x.a || "Pessoa 1"), b: String(x.b || "Pessoa 2"), cat: String(x.cat ?? "").slice(0, 16) }); }, () => {}); },
    setNames: (n: Names) => setDoc(doc(db, "config", "names"), { a: n.a, b: n.b }, { merge: true }), // merge: não apaga o nome do gato
    setCat: cat => setDoc(doc(db, "config", "names"), { cat }, { merge: true }),
    watchNext: cb => { onSnapshot(doc(db, "config", "next"), s => { const x = s.data() ?? {}, d = String(x.date ?? ""), t = String(x.time ?? ""); cb({ date: /^\d{4}-\d\d-\d\d$/.test(d) ? d : "", time: /^\d\d:\d\d$/.test(t) ? t : "" }); }, () => {}); },
    setNext: n => setDoc(doc(db, "config", "next"), n),
    watchGoals: cb => { onSnapshot(doc(db, "config", "goals"), s => { const x = s.data(); if (x) cb({ a: num(x.a) ?? 2000, b: num(x.b) ?? 2000 }); }, () => {}); },
    watchReacts: (date, cb) => onSnapshot(query(react, where("date", "==", date)), s => cb(s.docs.map(d => { const x = d.data(); return { date: String(x.date), p: per(x.p), m: String(x.m), e: String(x.e ?? ""), at: Number(x.at) || 0 }; })), () => {}),
    putReact: r => setDoc(doc(react, docId(r.date, r.p, r.m)), r),
    delReact: (date, p, m) => deleteDoc(doc(react, docId(date, p, m))),
    watchDates: cb => { onSnapshot(doc(db, "config", "dates"), s => { const l = s.data()?.list; cb(Array.isArray(l) ? l.map(x => ({ d: String(x?.d ?? ""), t: String(x?.t ?? ""), ...(["a", "b", "n"].includes(x?.k) && num(x?.y) ? { k: x.k, y: x.y } : {}) })).filter(x => /^\d\d-\d\d$/.test(x.d)) : []); }, () => {}); },
    setDates: list => setDoc(doc(db, "config", "dates"), { list }),
    watchLook: cb => { onSnapshot(doc(db, "config", "look"), s => { const x = s.data(); if (x) cb({ a: String(x.a ?? ""), b: String(x.b ?? "") }); }, () => {}); },
    setLook: l => setDoc(doc(db, "config", "look"), l),
    setGoals: (g: Goals) => setDoc(doc(db, "config", "goals"), g),
    watchWater: (date, cb) => onSnapshot(query(water, where("date", "==", date)), s => cb(s.docs.map(d => wat(d.data()))), () => {}),
    putWater: w => setDoc(doc(water, `${w.date}_${w.p}`), w),
    waterRange: async (from, to) => (await getDocs(between(water, from, to))).docs.map(d => wat(d.data())),
    watchBody: cb => onSnapshot(body, s => cb(s.docs.map(d => bod(d.data()))), () => {}),
    putBody: (b: Body) => setDoc(doc(body, `${b.date}_${b.p}`), clean(b)),
    delBody: (date, p) => deleteDoc(doc(body, `${date}_${p}`)),
    watchHealth: (from, cb) => onSnapshot(query(health, where(documentId(), ">=", from)), s => cb(s.docs.map(d => ({ date: d.id.slice(0, 10), p: per(d.data().p), raw: String(d.data().raw ?? "") }))), console.error),
    healthRange: async (from, to) => (await getDocs(query(health, where(documentId(), ">=", from), where(documentId(), "<", to)))).docs.map(d => ({ date: d.id.slice(0, 10), p: per(d.data().p), raw: String(d.data().raw ?? "") })),
    getHealthKey: async () => (await getDoc(doc(db, "config", "healthkey"))).data() ?? {},
    watchShop: cb => onSnapshot(shop, s => cb(s.docs.map(d => { const x = d.data(); return { id: d.id, text: String(x.text ?? ""), done: !!x.done, at: Number(x.at) || 0, note: String(x.note ?? "") } as ShopItem; })), () => {}),
    addShop: async (text, at) => { await addDoc(shop, { text, done: false, at }); },
    setShopDone: (id, done) => updateDoc(doc(shop, id), { done }),
    setShopText: (id, text) => updateDoc(doc(shop, id), { text }),
    setShopNote: (id, note) => updateDoc(doc(shop, id), { note }),
    setShopOrder: l => { const b = writeBatch(db); for (const { id, at } of l) b.update(doc(shop, id), { at }); return b.commit(); }, // tudo de uma vez: a lista nunca aparece meio arrumada
    delShop: id => deleteDoc(doc(shop, id)),
    putShop: ({ id, ...x }) => setDoc(doc(shop, id), clean(x)),
    watchPill: cb => onSnapshot(pill, s => { // "plan" e um documento por mês
      let plan: PillPlan | null = null; const days: Record<string, PillDay> = {}, D = /^\d{4}-\d\d-\d\d$/, H = /^\d\d:\d\d$/;
      s.docs.forEach(d => { const x = d.data();
        if (d.id !== "plan") { for (const [k, v] of Object.entries(x.d ?? {}) as [string, any][]) if (D.test(k)) days[k] = { t: String(v?.t ?? ""), p: v?.p === true }; return; }
        if (!D.test(x.start) || !H.test(x.at)) return;
        plan = { on: x.on === true, start: x.start, len: x.len === 24 ? 24 : 21, at: x.at, every: [15, 30, 60].includes(x.every) ? x.every : 30, show: x.show === true, since: D.test(x.since) ? x.since : x.start, ...(H.test(x.nextAt) && D.test(x.nextFrom) ? { nextAt: x.nextAt, nextFrom: x.nextFrom } : {}) };
      });
      cb({ plan, days });
    }, console.error),
    setPillPlan: p => setDoc(doc(pill, "plan"), clean(p)),
    setPillDay: (date, x) => setDoc(doc(pill, date.slice(0, 7)), { d: { [date]: x } }, { merge: true }),
    addMissing: (col, id, data) => setDoc(doc(db, col, id), data),
    exportAll: async () => {
      const out: Record<string, Record<string, unknown>> = { config: {} };
      for (const [k, c] of Object.entries({ log, water, body, shop, photo, react })) out[k] = Object.fromEntries((await getDocsFromServer(c)).docs.map(d => [d.id, d.data()]));
      out.health = Object.fromEntries((await getDocsFromServer(health)).docs.map(d => [d.id, { p: d.data().p, raw: d.data().raw }])); // sem a chave do atalho
      for (const k of ["names", "goals", "next", "look", "dates"]) { const s = await getDocFromServer(doc(db, "config", k)); if (s.exists()) out.config[k] = s.data(); }
      return out;
    },
  };
}
