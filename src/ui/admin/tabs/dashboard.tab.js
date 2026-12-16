import { $, h } from '../../../core/utils.js';
import { galleryService } from '../../../services/gallery.service.js';
import { templateService } from '../../../services/template.service.js';
import { cameraService } from '../../../services/camera.service.js';

export default {
  async mount() {},

  async show() {
    const [stats, templates, cams] = await Promise.all([
      galleryService.stats(),
      templateService.getAll({ includeDisabled: false }),
      cameraService.listDevices({ requestPermission: true }),
    ]);
    const card = (label, value, sub = '') =>
      h('div', { class: 'stat' }, h('span', { class: 'stat__label' }, label), h('strong', { class: 'stat__value' }, value), sub ? h('small', {}, sub) : null);

    $('#stats').replaceChildren(
      card('Sesi foto', stats.sessions),
      card('Lembar tercetak', stats.prints),
      card('Template aktif', templates.length),
      card('Kamera terdeteksi', cams.length, cams[0]?.label || 'Tidak ada'),
    );

    const checks = [
      [window.isSecureContext, 'Berjalan di localhost/HTTPS (wajib untuk akses kamera)'],
      [cams.length > 0, 'Minimal satu kamera terdeteksi'],
      [templates.length > 0, 'Minimal satu template aktif'],
      [!!navigator.serviceWorker?.controller, 'Mode offline aktif (cache aplikasi siap)'],
      [null, 'Printer HiTi P525L dijadikan printer default & ukuran kertas sesuai (lihat tab Cetak)'],
      [null, 'Uji cetak 1 lembar sebelum acara dimulai'],
    ];
    $('#checklist').replaceChildren(...checks.map(([ok, text]) =>
      h('li', { class: ok === null ? 'is-manual' : ok ? 'is-ok' : 'is-bad' }, text)));
  },
};
