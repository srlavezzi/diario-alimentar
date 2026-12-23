// O gato do monte: passeia, senta-se, espreguiça-se e dorme (à noite quase sempre). Tocar-lhe acorda-o e ele mia.
import { SFX } from "./sound";

type Pose = "walk" | "sit" | "sleep" | "stretch";
const HEAD = (x: number, y: number) => `<g class="hd" transform="translate(${x} ${y})"><path d="M-4.700-.6-4.300-7-.9-4.300A6 6 0 0 1 .9-4.300L4.300-7 4.700-.6A4.900 4.600 0 1 1-4.700-.6Z"/></g>`;
const ART: Record<Pose, string> = {
  walk: `<path class="tl" d="M10 14C5 13 6 7 2.500 5"/><g class="lg"><path d="M13 17V26"/><path d="M16.500 17V26"/><path d="M26 17V26"/><path d="M29 17V26"/></g><path d="M9 14.500C9 10.500 13 10.800 18 11.300 23 11.800 27 9.500 30 11 32 13 31 18.500 28 19 23 20 15 20 11.500 19.300 9.500 18.800 9 17 9 14.500Z"/>${HEAD(33, 10)}`,
  sit: `<path class="tl" d="M25 25C32 27 34 22 31 18"/><path d="M12.500 26.500C11 19 14.500 12 19.500 12S28 19 26.500 26.500Z"/>${HEAD(19.5, 9)}<g class="ey"><circle cx="17.700" cy="8.800" r=".85"/><circle cx="21.300" cy="8.800" r=".85"/></g>`,
  sleep: `<g class="br"><path d="M7 26.500C5 19 12 15.500 19 15.500S32 19 31 26.500Z"/></g>${HEAD(29, 21.5)}<path class="tl0" d="M8 25.300C14 27 20 26.500 24 25"/><text x="33" y="13">z</text><text x="33" y="13" style="animation-delay:1.500s">z</text>`,
  stretch: `<path class="tl" d="M9 11C5 9 7 4 3.500 1.500"/><g class="lg0"><path d="M11 13V26"/><path d="M14.500 14V26"/><path d="M27 23 35 25.600"/><path d="M25 24 32 26"/></g><path class="bd" d="M11.500 13.500C17 13.500 21 19 27 21.500"/>${HEAD(31, 18.5)}`,
};
const CALM = matchMedia("(prefers-reduced-motion:reduce)").matches, rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function initCat(hd: HTMLElement, ground: (u: number) => number) {
  const cat = document.createElement("button"); cat.id = "cat"; cat.type = "button"; cat.setAttribute("aria-label", "Gato");
  const art = document.createElement("div"); art.className = "ct"; // não passa por baixo das setas nem da lupa (0,2 a 0,66); desenho à parte: o botão nunca muda por dentro durante um toque
  const say = document.createElement("small"); cat.append(art, say); hd.append(cat);
  let x = rnd(.2, .66), timer = 0, sayT = 0, pose: Pose = "sit", go: Animation | null = null;
  const spot = (u: number) => ({ left: (u * 100).toFixed(2) + "%", top: `calc(${(ground(u) - 26).toFixed(1)}px + env(safe-area-inset-top))` });
  const set = (p: Pose) => { pose = p; cat.dataset.pose = p; art.innerHTML = `<svg viewBox="0 0 40 28">${ART[p]}</svg>`; };
  const place = () => Object.assign(cat.style, spot(x));
  const later = (s: number) => { clearTimeout(timer); timer = window.setTimeout(next, s * 1000); };
  function walk() {
    const to = x > .43 ? rnd(.2, x - .1) : rnd(x + .1, .66), from = x, n = 14, secs = Math.abs(to - from) * hd.clientWidth / 15;
    set("walk"); cat.classList.toggle("left", to < from);
    go = cat.animate(Array.from({ length: n + 1 }, (_, i) => spot(from + (to - from) * i / n)), { duration: secs * 1000 });
    const g = go, t0 = performance.now(); stop = () => { x = from + (to - from) * Math.min(1, (performance.now() - t0) / (secs * 1000)); g.onfinish = null; g.cancel(); go = null; place(); };
    g.onfinish = () => { x = to; go = null; place(); set("sit"); later(rnd(5, 12)); };
  }
  let stop = () => {};
  function next() {
    if (document.visibilityState !== "visible" || document.body.dataset.view !== "dia") return later(5);
    const h = new Date().getHours(), tired = h >= 22 || h < 8 ? .85 : .25, r = Math.random();
    if (pose === "sleep") { if (r < tired) return later(rnd(20, 40)); set("stretch"); return later(2.2); }
    if (pose === "sit" && r < tired) { set("sleep"); return later(rnd(20, 45)); }
    if (pose === "sit" && r < tired + .12) { set("stretch"); return later(2.2); }
    walk();
  }
  cat.addEventListener("click", () => {
    if (go) stop();
    const woke = pose === "sleep"; set(woke ? "stretch" : "sit"); SFX.meow();
    say.textContent = woke ? "Hm?" : ["Miau", "Miau!", "Prrr", "♥"][Math.floor(Math.random() * 4)];
    say.classList.remove("on"); void say.offsetWidth; say.classList.add("on"); clearTimeout(sayT); sayT = window.setTimeout(() => say.classList.remove("on"), 1600);
    if (!CALM) later(woke ? 2.2 : rnd(4, 8));
  });
  const h = new Date().getHours(); set(h >= 22 || h < 8 ? "sleep" : "sit"); place(); if (!CALM) later(rnd(3, 7));
}
