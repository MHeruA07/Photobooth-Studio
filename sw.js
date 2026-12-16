/**
 * Service Worker — membuat aplikasi tetap berjalan tanpa internet.
 * Strategi: precache app shell, lalu stale-while-revalidate untuk file same-origin.
 * Naikkan CACHE_VERSION setiap kali merilis versi baru.
 */
const CACHE_VERSION = 'pb-v1.4.0';

const APP_SHELL = [
  './',
  './index.html',
  './admin.html',
  './manifest.webmanifest',
  './assets/css/base.css',
  './assets/css/booth.css',
  './assets/css/admin.css',
  './assets/icons/icon.svg',
  './src/pwa/register-sw.js',
  './src/core/config.js',
  './src/core/storage.js',
  './src/core/utils.js',
  './src/core/event-bus.js',
  './src/services/settings.service.js',
  './src/services/camera.service.js',
  './src/services/builtin-templates.js',
  './src/services/template.service.js',
  './src/services/composer.service.js',
  './src/services/print.service.js',
  './src/services/gallery.service.js',
  './src/services/sound.service.js',
  './src/services/grade.service.js',
  './src/services/branding.service.js',
  './src/services/animation.service.js',
  './src/vendor/gifenc.esm.js',
  './src/ui/components/toast.js',
  './src/ui/components/modal.js',
  './src/ui/components/template-preview.js',
  './src/ui/components/slot-editor.js',
  './src/ui/components/animation-dialog.js',
  './src/ui/components/adjust-dialog.js',
  './src/ui/booth/booth.app.js',
  './src/ui/admin/admin.app.js',
  './src/ui/admin/tabs/dashboard.tab.js',
  './src/ui/admin/tabs/camera.tab.js',
  './src/ui/admin/tabs/branding.tab.js',
  './src/ui/admin/tabs/templates.tab.js',
  './src/ui/admin/tabs/session.tab.js',
  './src/ui/admin/tabs/print.tab.js',
  './src/ui/admin/tabs/gallery.tab.js',
  './src/ui/admin/tabs/system.tab.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Network-first: pembaruan langsung terpakai; bila server/internet mati, pakai cache.
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_VERSION);
        return (await cache.match(request, { ignoreSearch: true }))
          || (request.mode === 'navigate' ? cache.match('./index.html') : Response.error());
      }),
  );
});
