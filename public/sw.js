// Service worker mínimo: permite instalar a app. Os dados ficam em cache pelo próprio Firestore.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
