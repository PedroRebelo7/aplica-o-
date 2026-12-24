// Usa a versão mais recente quando há internet e a cópia guardada quando não há.
const CACHE = 'aplica-o-v4';
const FICHEIROS = ['./', 'style.css', 'app.js', 'saude.js', 'analises-pdf.mjs', 'pdfjs/pdf.min.mjs', 'pdfjs/pdf.worker.min.mjs', 'fonts/saira-latin-400-normal.woff2', 'fonts/saira-latin-500-normal.woff2', 'fonts/saira-latin-600-normal.woff2', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHEIROS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('aplica-o-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => {
        if (r.ok) {
          const copia = r.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia)));
        }
        return r;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ||
        (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))
  );
});
