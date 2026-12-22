// Separador Compras: lista partilhada em tempo real.
import type { ShopItem } from "./store";
import { $, ctx, undoToast } from "./util";

let items: ShopItem[] = [], editing = "";
// Nota curta por item ("marca X", "só para mim"): grava ao sair da caixa ou com Enter.
function saveNote(inp: HTMLInputElement) {
  const id = inp.dataset.id!, it = items.find(x => x.id === id), v = inp.value.trim().slice(0, 110);
  editing = "";
  if (it && (it.note ?? "") !== v) { it.note = v; ctx.store.setShopNote(id, v).catch(console.error); }
  draw();
}

// Apaga logo, mas dá uns segundos para desfazer (volta com a mesma nota e no mesmo sítio).
function remove(list: ShopItem[], text: string) {
  if (!list.length) return;
  for (const it of list) ctx.store.delShop(it.id).catch(console.error);
  undoToast(text, () => { for (const it of list) ctx.store.putShop(it).catch(console.error); });
}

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
    const t = e.target as HTMLElement;
    if (t.closest(".nin")) return;
    if (t.closest(".x")) remove([it], `"${it.text}" apagado`);
    else if (t.closest(".nb")) { editing = editing === id ? "" : id; draw(); (document.querySelector<HTMLInputElement>(".nin"))?.focus(); }
    else ctx.store.setShopDone(id, !it.done).catch(console.error);
  });
  $("slist").addEventListener("keydown", e => { const t = e.target as HTMLInputElement; if (t.classList?.contains("nin") && e.key === "Enter") { e.preventDefault(); t.blur(); } });
  $("slist").addEventListener("focusout", e => { const t = e.target as HTMLInputElement; if (t.classList?.contains("nin")) saveNote(t); });
  $("sclear").addEventListener("click", () => { const d = items.filter(x => x.done); remove(d, d.length === 1 ? "1 riscado apagado" : `${d.length} riscados apagados`); });
}

export function watchShopData() { return ctx.store.watchShop(l => { items = l; draw(); }); }

function draw() {
  const sorted = [...items].sort((a, b) => Number(a.done) - Number(b.done) || a.at - b.at);
  const ul = $("slist");
  ul.replaceChildren(...sorted.map(it => {
    const li = document.createElement("li"); li.dataset.id = it.id; li.className = it.done ? "done" : "";
    const chk = document.createElement("button"); chk.className = "chk"; chk.setAttribute("aria-label", it.done ? "Desmarcar" : "Marcar como comprado"); chk.setAttribute("aria-pressed", String(it.done));
    const sp = document.createElement("span"); sp.className = "t"; sp.textContent = it.text;
    if (it.note && editing !== it.id) { const n = document.createElement("small"); n.className = "sn"; n.textContent = it.note; sp.append(n); }
    if (editing === it.id) {
      const inp = document.createElement("input"); inp.className = "nin"; inp.dataset.id = it.id; inp.value = it.note ?? "";
      inp.placeholder = "Nota: marca, quantidade, só para mim…"; inp.maxLength = 110; inp.enterKeyHint = "done"; inp.autocomplete = "off";
      sp.append(inp);
    }
    const nb = document.createElement("button"); nb.className = "nb" + (it.note ? " has" : ""); nb.setAttribute("aria-label", (it.note ? "Mudar a nota de " : "Pôr uma nota em ") + it.text);
    nb.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`;
    const x = document.createElement("button"); x.className = "x"; x.textContent = "×"; x.setAttribute("aria-label", "Apagar " + it.text);
    li.append(chk, sp, nb, x); return li;
  }));
  if (!items.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "A lista está vazia."; ul.append(li); }
  const done = items.filter(x => x.done).length;
  $("scount").textContent = items.length ? `${items.length - done} por comprar${done ? ` · ${done} riscado${done > 1 ? "s" : ""}` : ""}` : "";
  $<HTMLButtonElement>("sclear").disabled = !done;
}
