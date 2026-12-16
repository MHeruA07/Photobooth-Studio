/** Pratinjau template dengan slot bernomor (untuk kartu pilihan & admin). */
import { blobToImage, canvasToBlob } from '../../core/utils.js';

const cache = new Map();

export async function templatePreviewURL(tpl, maxSize = 480) {
  const key = `${tpl.id}:${tpl.slots.map((s) => `${s.x},${s.y},${s.w},${s.h}`).join('|')}:${maxSize}:${tpl.overlay?.size || 0}`;
  if (cache.has(key)) return cache.get(key);

  const scale = Math.min(maxSize / tpl.width, maxSize / tpl.height);
  const c = document.createElement('canvas');
  c.width = Math.round(tpl.width * scale);
  c.height = Math.round(tpl.height * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  tpl.slots.forEach((s, i) => {
    const x = s.x * scale, y = s.y * scale, w = s.w * scale, h = s.h * scale;
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#c9ced6');
    g.addColorStop(1, '#9aa3af');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = `700 ${Math.max(12, Math.min(w, h) * 0.28)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + w / 2, y + h / 2);
  });

  if (tpl.overlay) {
    const ov = await blobToImage(tpl.overlay);
    ctx.drawImage(ov, 0, 0, c.width, c.height);
  }

  const url = URL.createObjectURL(await canvasToBlob(c, 'image/png'));
  cache.set(key, url);
  return url;
}
