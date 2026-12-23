// Céu do dia: no topo do Dia, o sol e a lua andam conforme a hora, a preto e branco.
// O nascer e o pôr do sol são os de Portugal na data de hoje (contas feitas aqui, sem pedir a localização).
import "./css/sky.css";
import { $ } from "./util";
import { setBar } from "./look";
import { initCat } from "./cat";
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

// Três montes em camadas; o da frente tem a cor da página. u: 0 a 1 da esquerda para a direita; devolve px a contar do topo.
const WAVE = [(u: number) => 47 - 5 * Math.sin(u * 7.2 + .4) - 2.5 * Math.sin(u * 15 + 2), (u: number) => 55 - 4 * Math.sin(u * 6 + 3.4) - 1.5 * Math.sin(u * 13), (u: number) => 63 - 3 * Math.sin(u * 5 + 1.2) - Math.sin(u * 11 + 1)];
export const ground = WAVE[2];
const hill = (n: number) => `<path class="m${n + 1}" d="M0 240${many(61, i => `L${(i / 60 * 400).toFixed(1)} ${WAVE[n](i / 60).toFixed(2)}`)}L400 240Z"/>`;
const at = (n: number, u: number, w: number, h: number) => `left:${(u * 100).toFixed(1)}%;top:${(WAVE[n](u) - h + 1.5).toFixed(1)}px;width:${w}px;height:${h}px;margin-left:${-w / 2}px`;
const tree = (n: number, u: number, h: number) => `<svg class="tr m${n + 1}" viewBox="0 0 10 16" style="${at(n, u, h * .625, h)}"><path d="M5 0 8.200 5H7L9.200 9H7.600L10 13H5.700V16H4.300V13H0L2.400 9H.8L3 5H1.800Z"/></svg>`;
const HOUSE = `<svg class="house m2" viewBox="0 0 22 18" style="${at(1, .325, 20, 16.4)}"><path d="M14 1h3v4l4 4H19v9H3V9H1L10 1l4 3.500Z"/><path class="win" d="M6 11h3.500v3.500H6ZM12.500 11H16v3.500h-3.500Z"/></svg>`;

const STARS: [number, number, number][] = [[4, 9, 1], [11, 40, 1.5], [19, 6, 1.5], [27, 24, 1], [33, 9, 2], [38, 34, 1], [43, 14, 1], [48, 40, 1.5], [53, 6, 1.5], [57, 27, 1], [62, 13, 2], [66, 36, 1], [70, 7, 1], [82, 4, 1.5], [96, 24, 1]];
const PUFF = `<path d="M9 22a7 7 0 0 1-.6-14A10 10 0 0 1 27 4.500 8.500 8.500 0 0 1 40.500 9 6.600 6.600 0 0 1 40 22Z"/>`;
// nuvens: [topo, largura, segundos a atravessar, avanço 0 a 1]; as primeiras duas são as do dia normal
const CLOUDS: [number, number, number, number][] = [[24, 46, 150, .38], [6, 34, 210, .68], [2, 70, 190, .22], [12, 62, 170, .5], [0, 78, 230, .86], [16, 54, 160, .02]];
const drops = (n: number) => many(n, i => `<b style="left:${(i * 104 / n + sp(i, 1) * 3).toFixed(1)}%;animation-duration:${(0.6 + sp(i, 2) * .3).toFixed(2)}s;animation-delay:-${sp(i, 3).toFixed(2)}s;opacity:${(.35 + sp(i, 5) * .45).toFixed(2)}"></b>`);
const ring = (n: number, r: number, s: number, o: number, turn: number) => many(n, i => { const a = (i / n) * 2 * Math.PI + turn; return `<circle r="${s}" cx="${(r * Math.cos(a)).toFixed(1)}" cy="${(r * Math.sin(a)).toFixed(1)}" opacity="${o}"/>`; });
const BURST = `<svg viewBox="-30 -30 60 60">${ring(16, 26, 1.1, 1, 0)}${ring(16, 20, .9, .75, 0)}${ring(12, 13, 1, .9, .2)}${ring(8, 6, .8, .6, 0)}</svg>`;
const FX: Record<string, () => string> = {
  rain: () => drops(34),
  storm: () => drops(46) + `<em></em><svg class="bolt" viewBox="0 0 24 44"><path d="M14 0 5 19l6 1-7 24L20 16l-7-1L19 0Z"/></svg>`,
  snow: () => many(30, i => { const s = 1.8 + sp(i, 4) ** 2 * 3.2; return `<b style="left:${(i * 3.4 + sp(i, 1) * 3).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;opacity:${(.55 + sp(i, 5) * .45).toFixed(2)};animation-duration:${(11 - s * 1.2 + sp(i, 2) * 3).toFixed(1)}s;animation-delay:-${(sp(i, 3) * 12).toFixed(1)}s"></b>`; }),
  leaf: () => many(7, i => `<svg viewBox="0 0 14 14" style="left:${26 + i * 9}%;width:${(8 + sp(i, 6) * 5).toFixed(1)}px;opacity:${(.5 + sp(i, 5) * .5).toFixed(2)};animation-duration:${(8 + sp(i, 2) * 5).toFixed(1)}s;animation-delay:-${(sp(i, 3) * 12).toFixed(1)}s"><path d="M1 13C1 5 6 1 13 1 13 8 9 13 1 13Z"/></svg>`),
  bird: () => many(5, i => `<span style="top:${[14, 9, 20, 4, 26][i]}px;margin-left:${[0, -16, -18, -34, -38][i]}px"><svg viewBox="0 0 20 8" style="animation-delay:-${(sp(i, 1) * .7).toFixed(2)}s"><path d="M1 5Q6 0 10 6 14 0 19 5"/></svg></span>`),
  fire: () => many(4, i => `<span style="left:${[33, 62, 48, 41][i]}%;top:${[26, 20, 14, 34][i]}px;width:${[46, 52, 40, 30][i]}px;animation-delay:${[0, 1.1, 2.1, 3][i]}s">${BURST}</span>`),
  fog: () => many(5, i => `<b style="top:${2 + i * 11}px;left:${[-20, 15, -10, 30, 5][i]}%;animation-delay:-${i * 5}s"></b>`),
};
const LIGHTS = `<svg viewBox="0 0 400 12" preserveAspectRatio="none"><path d="M0 0${many(5, () => "q40 14 80 0")}"/></svg>` +
  many(20, i => { const u = ((i % 4) + .5) / 4; return `<b style="left:${(Math.floor(i / 4) * 20 + u * 20).toFixed(2)}%;top:${(28 * u * (1 - u)).toFixed(1)}px;animation-delay:-${(i % 3) * .9}s"></b>`; });
// nos anos e no dia do namoro passa um avião com a faixa (o texto vem do dates.ts)
const PLANE = `<div class="plane" hidden><span></span><svg viewBox="0 0 34 18"><path d="M33 10.500C33 8 29 7.500 26 7.300L19 7 13 0H10l3 7-7 .3L3 3H1l1 6 2 2.500 9 1.500H30c2 0 3-1 3-2.500Z"/><path class="pw" d="M12 10h9l-6 7h-4Z"/></svg></div>`;

const sky = document.createElement("div");
const clamp = (n: number) => Math.min(1, Math.max(0, n));
let banner = "";
export function setBanner(t: string) { banner = t; if (sky.firstChild) drawBanner(); }
function drawBanner() { const p = sky.querySelector<HTMLElement>(".plane")!; p.hidden = !banner; p.querySelector("span")!.textContent = banner; }

function draw() {
  const now = new Date(), t = now.getTime(), [up, down] = sunTimes(now);
  const night = t < up - 0.5 * H || t > down + 0.5 * H;
  // caminho do sol (ou da lua) entre o nascer e o pôr
  let f: number;
  if (!night) f = (t - up) / (down - up);
  else { const a = t > down ? down : down - 24 * H; f = 0.08 + 0.84 * ((t - a) / (24 * H - (down - up))); }
  const w = weather(), [fx, lights] = season(now, night, w);
  // quão escuro está: começa uma hora antes do pôr do sol e acaba meia hora depois; de manhã é ao contrário. A chuva e a neve também escurecem.
  const grey = w === "rain" || w === "storm" ? 0.6 : w === "over" || w === "fog" || fx === "snow" ? 0.3 : 0;
  const dim = Math.max(grey, clamp((t - (down - H)) / (1.5 * H)), clamp((up + 0.5 * H - t) / H));
  const hd = document.querySelector<HTMLElement>("header")!, mix = (a: number, b: number) => Math.round(a + (b - a) * dim);
  hd.dataset.sky = night ? "night" : "day";
  // cores do céu, em cima e em baixo: app clara (l) e app escura (d)
  const l1 = night ? 13 : mix(206, 146), l2 = night ? 58 : mix(240, 206), d1 = night ? 8 : mix(52, 30), d2 = night ? 38 : mix(92, 66);
  for (const [k, v] of Object.entries({ l1, l2, d1, d2 })) hd.style.setProperty("--" + k, `rgb(${v} ${v} ${v})`);
  sky.style.setProperty("--x", (33 + 33 * f).toFixed(2) + "%");
  sky.style.setProperty("--y", (54 - 31 * Math.sin(Math.PI * Math.min(1.15, Math.max(-0.15, f)))).toFixed(1) + "px");
  if (w) hd.dataset.wx = w; else delete hd.dataset.wx;
  const box = sky.querySelector<HTMLElement>(".fx")!;
  if (box.dataset.fx !== fx) { box.dataset.fx = fx; box.innerHTML = FX[fx]?.() ?? ""; }
  hd.dataset.fx = fx;
  const li = sky.querySelector<HTMLElement>(".lights")!; li.hidden = !lights; if (lights && !li.innerHTML) li.innerHTML = LIGHTS;
  if (night) sky.querySelector("#mlit")!.setAttribute("d", moonPath(moonAge(t)));
  const on = document.body.dataset.view === "dia" && document.body.classList.contains("in");
  setBar(on ? [`rgb(${l1}, ${l1}, ${l1})`, `rgb(${d1}, ${d1}, ${d1})`] : null);
}

export function initSky() {
  sky.id = "sky"; sky.setAttribute("aria-hidden", "true");
  sky.innerHTML = `<div class="skyin">` + STARS.map(([x, y, s], i) => `<i style="left:${x}%;top:${y}px;width:${s}px;height:${s}px;animation-delay:${-(i * 1.3).toFixed(1)}s"></i>`).join("") +
    `<div class="sun"></div><svg class="moon" viewBox="-20 -20 40 40"><circle r="10"/><path id="mlit"/></svg>` +
    CLOUDS.map(([y, w, s, p], i) => `<svg class="cloud${i > 1 ? " more" : ""}" viewBox="0 0 48 23" style="top:${y}px;width:${w}px;animation-duration:${s}s;animation-delay:-${(s * p).toFixed(0)}s">${PUFF}</svg>`).join("") + PLANE +
    `<svg class="hills" viewBox="0 0 400 240" preserveAspectRatio="none">${hill(0)}</svg>` + [[.265, 11], [.385, 9], [.405, 12], [.62, 10], [.645, 13], [.675, 10]].map(([u, h]) => tree(0, u, h)).join("") +
    `<div class="fx"></div><svg class="hills" viewBox="0 0 400 240" preserveAspectRatio="none">${hill(1)}</svg>${HOUSE}${[[.285, 13], [.565, 10], [.72, 14], [.745, 10]].map(([u, h]) => tree(1, u, h)).join("")}` +
    `<svg class="hills" viewBox="0 0 400 240" preserveAspectRatio="none">${hill(2)}</svg></div><div class="lights" hidden></div>`;
  const hd = $("title").closest("header")!; hd.prepend(sky); initCat(hd, ground); drawBanner();
  const tick = () => { if (document.visibilityState === "visible") { draw(); refreshWeather(); } };
  initWeather(draw); tick();
  setInterval(tick, 60e3);
  document.addEventListener("visibilitychange", tick);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ["data-view", "class"] });
}
