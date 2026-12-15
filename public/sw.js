// Service worker dashboard: halaman dan ringkasan terakhir tetap bisa dibuka saat internet putus.
// Jaringan dulu; cache hanya cadangan. Data form petugas (server action) tidak pernah disimpan.
const CACHE = "rsdi-dasbor-v2";
self.addEventListener("install", () => self.skipWaiting());
// Hapus cache versi lama (misalnya tampilan sebelum satu halaman).
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim()),
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const halaman = url.pathname === "/" && e.request.mode === "navigate";
  const aset = url.pathname.startsWith("/_next/static/");
  if (!halaman && !aset) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const salin = r.clone(); caches.open(CACHE).then((c) => c.put(halaman ? "/" : e.request, salin)); }
        return r;
      })
      .catch(() => caches.match(halaman ? "/" : e.request).then((r) => r ?? Response.error())),
  );
});
