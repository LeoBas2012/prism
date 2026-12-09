// Prima la rete, la copia solo se manca: così non si resta mai su una versione vecchia.
// Solo i file dell'app: i dati di Supabase non vengono mai salvati qui.
// shortcut: i file delle versioni passate restano nella cache, ripulirla se diventa grande.
const CACHE = "prism";

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.status === 200) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  );
});

// Notifiche push: arrivano dal server per menzioni e messaggi privati. Se guardi già l'app non serve mostrarle.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Messaggio non nostro: si mostra la notifica generica.
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      if (windows.some((w) => w.visibilityState === "visible" && w.focused)) return;
      return self.registration.showNotification(data.title || "Prism", {
        body: data.body || "",
        tag: data.tag,
        icon: "icon-192.png",
        badge: "icon-192.png",
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => (windows[0] ? windows[0].focus() : self.clients.openWindow("./"))),
  );
});
