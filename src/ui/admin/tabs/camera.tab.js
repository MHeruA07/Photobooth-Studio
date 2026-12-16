import { $, h } from '../../../core/utils.js';
import { cameraService } from '../../../services/camera.service.js';

let ctx;
let selectedId = '';
let testURL = '';

async function renderDevices(list) {
  const devices = list || (await cameraService.listDevices());
  const ul = $('#device-list');
  if (!devices.length) {
    ul.replaceChildren(h('li', { class: 'device device--empty' }, 'Tidak ada kamera terdeteksi. Sambungkan webcam / capture card lalu klik Pindai ulang.'));
    return;
  }
  if (!devices.some((d) => d.deviceId === selectedId)) selectedId = devices[0].deviceId;
  ul.replaceChildren(...devices.map((d) => h('li', {},
    h('button', {
      class: `device ${d.deviceId === selectedId ? 'is-active' : ''}`,
      onclick: () => { selectedId = d.deviceId; renderDevices(devices); startPreview(); },
    },
    h('span', { class: 'device__dot' }),
    h('span', { class: 'device__name' }, d.label),
    d.deviceId === ctx.settings.get().cameraId ? h('small', { class: 'device__tag' }, 'dipakai booth') : null,
    ))));
}

async function startPreview() {
  try {
    const info = await cameraService.start($('#admin-video'), { deviceId: selectedId, resolution: $('#cam-resolution').value });
    $('#admin-video').classList.toggle('is-mirrored', $('#cam-mirror-preview').checked);
    $('#cam-info').textContent = `${info.label} — resolusi aktual ${info.width}×${info.height} @ ${Math.round(info.frameRate || 0)} fps`;
  } catch (e) {
    $('#cam-info').textContent = e.message;
  }
}

export default {
  async mount(c) {
    ctx = c;
    const s = ctx.settings.get();
    selectedId = s.cameraId;
    $('#cam-resolution').value = s.resolution;
    $('#cam-mirror-preview').checked = s.mirrorPreview;
    $('#cam-mirror-capture').checked = s.mirrorCapture;

    $('#cam-refresh').addEventListener('click', () => renderDevices());
    $('#cam-resolution').addEventListener('change', startPreview);
    $('#cam-mirror-preview').addEventListener('change', (e) => $('#admin-video').classList.toggle('is-mirrored', e.target.checked));
    $('#cam-save').addEventListener('click', async () => {
      await ctx.settings.update({
        cameraId: selectedId,
        resolution: $('#cam-resolution').value,
        mirrorPreview: $('#cam-mirror-preview').checked,
        mirrorCapture: $('#cam-mirror-capture').checked,
      });
      renderDevices();
      ctx.toast('Pengaturan kamera disimpan', 'success');
    });
    $('#cam-test-shot').addEventListener('click', async () => {
      try {
        const blob = await cameraService.capture({ mirror: $('#cam-mirror-capture').checked });
        if (testURL) URL.revokeObjectURL(testURL);
        testURL = URL.createObjectURL(blob);
        const img = $('#cam-test-img');
        img.src = testURL;
        img.hidden = false;
      } catch (e) { ctx.toast(e.message, 'error'); }
    });

    cameraService.watchDevices();
    cameraService.on('devicechange', (list) => {
      renderDevices(list);
      ctx.toast('Daftar kamera diperbarui', 'info');
    });
    cameraService.on('error', (m) => ctx.toast(m, 'error'));
  },

  async show() {
    await renderDevices();
    await startPreview();
  },

  hide() {
    cameraService.stop();
  },
};
