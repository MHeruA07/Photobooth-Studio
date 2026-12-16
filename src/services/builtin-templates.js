/**
 * Template bawaan yang digambar secara programatis (tidak butuh file gambar),
 * sehingga booth langsung bisa dipakai sebelum penyedia mengunggah frame sendiri.
 * Area slot dibuat transparan agar foto terlihat di bawah frame.
 */
import { LAYOUTS } from '../core/config.js';

const THEMES = {
  cream: { bg: '#f6efe4', ink: '#2b2118', accent: '#c4553a' },
  noir: { bg: '#141414', ink: '#f4f1ea', accent: '#e8b04b' },
  sage: { bg: '#e7ece3', ink: '#24321f', accent: '#5e7d4f' },
};

/** Definisi slot (piksel @300 DPI). */
const DEFS = [
  {
    id: 'builtin-strip-3',
    name: 'Strip Klasik — 3 Foto',
    layout: 'strip',
    theme: 'cream',
    slots: (() => {
      const m = 40, w = 520, hgt = 440, gap = 30, top = 60;
      return [0, 1, 2].map((i) => ({ x: m, y: top + i * (hgt + gap), w, h: hgt }));
    })(),
  },
  {
    id: 'builtin-strip-4',
    name: 'Strip Klasik — 4 Foto',
    layout: 'strip',
    theme: 'noir',
    slots: (() => {
      const m = 40, w = 520, hgt = 345, gap = 24, top = 50;
      return [0, 1, 2, 3].map((i) => ({ x: m, y: top + i * (hgt + gap), w, h: hgt }));
    })(),
  },
  {
    id: 'builtin-strip-land-4',
    name: 'Strip Landscape — 4 Foto',
    layout: 'strip',
    theme: 'sage',
    slots: [0, 1, 2, 3].map((i) => ({ x: 40, y: 50 + i * (293 + 24), w: 520, h: 293 })),
  },
  {
    id: 'builtin-4x6-land-2',
    name: '4×6 Landscape — 2 Foto',
    layout: 'single-portrait',
    theme: 'cream',
    slots: [
      { x: 60, y: 70, w: 1080, h: 608 },
      { x: 60, y: 718, w: 1080, h: 608 },
    ],
  },
  {
    id: 'builtin-4x6-land-3',
    name: '4×6 Landscape — 3 Foto',
    layout: 'single-portrait',
    theme: 'noir',
    slots: [0, 1, 2].map((i) => ({ x: 200, y: 60 + i * 480, w: 800, h: 450 })),
  },
  {
    id: 'builtin-grid-4',
    name: '4×6 Grid — 4 Foto',
    layout: 'single-portrait',
    theme: 'sage',
    slots: (() => {
      const m = 60, gap = 40, w = (1200 - m * 2 - gap) / 2, hgt = 640, top = 70;
      return [
        { x: m, y: top, w, h: hgt },
        { x: m + w + gap, y: top, w, h: hgt },
        { x: m, y: top + hgt + gap, w, h: hgt },
        { x: m + w + gap, y: top + hgt + gap, w, h: hgt },
      ];
    })(),
  },
  {
    id: 'builtin-polaroid-3',
    name: '4×6 Polaroid — 3 Foto',
    layout: 'single-portrait',
    theme: 'cream',
    slots: [
      { x: 70, y: 70, w: 1060, h: 900 },
      { x: 70, y: 1010, w: 515, h: 500 },
      { x: 615, y: 1010, w: 515, h: 500 },
    ],
  },
  {
    id: 'builtin-landscape-1',
    name: '6×4 Mendatar — 1 Foto',
    layout: 'single-landscape',
    theme: 'noir',
    slots: [{ x: 60, y: 60, w: 1680, h: 930 }],
  },
  {
    id: 'builtin-landscape-3',
    name: '6×4 Mendatar — 3 Foto',
    layout: 'single-landscape',
    theme: 'sage',
    slots: [
      { x: 60, y: 60, w: 1080, h: 930 },
      { x: 1170, y: 60, w: 570, h: 450 },
      { x: 1170, y: 540, w: 570, h: 450 },
    ],
  },
];

function drawOverlay(def, eventName, logo) {
  const { w, h } = LAYOUTS[def.layout].canvas;
  const t = THEMES[def.theme];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // Lubangi area slot
  for (const s of def.slots) ctx.clearRect(s.x, s.y, s.w, s.h);

  // Garis tipis di sekeliling slot
  ctx.strokeStyle = t.ink;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 3;
  for (const s of def.slots) ctx.strokeRect(s.x - 1.5, s.y - 1.5, s.w + 3, s.h + 3);
  ctx.globalAlpha = 1;

  // Area teks di bawah slot terakhir
  const lastBottom = Math.max(...def.slots.map((s) => s.y + s.h));
  const footerTop = lastBottom;
  const footerH = h - footerTop;
  let cx = w / 2;
  let cy = footerTop + footerH / 2;
  let maxW = w - 80;
  let titleSize = Math.min(footerH * 0.32, w * 0.075);

  // Logo usaha (opsional): ditumpuk di atas teks pada strip, di kiri teks pada layout lebar
  if (logo) {
    const ar = logo.naturalWidth / logo.naturalHeight;
    if (w < 1000) {
      const lh = Math.min(footerH * 0.36, (w * 0.5) / ar);
      const lw = lh * ar;
      ctx.drawImage(logo, cx - lw / 2, footerTop + footerH * 0.1, lw, lh);
      titleSize = Math.min(footerH * 0.2, w * 0.07);
      cy = footerTop + footerH * 0.1 + lh + (footerH * 0.9 - lh) / 2 - titleSize * 0.2;
    } else {
      const lh = footerH * 0.62;
      const lw = Math.min(lh * ar, w * 0.28);
      const realH = lw / ar;
      const gap = 40;
      const leftX = 80;
      ctx.drawImage(logo, leftX, cy - realH / 2, lw, realH);
      maxW = w - leftX - lw - gap - 80;
      cx = leftX + lw + gap + maxW / 2;
    }
  }

  const date = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.ink;
  ctx.font = `700 ${titleSize}px Georgia, 'Times New Roman', serif`;
  fitText(ctx, eventName.toUpperCase(), maxW, titleSize, (s) => `700 ${s}px Georgia, 'Times New Roman', serif`);
  ctx.fillText(eventName.toUpperCase(), cx, cy - titleSize * 0.35);

  ctx.fillStyle = t.accent;
  ctx.font = `500 ${titleSize * 0.42}px 'Segoe UI', Arial, sans-serif`;
  ctx.fillText(date, cx, cy + titleSize * 0.55);

  // Ornamen garis
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = 4;
  const lw = Math.min(160, w * 0.2);
  ctx.beginPath();
  ctx.moveTo(cx - lw / 2, cy + titleSize * 0.95);
  ctx.lineTo(cx + lw / 2, cy + titleSize * 0.95);
  ctx.stroke();

  return new Promise((r) => c.toBlob(r, 'image/png'));
}

function fitText(ctx, text, maxW, size, fontFn) {
  let s = size;
  ctx.font = fontFn(s);
  while (ctx.measureText(text).width > maxW && s > 10) {
    s -= 2;
    ctx.font = fontFn(s);
  }
}

/**
 * @param {string} eventName nama acara yang dicetak di footer
 * @param {HTMLImageElement|null} logo logo usaha (opsional)
 */
export async function buildBuiltinTemplates(eventName = 'Photobooth', logo = null) {
  return Promise.all(
    DEFS.map(async (d) => ({
      id: d.id,
      name: d.name,
      layout: d.layout,
      width: LAYOUTS[d.layout].canvas.w,
      height: LAYOUTS[d.layout].canvas.h,
      slots: d.slots.map((s) => ({ ...s })),
      background: '#ffffff',
      overlay: await drawOverlay(d, eventName, logo),
      builtin: true,
      enabled: true,
      createdAt: 0,
    })),
  );
}
