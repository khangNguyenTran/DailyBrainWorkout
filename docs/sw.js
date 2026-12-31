// Offline cache. Bump CACHE whenever any file below changes, so phones pick up the new version.
const CACHE = "dbw-0.9.6";
const FILES = [
  "./", "index.html", "font.css", "OFL.txt", "app.css", "core.js", "games.js", "cars.js", "reflex.js", "puzzles.js", "play.js", "app.js",
  "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png",
];

// cache: "reload" skips the browser's own HTTP cache, so a new version never keeps a stale
// file (a stale app.css once kept the old button spacing after an update).
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
