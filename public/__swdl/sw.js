/* pdfore large-download helper service worker — DAR SCOPE (/__swdl/).
 *
 * Bu worker SADECE /__swdl/dl isteklerini yakalar. Baska TUM istekler
 * respondWith cagirmeden aynen gecer (pass-through). Bu sayede uygulamanin
 * diger hicbir istegine, onbelleğine veya akışına mudahal etmez.
 *
 * Amac: iOS Safari'de cok buyuk (>~400MB) blob dosyalarini disk yazma
 * esnasinda ikinci bir kopya olusturmadan, stream halinde aktarmak.
 */
const store = new Map();

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('message', (e) => {
  const d = (e && e.data) || {};
  const port = e && e.ports && e.ports[0];
  if (d.type === 'store') {
    // Bellek sigortasi: en fazla 4 giris tutsun, eskisini sil.
    if (!store.has(d.id) && store.size >= 4) {
      const oldest = store.keys().next().value;
      store.delete(oldest);
    }
    store.set(d.id, { blob: d.blob, name: d.name || 'download' });
    if (port) port.postMessage({ ok: true });
  } else if (d.type === 'delete') {
    store.delete(d.id);
    if (port) port.postMessage({ ok: true });
  }
});

self.addEventListener('fetch', (e) => {
  let url;
  try {
    url = new URL(e.request.url);
  } catch {
    return; // gecersiz URL -> gec
  }

  // En dar kontrol: sadece tam olarak /__swdl/dl. Diger her sey gecer.
  if (url.pathname !== '/__swdl/dl') return;

  const id = url.searchParams.get('id');
  const entry = store.get(id);
  if (!entry) {
    e.respondWith(
      new Response('Download not found or expired.', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
    return;
  }

  // Tek kullanimlik kayit: indirme basladiginda referansi serbest birak.
  store.delete(id);

  const rawName = entry.name || 'download';
  // ASCII guvenli ikinci bir ad (bazi tarayicilar filename* desteklemez).
  const asciiName = rawName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');

  e.respondWith(
    new Response(entry.blob, {
      status: 200,
      headers: {
        'Content-Type': entry.blob.type || 'application/octet-stream',
        'Content-Disposition':
          'attachment; filename="' + asciiName + '"; filename*=UTF-8\'\'' + encodeURIComponent(rawName),
        'Content-Length': String(entry.blob.size),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  );
});
