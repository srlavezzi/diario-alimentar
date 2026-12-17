import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, deleteDoc, onSnapshot, query, where, getDocs,
} from "firebase/firestore";
import { firebaseConfig } from "./firebase-config";
import { docId, type Entry, type Names, type Store } from "./store";

export function firebaseStore(): Store {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  auth.languageCode = "pt";
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const log = collection(db, "log");
  const clean = (x: any): Entry => ({ date: String(x.date), p: x.p === "b" ? "b" : "a", m: String(x.m), text: String(x.text ?? ""), at: Number(x.at) || 0, time: /^\d\d:\d\d$/.test(String(x.time ?? "")) ? String(x.time) : "" });
  return {
    onUser: cb => onAuthStateChanged(auth, u => cb(u?.email ?? null)),
    signIn: async () => { await signInWithPopup(auth, new GoogleAuthProvider()); },
    signOut: () => signOut(auth),
    watchDay: (date, cb, err) =>
      onSnapshot(query(log, where("date", "==", date)), { includeMetadataChanges: true },
        s => cb(s.docs.map(d => clean(d.data())), s.metadata.fromCache), err),
    put: e => setDoc(doc(log, docId(e.date, e.p, e.m)), e),
    del: (date, p, m) => deleteDoc(doc(log, docId(date, p, m))),
    week: async (from, to) => (await getDocs(query(log, where("date", ">=", from), where("date", "<=", to)))).docs.map(d => clean(d.data())),
    watchNames: cb => { onSnapshot(doc(db, "config", "names"), s => { const x = s.data(); if (x) cb({ a: String(x.a || "Pessoa 1"), b: String(x.b || "Pessoa 2") }); }, () => {}); },
    setNames: (n: Names) => setDoc(doc(db, "config", "names"), n),
  };
}
