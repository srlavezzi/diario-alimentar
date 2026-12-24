// Tempo real para o céu do Dia (Open-Meteo, grátis e sem conta). Só com autorização, e só neste telemóvel:
// a localização é pedida uma vez e fica arredondada a cerca de 10 km; é só isso que sai do telemóvel.
import { $ } from "./util";

export type Wx = "clear" | "part" | "over" | "fog" | "rain" | "snow" | "storm";
type Saved = { at: number; code: number };
const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const keep = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const place = () => read<[number, number]>("wxat");
let changed = () => {}, busy = false;

const kind = (c: number): Wx => c <= 1 ? "clear" : c === 2 ? "part" : c === 3 ? "over" : c <= 48 ? "fog" : c >= 95 ? "storm" : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : "rain";
// null: desligado, ou sem notícias há mais de 2 horas (o céu fica o normal)
export function weather(): Wx | null { const s = place() && read<Saved>("wx"); return s && Math.abs(Date.now() - s.at) < 2 * 3600e3 ? kind(s.code) : null; }

export async function refreshWeather(force = false) {
  const p = place(), s = read<Saved>("wx"); if (!p || busy || (!force && s && Math.abs(Date.now() - s.at) < 20 * 60e3)) return true;
  busy = true;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p[0]}&longitude=${p[1]}&current=weather_code`, { referrerPolicy: "no-referrer", credentials: "omit" });
    const code = (await r.json())?.current?.weather_code; if (typeof code !== "number") throw new Error("sem tempo");
    if (place()) { keep("wx", { at: Date.now(), code }); changed(); }
    return true;
  } catch (e) { console.warn("tempo", e); return false; } finally { busy = false; }
}

const NAMES: Record<Wx, string> = { clear: "céu limpo", part: "algumas nuvens", over: "muito nublado", fog: "nevoeiro", rain: "chuva", snow: "neve", storm: "trovoada" };
export function initWeather(onChange: () => void) {
  changed = onChange;
  const b = $("wxtog"), say = $("wxs");
  const show = (t?: string) => { const w = weather(); b.setAttribute("aria-pressed", String(!!place())); say.textContent = t ?? (place() ? (w ? `Agora: ${NAMES[w]}. Dados: Open-Meteo` : "Sem dados de momento") : "Pede a localização uma vez"); };
  document.addEventListener("setpage", e => { if ((e as CustomEvent).detail === "look") show(); });
  b.addEventListener("click", () => {
    if (place()) { keep("wxat", null); keep("wx", null); show(); changed(); return; }
    show("A pedir a localização…");
    if (!navigator.geolocation) return show("Este telemóvel não dá a localização");
    navigator.geolocation.getCurrentPosition(async g => {
      keep("wxat", [+g.coords.latitude.toFixed(1), +g.coords.longitude.toFixed(1)]);
      show("A ver o tempo…"); show((await refreshWeather(true)) ? undefined : "Sem internet, tenta mais tarde");
    }, e => show(e.code === 1 ? "Sem autorização para a localização" : "Não deu para saber onde estás"), { maximumAge: 3600e3, timeout: 15000 });
  });
}
