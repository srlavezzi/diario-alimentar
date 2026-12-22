// Campo de hora sempre em 24 h, sem AM/PM. Ao tocar abre uma roda como a do iPhone,
// com horas e minutos lado a lado. Usa-se como <hora-24 id="..."></hora-24>;
// tem .value ("HH:MM" ou "") e .disabled como um input, e dispara "change".
import { SFX } from "./sound";
const pad = (n: number) => String(n).padStart(2, "0");
const ROW = 40; // altura de cada linha da roda
// A roda dá a volta (23 -> 00, 00 -> 59): os números repetem-se muitas vezes e abre-se a meio.
const REPS: Record<number, number> = { 24: 21, 60: 11 };

let sheet: HTMLDialogElement | null = null, owner: Hora24 | null = null;

function wheel(n: number, label: string) {
  return `<div class="wh" data-n="${n}" role="spinbutton" aria-label="${label}" aria-valuemin="0" aria-valuemax="${n - 1}" tabindex="0"><div class="whin" aria-hidden="true">` +
    Array.from({ length: n * REPS[n] }, (_, i) => `<div class="wi">${pad(i % n)}</div>`).join("") + `</div></div>`;
}
const size = (w: HTMLElement) => Number(w.dataset.n);
const row = (w: HTMLElement) => Math.round(w.scrollTop / ROW);
const pick = (w: HTMLElement) => row(w) % size(w);
const mid = (w: HTMLElement, v: number) => Math.floor(REPS[size(w)] / 2) * size(w) + v; // o mesmo número, a meio da roda
const put = (w: HTMLElement, i: number, smooth = false) => w.scrollTo({ top: i * ROW, behavior: smooth ? "smooth" : "instant" });

function getSheet() {
  if (sheet) return sheet;
  document.body.insertAdjacentHTML("beforeend",
    `<dialog id="h24" class="sheet h24"><form method="dialog">` +
    `<div class="whs"><div class="whband"></div>${wheel(24, "Horas")}<b class="whc">:</b>${wheel(60, "Minutos")}</div>` +
    `<div class="h24b"><button type="button" class="srow mut" id="h24x">Apagar</button><button type="button" class="srow" id="h24now">Agora</button><button type="button" class="primary" id="h24ok">Feito</button></div>` +
    `</form></dialog>`);
  sheet = document.getElementById("h24") as HTMLDialogElement;
  const [wh, wm] = [...sheet.querySelectorAll<HTMLElement>(".wh")];
  for (const w of [wh, wm]) {
    let idle = 0, at = 0;
    w.addEventListener("scroll", () => {
      const now = row(w), d = Math.abs(now - at); at = now;
      if (d && d < 8 && sheet!.open) SFX.notch(); // saltos grandes são a roda a acertar-se, não o dedo
      clearTimeout(idle);
      idle = window.setTimeout(() => {
        w.setAttribute("aria-valuenow", String(pick(w)));
        const n = size(w), r = row(w); // perto de uma ponta: volta ao meio, sem se notar
        if (r < 2 * n || r >= (REPS[n] - 2) * n) put(w, mid(w, r % n));
      }, 160);
    }, { passive: true });
  }
  // tocar num número leva-o ao centro
  for (const w of [wh, wm]) w.addEventListener("click", e => {
    const it = (e.target as HTMLElement).closest(".wi"); if (it) put(w, [...w.querySelectorAll(".wi")].indexOf(it), true);
  });
  const done = (v: string) => { const o = owner; sheet!.close(); if (o) { o.value = v; o.dispatchEvent(new Event("change", { bubbles: true })); } };
  sheet.querySelector("#h24ok")!.addEventListener("click", () => done(`${pad(pick(wh))}:${pad(pick(wm))}`));
  sheet.querySelector("#h24now")!.addEventListener("click", () => { const d = new Date(); done(`${pad(d.getHours())}:${pad(d.getMinutes())}`); });
  sheet.querySelector("#h24x")!.addEventListener("click", () => done(""));
  sheet.addEventListener("click", e => { if (e.target !== sheet) return;
    const r = sheet!.getBoundingClientRect(); // a margem de dentro também é "sheet": só fecha se for mesmo fora
    if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) sheet!.close();
  }); // tocar fora fecha sem mudar
  sheet.addEventListener("close", () => { owner = null; });
  return sheet;
}

export class Hora24 extends HTMLElement {
  private b!: HTMLButtonElement;
  private v = "";
  private dis = false;

  connectedCallback() {
    if (this.b) return;
    this.innerHTML = `<button type="button" class="h24v"></button>`;
    this.b = this.querySelector("button")!;
    this.b.addEventListener("click", () => this.open());
    this.render(); this.disabled = this.dis;
  }
  private render() {
    if (!this.b) return;
    this.b.innerHTML = this.v ? `${this.v.slice(0, 2)}<b>:</b>${this.v.slice(3)}` : `--<b>:</b>--`;
    this.b.setAttribute("aria-label", this.v ? `Hora ${this.v}. Mudar` : "Escolher hora");
    this.classList.toggle("has", !!this.v);
  }
  open() {
    if (this.dis) return;
    const d = getSheet(), [wh, wm] = [...d.querySelectorAll<HTMLElement>(".wh")];
    owner = this; d.showModal();
    d.querySelector<HTMLElement>("#h24now")!.hidden = this.hasAttribute("no-now"); // na hora da consulta não faz sentido
    const now = new Date(), v = this.v || `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    put(wh, mid(wh, +v.slice(0, 2))); put(wm, mid(wm, +v.slice(3, 5)));
    wh.focus({ preventScroll: true });
  }

  get value() { return this.v; }
  set value(x: string) { this.v = /^\d\d:\d\d$/.test(x || "") ? x : ""; this.render(); }
  get disabled() { return this.dis; }
  set disabled(d: boolean) { this.dis = d; if (this.b) this.b.disabled = d; }
  focus() { this.b?.focus(); }
}
if (!customElements.get("hora-24")) customElements.define("hora-24", Hora24);
