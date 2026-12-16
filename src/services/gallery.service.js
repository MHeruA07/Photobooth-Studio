/** Galeri hasil foto: disimpan lokal untuk cetak ulang & unduh. */
import { STORES } from '../core/config.js';
import { storage } from '../core/storage.js';
import { uid } from '../core/utils.js';

class GalleryService {
  async add({ sheet, composed, layout, templateId, templateName, shots }) {
    const item = {
      id: uid('photo'),
      createdAt: Date.now(),
      sheet,
      composed,
      layout,
      templateId,
      templateName,
      shots: shots || 0,
      printCount: 0,
    };
    await storage.put(STORES.GALLERY, item);
    return item;
  }

  async list() {
    return (await storage.getAll(STORES.GALLERY)).sort((a, b) => b.createdAt - a.createdAt);
  }

  async incrementPrint(id, by = 1) {
    const item = await storage.get(STORES.GALLERY, id);
    if (!item) return;
    item.printCount = (item.printCount || 0) + by;
    await storage.put(STORES.GALLERY, item);
  }

  /** Perbarui hasil (mis. setelah ganti filter). */
  async updateResult(id, { sheet, composed, filter }) {
    const item = await storage.get(STORES.GALLERY, id);
    if (!item) return;
    Object.assign(item, { sheet, composed, filter });
    item.media = []; // animasi lama memakai filter sebelumnya
    await storage.put(STORES.GALLERY, item);
  }

  /** Lampirkan animasi/video hasil sesi ke item galeri (1 per jenis, yang terbaru menggantikan). */
  async attachMedia(id, { blob, ext, kind, style }) {
    const item = await storage.get(STORES.GALLERY, id);
    if (!item) return;
    item.media = (item.media || []).filter((m) => m.kind !== kind);
    item.media.push({ blob, ext, kind, style, createdAt: Date.now() });
    await storage.put(STORES.GALLERY, item);
  }

  remove(id) {
    return storage.delete(STORES.GALLERY, id);
  }

  clear() {
    return storage.clear(STORES.GALLERY);
  }

  async stats() {
    const items = await this.list();
    return {
      sessions: items.length,
      prints: items.reduce((a, b) => a + (b.printCount || 0), 0),
    };
  }
}

export const galleryService = new GalleryService();
