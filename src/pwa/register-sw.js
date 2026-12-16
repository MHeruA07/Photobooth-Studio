/* Registrasi Service Worker untuk mode offline (PWA). Script klasik, bukan modul. */
(function () {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) { hadController = true; return; } // pemasangan pertama, bukan pembaruan
    window.__pbUpdateReady = true;
    window.dispatchEvent(new Event('pb-update'));
  });
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function (err) {
      console.warn('[PWA] Service worker gagal didaftarkan:', err);
    });
  });
})();
