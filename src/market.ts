// Modo supermercado: a lista em grande, sem o ecrã se apagar. O que já está no carrinho passa para o fundo.
import type { ShopItem } from "./store";
import { $, ctx, esc } from "./util";
import { qty } from "./shop";

let items: ShopItem[] = [], lock: { release(): Promise<void> } | null = null;
const dlg = () => $<HTMLDialogElement>("mkdlg");
async function awake() {
  if (!dlg().open || document.visibilityState !== "visible") return;
  try { lock = await (navigator as any).wakeLock?.request("screen") ?? null; } catch { lock = null; } // sem suporte ou bateria fraca: a lista funciona na mesma
}
export function initMarket() {
  $("market").addEventListener("click", () => { draw(); dlg().showModal(); $("mklist").scrollTop = 0; awake(); });
  $("mkclose").addEventListener("click", () => dlg().close());
  dlg().addEventListener("close", () => { lock?.release().catch(() => {}); lock = null; });
  document.addEventListener("visibilitychange", awake); // ao sair da app o iPhone larga o ecrã ligado
  $("mklist").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-id]"), it = items.find(x => x.id === b?.dataset.id); if (!b || !it || b.classList.contains("tk")) return;
    b.classList.add("tk"); b.setAttribute("aria-pressed", String(!it.done));
    setTimeout(() => ctx.store.setShopDone(it.id, !it.done).catch(console.error), 260);
  });
}
export function drawMarket(l: ShopItem[]) { items = l; if (dlg().open) draw(); }
function draw() {
  const row = (x: ShopItem) => { const q = qty(x.text); return `<button type="button" class="mkrow" data-id="${esc(x.id)}" aria-pressed="${x.done}"><i></i><span>${esc(q.name)}${x.note ? `<small>${esc(x.note)}</small>` : ""}</span>${q.n > 1 ? `<em>${q.n}</em>` : ""}</button>`; };
  const by = [...items].sort((a, b) => a.at - b.at), left = by.filter(x => !x.done), done = by.filter(x => x.done);
  $("mkcount").textContent = left.length ? `Faltam ${left.length}`.replace(/^Faltam 1$/, "Falta 1") : "Está tudo";
  $("mklist").innerHTML = (left.map(row).join("") || `<p class="note pad">Já tens tudo no carrinho.</p>`) + (done.length ? `<h3 class="sec">No carrinho</h3>` + done.map(row).join("") : "");
}
