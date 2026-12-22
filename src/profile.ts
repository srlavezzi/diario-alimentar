// Fotos de perfil: ficam na coleção "photo" com a data "avatar" (as regras já o permitem, e nunca entram num intervalo de datas).
import type { Person } from "./store";
import { $, P, avatar, changed, ctx, msg } from "./util";
import { crop, initCrop } from "./crop";

const KEY = "avatar";
let target: Person = "a";

export function initProfile() {
  initCrop();
  $("avin").addEventListener("change", async () => {
    const f = $<HTMLInputElement>("avin").files?.[0], p = target; if (!f) return;
    const before = ctx.avatars[p];
    try {
      const data = await crop(f); if (!data) return; // cancelou
      ctx.avatars[p] = data; changed();
      await ctx.store.putPhoto({ date: KEY, p, m: KEY, data, at: Date.now() });
    } catch (e) { console.error(e); ctx.avatars[p] = before; changed(); msg("Não foi possível guardar a foto."); setTimeout(() => msg(), 5000); }
  });
  const dlg = $<HTMLDialogElement>("pfdlg");
  $("pfpick").addEventListener("click", () => { const i = $<HTMLInputElement>("avin"); i.value = ""; i.click(); dlg.close(); });
  $("pfdel").addEventListener("click", () => { dlg.close(); delete ctx.avatars[target]; changed(); ctx.store.delPhoto(KEY, target, KEY).catch(console.error); });
}
export function editProfile(p: Person) {
  target = p;
  $("pftitle").textContent = ctx.names[p];
  $("pfpick").textContent = ctx.avatars[p] ? "Mudar foto" : "Pôr foto";
  $("pfdel").hidden = !ctx.avatars[p];
  $<HTMLDialogElement>("pfdlg").showModal();
}
export function watchAvatars() {
  return ctx.store.watchPhotos(KEY, list => {
    const next = Object.fromEntries(list.map(x => [x.p, x.data])) as typeof ctx.avatars;
    if (P.every(p => next[p] === ctx.avatars[p])) return;
    ctx.avatars = next; changed();
  });
}
// O ícone do separador é a minha foto, quando existe.
export function drawTab() { const b = $("tabav"), on = !!ctx.avatars[ctx.me]; b.hidden = !on; $("tabic").toggleAttribute("hidden", on); if (on) b.innerHTML = avatar(ctx.me); }
