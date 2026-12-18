// Campo de hora sempre em 24 h, sem AM/PM. Ao tocar abre uma roda como a do iPhone,
// com horas e minutos lado a lado. Usa-se como <hora-24 id="..."></hora-24>;
// tem .value ("HH:MM" ou "") e .disabled como um input, e dispara "change".
const pad = (n: number) => String(n).padStart(2, "0");
const ROW = 40; // altura de cada linha da roda

let sheet: HTMLDialogElement | null = null, owner: Hora24 | null = null;

function wheel(n: number, label: string) {
  return `<div class="wh" aria-label="${label}" tabindex="0"><div class="whin">` +
    Array.from({ length: n }, (_, i) => `<div class="wi">${pad(i)}</div>`).join("") + `</div></div>`;
}
const pick = (w: HTMLElement) => Math.round(w.scrollTop / ROW);
const put = (w: HTMLElement, i: number, smooth = false) => w.scrollTo({ top: i * ROW, behavior: smooth ? "smooth" : "instant" });

function getSheet() {
  if (sheet) return sheet;
  document.body.insertAdjacentHTML("beforeend",
    `<dialog id="h24" class="sheet h24"><form method="dialog">` +
    `<div class="whs"><div class="whband"></div>${wheel(24, "Horas")}<b class="whc">:</b>${wheel(60, "Minutos")}</div>` +
    `<div class="h24b"><button type="button" class="srow mut" id="h24x">Apagar</button><button type="button" class="primary" id="h24ok">Feito</button></div>` +
    `</form></dialog>`);
  sheet = document.getElementById("h24") as HTMLDialogElement;
  const [wh, wm] = [...sheet.querySelectorAll<HTMLElement>(".wh")];
  // tocar num número leva-o ao centro
  for (const w of [wh, wm]) w.addEventListener("click", e => {
    const it = (e.target as HTMLElement).closest(".wi"); if (it) put(w, [...w.querySelectorAll(".wi")].indexOf(it), true);
  });
  const done = (v: string) => { const o = owner; sheet!.close(); if (o) { o.value = v; o.dispatchEvent(new Event("change", { bubbles: true })); } };
  sheet.querySelector("#h24ok")!.addEventListener("click", () => done(`${pad(pick(wh))}:${pad(pick(wm))}`));
  sheet.querySelector("#h24x")!.addEventListener("click", () => done(""));
  sheet.addEventListener("click", e => { if (e.target === sheet) sheet!.close(); }); // tocar fora fecha sem mudar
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
    const now = new Date(), v = this.v || `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    put(wh, +v.slice(0, 2)); put(wm, +v.slice(3, 5));
    wh.focus({ preventScroll: true });
  }

  get value() { return this.v; }
  set value(x: string) { this.v = /^\d\d:\d\d$/.test(x || "") ? x : ""; this.render(); }
  get disabled() { return this.dis; }
  set disabled(d: boolean) { this.dis = d; if (this.b) this.b.disabled = d; }
  focus() { this.b?.focus(); }
}
if (!customElements.get("hora-24")) customElements.define("hora-24", Hora24);
