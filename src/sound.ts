// Sons curtos feitos na hora (sem ficheiros). Respeitam o botão de silêncio do iPhone. Vibra onde o telemóvel deixar.
let ac: AudioContext | null = null;
export const soundOn = () => { try { return localStorage.getItem("sound") !== "off"; } catch { return true; } };
export const setSound = (on: boolean) => { try { localStorage.setItem("sound", on ? "on" : "off"); } catch {} };

function note(freq: number, at = 0, len = 0.14, vol = 0.07, slide = 1, to: AudioNode | null = null) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(to ?? ac.destination); o.start(t); o.stop(t + len + 0.02);
}
function ready() {
  if (!soundOn()) return false;
  try { ac ??= new AudioContext(); if (ac.state !== "running") ac.resume().catch(() => {}); return true; } catch { return false; }
}
// Gota de água: mais aguda quanto mais cheio está o copo (0 a 1).
export function tick(full: number, up = true) { if (!ready()) return; navigator.vibrate?.(8); note(360 + 260 * Math.min(1, full), 0, 0.12, 0.07, up ? 1.5 : 0.7); }
export function chord() { if (!ready()) return; navigator.vibrate?.([12, 60, 20]); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.09, 0.45, 0.05)); }
// Coração dos dois: uma nota de cada lado, juntam-se, e um acorde cheio quando o coração bate. Devolve como o calar a meio.
// Pode tocar sem ninguém ter mexido no ecrã: aí o telemóvel não deixa dar som, e fica calado (nada guardado para mais tarde).
export function duet(calm = false): () => void {
  const ua = navigator.userActivation;
  if ((ua && !ua.hasBeenActive) || !ready()) return () => {};
  let out: GainNode | null = null, off = false; const c = ac!, t0 = performance.now(), beat = calm ? 0 : 1.76;
  const start = () => {
    if (off || c.state !== "running" || performance.now() - t0 > 250) return;
    out = c.createGain(); out.connect(c.destination);
    const n = (f: number, at: number, len: number, vol: number, slide = 1) => note(f, at, len, vol, slide, out);
    if (!calm) { n(392, 0.08, 0.5, 0.04); n(523.25, 0.24, 0.5, 0.04); n(783.99, 0.8, 0.35, 0.035); n(1174.66, 0.84, 0.5, 0.025); n(261.63, 1.1, 0.7, 0.03, 2); }
    n(98, beat, 0.22, 0.12, 0.6); n(98, beat + 0.27, 0.2, 0.07, 0.6);
    [261.63, 392, 523.25, 659.25, 987.77].forEach((f, i) => n(f, beat + 0.04 + i * 0.035, 1.5, 0.036));
    [1318.51, 1567.98, 2093].forEach((f, i) => n(f, beat + 0.3 + i * 0.11, 0.7, 0.016));
  };
  if (c.state === "running") start(); else c.resume().then(start, () => {});
  const v = setTimeout(() => navigator.vibrate?.([14, 90, 26]), beat * 1000);
  return () => { off = true; clearTimeout(v); out?.gain.setTargetAtTime(0, c.currentTime, 0.05); };
}
