/** Utilitas umum. */

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Pembuat elemen DOM ringkas.
 * h('button', { class: 'btn', onclick: fn }, 'Teks')
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.95) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar'));
    img.src = src;
  });
}

export async function blobToImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    return img;
  } finally {
    // Revoke ditunda agar browser sempat mendekode
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function timestampName(prefix = 'photobooth') {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${prefix}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Gambar sumber ke area tujuan dengan mode "cover" (crop tengah, tanpa distorsi). */
export function drawCover(ctx, src, sw, sh, dx, dy, dw, dh) {
  const sr = sw / sh;
  const dr = dw / dh;
  let cx = 0, cy = 0, cw = sw, ch = sh;
  if (sr > dr) { cw = sh * dr; cx = (sw - cw) / 2; }
  else { ch = sw / dr; cy = (sh - ch) / 2; }
  ctx.drawImage(src, cx, cy, cw, ch, dx, dy, dw, dh);
}

/**
 * Area potong (crop) sumber untuk satu slot, dengan zoom & geser.
 * adj = { z: 1..4 (zoom), x: -1..1 (geser horizontal), y: -1..1 (geser vertikal) }
 * z=1, x=0, y=0 sama dengan "cover" tengah. x/y menggerakkan area potong melintasi sisa gambar.
 */
export function slotCrop(sw, sh, slot, adj = {}) {
  const z = Math.max(1, Math.min(4, Number(adj.z) || 1));
  const ar = slot.w / slot.h;
  let cw = sw, ch = sh;
  if (sw / sh > ar) cw = sh * ar; else ch = sw / ar;
  cw /= z; ch /= z;
  const tx = (sw - cw) / 2, ty = (sh - ch) / 2;
  const x = Math.max(-1, Math.min(1, Number(adj.x) || 0));
  const y = Math.max(-1, Math.min(1, Number(adj.y) || 0));
  const sx = Math.max(0, Math.min(sw - cw, sw / 2 + x * tx - cw / 2));
  const sy = Math.max(0, Math.min(sh - ch, sh / 2 + y * ty - ch / 2));
  return { sx, sy, sw: cw, sh: ch, tx, ty };
}

export function drawInSlot(ctx, src, sw, sh, slot, adj) {
  const c = slotCrop(sw, sh, slot, adj);
  ctx.drawImage(src, c.sx, c.sy, c.sw, c.sh, slot.x, slot.y, slot.w, slot.h);
}

/** Dimensi sumber gambar (Image, Canvas, ImageBitmap). */
export const dims = (s) => ({ w: s.naturalWidth || s.width, h: s.naturalHeight || s.height });
