/**
 * Branding: logo usaha/photobooth yang diunggah penyedia.
 * File logo disimpan sebagai Blob di IndexedDB (terpisah dari pengaturan JSON).
 */
import { STORES } from '../core/config.js';
import { storage } from '../core/storage.js';
import { blobToImage } from '../core/utils.js';

const KEY = 'brand-logo';
const MAX_SIDE = 1200; // logo diperkecil agar ringan tetapi tetap tajam di layar & cetak
const ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

class BrandingService {
  #logo = null; // Blob | null
  #url = '';
  #img = null;

  async load() {
    this.#logo = (await storage.get(STORES.SETTINGS, KEY)) || null;
    this.#refreshURL();
    return this.#logo;
  }

  get logo() { return this.#logo; }
  get logoURL() { return this.#url; }

  /** Gambar logo yang sudah didekode (untuk digambar ke kanvas). */
  async logoImage() {
    if (!this.#logo) return null;
    if (!this.#img) this.#img = await blobToImage(this.#logo);
    return this.#img;
  }

  async setLogo(file) {
    if (!ACCEPT.includes(file.type)) throw new Error('Format logo harus PNG, JPG, WEBP, atau SVG.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran logo maksimal 10 MB.');
    const blob = await this.#normalize(file);
    await storage.put(STORES.SETTINGS, blob, KEY);
    this.#logo = blob;
    this.#refreshURL();
    return blob;
  }

  async removeLogo() {
    await storage.delete(STORES.SETTINGS, KEY);
    this.#logo = null;
    this.#refreshURL();
  }

  /** Rasterisasi ke PNG (transparansi tetap) dan batasi sisi terpanjang. */
  async #normalize(file) {
    const img = await blobToImage(file);
    const w0 = img.naturalWidth || 512;
    const h0 = img.naturalHeight || 512;
    const k = Math.min(1, MAX_SIDE / Math.max(w0, h0));
    // SVG (vektor) selalu dirender pada sisi terpanjang MAX_SIDE agar tajam
    const scale = file.type === 'image/svg+xml' ? MAX_SIDE / Math.max(w0, h0) : k;
    const c = document.createElement('canvas');
    c.width = Math.round(w0 * scale);
    c.height = Math.round(h0 * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/png'));
  }

  #refreshURL() {
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = this.#logo ? URL.createObjectURL(this.#logo) : '';
    this.#img = null;
  }
}

export const brandingService = new BrandingService();
