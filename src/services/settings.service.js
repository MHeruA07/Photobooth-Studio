/** Layanan pengaturan: memuat, menyimpan, dan mengekspor konfigurasi booth. */
import { DEFAULT_SETTINGS, STORES } from '../core/config.js';
import { storage } from '../core/storage.js';

const KEY = 'app-settings';

class SettingsService {
  #cache = null;

  async load() {
    const saved = (await storage.get(STORES.SETTINGS, KEY)) || {};
    this.#cache = { ...DEFAULT_SETTINGS, ...saved };
    return this.#cache;
  }

  get() {
    if (!this.#cache) throw new Error('Settings belum dimuat. Panggil load() terlebih dahulu.');
    return this.#cache;
  }

  async update(patch) {
    this.#cache = { ...this.get(), ...patch };
    await storage.put(STORES.SETTINGS, this.#cache, KEY);
    return this.#cache;
  }

  async reset() {
    this.#cache = { ...DEFAULT_SETTINGS };
    await storage.put(STORES.SETTINGS, this.#cache, KEY);
    return this.#cache;
  }

  exportJSON() {
    return new Blob([JSON.stringify(this.get(), null, 2)], { type: 'application/json' });
  }

  async importJSON(file) {
    const data = JSON.parse(await file.text());
    const clean = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in data) clean[k] = data[k];
    return this.update(clean);
  }
}

export const settingsService = new SettingsService();
