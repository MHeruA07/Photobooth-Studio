/**
 * Auto color grading per foto.
 * Menganalisis tiap foto (histogram, keseimbangan warna, kontras, saturasi) lalu menerapkan koreksi lembut:
 *   1. Penyeimbang putih ringan (gray-world pada area netral, dibatasi ±10%)
 *   2. Levels otomatis (titik hitam/putih dari persentil, dibatasi agar tidak berlebihan)
 *   3. Gamma menuju kecerahan target (±25%)
 *   4. Kurva-S lembut untuk kontras
 *   5. Vibrance (saturasi lebih besar pada warna yang masih pucat; kulit/warna jenuh aman)
 * Foto asli tidak diubah — hasilnya salinan. `strength` (0–100) mencampur hasil dengan aslinya.
 */
import { blobToImage, dims } from '../core/utils.js';

const ANALYZE_W = 192;
const TARGET_MID = 0.47;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const paramsCache = new WeakMap(); // Blob -> params
const gradedCache = new WeakMap(); // Blob -> { key, canvas }

class GradeService {
  /** Analisis sebuah gambar/canvas → parameter koreksi. */
  analyze(source) {
    const { w, h } = dims(source);
    const aw = Math.min(ANALYZE_W, w);
    const ah = Math.max(1, Math.round((h / w) * aw));
    const c = document.createElement('canvas');
    c.width = aw;
    c.height = ah;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, aw, ah);
    const d = ctx.getImageData(0, 0, aw, ah).data;
    const n = aw * ah;

    const hist = new Uint32Array(256);
    let sumR = 0, sumG = 0, sumB = 0, nNeutral = 0, satSum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const l = lum(r, g, b);
      hist[Math.round(l)]++;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const sat = mx ? (mx - mn) / mx : 0;
      satSum += sat;
      if (sat < 0.22 && l > 38 && l < 220) { sumR += r; sumG += g; sumB += b; nNeutral++; }
    }
    const pct = (p) => {
      const target = n * p;
      let acc = 0;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
      return 255;
    };

    // Levels
    let black = Math.min(pct(0.005), 55);
    let white = Math.max(pct(0.995), 175);
    if (white - black < 110) { black = Math.max(0, black - 10); white = Math.min(255, white + 10); }

    // Keseimbangan putih (hanya bila cukup banyak area netral)
    let gain = [1, 1, 1];
    if (nNeutral > n * 0.02) {
      const ar = sumR / nNeutral, ag = sumG / nNeutral, ab = sumB / nNeutral;
      const avg = (ar + ag + ab) / 3;
      gain = [clamp(avg / ar, 0.9, 1.1), clamp(avg / ag, 0.9, 1.1), clamp(avg / ab, 0.9, 1.1)];
    }

    // Statistik setelah levels → gamma & kontras
    let sum = 0, sum2 = 0;
    const vals = [];
    for (let v = 0; v < 256; v++) {
      const L = clamp((v - black) / (white - black), 0, 1);
      sum += L * hist[v];
      sum2 += L * L * hist[v];
      vals.push(L);
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    let acc = 0, median = mean;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n / 2) { median = vals[v]; break; } }
    const mid = clamp(mean * 0.5 + median * 0.5, 0.06, 0.94);
    const gamma = clamp(Math.log(TARGET_MID) / Math.log(mid), 0.75, 1.25);
    const contrast = clamp((0.26 - std) * 1.1, 0.03, 0.22);
    const meanSat = satSum / n;
    const vibrance = clamp(0.38 - meanSat, 0.1, 0.32);

    return { black, white, gain, gamma, contrast, vibrance };
  }

  /** Parameter (di-cache per Blob). */
  async paramsFor(blob, img) {
    let p = paramsCache.get(blob);
    if (!p) {
      p = this.analyze(img || (await blobToImage(blob)));
      paramsCache.set(blob, p);
    }
    return p;
  }

  #lut(p, channel, wb) {
    const lut = new Uint8ClampedArray(256);
    const g = wb ? p.gain[channel] : 1;
    for (let v = 0; v < 256; v++) {
      let x = clamp((v * g - p.black) / (p.white - p.black), 0, 1);
      x = Math.pow(x, p.gamma);
      x = x + p.contrast * (x * x * (3 - 2 * x) - x);
      lut[v] = Math.round(clamp(x, 0, 1) * 255);
    }
    return lut;
  }

  /**
   * Terapkan koreksi ke canvas (langsung mengubah piksel canvas itu).
   * @param {HTMLCanvasElement} canvas
   * @param {object} params hasil analyze()
   * @param {{strength?: number, wb?: boolean}} o strength 0–100
   */
  applyToCanvas(canvas, params, { strength = 70, wb = true } = {}) {
    const s = clamp(strength / 100, 0, 1);
    if (s === 0) return canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const lr = this.#lut(params, 0, wb), lg = this.#lut(params, 1, wb), lb = this.#lut(params, 2, wb);
    const vib = params.vibrance;
    for (let i = 0; i < d.length; i += 4) {
      const or = d[i], og = d[i + 1], ob = d[i + 2];
      let r = lr[or], g = lg[og], b = lb[ob];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const sat = mx ? (mx - mn) / mx : 0;
      const f = 1 + vib * (1 - sat);
      const l = lum(r, g, b);
      r = l + (r - l) * f;
      g = l + (g - l) * f;
      b = l + (b - l) * f;
      d[i] = clamp(or + (r - or) * s, 0, 255);
      d[i + 1] = clamp(og + (g - og) * s, 0, 255);
      d[i + 2] = clamp(ob + (b - ob) * s, 0, 255);
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /**
   * Salinan foto yang sudah dikoreksi (canvas, ukuran asli). Di-cache per Blob + pengaturan.
   * @param {Blob} blob
   * @param {HTMLImageElement} img gambar terdekode dari blob
   */
  async graded(blob, img, opts) {
    const key = `${opts.strength}|${opts.wb ? 1 : 0}`;
    const hit = gradedCache.get(blob);
    if (hit && hit.key === key) return hit.canvas;
    const params = await this.paramsFor(blob, img);
    const { w, h } = dims(img);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0);
    this.applyToCanvas(c, params, opts);
    gradedCache.set(blob, { key, canvas: c });
    return c;
  }

  /** Koreksi frame kecil (Live Photo) memakai parameter foto utamanya. */
  async gradeBitmap(bitmap, params, opts) {
    const c = document.createElement('canvas');
    c.width = bitmap.width;
    c.height = bitmap.height;
    c.getContext('2d').drawImage(bitmap, 0, 0);
    this.applyToCanvas(c, params, opts);
    return createImageBitmap(c);
  }
}

export const gradeService = new GradeService();
