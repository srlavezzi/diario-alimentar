// Avisos do diário alimentar. Cada telemóvel diz o que quer receber e como vai o dia; de minuto a minuto vê-se se há algo para avisar.
// Só entra quem tem sessão iniciada na app com um dos dois emails (guardados como segredos, tal como a chave de envio).
import { DurableObject } from "cloudflare:workers";
import { b64, okEndpoint, send, unb64 } from "./webpush.js";
import { DEFAULTS, cleanDates, cleanPill, cleanPrefs, due, pillDue } from "./rules.js";

const JWK = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let keys = null, keysAt = 0;
async function person(token, env) {
  const [h, b, s] = token.split("."); if (!s) return null;
  const dec = x => JSON.parse(new TextDecoder().decode(unb64(x))), head = dec(h), c = dec(b), now = Date.now() / 1000;
  if (head.alg !== "RS256" || c.aud !== env.PROJECT || c.iss !== "https://securetoken.google.com/" + env.PROJECT || !(c.exp > now) || !(c.iat < now + 300) || c.email_verified !== true) return null;
  if (!keys?.some(k => k.kid === head.kid) || Date.now() - keysAt > 6 * 3600e3) { keys = (await (await fetch(JWK)).json()).keys; keysAt = Date.now(); }
  const jwk = keys.find(k => k.kid === head.kid); if (!jwk) return null;
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", k, unb64(s), new TextEncoder().encode(h + "." + b))) return null;
  const e = String(c.email).toLowerCase(); return e === env.EMAIL_A.toLowerCase() ? "a" : e === env.EMAIL_B.toLowerCase() ? "b" : null;
}

const str = (x, n) => typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, n) : "", num = x => Number.isFinite(x) ? x : undefined;
export class Avisos extends DurableObject {
  async get(k, d) { return await this.ctx.storage.get(k) ?? d; }
  async push(p, msg, only) {
    const subs = await this.get("subs_" + p, []), keep = []; let sent = 0;
    for (const s of subs) {
      if (only && s.endpoint !== only) { keep.push(s); continue; }
      let st = 0; try { st = await send(s, msg, this.env); } catch (e) { console.error("envio", String(e)); }
      if (st !== 404 && st !== 410) keep.push(s); // 404 e 410: o telemóvel desligou as notificações
      if (st >= 200 && st < 300) sent++; else console.error("resposta", st);
    }
    if (keep.length !== subs.length) await this.ctx.storage.put("subs_" + p, keep);
    return sent;
  }
  async call(p, x) {
    const S = this.ctx.storage, o = p === "a" ? "b" : "a";
    if (x.op === "get") return { prefs: await this.get("prefs_" + p, DEFAULTS), on: (await this.get("subs_" + p, [])).some(s => s.endpoint === x.endpoint) };
    if (x.op === "prefs") { const prefs = cleanPrefs(x.prefs); await S.put("prefs_" + p, prefs); return { prefs }; }
    if (x.op === "on") {
      const s = x.sub; if (!okEndpoint(s?.endpoint) || typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string" || s.endpoint.length > 1000) return { error: "endereço" };
      const mine = { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
      for (const q of ["a", "b"]) { const l = (await this.get("subs_" + q, [])).filter(y => y.endpoint !== s.endpoint && y.endpoint !== x.old); await S.put("subs_" + q, q === p ? [...l, mine].slice(-5) : l); }
      return { ok: true };
    }
    if (x.op === "off") { await S.put("subs_" + p, (await this.get("subs_" + p, [])).filter(y => y.endpoint !== x.endpoint)); return { ok: true }; }
    if (x.op === "test") return { sent: await this.push(p, { t: str(x.t, 60) || "Diário", b: str(x.b, 140), tag: "teste", v: "dia" }, x.endpoint) };
    if (x.op === "state") {
      if (!/^\d{4}-\d\d-\d\d$/.test(x.day)) return { error: "dia" };
      const old = await this.get("state", {}); if (old.day > x.day) return { ok: true };
      const st = { day: x.day, next: old.next, dates: old.dates };
      for (const q of ["a", "b"]) {
        const was = old[q] ?? {}, base = old.day === x.day ? was : { goal: was.goal }, n = x[q]; if (!n) { st[q] = base; continue; }
        const newer = (num(n.at) ?? 0) >= (base.at ?? 0); // um telemóvel atrasado não apaga a água mais recente
        st[q] = { ...base, ...(newer ? { ml: num(n.ml) ?? 0, goal: num(n.goal) ?? base.goal, at: num(n.at) ?? 0 } : {}), ...(Array.isArray(n.miss) ? { miss: n.miss.slice(0, 5).map(m => str(m, 30)).filter(Boolean) } : {}) };
      }
      if (x.next && /^(\d{4}-\d\d-\d\d)?$/.test(x.next.date)) st.next = { date: x.next.date, time: /^\d\d:\d\d$/.test(x.next.time) ? x.next.time : "" };
      if (Array.isArray(x.dates)) st.dates = cleanDates(x.dates);
      await S.put("state", st);
      return { any: (await this.get("subs_a", [])).length + (await this.get("subs_b", [])).length > 0 };
    }
    if (x.op === "pill") { const v = cleanPill(x); if (!v) return { error: "pílula" }; await S.put("pill_" + p, v); return { ok: true }; } // cada um só mexe no seu
    if (x.op === "event" && (x.kind === "react" || x.kind === "shop")) {
      const prefs = await this.get("prefs_" + o, DEFAULTS); if (!prefs[x.kind]) return { sent: 0 };
      return { sent: await this.push(o, { t: str(x.t, 60), b: str(x.b, 140), tag: x.kind, v: x.kind === "shop" ? "compras" : "dia" }) };
    }
    return { error: "pedido" };
  }
  // um minuto falhado (ou dois) recupera-se no seguinte; nunca se repete nenhum
  async tick(ms) {
    const now = Math.floor(ms / 60e3), last = await this.get("last", now - 1); if (now <= last) return 0;
    await this.ctx.storage.put("last", now);
    const state = await this.get("state", {}); let n = 0;
    for (const p of ["a", "b"]) {
      if (!(await this.get("subs_" + p, [])).length) continue;
      const prefs = await this.get("prefs_" + p, DEFAULTS), pill = await this.get("pill_" + p);
      for (let m = Math.max(last + 1, now - 9); m <= now; m++) for (const msg of [...due(m * 60e3, p, prefs, state), ...pillDue(m * 60e3, pill)]) n += await this.push(p, msg);
    }
    return n;
  }
}
const box = env => env.AVISOS.get(env.AVISOS.idFromName("diario"));
export default {
  async fetch(req, env) {
    const from = req.headers.get("Origin"), cors = { "Access-Control-Allow-Origin": new URL(env.APP_URL).origin, "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || from !== new URL(env.APP_URL).origin) return say({ error: "não" }, 404);
    let p = null; try { p = await person((req.headers.get("Authorization") ?? "").replace(/^Bearer /, ""), env); } catch {}
    if (!p) return say({ error: "sessão" }, 401);
    const t = await req.text(); if (t.length > 8000) return say({ error: "tamanho" }, 413);
    let x; try { x = JSON.parse(t); } catch { return say({ error: "pedido" }, 400); }
    const r = await box(env).call(p, x ?? {}); return say(r, r.error ? 400 : 200);
  },
  async scheduled(c, env) { await box(env).tick(c.scheduledTime); },
};
