// Service worker: guarda os ficheiros da app no telemóvel para abrir sem internet.
// Os dados não passam por aqui (o Firestore tem a sua própria cache).
// __VERSION__ e __FILES__ são preenchidos pelo vite.config.ts em cada build.
const CACHE = "diario-__VERSION__", FILES = __FILES__;
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("diario-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const home = async () => (await (await caches.open(CACHE)).match("./", { ignoreVary: true })) || Response.error();
// Página: primeiro a rede (para apanhar versões novas); sem rede ou ao fim de 3 s, a cópia guardada.
async function page(req) {
  const slow = new Promise(r => setTimeout(r, 3000)).then(home);
  try { const r = await Promise.race([fetch(req), slow]); return r.ok ? r : fetch(req); } catch { return home(); }
}
// Ficheiros: os de assets/ têm nome único por versão, por isso basta a cópia.
async function file(req) {
  const c = await caches.open(CACHE), hit = await c.match(req, { ignoreVary: true });
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok && new URL(req.url).pathname.includes("/assets/")) c.put(req, r.clone());
  return r;
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(e.request.mode === "navigate" ? page(e.request) : file(e.request));
});

// Notificações: mostra o aviso; ao tocar, abre a app no separador certo.
self.addEventListener("push", e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.t || "Diário", { body: m.b || "", tag: m.tag || "diario", renotify: true, icon: "icon-192.png", badge: "icon-192.png", lang: "pt-PT", data: { v: /^(dia|mes|compras|consulta|perfil)$/.test(m.v) ? m.v : "dia" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close(); const v = e.notification.data?.v ?? "dia";
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus(); w.postMessage({ ir: v }); } else await self.clients.openWindow("./?ir=" + v);
  })());
});
