/**
 * Animasi & video dari foto sesi.
 * - Video: direkam real-time dari <canvas> via MediaRecorder (MP4 bila browser mendukung, selain itu WebM)
 * - GIF  : di-encode di browser dengan gifenc (src/vendor), sepenuhnya offline
 *
 * Gaya:
 *  slideshow  — foto bergantian (crossfade + zoom halus), ditutup hasil frame
 *  stopmotion — foto berganti cepat seperti flipbook (diulang), ditutup hasil frame
 *  reveal     — frame terisi foto satu per satu dengan kilatan flash
 *  live       — Live Photo: tiap foto diputar dari rekaman gerak singkat, lalu "membeku" di momen jepret
 *  liveframe  — Frame Hidup: semua slot di dalam frame bergerak bersamaan (boomerang, loop mulus)
 */
import { ANIMATION_ASPECTS, LIVE_STYLES } from '../core/config.js';
import { blobToImage, drawCover, drawInSlot, dims, sleep } from '../core/utils.js';
import { GIFEncoder, quantize, applyPalette } from '../vendor/gifenc.esm.js';
import { composerService, filterCSS } from './composer.service.js';
import { brandingService } from './branding.service.js';
import { gradeService } from './grade.service.js';

const FADE = 0.4; // detik crossfade
const FINAL_HOLD = 2.5; // detik menahan hasil akhir
const FREEZE_HOLD = 0.8; // detik foto "membeku" setelah klip Live Photo

const VIDEO_TYPES = [
  ['video/mp4;codecs=avc1.42E01F', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm;codecs=vp8', 'webm'],
  ['video/webm', 'webm'],
];

const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

/** Indeks frame boomerang (maju lalu mundur) untuk n frame pada posisi langkah s. */
const boomerang = (n, s) => {
  if (n <= 1) return 0;
  const period = 2 * n - 2;
  const m = ((Math.floor(s) % period) + period) % period;
  return m < n ? m : period - m;
};

class AnimationService {
  get videoSupported() {
    return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  }

  get videoFormat() {
    if (!this.videoSupported) return null;
    const hit = VIDEO_TYPES.find(([t]) => MediaRecorder.isTypeSupported(t));
    return hit ? { mime: hit[0], ext: hit[1] } : null;
  }

  /** Apakah gaya Live dapat dipakai (semua foto punya rekaman gerak). */
  hasLive(lives) {
    return Array.isArray(lives) && lives.length > 0 && lives.every((l) => l && l.frames?.length >= 3);
  }

  /**
   * Siapkan bahan (gambar terdekode, latar blur, tahap reveal, frame live) dan timeline.
   * @param {{
   *   template, photos: Blob[], composed: Blob, lives?: Array<{frames: Blob[], shutterIndex: number}>,
   *   style?: string, aspect?: string, photoDuration?: number, watermarkOnFrame?: boolean,
   *   filter?: string, liveFps?: number, forGif?: boolean
   * }} o
   */
  async prepare({
    template, photos, composed, lives = [], style = 'slideshow', aspect = 'story', photoDuration = 1.2,
    watermarkOnFrame = true, filter = 'normal', liveFps = 12, forGif = false, grade = null, adjust = [],
  }) {
    if (LIVE_STYLES.includes(style) && !this.hasLive(lives)) {
      throw new Error('Rekaman gerak Live Photo tidak tersedia untuk sesi ini. Pilih gaya lain.');
    }
    const { w: W, h: H } = ANIMATION_ASPECTS[aspect] || ANIMATION_ASPECTS.story;
    const decoded = await Promise.all(photos.map((p) => blobToImage(p)));
    const gradeOn = !!grade?.enabled;
    const imgs = gradeOn ? await Promise.all(decoded.map((im, i) => gradeService.graded(photos[i], im, grade))) : decoded;
    const finalImg = await blobToImage(composed);
    const logo = await brandingService.logoImage();

    // Latar: foto pertama diblur & digelapkan
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const bctx = bg.getContext('2d');
    bctx.fillStyle = '#111';
    bctx.fillRect(0, 0, W, H);
    bctx.filter = 'blur(40px) brightness(0.45) saturate(1.2)';
    drawCover(bctx, imgs[0], dims(imgs[0]).w, dims(imgs[0]).h, -60, -60, W + 120, H + 120);
    bctx.filter = 'none';

    let stages = [];
    if (style === 'reveal') {
      for (let k = 0; k <= template.slots.length; k++) {
        stages.push(await composerService.compose(template, photos, { fillCount: k, filter, grade, adjust }));
      }
    }

    // Frame Live Photo → ImageBitmap (dilepas lewat dispose())
    let liveFrames = [];
    let overlayImg = null;
    let tplCanvas = null;
    if (LIVE_STYLES.includes(style)) {
      liveFrames = await Promise.all(lives.map(async (l, i) => {
        const params = gradeOn ? await gradeService.paramsFor(photos[i % photos.length], decoded[i % photos.length]) : null;
        const frames = await Promise.all(l.frames.map(async (b) => {
          const bmp = await createImageBitmap(b);
          if (!params) return bmp;
          const out = await gradeService.gradeBitmap(bmp, params, grade);
          bmp.close?.();
          return out;
        }));
        return { frames, shutterIndex: l.shutterIndex };
      }));
      if (style === 'liveframe') {
        overlayImg = template.overlay ? await blobToImage(template.overlay) : null;
        tplCanvas = document.createElement('canvas');
        tplCanvas.width = template.width;
        tplCanvas.height = template.height;
      }
    }

    const fps = Math.max(4, Number(liveFps) || 12);
    const D = Math.max(0.3, Number(photoDuration) || 1.2);
    const segments = this.#buildTimeline({ style, nPhotos: imgs.length, nStages: stages.length, D, liveFrames, fps, forGif });
    const total = segments.reduce((a, s) => a + s.dur, 0);

    const prep = {
      W, H, imgs, finalImg, logo, bg, stages, segments, total, style, watermarkOnFrame,
      filter, fps, liveFrames, template, overlayImg, tplCanvas, adjust,
    };
    prep.dispose = () => liveFrames.forEach((l) => l.frames.forEach((f) => f.close?.()));
    return prep;
  }

  #buildTimeline({ style, nPhotos, nStages, D, liveFrames, fps, forGif }) {
    const seg = [];
    if (style === 'stopmotion') {
      const flip = Math.max(0.2, Math.min(0.45, D * 0.3));
      for (let loop = 0; loop < 3; loop++) for (let i = 0; i < nPhotos; i++) seg.push({ kind: 'photo', i, dur: flip, cut: true });
      seg.push({ kind: 'final', dur: FINAL_HOLD, cut: true });
    } else if (style === 'reveal') {
      for (let k = 0; k < nStages; k++) seg.push({ kind: 'stage', i: k, dur: k === nStages - 1 ? FINAL_HOLD : D * 0.8, flash: k > 0 });
    } else if (style === 'live') {
      liveFrames.forEach((l, i) => {
        // Putar maju seluruh klip, lalu mundur ke momen jepret, kemudian membeku pada foto resolusi penuh
        const n = l.frames.length;
        const steps = (n - 1) + (n - 1 - l.shutterIndex);
        seg.push({ kind: 'live', i, dur: steps / fps, cut: i === 0 });
        seg.push({ kind: 'photo', i, dur: FREEZE_HOLD, cut: true, freeze: true });
      });
      seg.push({ kind: 'final', dur: FINAL_HOLD });
    } else if (style === 'liveframe') {
      const cycle = Math.max(...liveFrames.map((l) => (2 * l.frames.length - 2) / fps));
      const loops = forGif ? 1 : 3; // GIF: satu siklus boomerang = loop yang mulus
      seg.push({ kind: 'liveframe', dur: cycle * loops, cut: true });
      if (!forGif) seg.push({ kind: 'final', dur: FINAL_HOLD * 0.6 });
    } else {
      for (let i = 0; i < nPhotos; i++) seg.push({ kind: 'photo', i, dur: D });
      seg.push({ kind: 'final', dur: FINAL_HOLD });
    }
    return seg;
  }

  #locate(prep, t) {
    let acc = 0;
    for (let i = 0; i < prep.segments.length; i++) {
      const s = prep.segments[i];
      if (t < acc + s.dur || i === prep.segments.length - 1) return { seg: s, idx: i, local: Math.min(t - acc, s.dur) };
      acc += s.dur;
    }
    return null;
  }

  /** Gambar sumber (frame/kanvas) di tengah dengan bayangan di atas latar blur. */
  #drawFramed(ctx, prep, src) {
    const { W, H } = prep;
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    ctx.drawImage(prep.bg, 0, 0);
    const pad = Math.round(Math.min(W, H) * 0.08);
    const bottomPad = prep.logo && prep.watermarkOnFrame ? pad * 1.8 : pad;
    const k = Math.min((W - pad * 2) / sw, (H - pad - bottomPad) / sh);
    const dw = sw * k, dh = sh * k;
    const dx = (W - dw) / 2, dy = pad + (H - pad - bottomPad - dh) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 18;
    ctx.drawImage(src, dx, dy, dw, dh);
    ctx.restore();
  }

  /** Gambar template dengan setiap slot menampilkan frame live (boomerang). */
  #renderLiveTemplate(prep, local) {
    const { template: t, tplCanvas, liveFrames, fps } = prep;
    const ctx = tplCanvas.getContext('2d');
    ctx.fillStyle = t.background || '#fff';
    ctx.fillRect(0, 0, tplCanvas.width, tplCanvas.height);
    ctx.filter = filterCSS(prep.filter);
    t.slots.forEach((s, i) => {
      const l = liveFrames[i % liveFrames.length];
      // Geser fase tiap slot sedikit agar gerakannya tidak serempak kaku
      const f = l.frames[boomerang(l.frames.length, local * fps + i * 2)];
      drawInSlot(ctx, f, f.width, f.height, s, prep.adjust?.[i]);
    });
    ctx.filter = 'none';
    if (prep.overlayImg) ctx.drawImage(prep.overlayImg, 0, 0, tplCanvas.width, tplCanvas.height);
    return tplCanvas;
  }

  /** Gambar satu segmen penuh (tanpa transisi). */
  #drawSegment(ctx, prep, seg, progress, motion, local = 0) {
    const { W, H } = prep;
    if (seg.kind === 'photo') {
      const img = prep.imgs[seg.i];
      const z = motion && !seg.freeze ? 1 + 0.08 * progress : 1;
      const zw = W * z, zh = H * z;
      ctx.filter = filterCSS(prep.filter);
      drawCover(ctx, img, dims(img).w, dims(img).h, (W - zw) / 2, (H - zh) / 2, zw, zh);
      ctx.filter = 'none';
    } else if (seg.kind === 'live') {
      const l = prep.liveFrames[seg.i];
      const n = l.frames.length;
      const step = Math.min(Math.floor(local * prep.fps), (n - 1) + (n - 1 - l.shutterIndex));
      const idx = step < n ? step : (n - 1) - (step - (n - 1));
      const f = l.frames[Math.max(0, Math.min(n - 1, idx))];
      ctx.filter = filterCSS(prep.filter);
      drawCover(ctx, f, f.width, f.height, 0, 0, W, H);
      ctx.filter = 'none';
    } else if (seg.kind === 'liveframe') {
      this.#drawFramed(ctx, prep, this.#renderLiveTemplate(prep, local));
    } else {
      this.#drawFramed(ctx, prep, seg.kind === 'final' ? prep.finalImg : prep.stages[seg.i]);
    }
  }

  #drawLogo(ctx, prep) {
    if (!prep.logo) return;
    const { W, H, logo } = prep;
    const maxH = H * 0.07, maxW = W * 0.35;
    const k = Math.min(maxH / logo.naturalHeight, maxW / logo.naturalWidth);
    const lw = logo.naturalWidth * k, lh = logo.naturalHeight * k;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 12;
    ctx.drawImage(logo, (W - lw) / 2, H - lh - H * 0.03, lw, lh);
    ctx.restore();
  }

  #drawLiveBadge(ctx, prep) {
    const s = Math.round(prep.W * 0.035);
    const x = Math.round(prep.W * 0.05), y = Math.round(prep.H * 0.04);
    ctx.save();
    ctx.font = `700 ${s}px system-ui, sans-serif`;
    const tw = ctx.measureText('LIVE').width;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.roundRect?.(x, y, tw + s * 2.4, s * 1.8, s * 0.9);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = s * 0.12;
    ctx.beginPath();
    ctx.arc(x + s * 0.95, y + s * 0.9, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + s * 0.95, y + s * 0.9, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', x + s * 1.7, y + s * 0.95);
    ctx.restore();
  }

  /**
   * Render frame pada waktu t (detik).
   * @returns {string|null} kunci visual bila frame statis (untuk menggabungkan frame GIF), null bila bergerak
   */
  renderFrame(ctx, prep, t, { motion = true } = {}) {
    const { seg, idx, local } = this.#locate(prep, t);
    const p = seg.dur ? local / seg.dur : 1;
    const prev = prep.segments[idx - 1];
    ctx.globalAlpha = 1;
    this.#drawSegment(ctx, prep, seg, p, motion, local);
    let key = `${seg.kind}${seg.i ?? ''}`;
    if (seg.kind === 'live' || seg.kind === 'liveframe') key = null;

    // Crossfade dari segmen sebelumnya
    if (prev && !seg.cut && !seg.flash && local < FADE) {
      ctx.save();
      ctx.globalAlpha = 1 - easeInOut(local / FADE);
      this.#drawSegment(ctx, prep, prev, 1, motion, prev.dur);
      ctx.restore();
      key = null;
    }
    // Kilatan flash (reveal) / kilatan lembut saat foto membeku (live)
    const flashDur = seg.freeze ? 0.18 : 0.3;
    if ((seg.flash || seg.freeze) && local < flashDur) {
      ctx.save();
      ctx.globalAlpha = (1 - local / flashDur) * (seg.freeze ? 0.6 : 1);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, prep.W, prep.H);
      ctx.restore();
      key = null;
    }
    if (motion && seg.kind === 'photo' && !seg.cut) key = null;
    if (seg.kind === 'live') this.#drawLiveBadge(ctx, prep);
    // Watermark logo; dilewati pada frame yang sudah memuat logo (template bawaan)
    const framed = !['photo', 'live'].includes(seg.kind);
    if (!framed || prep.watermarkOnFrame) this.#drawLogo(ctx, prep);
    return key;
  }

  /** Rekam video real-time. */
  async recordVideo(prep, { onProgress, fps = 30 } = {}) {
    const fmt = this.videoFormat;
    if (!fmt) throw new Error('Browser ini tidak mendukung perekaman video. Gunakan Chrome/Edge terbaru.');
    const canvas = document.createElement('canvas');
    canvas.width = prep.W;
    canvas.height = prep.H;
    const ctx = canvas.getContext('2d');
    this.renderFrame(ctx, prep, 0);

    const stream = canvas.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: 8_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start(250);

    const tail = 0.3; // tambahan agar frame terakhir ikut terekam
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        this.renderFrame(ctx, prep, Math.min(t, prep.total - 0.001));
        onProgress?.(Math.min(1, t / (prep.total + tail)));
        if (t >= prep.total + tail) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    rec.stop();
    await done;
    stream.getTracks().forEach((tr) => tr.stop());
    return { blob: new Blob(chunks, { type: fmt.mime.split(';')[0] }), ext: fmt.ext };
  }

  /** Encode GIF animasi (loop tak terbatas). */
  async makeGIF(prep, { width = 480, onProgress } = {}) {
    // Gaya live mengikuti fps rekaman agar gerakan tidak patah-patah
    const fps = LIVE_STYLES.includes(prep.style) ? Math.min(prep.fps, 12) : 10;
    const W = Math.round(width);
    const H = Math.round((prep.H / prep.W) * W);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const big = document.createElement('canvas');
    big.width = prep.W;
    big.height = prep.H;
    const bctx = big.getContext('2d');

    const step = 1 / fps;
    const frames = []; // { t, delayMs }
    let lastKey;
    for (let t = 0; t < prep.total - 1e-6; t += step) {
      const key = this.renderFrame(bctx, prep, t, { motion: false });
      if (key && key === lastKey) frames[frames.length - 1].delay += step * 1000;
      else frames.push({ t, delay: step * 1000 });
      lastKey = key;
    }

    const gif = GIFEncoder();
    for (let i = 0; i < frames.length; i++) {
      this.renderFrame(bctx, prep, frames[i].t, { motion: false });
      ctx.drawImage(big, 0, 0, W, H);
      const { data } = ctx.getImageData(0, 0, W, H);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, W, H, { palette, delay: Math.round(frames[i].delay), repeat: 0 });
      onProgress?.((i + 1) / frames.length);
      if (i % 2 === 0) await sleep(0); // beri napas ke UI
    }
    gif.finish();
    return { blob: new Blob([gif.bytes()], { type: 'image/gif' }), ext: 'gif' };
  }
}

export const animationService = new AnimationService();
