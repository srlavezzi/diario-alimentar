// Abertura em dia de festa: confetes nas cores dos dois (corações no namoro) e o nome do dia em vez do "Boa noite".
// Os dados só chegam depois de a app abrir, por isso fica guardada uma lista dos próximos dias de festa ("fest"), que o index.html lê logo.
import "./css/special.css";

export type Fest = Record<string, { t: string; n?: 1 }>; // chave: toDateString() do dia; n = namoro
let table: Fest | null = null, named = false;
const write = () => { if (table && named) try { localStorage.setItem("fest", JSON.stringify(table)); } catch {} };
export function keepFest(t: Fest) { table = t; write(); }
export function festNames() { named = true; write(); } // só com os nomes verdadeiros
export function forgetFest() { table = null; named = false; try { localStorage.removeItem("fest"); } catch {} }

const CALM = matchMedia("(prefers-reduced-motion:reduce)").matches, BURST = 1130;
const splash = document.getElementById("splash"), kind = splash?.dataset.fest; // "n" namoro, "1" outra data
const since = () => performance.now() - ((window as any).sp0 ?? 0);
export const festExtra = kind ? 1000 : splash?.dataset.cat ? 350 : 0; // quanto a abertura dura a mais
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const HEART = "M12 21C5 15.500 2 12 2 8a5.300 5.300 0 0 1 10-2.500A5.300 5.300 0 0 1 22 8c0 4-3 7.500-10 13Z";
let box: HTMLElement | null = null;

// Um papelinho: a trajetória (impulso, ar e gravidade) é calculada antes e entregue ao telemóvel como animação pronta,
// para não soluçar enquanto a app carrega.
function piece(x: number, y: number, dir: number, speed: number, color: string, wait: number) {
  const heart = kind === "n", s = heart ? 15 + rnd(0, 1) ** 2 * 22 : 0, shape = Math.random();
  const el = heart ? document.createElementNS("http://www.w3.org/2000/svg", "svg") : document.createElement("i");
  if (heart) { el.setAttribute("viewBox", "0 0 24 24"); el.innerHTML = `<path d="${HEART}"/>`; }
  const [w, h, r] = heart ? [s, s, "0"] : shape < .5 ? [rnd(8, 11), rnd(14, 20), "1.5px"] : shape < .75 ? [rnd(9, 12), 0, "50%"] : shape < .9 ? [rnd(10, 14), 0, "2px"] : [5, rnd(26, 36), "2.5px"];
  el.style.cssText = `width:${w}px;height:${h || w}px;margin:${-(h || w) / 2}px 0 0 ${-w / 2}px;color:var(--${color});border-radius:${r}`;
  box!.append(el);
  let vx = Math.cos(dir) * speed, vy = Math.sin(dir) * speed;
  const life = rnd(2.1, 2.7), g = heart ? 620 : 820, air = rnd(1.9, 2.5), z0 = heart ? rnd(-25, 25) : rnd(0, 360), z = heart ? rnd(-40, 40) : rnd(-260, 260), flip = heart ? rnd(-50, 50) : rnd(300, 900), sway = rnd(8, 22), ph = rnd(0, 6), k: Keyframe[] = [];
  for (let i = 0, t = 0; ; i++, t += 1 / 60) {
    if (i % 6 === 0 || t >= life) k.push({
      offset: Math.min(1, t / life), opacity: t < .02 ? 0 : t < life * .72 ? 1 : Math.max(0, (1 - t / life) / .28),
      transform: `translate3d(${(x + Math.sin(t * 5 + ph) * sway * Math.min(1, t)).toFixed(1)}px,${y.toFixed(1)}px,0) rotateZ(${(z0 + z * t).toFixed(1)}deg) rotateX(${heart ? 0 : (flip * t).toFixed(1)}deg) rotateY(${(heart ? Math.sin(t * 4 + ph) * flip : flip * t * .4).toFixed(1)}deg) scale(${Math.min(1, .25 + t * 6).toFixed(2)})`,
    });
    if (t >= life) break;
    vx -= vx * air / 60; vy += (g - vy * air) / 60; x += vx / 60; y += vy / 60;
  }
  if (CALM) { const m = k[Math.round(k.length * .3)]; el.style.transform = String(m.transform); return; } // sem movimento: ficam no ar e só aparecem
  const now = since(), a = el.animate(k, { duration: life * 1000, delay: Math.max(BURST, now) + wait, fill: "both" });
  a.currentTime = now; // mesmo relógio que o resto da abertura
}

function start() {
  if (!splash || !kind) return;
  const W = innerWidth, H = innerHeight, k = Math.min(1.35, H / 852), up = -Math.PI / 2, t = since();
  const l = splash.querySelector(".spl")!.getBoundingClientRect(), Y = l.height ? l.top + l.height / 2 : H / 2; // meio do logótipo
  box = document.createElement("div"); box.id = "confetti";
  // do logótipo para todos os lados, a sair da borda dele
  const N = kind === "n" ? 46 : 60;
  for (let i = 0; i < N; i++) {
    const a = (i + rnd(-1.2, 1.2)) / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 62 / Math.max(Math.abs(c), Math.abs(s));
    piece(W / 2 + c * e, Y + s * e, a, rnd(240, 1300) * k * (s > .3 ? .75 : 1), i % 5 === 4 ? "mut" : c < 0 ? "ca" : "cb", 0);
  }
  // e dos dois cantos de baixo: cada um atira os seus
  const M = kind === "n" ? 20 : 26;
  for (const side of [-1, 1]) for (let i = 0; i < M; i++)
    piece(side < 0 ? -12 : W + 12, H * .93, up - side * rnd(.06, .6), rnd(1300, 2750) * k, i % 6 === 5 ? "mut" : side < 0 ? "ca" : "cb", 90 + i * 7);
  splash.prepend(box); // atrás do logótipo e do nome, para se lerem sempre

  // o nome do dia entra letra a letra (se a app demorou a chegar, já entrou inteiro)
  const p = document.getElementById("hello")!, txt = p.textContent ?? "";
  if (CALM || t > 900) return;
  let n = 0; const step = Math.min(30, 480 / txt.length);
  p.classList.add("ltr");
  p.replaceChildren(...txt.split(/( )/).map(w => {
    if (w === " ") return " ";
    const b = document.createElement("b");
    b.append(...Array.from(w, c => { const i = document.createElement("i"); i.textContent = c; i.style.animationDelay = `${Math.round(1080 + n++ * step - t)}ms`; return i; }));
    return b;
  }));
}
try { start(); } catch (e) { console.error(e); } // a festa nunca pode impedir a app de abrir

// A abertura vai sair: se foi saltada, os papelinhos somem-se; senão acabam de cair por cima da app. Devolve quanto tempo ela ainda fica (ms).
export function festBye() {
  if (!box) return splash?.dataset.cat ? 1250 : 700; // o gato demora mais a puxar
  if (CALM || since() < 1650 + festExtra - 60) { box.classList.add("bye"); return 700; }
  return 1600;
}
