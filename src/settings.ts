// Definições (os três pontos): uma lista curta de grupos; cada um abre a sua página no mesmo ecrã.
import { $, ctx } from "./util";
import { openMeals } from "./day";
import { autoClear, setAutoClear } from "./shop";
import { SFX } from "./sound";

const TITLE: Record<string, string> = { "": "Definições", notif: "Notificações", look: "Aspeto e som", food: "Refeições e compras", us: "Nomes e datas", acc: "Cópia e conta" };
export function openSettings(page = "") { go(page); const d = $<HTMLDialogElement>("odlg"); if (!d.open) d.showModal(); }
function go(page: string, dir = 0) {
  document.querySelectorAll<HTMLElement>("#setb > section").forEach(s => {
    s.hidden = s.dataset.page !== page; s.classList.remove("vl", "vr");
    if (!s.hidden && dir) { void s.offsetWidth; s.classList.add(dir > 0 ? "vl" : "vr"); }
  });
  $("setb").scrollTop = 0; $("setback").hidden = !page; $("settitle").textContent = TITLE[page];
  $("setwho").textContent = `Entraste como ${ctx.names[ctx.me]}.`;
  if (page) document.dispatchEvent(new CustomEvent("setpage", { detail: page }));
}
export function initSettings() {
  $("more").addEventListener("click", () => openSettings());
  $("setx").addEventListener("click", () => $<HTMLDialogElement>("odlg").close());
  const auto = () => $("shoptog").setAttribute("aria-pressed", String(autoClear()));
  $("shoptog").addEventListener("click", () => { setAutoClear(!autoClear()); auto(); }); auto();
  $("mpick2").addEventListener("click", openMeals);
  $("setback").addEventListener("click", () => { SFX.close(); go("", -1); });
  $("setb").addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-go]"); if (b) go(b.dataset.go!, 1); });
}
