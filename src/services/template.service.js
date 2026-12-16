/**
 * Layanan template frame.
 * - Template bawaan (digambar otomatis)
 * - Template unggahan penyedia (PNG transparan) disimpan di IndexedDB
 * - Deteksi otomatis area foto (slot) dari bagian transparan PNG
 */
import { LAYOUTS, STORES } from '../core/config.js';
import { storage } from '../core/storage.js';
import { uid, blobToImage } from '../core/utils.js';
import { buildBuiltinTemplates } from './builtin-templates.js';
import { settingsService } from './settings.service.js';
import { brandingService } from './branding.service.js';

class TemplateService {
  #builtin = [];

  async init() {
    const s = settingsService.get();
    const logo = s.logoOnBuiltinTemplates ? await brandingService.logoImage() : null;
    this.#builtin = await buildBuiltinTemplates(s.eventName, logo);
  }

  /** Semua template (bawaan + unggahan). */
  async getAll({ includeDisabled = true } = {}) {
    const s = settingsService.get();
    const custom = (await storage.getAll(STORES.TEMPLATES)).sort((a, b) => b.createdAt - a.createdAt);
    const builtin = s.showBuiltinTemplates ? this.#builtin : [];
    const all = [...custom, ...builtin].map((t) => ({
      ...t,
      enabled: !s.disabledTemplates.includes(t.id),
    }));
    return includeDisabled ? all : all.filter((t) => t.enabled && t.slots.length > 0);
  }

  async get(id) {
    return (await this.getAll()).find((t) => t.id === id) || null;
  }

  async setEnabled(id, enabled) {
    const s = settingsService.get();
    const set = new Set(s.disabledTemplates);
    enabled ? set.delete(id) : set.add(id);
    await settingsService.update({ disabledTemplates: [...set] });
  }

  /**
   * Buat template baru dari file PNG unggahan.
   * Gambar diskalakan ke ukuran kanvas layout (300 DPI).
   */
  async createFromFile(file, { name, layout }) {
    const spec = LAYOUTS[layout];
    if (!spec) throw new Error('Layout tidak dikenal.');
    const img = await blobToImage(file);
    const { w, h } = spec.canvas;

    const srcRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = w / h;
    const ratioDiff = Math.abs(srcRatio - dstRatio) / dstRatio;

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const overlay = await new Promise((r) => c.toBlob(r, 'image/png'));

    const slots = this.detectSlots(c);
    const tpl = {
      id: uid('tpl'),
      name: name || file.name.replace(/\.[^.]+$/, ''),
      layout,
      width: w,
      height: h,
      slots,
      background: '#ffffff',
      overlay,
      builtin: false,
      createdAt: Date.now(),
    };
    await storage.put(STORES.TEMPLATES, tpl);
    return {
      template: tpl,
      warnings: [
        ratioDiff > 0.02
          ? `Rasio gambar (${img.naturalWidth}×${img.naturalHeight}) tidak sesuai ${spec.label} (${w}×${h}px). Gambar diregangkan — sebaiknya unggah ulang dengan ukuran tepat.`
          : null,
        slots.length === 0
          ? 'Tidak ditemukan area transparan. Tambahkan slot foto secara manual di editor.'
          : null,
      ].filter(Boolean),
    };
  }

  async update(tpl) {
    if (tpl.builtin) {
      // Template bawaan disalin menjadi template kustom saat diedit
      const copy = { ...tpl, id: uid('tpl'), builtin: false, name: `${tpl.name} (salinan)`, createdAt: Date.now() };
      delete copy.enabled;
      await storage.put(STORES.TEMPLATES, copy);
      return copy;
    }
    const clean = { ...tpl };
    delete clean.enabled;
    await storage.put(STORES.TEMPLATES, clean);
    return clean;
  }

  async remove(id) {
    await storage.delete(STORES.TEMPLATES, id);
  }

  /**
   * Deteksi area transparan (alpha rendah) sebagai slot foto menggunakan
   * connected-component labelling pada peta alpha yang diperkecil.
   * @param {HTMLCanvasElement} canvas kanvas ukuran penuh berisi overlay
   */
  detectSlots(canvas) {
    const scale = 4;
    const sw = Math.floor(canvas.width / scale);
    const sh = Math.floor(canvas.height / scale);
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(canvas, 0, 0, sw, sh);
    const { data } = sctx.getImageData(0, 0, sw, sh);

    const transparent = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) transparent[i] = data[i * 4 + 3] < 40 ? 1 : 0;

    const visited = new Uint8Array(sw * sh);
    const minArea = sw * sh * 0.01;
    const boxes = [];
    const stack = [];

    for (let start = 0; start < sw * sh; start++) {
      if (!transparent[start] || visited[start]) continue;
      let minX = sw, minY = sh, maxX = 0, maxY = 0, area = 0;
      stack.push(start);
      visited[start] = 1;
      while (stack.length) {
        const p = stack.pop();
        const x = p % sw;
        const y = (p - x) / sw;
        area++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const n = [p - 1, p + 1, p - sw, p + sw];
        if (x === 0) n[0] = -1;
        if (x === sw - 1) n[1] = -1;
        for (const q of n) {
          if (q >= 0 && q < sw * sh && transparent[q] && !visited[q]) {
            visited[q] = 1;
            stack.push(q);
          }
        }
      }
      if (area >= minArea) {
        boxes.push({
          x: minX * scale,
          y: minY * scale,
          w: (maxX - minX + 1) * scale,
          h: (maxY - minY + 1) * scale,
        });
      }
    }

    // Urutkan: atas ke bawah, lalu kiri ke kanan (toleransi baris 5% tinggi)
    const tol = canvas.height * 0.05;
    boxes.sort((a, b) => (Math.abs(a.y - b.y) < tol ? a.x - b.x : a.y - b.y));
    return boxes;
  }
}

export const templateService = new TemplateService();
