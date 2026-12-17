// Separador Compras: lista partilhada em tempo real.
import type { ShopItem } from "./store";
import { $, ctx } from "./util";

let items: ShopItem[] = [];

export function initShop() {
  $("sform").addEventListener("submit", e => {
    e.preventDefault();
    const i = $<HTMLInputElement>("sin"), t = i.value.trim().slice(0, 190);
    if (!t) return;
    i.value = "";
    ctx.store.addShop(t).catch(err => { console.error(err); i.value = t; });
  });
  $("slist").addEventListener("click", e => {
    const li = (e.target as HTMLElement).closest<HTMLElement>("li[data-id]"); if (!li) return;
    const id = li.dataset.id!, it = items.find(x => x.id === id); if (!it) return;
    if ((e.target as HTMLElement).closest(".x")) ctx.store.delShop(id).catch(console.error);
    else ctx.store.setShopDone(id, !it.done).catch(console.error);
  });
  $("sclear").addEventListener("click", () => items.filter(x => x.done).forEach(x => ctx.store.delShop(x.id).catch(console.error)));
}

export function watchShopData() { return ctx.store.watchShop(l => { items = l; draw(); }); }

function draw() {
  const sorted = [...items].sort((a, b) => Number(a.done) - Number(b.done) || a.at - b.at);
  const ul = $("slist");
  ul.replaceChildren(...sorted.map(it => {
    const li = document.createElement("li"); li.dataset.id = it.id; li.className = it.done ? "done" : "";
    const chk = document.createElement("button"); chk.className = "chk"; chk.setAttribute("aria-label", it.done ? "Desmarcar" : "Marcar como comprado"); chk.setAttribute("aria-pressed", String(it.done));
    const sp = document.createElement("span"); sp.className = "t"; sp.textContent = it.text;
    const x = document.createElement("button"); x.className = "x"; x.textContent = "×"; x.setAttribute("aria-label", "Apagar " + it.text);
    li.append(chk, sp, x); return li;
  }));
  if (!items.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "A lista está vazia."; ul.append(li); }
  const done = items.filter(x => x.done).length;
  $("scount").textContent = items.length ? `${items.length - done} por comprar${done ? ` · ${done} riscado${done > 1 ? "s" : ""}` : ""}` : "";
  $<HTMLButtonElement>("sclear").disabled = !done;
}
