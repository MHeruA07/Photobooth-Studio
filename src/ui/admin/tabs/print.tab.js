import { $, $$ } from '../../../core/utils.js';
import { LAYOUTS } from '../../../core/config.js';
import { printService } from '../../../services/print.service.js';

/** Lembar uji: garis tepi, garis potong tengah (strip), dan penanda ukuran. */
function testSheet(layout) {
  const { w, h } = LAYOUTS[layout].sheet;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.setLineDash([20, 14]);
  ctx.strokeStyle = '#c4553a';
  ctx.strokeRect(35, 35, w - 70, h - 70); // area aman 3 mm
  ctx.setLineDash([]);

  const cols = layout === 'strip' ? 2 : 1;
  for (let i = 0; i < cols; i++) {
    const x0 = (w / cols) * i, cw = w / cols;
    const g = ctx.createLinearGradient(x0, 200, x0 + cw, h - 200);
    ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#1d3557'].forEach((col, k, arr) => g.addColorStop(k / (arr.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillRect(x0 + 80, 300, cw - 160, h - 700);
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.font = '700 64px sans-serif';
    ctx.fillText(layout === 'strip' ? '2" × 6"' : '4" × 6"', x0 + cw / 2, 200);
    ctx.font = '400 36px sans-serif';
    ctx.fillText('UJI CETAK HiTi P525L', x0 + cw / 2, h - 300);
    ctx.fillText(`${cw}×${h}px @300DPI`, x0 + cw / 2, h - 240);
  }
  if (cols === 2) {
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
  }
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
}

export default {
  async mount(ctx) {
    const fill = () => {
      const s = ctx.settings.get();
      $('#set-copies').value = s.defaultCopies;
      $('#set-max-copies').value = s.maxCopies;
      $('#set-autoprint').checked = s.autoPrint;
      $('#set-download').checked = s.allowDownload;
      $('#set-gallery').checked = s.saveToGallery;
    };
    fill();

    $('#print-save').addEventListener('click', async () => {
      const maxCopies = Math.max(1, Math.min(10, Number($('#set-max-copies').value) || 1));
      await ctx.settings.update({
        defaultCopies: Math.max(1, Math.min(maxCopies, Number($('#set-copies').value) || 1)),
        maxCopies,
        autoPrint: $('#set-autoprint').checked,
        allowDownload: $('#set-download').checked,
        saveToGallery: $('#set-gallery').checked,
      });
      fill();
      ctx.toast('Pengaturan cetak disimpan', 'success');
    });

    $$('[data-testprint]').forEach((b) => b.addEventListener('click', async () => {
      const layout = b.dataset.testprint;
      await printService.print(await testSheet(layout), { copies: 1, layout });
    }));
  },
};
