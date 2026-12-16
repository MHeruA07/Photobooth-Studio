import { $, downloadBlob } from '../../../core/utils.js';
import { templateService } from '../../../services/template.service.js';
import { confirmDialog } from '../../components/modal.js';

export default {
  async mount(ctx) {
    const fill = () => {
      const s = ctx.settings.get();
      $('#set-event').value = s.eventName;
      $('#set-welcome').value = s.welcomeText;
      $('#set-pin').value = s.adminPin;
      $('#set-idle').value = s.idleTimeout;
      $('#set-builtin').checked = s.showBuiltinTemplates;
    };
    fill();

    $('#system-save').addEventListener('click', async () => {
      const pin = $('#set-pin').value.trim();
      if (!/^\d{4,8}$/.test(pin)) return ctx.toast('PIN harus 4–8 digit angka.', 'error');
      await ctx.settings.update({
        eventName: $('#set-event').value.trim() || 'Photobooth',
        welcomeText: $('#set-welcome').value.trim(),
        adminPin: pin,
        idleTimeout: Math.max(0, Number($('#set-idle').value) || 0),
        showBuiltinTemplates: $('#set-builtin').checked,
      });
      await templateService.init(); // nama acara pada template bawaan diperbarui
      ctx.toast('Pengaturan sistem disimpan', 'success');
    });

    $('#settings-export').addEventListener('click', () => downloadBlob(ctx.settings.exportJSON(), 'photobooth-settings.json'));
    $('#settings-import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        await ctx.settings.importJSON(f);
        ctx.toast('Pengaturan diimpor. Memuat ulang…', 'success');
        setTimeout(() => location.reload(), 900);
      } catch {
        ctx.toast('File pengaturan tidak valid.', 'error');
      }
    });
    $('#settings-reset').addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Reset semua pengaturan?', message: 'Template & galeri tidak terhapus. PIN kembali ke 1234.', okText: 'Reset', danger: true })) {
        await ctx.settings.reset();
        ctx.toast('Pengaturan direset', 'success');
        setTimeout(() => location.reload(), 900);
      }
    });

    const sw = $('#sw-status');
    if (!('serviceWorker' in navigator)) sw.textContent = 'Browser tidak mendukung Service Worker.';
    else {
      const reg = await navigator.serviceWorker.getRegistration();
      sw.textContent = reg?.active
        ? '✓ Aplikasi tersimpan di cache — booth tetap berjalan tanpa internet.'
        : 'Cache offline belum aktif. Muat ulang halaman sekali saat server berjalan.';
    }
  },
};
