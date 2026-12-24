import type { Goals, Look, Names, Person, Store } from "./store";

export const M: [string, string, string][] = [
  ["pa", "Pequeno-almoço", "Ex.: 1 iogurte natural, 30 g de aveia, 1 banana"],
  ["al", "Almoço", "Ex.: sopa de legumes, frango grelhado, arroz, salada"],
  ["la", "Lanche", "Ex.: 1 maçã, 2 tostas integrais com queijo fresco"],
  ["ja", "Jantar", "Ex.: peixe ao forno, batata cozida, brócolos"],
  ["ce", "Ceia", "Ex.: chá, 1 iogurte"],
];
export const P: Person[] = ["a", "b"];
export const other = (p: Person): Person => (p === "a" ? "b" : "a");

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const hm = (ts: number) => { const d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
// O dia do diário só muda às 05:00: uma ceia à meia-noite e meia ainda conta para o dia anterior.
export const DAY_START_H = 5;
export const today = () => iso(new Date(Date.now() - DAY_START_H * 3600_000));
export const liters = (ml: number) => (ml / 1000).toLocaleString("pt-PT", { maximumFractionDigits: 2 }) + " L";
export const fmtDay = (s: string, o: Intl.DateTimeFormatOptions) => parse(s).toLocaleDateString("pt-PT", o);
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function msg(t = "") { $("msg").textContent = t; $("msg").classList.toggle("on", !!t); }

// As escritas vão logo para o Firestore, que as guarda no telemóvel e as manda pela ordem certa.
// Nunca esperar pela anterior: sem internet a promessa só acaba quando a rede volta.
// localOk: true = chegou ao servidor; false = ainda só está guardada no telemóvel.
export const localOk = (p: Promise<unknown>, ms = 1500): Promise<boolean> =>
  Promise.race([p.then(() => true), new Promise<boolean>(r => setTimeout(() => r(false), ms))]);

// Partilhar um ficheiro (no iPhone abre a folha de partilha). Senão, descarrega.
export async function sendFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Diário alimentar" }); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Aviso em baixo com "Desfazer" durante 6 segundos.
let undoT = 0;
export function undoToast(text: string, undo: () => void) {
  const box = $("undo"), b = $<HTMLButtonElement>("undob");
  // com uma janela aberta o aviso tem de ir para dentro dela, senão fica tapado e não se consegue tocar
  const dlg = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1);
  if (box.parentElement !== (dlg ?? document.body)) (dlg ?? document.body).append(box);
  dlg?.addEventListener("close", () => { if (box.parentElement === dlg) document.body.append(box); }, { once: true });
  $("undot").textContent = text; box.hidden = false; b.hidden = false;
  b.onclick = () => { clearTimeout(undoT); box.hidden = true; undo(); };
  clearTimeout(undoT); undoT = window.setTimeout(() => (box.hidden = true), 6000);
}

// O mesmo aviso, sem nada para desfazer.
export function toast(text: string) { undoToast(text, () => {}); $("undob").hidden = true; }

// Estado partilhado entre separadores.
type Listener = () => void;
const listeners = new Set<Listener>();
export const ctx = {
  store: null as unknown as Store,
  names: { a: "Ele", b: "Ela" } as Names,
  goals: { a: 2000, b: 2000 } as Goals,
  day: today(),
  show: "both" as "a" | "b" | "both",
  avatars: {} as Partial<Record<Person, string>>, // fotos de perfil
  look: { a: "", b: "" } as Look,
  me: "a" as Person, // pessoa ligada ao email de quem entrou
};
// Foto de perfil, ou a inicial do nome enquanto não há foto.
export const avatar = (p: Person) => `<span class="av">${ctx.avatars[p] ? `<img src="${esc(ctx.avatars[p]!)}" alt="">` : esc((ctx.names[p].trim()[0] ?? "?").toUpperCase())}</span>`;
// Eu primeiro (à esquerda), depois o outro.
export const order = (): Person[] => [ctx.me, other(ctx.me)];
export const onCtx = (f: Listener) => listeners.add(f);
export const changed = () => listeners.forEach(f => f());

export async function share(title: string, text: string, btn: HTMLButtonElement) {
  const label = btn.textContent;
  try {
    if (navigator.share) { await navigator.share({ title, text }); return; }
    await navigator.clipboard.writeText(text); btn.textContent = "Copiado";
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    btn.textContent = "Não deu, copia à mão";
  }
  setTimeout(() => (btn.textContent = label), 2000);
}
export async function copy(text: string, btn: HTMLButtonElement) {
  const label = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = "Copiado"; }
  catch { btn.textContent = "Seleciona e copia à mão"; }
  setTimeout(() => (btn.textContent = label), 2000);
}

// Refeições escondidas neste telemóvel (ex.: a ceia, se não faz parte do plano).
const HKEY = "hideMeals";
export function hiddenMeals(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem(HKEY) || "[]")); } catch { return new Set(); } }
export function setHiddenMeals(s: Set<string>) { try { localStorage.setItem(HKEY, JSON.stringify([...s])); } catch {} }
// Quantas refeições fazem um "dia completo": 4, ou todas as visíveis se forem menos.
export const fullDay = () => Math.min(4, M.length - hiddenMeals().size);
