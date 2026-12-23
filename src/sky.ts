// Céu do dia: no topo do Dia, o sol e a lua andam conforme a hora, a preto e branco.
// O nascer e o pôr do sol são os de Portugal na data de hoje (contas feitas aqui, sem pedir a localização).
import "./css/sky.css";
import { $ } from "./util";
import { setBar } from "./look";

const LAT = 39.5, LON = -8.2, RAD = Math.PI / 180, H = 3600e3;
function sunTimes(now: Date): [number, number] {
  const start = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const n = (start - Date.UTC(now.getFullYear(), 0, 0)) / 864e5, b = (2 * Math.PI * (n - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutos
  const dec = 23.45 * Math.sin(b) * RAD;
  const half = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(LAT * RAD) * Math.sin(dec)) / (Math.cos(LAT * RAD) * Math.cos(dec))) / RAD / 15;
  const noon = start + (12 - LON / 15 - eot / 60) * H;
  return [noon - half * H, noon + half * H];
}
// parte iluminada da lua: 0 nova, 0,5 cheia, 1 nova outra vez
const moonAge = (t: number) => ((((t - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530589) / 29.530589 + 1) % 1;
function moonPath(f: number) {
  const r = 10, w = Math.cos(2 * Math.PI * f) * r, wax = f < 0.5; // a crescer: luz à direita
  return `M0 ${-r}A${r} ${r} 0 0 ${wax ? 1 : 0} 0 ${r}A${Math.abs(w).toFixed(2)} ${r} 0 0 ${(w > 0) === wax ? 0 : 1} 0 ${-r}Z`;
}

const STARS: [number, number, number][] = [[5, 8, 1], [13, 54, 1.5], [21, 4, 1.5], [31, 40, 1], [36, 12, 2], [43, 50, 1], [47, 22, 1.5], [54, 6, 1], [58, 44, 2], [64, 18, 1], [70, 50, 1], [74, 8, 1.5], [87, 2, 1], [96, 52, 1.5]];
const sky = document.createElement("div");
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function draw() {
  const now = new Date(), t = now.getTime(), [up, down] = sunTimes(now);
  const night = t < up - 0.5 * H || t > down + 0.5 * H, sunny = !night;
  // caminho do sol (ou da lua) entre o nascer e o pôr
  let f: number;
  if (sunny) f = (t - up) / (down - up);
  else { const a = t > down ? down : down - 24 * H; f = 0.08 + 0.84 * ((t - a) / (24 * H - (down - up))); }
  // quão escuro está: começa uma hora antes do pôr do sol e acaba meia hora depois; de manhã é ao contrário
  const dim = night ? 1 : Math.max(clamp((t - (down - H)) / (1.5 * H)), clamp((up + 0.5 * H - t) / H));
  const hd = document.querySelector<HTMLElement>("header")!;
  hd.dataset.sky = night ? "night" : dim > 0 ? "dusk" : "day";
  const g = Math.round(246 - 84 * dim); // do cinzento claro da app ao cinzento do crepúsculo
  hd.style.setProperty("--dusk", `rgb(${g} ${g} ${g})`);
  sky.style.setProperty("--x", (34 + 31 * f).toFixed(2) + "%");
  sky.style.setProperty("--y", (52 - 36 * Math.sin(Math.PI * Math.min(1.15, Math.max(-0.15, f)))).toFixed(1) + "px");
  if (night) sky.querySelector("#mlit")!.setAttribute("d", moonPath(moonAge(t)));
  setBar(document.body.dataset.view !== "dia" || !document.body.classList.contains("in") ? null : night ? "#111111" : `rgb(${g}, ${g}, ${g})`);
}

export function initSky() {
  sky.id = "sky"; sky.setAttribute("aria-hidden", "true");
  sky.innerHTML = `<div class="skyin">` + STARS.map(([x, y, s], i) => `<i style="left:${x}%;top:${y}px;width:${s}px;height:${s}px;animation-delay:${-(i * 1.3).toFixed(1)}s"></i>`).join("") +
    `<svg class="sun" viewBox="-20 -20 40 40"><circle r="8.500"/><g>${[...Array(8)].map((_, i) => `<path d="M0 -13V-16.500" transform="rotate(${i * 45})"/>`).join("")}</g></svg>` +
    `<svg class="moon" viewBox="-20 -20 40 40"><circle r="10"/><path id="mlit"/></svg>` +
    `<svg class="cloud c1" viewBox="0 0 48 22"><path d="M10 20a7 7 0 0 1 0-14 11 11 0 0 1 20-1 8 8 0 0 1 8 15z"/></svg><svg class="cloud c2" viewBox="0 0 48 22"><path d="M10 20a7 7 0 0 1 0-14 11 11 0 0 1 20-1 8 8 0 0 1 8 15z"/></svg></div>` +
    `<svg class="hills" viewBox="0 0 400 100" preserveAspectRatio="none"><path class="h1" d="M0 16C50 2 95 4 150 14S260 22 310 9 380 6 400 11V100H0Z"/><path class="h2" d="M0 24C70 30 120 14 190 20S320 32 400 20V100H0Z"/></svg>`;
  $("title").closest("header")!.prepend(sky);
  draw();
  setInterval(() => { if (document.visibilityState === "visible") draw(); }, 60e3);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") draw(); });
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ["data-view", "class"] });
}
