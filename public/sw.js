// Shows a page that explains itself when there is no connection. That page and its picture are the
// only things kept. Nothing about a household is ever stored here, so there is nothing to go out of
// date, and nothing for the next person who uses this device to find.
const CACHE = "offline-1";
const PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([new Request(PAGE, { cache: "reload" }), "/icon.svg"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Everything but opening a page goes straight to the network, as if this weren't here.
  if (event.request.mode !== "navigate") {
    if (new URL(event.request.url).pathname === "/icon.svg") {
      event.respondWith(fetch(event.request).catch(() => caches.match("/icon.svg")));
    }
    return;
  }
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) ?? (await fetch(event.request));
      } catch {
        return (await caches.match(PAGE)) ?? Response.error();
      }
    })(),
  );
});
