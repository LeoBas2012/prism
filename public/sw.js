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
