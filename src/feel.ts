// O toque dos botões: vibração e som em todos, num só sítio.
// O iPhone não tem navigator.vibrate. O único sítio da web que vibra é o interruptor nativo (<input switch>), e desde o
// iOS 26.5 só quando é o dedo a tocar-lhe. Por isso cada botão leva por cima uma etiqueta transparente ligada a um
// interruptor escondido: o dedo toca nela, o botão recebe uma cópia do toque e o interruptor vibra.
import { SFX } from "./sound";

const IOS = "switch" in HTMLInputElement.prototype && navigator.maxTouchPoints > 0;
export const canBuzz = IOS || (typeof navigator.vibrate === "function" && navigator.maxTouchPoints > 0);
export const buzzOn = () => { try { return localStorage.getItem("haptic") !== "off"; } catch { return true; } };
export const setBuzz = (on: boolean) => { try { localStorage.setItem("haptic", on ? "on" : "off"); } catch {} };
export function buzz(p: number | number[] = 8) { if (buzzOn()) navigator.vibrate?.(p); }

const HOSTS = "button, #tabs a", stop = (e: Event) => e.stopPropagation();
function cover(host: HTMLElement) {
  if (host.querySelector(":scope > .hx")) return;
  const l = document.createElement("label"), i = document.createElement("input");
  l.className = "hx"; l.setAttribute("aria-hidden", "true");
  i.type = "checkbox"; i.setAttribute("switch", ""); i.setAttribute("form", ""); i.tabIndex = -1; // form vazio: fica fora do formulário à volta
  for (const t of ["click", "input", "change"]) i.addEventListener(t, stop);
  l.addEventListener("click", e => {
    if (e.target !== l) return;
    e.stopPropagation();
    if (host.matches(":disabled")) { e.preventDefault(); return; }
    host.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window, detail: e.detail, clientX: e.clientX, clientY: e.clientY }));
    if (!buzzOn()) { e.preventDefault(); return; } // sem mexer no interruptor não vibra
    if (l.isConnected) return;
    // o botão mudou de texto, ou foi redesenhado, neste mesmo toque: fora da página o interruptor não reagia.
    // Fica ao lado e não dentro, porque o texto pode mudar outra vez logo a seguir.
    l.classList.add("lost"); (host.closest("dialog[open]") ?? document.body).append(l); setTimeout(() => l.remove(), 300);
  });
  // senão o Safari ativava o botão outra vez (formulário enviado a dobrar)
  l.addEventListener("DOMActivate", e => { e.preventDefault(); e.stopPropagation(); });
  l.append(i);
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.prepend(l);
}
function coverAll() {
  document.querySelectorAll<HTMLElement>(HOSTS).forEach(cover);
  // botões novos, e os que mudaram de texto e perderam a etiqueta
  new MutationObserver(ms => {
    for (const m of ms) {
      const h = (m.target as HTMLElement).closest?.<HTMLElement>(HOSTS); if (h?.isConnected) cover(h);
      m.addedNodes.forEach(n => { if (n instanceof HTMLElement && n.isConnected) { if (n.matches(HOSTS)) cover(n); n.querySelectorAll<HTMLElement>(HOSTS).forEach(cover); } });
    }
  }).observe(document.body, { childList: true, subtree: true });
}

// Que som faz cada botão: vale a primeira linha que servir; os outros fazem o toque simples.
const pressed = (b: HTMLElement) => b.getAttribute("aria-pressed") === "true";
const SOUNDS: [string, (b: HTMLElement) => void][] = [
  [".wb, .wmore button, #sndtog, #cat", () => {}], // têm som próprio
  ["#tabs a", b => SFX.tab([...b.parentElement!.children].indexOf(b))],
  [".fbtn, .outb:not(.clrb):not(.morb), .mtog, .chk", b => (pressed(b) ? SFX.off() : SFX.on())],
  ["#rxpop button", () => SFX.pop()],
  [".cp, #rcopy, [data-a=copy]", () => SFX.copy()],
  [".clrb, .x, .phx, #sclear, #pfdel, #h24x, #nclear, .skipb", () => SFX.del()],
  [".undo, #undob", () => SFX.undo()],
  [".jbtn", () => SFX.both()],
  [".phb, #pfpick", () => SFX.shutter()],
  ["#h24ok, #mclose, #crok, form:not([method=dialog]) button[type=submit]", () => SFX.ok()],
  ["#prev, #mprev, #nprev", () => SFX.step(-1)],
  ["#next, #mnext, #nnext", () => SFX.step(1)],
  ["#more, #find, .h24v, .phimg, .sgo, .morb, #market, #mpick, #bnew, #nedit, .rxb", () => SFX.open()],
  ["#setback", () => {}],
  [".fold, .mut, #setx, #pilx, #pilback, #mxclose, #mkclose, .pvx, #qclose, #pclose, #dclose, #cclose, #ncancel, #bcancel, #nxcancel, #gcancel, #crno, #catx", () => SFX.close()],
];

export function initFeel() {
  if (IOS) coverAll();
  // na captura: antes de o botão mudar de estado, e mesmo que alguém pare o toque pelo caminho
  document.addEventListener("click", e => {
    const t = e.target as HTMLElement; if (t.closest(".hx")) return; // conta só a cópia que chega ao botão
    const b = t.closest<HTMLElement>(HOSTS); if (!b || b.matches(":disabled")) return;
    if (!IOS) buzz();
    (SOUNDS.find(([s]) => b.matches(s))?.[1] ?? SFX.tap)(b);
  }, true);
}
