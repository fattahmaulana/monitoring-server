// Service worker dashboard: halaman dan ringkasan terakhir tetap bisa dibuka saat internet putus.
// Jaringan dulu; cache hanya cadangan. Tidak menyimpan /cek, /riwayat, /laporan.
const CACHE = "rsdi-dasbor-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const halaman = url.pathname === "/" && e.request.mode === "navigate";
  const aset = url.pathname.startsWith("/_next/static/") || url.pathname === "/logo-rsdi.svg";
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
