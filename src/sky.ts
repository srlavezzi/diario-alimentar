// Céu do dia: no topo do Dia, o sol e a lua andam conforme a hora, a preto e branco.
// O nascer e o pôr do sol são os de Portugal na data de hoje (contas feitas aqui, sem pedir a localização).
import "./css/sky.css";
import { $ } from "./util";
import { setBar } from "./look";
import { initWeather, refreshWeather, weather, type Wx } from "./weather";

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
// Épocas: luzes de 8/12 a 6/1, neve de 22 a 26/12, fogo de artifício na passagem de ano, folhas no outono, andorinhas na primavera.
function season(d: Date, night: boolean, w: Wx | null): [fx: string, lights: boolean] {
  const n = (d.getMonth() + 1) * 100 + d.getDate(), wet = w === "rain" || w === "storm";
  const fx = wet ? w! : w === "snow" || (n >= 1222 && n <= 1226) ? "snow" : night && ((n === 1231 && d.getHours() > 12) || n === 101) ? "fire" : w === "fog" ? "fog"
    : n >= 1001 && n <= 1130 ? "leaf" : !night && n >= 320 && n <= 531 ? "bird" : "";
  return [fx, n >= 1208 || n <= 106];
}
// números espalhados mas sempre iguais, para o desenho não mudar de cada vez
const sp = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
const drops = (n: number) => many(n, i => `<b style="left:${(i * 100 / n + sp(i, 1) * 3).toFixed(1)}%;animation-duration:${(0.55 + sp(i, 2) * .35).toFixed(2)}s;animation-delay:-${sp(i, 3).toFixed(2)}s"></b>`);
const BURST = `<svg viewBox="-30 -30 60 60">${many(12, i => `<path d="M0 -10V-24" transform="rotate(${i * 30})"/>`)}${many(12, i => `<circle r="1.2" cy="-17" transform="rotate(${i * 30 + 15})"/>`)}</svg>`;
const FX: Record<string, () => string> = {
  rain: () => drops(30),
  storm: () => drops(42) + `<svg class="bolt" viewBox="0 0 20 34"><path d="M12 1 3 19h7l-3 14L18 13h-7z"/></svg>`,
  snow: () => many(26, i => { const s = 2.5 + sp(i, 4) * 3; return `<b style="left:${(i * 3.9 + sp(i, 1) * 3).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;animation-duration:${(5 + sp(i, 2) * 5).toFixed(1)}s;animation-delay:-${(sp(i, 3) * 10).toFixed(1)}s"></b>`; }),
  leaf: () => many(6, i => `<svg viewBox="0 0 14 14" style="left:${8 + i * 15}%;animation-duration:${(8 + sp(i, 2) * 5).toFixed(1)}s;animation-delay:-${(sp(i, 3) * 12).toFixed(1)}s"><path d="M2 12C1 5 6 1 13 1 13 8 9 13 2 12ZM2 12 9 5"/></svg>`),
  bird: () => many(3, i => `<svg viewBox="0 0 24 12" style="top:${[8, 20, 2][i]}px;animation-delay:-${[0, 2.5, 5][i]}s"><path d="M1 3c5-2 8 0 11 6 3-6 6-8 11-6-5 1-8 4-11 8C9 7 6 4 1 3Z"/></svg>`),
  fire: () => many(4, i => `<span style="left:${[36, 61, 47, 55][i]}%;top:${[30, 22, 14, 36][i]}px;animation-delay:${[0, 1.1, 2.1, 3][i]}s">${BURST}</span>`),
  fog: () => many(4, i => `<b style="top:${8 + i * 13}px;left:${[-5, 20, 5, 38][i]}%;animation-delay:-${i * 4}s"></b>`),
};
const LIGHTS = `<svg viewBox="0 0 400 12" preserveAspectRatio="none"><path d="M0 0${many(5, () => "q40 14 80 0")}"/></svg>` +
  many(15, i => { const u = ((i % 3) + 1) / 4; return `<b style="left:${(Math.floor(i / 3) * 20 + u * 20).toFixed(2)}%;top:${(28 * u * (1 - u)).toFixed(1)}px;animation-delay:-${(i % 2) * 1.2}s"></b>`; });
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
  const w = weather(), grey = w === "rain" || w === "storm" ? 0.4 : w === "over" || w === "snow" || w === "fog" ? 0.18 : 0;
  const dim = night ? 1 : Math.max(grey, clamp((t - (down - H)) / (1.5 * H)), clamp((up + 0.5 * H - t) / H));
  const hd = document.querySelector<HTMLElement>("header")!;
  hd.dataset.sky = night ? "night" : dim > 0 ? "dusk" : "day";
  const g = Math.round(246 - 84 * dim); // do cinzento claro da app ao cinzento do crepúsculo
  hd.style.setProperty("--dusk", `rgb(${g} ${g} ${g})`);
  sky.style.setProperty("--x", (34 + 31 * f).toFixed(2) + "%");
  sky.style.setProperty("--y", (52 - 36 * Math.sin(Math.PI * Math.min(1.15, Math.max(-0.15, f)))).toFixed(1) + "px");
  if (w) hd.dataset.wx = w; else delete hd.dataset.wx;
  const [fx, lights] = season(now, night, w), box = sky.querySelector<HTMLElement>(".fx")!;
  if (box.dataset.fx !== fx) { box.dataset.fx = fx; box.innerHTML = FX[fx]?.() ?? ""; }
  hd.dataset.fx = fx;
  const li = sky.querySelector<HTMLElement>(".lights")!; li.hidden = !lights; if (lights && !li.innerHTML) li.innerHTML = LIGHTS;
  if (night) sky.querySelector("#mlit")!.setAttribute("d", moonPath(moonAge(t)));
  setBar(document.body.dataset.view !== "dia" || !document.body.classList.contains("in") ? null : night ? "#111111" : `rgb(${g}, ${g}, ${g})`);
}

export function initSky() {
  sky.id = "sky"; sky.setAttribute("aria-hidden", "true");
  sky.innerHTML = `<div class="skyin">` + STARS.map(([x, y, s], i) => `<i style="left:${x}%;top:${y}px;width:${s}px;height:${s}px;animation-delay:${-(i * 1.3).toFixed(1)}s"></i>`).join("") +
    `<svg class="sun" viewBox="-20 -20 40 40"><circle r="8.500"/><g>${[...Array(8)].map((_, i) => `<path d="M0 -13V-16.500" transform="rotate(${i * 45})"/>`).join("")}</g></svg>` +
    `<svg class="moon" viewBox="-20 -20 40 40"><circle r="10"/><path id="mlit"/></svg>` +
    [1, 2, 3, 4].map(n => `<svg class="cloud c${n}" viewBox="0 0 48 22"><path d="M10 20a7 7 0 0 1 0-14 11 11 0 0 1 20-1 8 8 0 0 1 8 15z"/></svg>`).join("") + `<div class="fx"></div></div>` +
    `<svg class="hills" viewBox="0 0 400 100" preserveAspectRatio="none"><path class="h1" d="M0 16C50 2 95 4 150 14S260 22 310 9 380 6 400 11V100H0Z"/><path class="h2" d="M0 24C70 30 120 14 190 20S320 32 400 20V100H0Z"/></svg><div class="lights" hidden></div>`;
  $("title").closest("header")!.prepend(sky);
  const tick = () => { if (document.visibilityState === "visible") { draw(); refreshWeather(); } };
  initWeather(draw); tick();
  setInterval(tick, 60e3);
  document.addEventListener("visibilitychange", tick);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ["data-view", "class"] });
}
