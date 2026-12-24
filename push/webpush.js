// Notificações para telemóveis (Web Push) só com o que o Worker já tem: RFC 8291 (cifrar a mensagem) e RFC 8292 (assinar o pedido).
const te = new TextEncoder();
export const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const cat = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const EC = { name: "ECDH", namedCurve: "P-256" };

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
// fixed: só para o teste com o exemplo oficial
export async function encrypt(text, p256dh, auth, fixed) {
  const ua = unb64(p256dh), keys = fixed?.keys ?? await crypto.subtle.generateKey(EC, true, ["deriveBits"]), salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, EC, false, []) }, keys.privateKey, 256));
  const ikm = await hkdf(unb64(auth), secret, cat(te.encode("WebPush: info\0"), ua, as), 32);
  const key = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]), cat(te.encode(text), new Uint8Array([2])));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, new Uint8Array(body));
}
export async function vapid(endpoint, pub, priv, sub, now = Date.now()) {
  const raw = unb64(pub), jwk = { kty: "EC", crv: "P-256", d: priv, x: b64(raw.slice(1, 33)), y: b64(raw.slice(33, 65)) };
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), part = o => b64(te.encode(JSON.stringify(o)));
  const head = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub });
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(head)))}, k=${pub}`;
}
// Só os serviços de notificações da Apple, Google, Mozilla e Microsoft.
export const okEndpoint = u => { try { const h = new URL(u); return h.protocol === "https:" && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(h.hostname); } catch { return false; } };
export async function send(sub, msg, env, ttl = 3600) {
  const r = await fetch(sub.endpoint, {
    method: "POST", body: await encrypt(JSON.stringify(msg), sub.keys.p256dh, sub.keys.auth),
    headers: { Authorization: await vapid(sub.endpoint, env.VAPID_PUBLIC, env.VAPID_PRIVATE, env.APP_URL), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: "high" },
  });
  return r.status;
}
