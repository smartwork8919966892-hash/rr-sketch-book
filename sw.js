const CACHE = "rr-sketch-book-v55";
const FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./layers.js",
  "./shapes.js",
  "./extras.js",
  "./export.js",
  "./ui.js",
  "./menu.js",
  "./gesture.js",
  "./text.js",
  "./tools.js",
  "./fonts.js",
  "./select.js",
  "./logo.png",
  "./wordmark.png",
  "./icon-512.png",
  "./bucket-fill.png",
  "./manifest.json"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then(cached =>
      cached || fetch(event.request)
    )
  );
});
