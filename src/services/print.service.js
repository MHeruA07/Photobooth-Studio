/**
 * Layanan cetak ke printer foto (dioptimalkan untuk HiTi P525L).
 *
 * Semua hasil dikirim sebagai halaman 4" x 6" TEGAK tanpa margin:
 *  - single-portrait  : dicetak apa adanya
 *  - single-landscape : diputar 90° agar driver selalu menerima 4x6 tegak
 *  - strip            : 2 strip berdampingan; pilih kertas "4x6-2split" di driver HiTi
 *                       agar printer memotong menjadi dua strip 2x6.
 *
 * Mode senyap (tanpa dialog): jalankan Chrome dengan flag --kiosk-printing
 * (lihat start-kiosk.bat) dan jadikan HiTi P525L printer default.
 */
import { LAYOUTS } from '../core/config.js';
import { blobToImage, canvasToBlob } from '../core/utils.js';

class PrintService {
  /** Pastikan lembar dalam orientasi tegak 1200x1800. */
  async toPortraitSheet(sheetBlob) {
    const img = await blobToImage(sheetBlob);
    if (img.naturalHeight >= img.naturalWidth) return sheetBlob;
    const c = document.createElement('canvas');
    c.width = img.naturalHeight;
    c.height = img.naturalWidth;
    const ctx = c.getContext('2d');
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, 0, 0);
    return canvasToBlob(c, 'image/jpeg', 0.95);
  }

  /**
   * Cetak lembar melalui iframe tersembunyi.
   * @param {Blob} sheetBlob hasil composerService.render().sheet
   * @param {{copies?: number, layout?: string}} opts
   */
  async print(sheetBlob, { copies = 1, layout = 'single-portrait' } = {}) {
    const portrait = await this.toPortraitSheet(sheetBlob);
    const url = URL.createObjectURL(portrait);
    const n = Math.max(1, Math.min(10, copies | 0));
    const paperNote = LAYOUTS[layout]?.driverPaper || '4x6';

    const iframe = document.createElement('iframe');
    Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    document.body.append(iframe);

    const pages = Array.from({ length: n }, () => `<img src="${url}" alt="">`).join('');
    const doc = iframe.contentDocument;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Cetak ${paperNote}</title>
<style>
  @page { size: 4in 6in; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  img { display: block; width: 4in; height: 6in; object-fit: fill; page-break-after: always; break-after: page; }
  img:last-child { page-break-after: auto; break-after: auto; }
</style></head><body>${pages}</body></html>`);
    doc.close();

    await new Promise((resolve) => {
      const imgs = [...doc.images];
      let left = imgs.length;
      const done = () => (--left <= 0 ? resolve() : null);
      imgs.forEach((im) => (im.complete ? done() : (im.onload = im.onerror = done)));
      setTimeout(resolve, 5000);
    });

    return new Promise((resolve) => {
      const win = iframe.contentWindow;
      const cleanup = () => {
        setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(url);
        }, 1000);
        resolve(true);
      };
      win.addEventListener('afterprint', cleanup, { once: true });
      win.focus();
      win.print();
      // Fallback bila afterprint tidak terpicu (mode kiosk-printing)
      setTimeout(cleanup, 60000);
    });
  }
}

export const printService = new PrintService();
