// Sons curtos feitos na hora (sem ficheiros). Respeitam o botão de silêncio do iPhone. Vibra onde o telemóvel deixar.
let ac: AudioContext | null = null;
export const soundOn = () => { try { return localStorage.getItem("sound") !== "off"; } catch { return true; } };
export const setSound = (on: boolean) => { try { localStorage.setItem("sound", on ? "on" : "off"); } catch {} };

function note(freq: number, at = 0, len = 0.14, vol = 0.07, slide = 1) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
}
function ready() {
  if (!soundOn()) return false;
  try { ac ??= new AudioContext(); if (ac.state !== "running") void ac.resume(); return true; } catch { return false; }
}
// Gota de água: mais aguda quanto mais cheio está o copo (0 a 1).
export function tick(full: number, up = true) { if (!ready()) return; navigator.vibrate?.(8); note(360 + 260 * Math.min(1, full), 0, 0.12, 0.07, up ? 1.5 : 0.7); }
export function chord() { if (!ready()) return; navigator.vibrate?.([12, 60, 20]); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.09, 0.45, 0.05)); }
