// Coração dos dois: quando os dois anéis do dia estão cheios, os anéis juntam-se e fazem um coração.
// Uma vez por dia em cada telemóvel, seja quem for a fechar por último. No Perfil fica um coração pequeno entre as fotos.
import "./css/duo.css";
import { $, P, avatar, ctx, order, today } from "./util";
import { progress } from "./ring";
import { duet } from "./sound";

// Geometria: dois círculos de raio 50 que se cruzam em cima (0,0) e em baixo (0,70.7); o bico do coração é (0,141.4).
// Cada linha vai do bico ao lado, dá meia volta por fora até ao meio e outra meia por dentro.
// Anel = as duas meias voltas; metade do coração = o lado e a meia volta de fora. Basta deslizar o tracejado.
const HALF = ["M0 141.4L-70.7 70.7A50 50 0 0 1 0 0", "M0 141.4L70.7 70.7A50 50 0 0 0 0 0"];
const HEART = "M0 141.4L-70.7 70.7A50 50 0 0 1 0 0A50 50 0 0 1 70.7 70.7Z";
const RING = [HALF[0] + "A50 50 0 0 1 -70.7 70.7", HALF[1] + "A50 50 0 0 0 70.7 70.7"];
// coração cheio (já com a grossura da linha); a esquerda passa meio ponto do centro para não ficar um risco
const halves = `<path class="hl" d="M.6-6.8H0A55 55 0 0 0-74.25 74.25L-3.54 144.96A5 5 0 0 0 0 146.4H.6Z"/><path class="hr" d="M0-6.8A55 55 0 0 1 74.25 74.25L3.54 144.96A5 5 0 0 1 0 146.4Z"/>`;

const both = () => P.every(p => progress(p) >= 0.999);
let done = ""; // dia em que já tocou, se o telemóvel não deixar guardar
const seen = () => { try { return done === today() || localStorage.getItem("duo") === today(); } catch { return done === today(); } };
// Só vale para hoje, com o dia de hoje aberto (é o único que recebe o que o outro escreve) e a app à vista.
export const due = () => ctx.day === today() && both() && !seen() && document.visibilityState === "visible" && document.body.classList.contains("in");

let typed = 0, timer = 0, end: (() => void) | null = null;
document.addEventListener("input", () => (typed = Date.now()), true);
document.addEventListener("visibilitychange", () => check());
const busy = () => !!document.getElementById("splash") || !!document.querySelector("dialog[open]") || !$("party").hidden || Date.now() - typed < 1500;

// Chamado sempre que os anéis se redesenham. Espera um pouco para os dados assentarem e para se ver o anel a fechar.
export function check() {
  small();
  if (!due()) { clearTimeout(timer); timer = 0; return; }
  if (!timer) timer = window.setTimeout(go, 600);
}
function go() {
  timer = 0;
  if (!due()) return;
  if (busy()) { timer = window.setTimeout(go, 250); return; }
  done = today();
  try { localStorage.setItem("duo", done); localStorage.setItem("party", done); } catch {} // a festa de um só já não toca hoje
  play();
}

function small() {
  const box = $("bwho"); let h = document.getElementById("duoh");
  if (!h) { if (!box.children.length) return; box.insertAdjacentHTML("beforeend", `<span id="duoh" class="duoc" role="img" aria-label="Dia completo, os dois" hidden><svg viewBox="-80 -14 160 168">${halves}</svg></span>`); h = $("duoh"); }
  h.hidden = !both(); if (h.hidden) h.classList.remove("land"); h.classList.toggle("same", ctx.look.a === ctx.look.b);
}

function play() {
  end?.();
  const [l, r] = order(), box = document.createElement("div"), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  box.id = "duo"; box.className = "duoc" + (ctx.look.a === ctx.look.b ? " same" : ""); box.setAttribute("role", "status");
  const ring = (i: number) => `<g class="dm ${i ? "dmr" : "dml"}"><path class="dr ${i ? "hr" : "hl"}" d="${RING[i]}"/></g>`;
  // folga onde um anel passa por cima do outro (i é o de cima), só dentro da linha do de baixo: assim veem-se enlaçados mesmo com a mesma cor
  const gap = (i: number) => `<g class="dm dh ${i ? "dml" : "dmr"}" clip-path="url(#dc${1 - i})"><path class="dm ${i ? "dmr" : "dml"}" d="${i ? "M-14.5 39.7A50 50 0 0 0 19.9 82.9" : "M14.5 31A50 50 0 0 0 -19.9 -12.200"}"/></g>`;
  const band = (i: number) => { const x = i ? 35.36 : -35.36, c = (q: number) => `M${x - q} 35.36a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`; return `<clipPath id="dc${i}"><path clip-rule="evenodd" d="${c(55.5)}${c(44.5)}"/></clipPath>`; };
  const bits = Array.from({ length: 30 }, (_, i) => {
    const a = ((i + 0.5) / 30 - 0.5) * 5.4, d = [158, 205, 126][i % 3], x = Math.sin(a) * d, y = -Math.cos(a) * d;
    return `<i class="${x < 0 ? "hl" : "hr"}" style="--x:${x.toFixed()}px;--y:${y.toFixed()}px;--w:${[22, 13, 8][i % 3]}px;--t:${(x / 6).toFixed()}deg;--e:${(i % 4) * 25}ms">${i % 3 < 2 ? `<svg viewBox="-80 -20 160 168"><path d="${HEART}"/></svg>` : ""}</i>`;
  }).join("");
  box.innerHTML = `<div class="dgl hl"></div><div class="dgl hr"></div><div class="dst"><div class="dfly"><div class="dbox">
    <span class="dav dml">${avatar(l)}</span><span class="dav dmr">${avatar(r)}</span>
    ${["", " two"].map(c => `<svg class="drp${c}" viewBox="-100 -32 200 200"><path class="hl" d="${HALF[0]}"/><path class="hr" d="${HALF[1]}"/></svg>`).join("")}
    <svg class="dsv" viewBox="-100 -32 200 200"><defs><clipPath id="dct"><circle r="21"/></clipPath>${band(0)}${band(1)}</defs>
      ${ring(0)}${gap(1)}${ring(1)}${gap(0)}<g clip-path="url(#dct)">${ring(0)}</g>
      <g class="dfi">${halves}</g></svg>
    ${bits}</div></div><b><span>Dia completo,</span> <span>os dois</span></b></div>`;
  // com o teclado aberto, o meio é o do que se vê
  const vv = window.visualViewport, fit = () => { const s = box.querySelector<HTMLElement>(".dst")!.style; if (vv) { s.top = vv.offsetTop + "px"; s.height = vv.height + "px"; } };
  fit(); vv?.addEventListener("resize", fit);
  document.body.append(box);
  const hush = duet(calm);
  let out = 0;
  const gone = () => { clearTimeout(tap); clearTimeout(out); vv?.removeEventListener("resize", fit); box.remove(); if (end === gone) end = null; };
  // No fim o coração voa para onde fica guardado: entre as fotos do Perfil, ou o separador Perfil.
  const bye = (fast: boolean) => {
    if (box.classList.contains("bye")) return;
    clearTimeout(out); box.classList.add("bye");
    if (fast) hush();
    if (fast || calm) { box.classList.add("fast"); out = window.setTimeout(gone, 260); return; }
    const from = box.querySelector(".dsv")!.getBoundingClientRect(), h = $("duoh"), q = h.getBoundingClientRect();
    const mine = q.width > 0 && q.top > 0 && q.bottom < innerHeight - 70, t = mine ? q : document.querySelector("#tabs a[data-v=perfil]")!.getBoundingClientRect();
    box.style.setProperty("--fx", t.left + t.width / 2 - from.left - from.width / 2 + "px");
    box.style.setProperty("--fy", t.top + t.height / 2 - from.top - from.height / 2 + "px");
    if (mine) { h.classList.add("wait"); setTimeout(() => h.classList.replace("wait", "land"), 420); }
    else setTimeout(() => { const a = $("tabav"); a.classList.remove("duot"); void a.offsetWidth; a.classList.add("duot"); }, 400);
    out = window.setTimeout(gone, 560);
  };
  // no primeiro meio segundo os toques passam para a app: quem carrega depressa no "+250 ml" não apaga a festa sem querer
  const tap = window.setTimeout(() => box.classList.add("on"), 500);
  box.addEventListener("click", () => bye(true));
  out = window.setTimeout(() => bye(false), calm ? 2400 : 3300);
  end = gone;
}
