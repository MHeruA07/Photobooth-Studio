/**
 * Penyusun hasil akhir:
 * 1) loadSources(): foto → sumber siap gambar per slot (opsional auto color grading)
 * 2) paint(): menggambar slot (dengan zoom/geser) + filter + overlay frame
 * 3) toPrintSheet(): hasil disusun ke lembar kertas fisik 4x6 @300 DPI.
 *    - Layout strip: strip 2x6 digandakan berdampingan (mode 4x6-2 split HiTi).
 */
import { LAYOUTS, PHOTO_FILTERS } from '../core/config.js';
import { blobToImage, canvasToBlob, dims, drawInSlot } from '../core/utils.js';
import { gradeService } from './grade.service.js';

/** CSS filter string untuk id filter (fallback 'none'). */
export const filterCSS = (id) => PHOTO_FILTERS[id]?.css || 'none';

class ComposerService {
  /**
   * Petakan foto ke slot. Jika foto lebih sedikit dari slot, foto diulang berurutan.
   * @param {Blob[]} photos
   * @param {number} slotCount
   */
  mapPhotosToSlots(photos, slotCount) {
    if (!photos.length) return [];
    return Array.from({ length: slotCount }, (_, i) => photos[i % photos.length]);
  }

  /**
   * Sumber gambar per slot: { src, w, h }.
   * @param {{enabled: boolean, strength: number, wb: boolean}|null} grade
   */
  async loadSources(photos, slotCount, grade = null) {
    const mapped = this.mapPhotosToSlots(photos, slotCount);
    return Promise.all(mapped.map(async (blob) => {
      const img = await blobToImage(blob);
      const src = grade?.enabled ? await gradeService.graded(blob, img, grade) : img;
      return { src, ...dims(src) };
    }));
  }

  /**
   * Gambar komposisi ke ctx. Koordinat dalam piksel template; `scale` untuk pratinjau.
   * @param {{fillCount?: number, filter?: string, adjust?: object[], overlayImg?: CanvasImageSource, scale?: number}} o
   */
  paint(ctx, template, sources, { fillCount = Infinity, filter = 'normal', adjust = [], overlayImg = null, scale = 1 } = {}) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = template.background || '#ffffff';
    ctx.fillRect(0, 0, template.width, template.height);
    template.slots.forEach((s, i) => {
      const o = sources[i];
      if (i >= fillCount) {
        ctx.fillStyle = '#2a2724';
        ctx.fillRect(s.x, s.y, s.w, s.h);
      } else if (o) {
        ctx.filter = filterCSS(filter);
        drawInSlot(ctx, o.src, o.w, o.h, s, adjust[i]);
        ctx.filter = 'none';
      }
    });
    if (overlayImg) ctx.drawImage(overlayImg, 0, 0, template.width, template.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * @param {object} template
   * @param {Blob[]} photos
   * @param {{fillCount?: number, filter?: string, grade?: object, adjust?: object[]}} [opts]
   * @returns {Promise<HTMLCanvasElement>} kanvas seukuran template
   */
  async compose(template, photos, { fillCount = Infinity, filter = 'normal', grade = null, adjust = [] } = {}) {
    const c = document.createElement('canvas');
    c.width = template.width;
    c.height = template.height;
    const sources = await this.loadSources(photos, template.slots.length, grade);
    const overlayImg = template.overlay ? await blobToImage(template.overlay) : null;
    this.paint(c.getContext('2d'), template, sources, { fillCount, filter, adjust, overlayImg });
    return c;
  }

  /** Susun ke lembar cetak sesuai ukuran kertas fisik. */
  toPrintSheet(composed, layout) {
    const spec = LAYOUTS[layout];
    const sheet = document.createElement('canvas');
    sheet.width = spec.sheet.w;
    sheet.height = spec.sheet.h;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    if (layout === 'strip') {
      // Dua strip 600x1800 berdampingan -> 1200x1800, dipotong di tengah oleh printer
      ctx.drawImage(composed, 0, 0, 600, 1800);
      ctx.drawImage(composed, 600, 0, 600, 1800);
    } else {
      ctx.drawImage(composed, 0, 0, sheet.width, sheet.height);
    }
    return sheet;
  }

  /** Alur lengkap: foto -> kanvas template -> lembar cetak (Blob JPEG). */
  async render(template, photos, opts = {}) {
    const composed = await this.compose(template, photos, opts);
    const sheet = this.toPrintSheet(composed, template.layout);
    const [composedBlob, sheetBlob] = await Promise.all([
      canvasToBlob(composed, 'image/jpeg', 0.95),
      canvasToBlob(sheet, 'image/jpeg', 0.95),
    ]);
    return { composed: composedBlob, sheet: sheetBlob, layout: template.layout, filter: opts.filter || 'normal' };
  }
}

export const composerService = new ComposerService();
