// Campo de hora sempre em 24 h (00–23 : 00–59), igual em todos os telemóveis. Sem AM/PM.
// Usa-se como <hora-24 id="..."></hora-24>; tem .value ("HH:MM" ou "") e .disabled como um input.
const pad = (n: number) => String(n).padStart(2, "0");

export class Hora24 extends HTMLElement {
  private h!: HTMLSelectElement;
  private m!: HTMLSelectElement;
  private pending = "";
  private dis = false;

  connectedCallback() {
    if (this.h) return;
    const opts = (n: number) => `<option value="">--</option>` + Array.from({ length: n }, (_, i) => `<option value="${pad(i)}">${pad(i)}</option>`).join("");
    this.innerHTML = `<select aria-label="Horas">${opts(24)}</select><b>:</b><select aria-label="Minutos">${opts(60)}</select>`;
    [this.h, this.m] = [...this.querySelectorAll("select")];
    // escolher só a hora fica "HH:00"; tirar a hora apaga tudo
    this.h.addEventListener("change", () => { if (!this.h.value) this.m.value = ""; else if (!this.m.value) this.m.value = "00"; this.sync(); });
    this.m.addEventListener("change", () => { if (this.m.value && !this.h.value) this.h.value = "12"; if (!this.m.value && this.h.value) this.m.value = "00"; this.sync(); });
    this.value = this.pending; this.disabled = this.dis;
  }
  private sync() { this.classList.toggle("has", !!this.value); }

  get value() { return this.h && this.h.value && this.m.value ? `${this.h.value}:${this.m.value}` : this.h ? "" : this.pending; }
  set value(v: string) {
    const ok = /^\d\d:\d\d$/.test(v || "");
    if (!this.h) { this.pending = ok ? v : ""; return; }
    this.h.value = ok ? v.slice(0, 2) : ""; this.m.value = ok ? v.slice(3, 5) : "";
    this.sync();
  }
  get disabled() { return this.dis; }
  set disabled(d: boolean) { this.dis = d; this.h && (this.h.disabled = this.m.disabled = d); }
  focus() { this.h?.focus(); }
}
if (!customElements.get("hora-24")) customElements.define("hora-24", Hora24);
