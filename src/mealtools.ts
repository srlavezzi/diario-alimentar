// "Mais" numa refeição escrita: quantidades com um toque, copiar só uma parte para o outro, e passar a refeição para o sítio certo.
import type { Person } from "./store";
import { $, M, ctx, esc, hiddenMeals, other } from "./util";
import { splitQty } from "./suggest";
import { copyTo, mealFilled, mealText, moveMeal, setMealText } from "./day";

type Tab = "q" | "c" | "m";
let p: Person = "a", m = "", tab: Tab = "q", at = 0, out = new Set<number>();
const QTY = ["½", "1", "2", "3", "30 g de", "100 g de"];

// "Sopa, 1,5 L de água" são dois alimentos: a vírgula entre algarismos não separa. Os ímpares são os separadores, para o texto se refazer igual.
export const parts = (t: string) => t.replace(/(\d),(\d)/g, "$1\u0001$2").split(/([,\n])/).map(x => x.replace(/\u0001/g, ","));
const foods = (t: string) => parts(t).map((x, i) => ({ x, i })).filter(o => o.i % 2 === 0 && o.x.trim());
export function setQty(text: string, i: number, q: string) {
  const l = parts(text), { prefix } = splitQty(l[i]), lead = l[i].match(/^\s*/)![0], same = prefix.trim() === q;
  let item = splitQty(l[i]).item;
  // uma palavra só acompanha a quantidade: 2 bananas, ½ banana
  const many = (x: string) => x === "2" || x === "3", w = item.trim();
  if (!same && many(q) && /^\p{L}+[aeiou]$/iu.test(w)) item = item.replace(w, w + "s");
  if ((same || !many(q)) && many(prefix.trim()) && /^\p{L}+[aeiou]s$/iu.test(w)) item = item.replace(w, w.slice(0, -1));
  const low = /^\p{Lu}\p{Ll}/u.test(item) ? item[0].toLowerCase() + item.slice(1) : item;
  l[i] = lead + (same ? (i ? item : item.charAt(0).toUpperCase() + item.slice(1)) : q + " " + low);
  return l.join("");
}

export function openTools(who: Person, meal: string) {
  p = who; m = meal; at = foods(mealText(p, m))[0]?.i ?? 0; out = new Set(); tab = foods(mealText(p, m)).length ? "q" : "m";
  draw(); $<HTMLDialogElement>("mxdlg").showModal();
}
function draw() {
  const text = mealText(p, m), l = foods(text), o = other(p), name = Object.fromEntries(M.map(x => [x[0], x[1]])), to = ctx.names[o];
  const tabs: [Tab, string, boolean][] = [["q", "Quantidades", l.length > 0], ["c", "Copiar parte", l.length > 1], ["m", "Passar", true]];
  const chip = (a: string, t: string, on: boolean) => `<button type="button" class="chip${on ? " on" : ""}" data-a="${a}" aria-pressed="${on}">${esc(t)}</button>`;
  let h = "";
  if (tab === "q") {
    const cur = splitQty(parts(text)[at] ?? "");
    h = `<p class="mxt">${esc(text)}</p><p class="lbl">Alimento</p><div class="chips">${l.map(f => chip("f:" + f.i, splitQty(f.x).item.trim() || f.x.trim(), f.i === at)).join("")}</div>` +
      `<p class="lbl">Quantidade</p><div class="chips">${QTY.map(q => chip("q:" + q, q.replace(" de", ""), cur.prefix.trim() === q)).join("")}</div>`;
  } else if (tab === "c") {
    const n = l.length - out.size;
    h = `<p class="lbl">O que passa para ${esc(to)}</p><div class="chips">${l.map(f => chip("x:" + f.i, f.x.trim(), !out.has(f.i))).join("")}</div>` +
      (mealFilled(o, m) ? `<p class="note">Substitui o que ${esc(to)} já tem nesta refeição.</p>` : "") +
      `<button type="button" class="primary wide" data-a="copy" ${n ? "" : "disabled"}>${n ? `Copiar ${n} de ${l.length}` : "Escolhe pelo menos um"}</button>`;
  } else {
    const hid = hiddenMeals(), go = (q: Person, n: string, t: string) => `<button type="button" class="ghost" data-a="to:${q}:${n}">${esc(t)}${mealFilled(q, n) ? "<small>troca com o que lá está</small>" : ""}</button>`;
    h = `<p class="lbl">Leva o texto, a hora e a foto para</p><div class="mxgo">${M.filter(([n]) => n !== m && !hid.has(n)).map(([n, t]) => go(p, n, t)).join("")}${go(o, m, `${name[m]} de ${to}`)}</div>`;
  }
  $("mxtitle").textContent = `${name[m]} de ${ctx.names[p]}`;
  $("mxseg").innerHTML = tabs.map(([k, t, ok]) => `<button type="button" data-a="t:${k}" aria-pressed="${k === tab}" ${ok ? "" : "disabled"}>${t}</button>`).join("");
  $("mxbody").innerHTML = h;
}
export function initTools() {
  const dlg = $<HTMLDialogElement>("mxdlg");
  dlg.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-a]"); if (!b) return;
    const [a, x, y] = b.dataset.a!.split(":"), i = Number(x);
    if (a === "t") tab = x as Tab;
    else if (a === "f") at = i;
    else if (a === "q") setMealText(p, m, setQty(mealText(p, m), at, x));
    else if (a === "x") { if (out.has(i)) out.delete(i); else out.add(i); }
    else if (a === "copy") { dlg.close(); copyTo(p, m, foods(mealText(p, m)).filter(f => !out.has(f.i)).map(f => f.x.trim()).join(", ")); return; }
    else if (a === "to") { dlg.close(); moveMeal(p, m, x as Person, y); return; }
    draw();
  });
  $("mxclose").addEventListener("click", () => dlg.close());
}
