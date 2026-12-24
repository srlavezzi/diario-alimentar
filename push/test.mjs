// node push/test.mjs: exemplo oficial da RFC 8291, assinatura, regras de horário e o programa inteiro com um serviço de envio a fingir.
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify, webcrypto as wc } from "node:crypto";
import { registerHooks } from "node:module";
import { b64, encrypt, okEndpoint, unb64, vapid } from "./webpush.js";
import { DEFAULTS, cleanPill, cleanPrefs, clock, due, pillDue } from "./rules.js";
registerHooks({ resolve: (s, c, n) => s === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject{constructor(c,e){this.ctx=c;this.env=e}}", shortCircuit: true } : n(s, c) });
const { default: worker, Avisos } = await import("./worker.js");

// RFC 8291, apêndice A
const EC = { name: "ECDH", namedCurve: "P-256" }, pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", x = unb64(pub);
const jwk = { kty: "EC", crv: "P-256", x: b64(x.slice(1, 33)), y: b64(x.slice(33)), ext: true };
const keys = { publicKey: await wc.subtle.importKey("jwk", jwk, EC, true, []), privateKey: await wc.subtle.importKey("jwk", { ...jwk, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, EC, true, ["deriveBits"]) };
assert.equal(b64(await encrypt("When I grow up, I want to be a watermelon", "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg", { keys, salt: unb64("DGv6ra1nlYgDCS1FRnbzlw") })),
  "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
assert.ok(okEndpoint("https://web.push.apple.com/abc") && okEndpoint("https://fcm.googleapis.com/x") && !okEndpoint("https://evil.com/push.apple.com") && !okEndpoint("https://xpush.apple.com.evil.com") && !okEndpoint("http://web.push.apple.com/a"));

// horas de Lisboa: verão +1, e o dia do diário só muda às 05:00
const at = s => Date.parse(s);
assert.deepEqual(clock(at("2026-07-01T23:30:00Z")), { date: "2026-07-02", time: "00:30", day: "2026-07-01" }); assert.equal(clock(at("2026-12-24T10:00:00Z")).time, "10:00");
const P = o => cleanPrefs({ visit: false, dates: false, react: false, ...o }), W = P({ water: { on: true, from: 10, to: 20, every: 2 } }), day = "2026-12-24", S = o => ({ day, a: { ml: 500, goal: 2500, at: 1 }, ...o });
const T = (h, p, s, d = day) => due(at(`${d}T${h}:00Z`), "a", p, s).map(m => m.t + ": " + m.b);
assert.deepEqual(T("12:00", W, S()), ["Beber água: Já bebeste 0,5 L. Faltam 2 L para a meta."]);
for (const h of ["09:00", "11:00", "12:01", "22:00"]) assert.deepEqual(T(h, W, S()), []);
assert.deepEqual(T("20:00", W, S({ a: { ml: 2500, goal: 2500, at: 1 } })), []); // meta cumprida
assert.deepEqual(T("12:00", W, S({ a: { ml: 500, goal: 2500, at: at(day + "T11:45:00Z") } })), []); // bebeu há 15 min
assert.deepEqual(T("12:00", W, S({ day: "2026-12-23" })), ["Beber água: Ainda não marcaste água hoje. A meta é 2,5 L."]);
const R = P({ meals: { on: true, at: "21:30" } });
assert.deepEqual(T("21:30", R, S({ a: { miss: ["lanche", "jantar"] } })), ["Refeições por escrever: Faltam lanche e jantar."]); assert.deepEqual(T("21:30", R, S({ a: { miss: ["jantar"] } })), ["Refeições por escrever: Falta jantar."]);
assert.deepEqual(T("21:30", R, S({ a: { miss: [] } })), []); assert.deepEqual(T("21:30", R, {}), ["Refeições por escrever: Ainda não escreveste nada hoje."]);
const V = P({ visit: true }), N = S({ next: { date: "2026-12-25", time: "10:30" } });
assert.deepEqual(T("19:00", V, N), ["Consulta amanhã: Às 10:30."]); assert.deepEqual(T("09:30", V, N, "2026-12-25"), ["Consulta daqui a 1 hora: Às 10:30."]); assert.deepEqual(T("10:30", V, N, "2026-12-25"), []);
const O = P({ own: [{ t: "Vitamina", at: "08:00", days: [3] }, { t: "Off", at: "08:00", days: [3], on: false }] }); // 24/12/2026 é quinta
assert.deepEqual(T("08:00", O, {}), ["Vitamina: O teu lembrete"]); assert.deepEqual(T("08:00", O, {}, "2026-12-25"), []);
const bad = cleanPrefs({ water: { on: 1, from: 99, every: 0 }, meals: { at: "25:00" }, own: [{ t: "x".repeat(500), at: "10:00", days: [1, 9, 1] }, { t: "", at: "10:00", days: [1] }] });
assert.deepEqual([bad.water, bad.meals.at, bad.own.length, bad.own[0].t.length, bad.own[0].days], [{ on: false, from: 10, to: 20, every: 2 }, "21:30", 1, 80, [1]]);

// datas especiais, às 9h do próprio dia
const DP = P({ dates: true }), DS = { dates: [{ d: "03-10", t: "Rui", k: "a", y: 2000 }, { d: "03-10", t: "Ana", k: "b", y: 2001 }, { d: "02-29", t: "Namoro", k: "n", y: 2024 }, { d: "05-01", t: "Viagem" }] };
assert.deepEqual(T("09:00", DP, DS, "2027-03-10"), ["Parabéns, Rui!: Hoje fazes 27 anos.", "Ana faz anos hoje: Faz 26 anos. Não te esqueças dos parabéns."]); assert.deepEqual(T("09:01", DP, DS, "2027-03-10"), []); assert.deepEqual(T("09:00", P({}), DS, "2027-03-10"), []);
assert.deepEqual(T("09:00", DP, DS, "2027-02-28"), ["3 anos de namoro: É hoje. Feliz dia aos dois!"]); assert.deepEqual(T("09:00", DP, DS, "2028-02-28"), []); assert.equal(T("09:00", DP, DS, "2028-02-29").length, 1);
assert.deepEqual(T("08:00", DP, DS, "2027-05-01"), ["Viagem: É hoje."]); // verão: 9h em Lisboa

// pílula: cartela a começar a 1/3/2027; repete até 3 vezes, cala-se marcada e na pausa
const K = o => cleanPill({ on: true, start: "2027-03-01", len: 21, at: "21:00", every: 30, done: [], ...o }), Q = (d, h, o) => pillDue(at(`${d}T${h}:00Z`), K(o)).map(m => m.t);
assert.deepEqual(["20:59", "21:00", "21:15", "21:30", "22:00", "22:30", "23:00"].map(h => Q("2027-03-10", h)[0]), [undefined, "Lembrete das 21:00", undefined, "Ainda por marcar", "Ainda por marcar", "Ainda por marcar", undefined]);
assert.deepEqual(Q("2027-03-10", "21:30", { done: ["2027-03-10"] }), []); assert.deepEqual(Q("2027-03-10", "21:00", { on: false }), []);
assert.equal(pillDue(at("2027-03-21T21:00:00Z"), K({ show: true }))[0].b, "É a última da cartela. Amanhã começa a pausa."); assert.deepEqual(Q("2027-03-22", "21:00"), []); assert.equal(Q("2027-03-22", "21:00", { len: 24 }).length, 1);
assert.deepEqual(Q("2027-03-28", "20:00"), ["Recomeça amanhã"]); assert.deepEqual(Q("2027-03-29", "20:00"), ["Lembrete das 21:00"]); // a hora de verão começa a 28/3
assert.deepEqual(Q("2027-02-28", "21:00"), ["Recomeça amanhã"]); assert.deepEqual(Q("2027-02-27", "21:00"), []); // antes de começar
const NX = { nextAt: "22:30", nextFrom: "2027-03-29" }; assert.deepEqual(Q("2027-03-10", "21:00", NX), ["Lembrete das 21:00"]); assert.deepEqual(Q("2027-03-29", "20:00", NX), []); assert.deepEqual(Q("2027-03-29", "21:30", NX), ["Lembrete das 22:30"]);
assert.deepEqual(Q("2027-03-11", "00:00", { at: "23:30" }), ["Ainda por marcar"]); assert.deepEqual(Q("2027-03-11", "00:00", { at: "23:30", done: ["2027-03-10"] }), []); // depois da meia-noite ainda é o mesmo dia
assert.equal(cleanPill({ on: true, start: "x", at: "21:00" }), null);

// programa inteiro
const rsa = await wc.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]), other = await wc.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const vk = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), vp = b64(await wc.subtle.exportKey("raw", vk.publicKey)), vd = (await wc.subtle.exportKey("jwk", vk.privateKey)).d;
const env = { PROJECT: "proj", EMAIL_A: "A@x.pt", EMAIL_B: "b@x.pt", APP_URL: "https://app.example/diario/", VAPID_PUBLIC: vp, VAPID_PRIVATE: vd };
const J = o => b64(new TextEncoder().encode(JSON.stringify(o))), now = Math.floor(Date.now() / 1000);
const tok = async (c, k = rsa, h = {}) => { const s = J({ alg: "RS256", kid: "k1", ...h }) + "." + J({ aud: "proj", iss: "https://securetoken.google.com/proj", iat: now, exp: now + 3600, email: "a@x.pt", email_verified: true, ...c }); return s + "." + b64(await wc.subtle.sign("RSASSA-PKCS1-v1_5", k.privateKey, new TextEncoder().encode(s))); };
const mem = new Map(), obj = new Avisos({ storage: { get: async k => structuredClone(mem.get(k)), put: async (k, v) => void mem.set(k, structuredClone(v)) } }, env); env.AVISOS = { idFromName: () => 1, get: () => obj };
const phone = e => { const k = createECDH("prime256v1"); k.generateKeys(); return { endpoint: "https://web.push.apple.com/" + e, k, auth: Buffer.from(wc.getRandomValues(new Uint8Array(16))) }; };
const open = (f, buf) => { const salt = buf.subarray(0, 16), as = buf.subarray(21, 86), ikm = Buffer.from(hkdfSync("sha256", f.k.computeSecret(as), f.auth, Buffer.concat([Buffer.from("WebPush: info\0"), f.k.getPublicKey(), as]), 32)), g = (i, n) => Buffer.from(hkdfSync("sha256", ikm, salt, i, n)); const d = createDecipheriv("aes-128-gcm", g("Content-Encoding: aes128gcm\0", 16), g("Content-Encoding: nonce\0", 12)), c = buf.subarray(86); d.setAuthTag(c.subarray(-16)); return JSON.parse(Buffer.concat([d.update(c.subarray(0, -16)), d.final()]).subarray(0, -1)); };
const A = phone("a"), B = phone("b"), got = []; let gone = "";
globalThis.fetch = async (u, o) => {
  if (String(u).includes("googleapis.com/service")) return Response.json({ keys: [{ ...await wc.subtle.exportKey("jwk", rsa.publicKey), kid: "k1" }] });
  const f = [A, B].find(x => x.endpoint === u), [, t, k] = o.headers.Authorization.match(/^vapid t=(\S+), k=(\S+)$/), [h, b, s] = t.split("."), c = JSON.parse(Buffer.from(b, "base64url")), r = unb64(k);
  assert.ok(verify("sha256", Buffer.from(h + "." + b), { key: createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64(r.slice(1, 33)), y: b64(r.slice(33)) } }), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
  assert.equal(c.aud, "https://web.push.apple.com"); assert.ok(c.exp - now <= 86400 && c.sub.startsWith("https://"));
  if (u === gone) return new Response("", { status: 410 });
  got.push([f === A ? "A" : "B", open(f, Buffer.from(o.body))]); return new Response("", { status: 201 });
};
const go = async (body, t, origin = "https://app.example") => { const r = await worker.fetch(new Request("https://w.dev/", { method: "POST", headers: { Origin: origin, Authorization: "Bearer " + t }, body: JSON.stringify(body) }), env); return [r.status, await r.json()]; };
const ta = await tok({}), tb = await tok({ email: "B@X.pt" }), st = async (...a) => (await go({ op: "get" }, ...a))[0];
assert.deepEqual([await st(ta), await st(tb), await st(await tok({ email: "c@x.pt" })), await st(await tok({ email_verified: false })), await st(await tok({ exp: now - 5 })), await st(await tok({ aud: "z" })), await st(await tok({}, other)), await st(await tok({}, rsa, { alg: "none" })), await st("lixo"), await st(ta, "https://evil.com")], [200, 200, 401, 401, 401, 401, 401, 401, 401, 404]);
const sub = f => ({ endpoint: f.endpoint, keys: { p256dh: f.k.getPublicKey("base64url"), auth: f.auth.toString("base64url") } });
assert.equal((await go({ op: "on", sub: { ...sub(A), endpoint: "https://evil.com/x" } }, ta))[0], 400);
await go({ op: "on", sub: sub(A) }, ta); await go({ op: "on", sub: sub(A) }, ta); await go({ op: "on", sub: sub(B) }, tb); assert.equal(mem.get("subs_a").length, 1);
assert.equal((await go({ op: "get", endpoint: A.endpoint }, ta))[1].on, true);
assert.equal((await go({ op: "test", t: "Olá", b: "ção 😋", endpoint: A.endpoint }, ta))[1].sent, 1); assert.deepEqual(got.pop(), ["A", { t: "Olá", b: "ção 😋", tag: "teste", v: "dia" }]);
await go({ op: "event", kind: "react", t: "Ele reagiu", b: "👏" }, ta); assert.deepEqual(got.pop(), ["B", { t: "Ele reagiu", b: "👏", tag: "react", v: "dia" }]);
await go({ op: "event", kind: "shop", t: "x", b: "y" }, ta); assert.equal(got.length, 0); // compras vêm desligadas
await go({ op: "prefs", prefs: { shop: true, water: { on: true, from: 10, to: 20, every: 2 } } }, tb); await go({ op: "event", kind: "shop", t: "x", b: "y" }, ta); assert.equal(got.pop()[1].v, "compras");
await go({ op: "state", day: "2027-01-01", dates: [{ d: "01-02", t: "Ana", k: "b", y: 2001 }, { d: "99-99", t: "x" }, { d: "01-02", t: 5 }] }, ta); await go({ op: "state", day: "2027-01-02" }, tb); assert.equal(mem.get("state").dates.length, 1); // sem datas no pedido, ficam as que havia
const d0 = "2027-01-04", tk = h => worker.scheduled({ scheduledTime: at(`${d0}T${h}Z`) }, env);
await go({ op: "state", day: d0, b: { ml: 750, goal: 2000, at: 50 }, a: { miss: ["jantar"] } }, tb); await go({ op: "state", day: d0, b: { ml: 0, goal: 2000, at: 10 } }, ta); // atrasado: ignora-se
assert.equal(mem.get("state").b.ml, 750); await go({ op: "state", day: "2027-01-03", b: { ml: 9, goal: 1, at: 99 } }, ta); assert.equal(mem.get("state").day, d0);
await tk("11:58:00"); await tk("12:00:30"); await tk("12:00:40"); await tk("12:01:00"); assert.deepEqual(got.splice(0).map(g => [g[0], g[1].b]), [["B", "Já bebeste 0,75 L. Faltam 1,25 L para a meta."]]); // nunca repete
await tk("14:03:00"); assert.equal(got.splice(0).length, 1); // minutos falhados recuperam-se
await go({ op: "prefs", prefs: { visit: false, dates: false } }, tb); await go({ op: "pill", on: true, start: d0, len: 21, at: "15:00", every: 30, show: true }, tb); await tk("15:00:00"); assert.deepEqual(got.splice(0).map(g => [g[0], g[1].t]), [["B", "Hora da pílula"]]); // só para ela
await go({ op: "pill", on: true, start: d0, len: 21, at: "15:00", every: 30, done: [d0] }, tb); await tk("15:30:00"); assert.equal(got.length, 0); assert.equal((await go({ op: "pill", start: 1 }, tb))[0], 400); await go({ op: "prefs", prefs: { water: { on: true, from: 10, to: 20, every: 2 } } }, tb);
gone = B.endpoint; await tk("16:00:00"); assert.equal(mem.get("subs_b").length, 0); await go({ op: "off", endpoint: A.endpoint }, ta); assert.equal((await go({ op: "state", day: d0 }, ta))[1].any, false);
console.log("notificações: tudo certo");
