/**
 * Dialog "Atur Foto": geser & zoom tiap foto di dalam slot frame.
 * Pratinjau memakai fungsi gambar yang sama dengan hasil akhir (WYSIWYG).
 */
import { h, blobToImage, slotCrop } from '../../core/utils.js';
import { composerService } from '../../services/composer.service.js';

const Z_MIN = 1, Z_MAX = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * @param {{template, photos: Blob[], grade, filter: string, adjust: object[], onApply: (adjust: object[]) => void}} o
 */
export async function openAdjustDialog({ template, photos, grade, filter, adjust = [], onApply }) {
  const slots = template.slots;
  const sources = await composerService.loadSources(photos, slots.length, grade);
  const overlayImg = template.overlay ? await blobToImage(template.overlay) : null;
  const adj = slots.map((_, i) => ({ z: 1, x: 0, y: 0, ...(adjust[i] || {}) }));
  let active = 0;

  const scale = Math.min(760 / template.height, 1000 / template.width, 1);
  const canvas = h('canvas', { class: 'adj__canvas', width: Math.round(template.width * scale), height: Math.round(template.height * scale) });
  const ctx = canvas.getContext('2d');

  function draw() {
    composerService.paint(ctx, template, sources, { filter, adjust: adj, overlayImg, scale });
    const s = slots[active];
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.strokeStyle = '#f0b44c';
    ctx.lineWidth = 6 / scale * 0.6;
    ctx.strokeRect(s.x, s.y, s.w, s.h);
    ctx.restore();
  }

  const toTemplate = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * template.width, y: ((e.clientY - r.top) / r.height) * template.height };
  };
  const hit = (pt) => {
    for (let i = slots.length - 1; i >= 0; i--) {
      const s = slots[i];
      if (pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h) return i;
    }
    return -1;
  };

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    const pt = toTemplate(e);
    const i = hit(pt);
    if (i < 0) return;
    e.preventDefault();
    active = i;
    canvas.setPointerCapture(e.pointerId);
    drag = { i, pt, start: { ...adj[i] } };
    sync();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pt = toTemplate(e);
    const { i, start } = drag;
    const slot = slots[i];
    const src = sources[i];
    const c = slotCrop(src.w, src.h, slot, start);
    const k = c.sw / slot.w; // piksel sumber per piksel template
    if (c.tx > 0.5) adj[i].x = clamp(start.x - ((pt.x - drag.pt.x) * k) / c.tx, -1, 1);
    if (c.ty > 0.5) adj[i].y = clamp(start.y - ((pt.y - drag.pt.y) * k) / c.ty, -1, 1);
    draw();
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const i = hit(toTemplate(e));
    if (i >= 0) active = i;
    setZoom(adj[active].z * (1 - e.deltaY * 0.0015));
  }, { passive: false });

  function setZoom(z) {
    adj[active].z = clamp(z, Z_MIN, Z_MAX);
    // Setelah zoom berubah, rentang geser berubah; nilai x/y tetap valid (di-clamp saat menggambar)
    sync();
  }
  function nudge(dx, dy) {
    const a = adj[active];
    a.x = clamp(a.x + dx, -1, 1);
    a.y = clamp(a.y + dy, -1, 1);
    draw();
  }

  const chips = h('div', { class: 'chips chips--sm' });
  const zoom = h('input', { type: 'range', min: Z_MIN * 100, max: Z_MAX * 100, step: 5, class: 'adj__range', oninput: (e) => setZoom(Number(e.target.value) / 100) });
  const zoomLabel = h('output', { class: 'adj__zoomval' });
  const hint = h('p', { class: 'hint' });

  function sync() {
    chips.replaceChildren(...slots.map((_, i) => h('button', {
      class: `chip ${i === active ? 'is-active' : ''}`,
      onclick: () => { active = i; sync(); },
    }, `Foto ${i + 1}`)));
    zoom.value = Math.round(adj[active].z * 100);
    zoomLabel.textContent = `${Math.round(adj[active].z * 100)}%`;
    const c = slotCrop(sources[active].w, sources[active].h, slots[active], adj[active]);
    const canH = c.tx > 0.5, canV = c.ty > 0.5;
    hint.textContent = canH || canV
      ? 'Seret foto di pratinjau untuk menggeser. Gulir/slider untuk zoom.'
      : 'Foto sudah pas mengisi slot. Perbesar (zoom) untuk bisa menggeser.';
    draw();
  }

  const arrow = (label, dx, dy) => h('button', { class: 'adj__arrow', 'aria-label': label, onclick: () => nudge(dx, dy) }, label);
  const close = (apply) => {
    overlay.remove();
    if (apply) onApply(adj.map((a) => ({ ...a })));
  };

  const overlay = h('div', { class: 'modal-overlay' },
    h('div', { class: 'modal modal--adjust' },
      h('div', { class: 'anim__head' },
        h('h3', { class: 'modal__title' }, 'Atur Foto'),
        h('button', { class: 'btn btn--ghost btn--sm', onclick: () => close(false) }, 'Batal'),
      ),
      h('div', { class: 'adj__body' },
        h('div', { class: 'adj__stage' }, canvas),
        h('div', { class: 'adj__side' },
          h('h4', { class: 'label' }, 'Pilih foto'),
          chips,
          h('h4', { class: 'label' }, 'Zoom'),
          h('div', { class: 'adj__zoomrow' },
            h('button', { class: 'stepper__btn', onclick: () => setZoom(adj[active].z - 0.1) }, '−'),
            zoom, zoomLabel,
            h('button', { class: 'stepper__btn', onclick: () => setZoom(adj[active].z + 0.1) }, '+'),
          ),
          h('h4', { class: 'label' }, 'Geser'),
          h('div', { class: 'adj__pad' },
            h('span'), arrow('▲', 0, -0.12), h('span'),
            arrow('◀', -0.12, 0), h('button', { class: 'adj__arrow adj__arrow--c', title: 'Tengah', onclick: () => { adj[active].x = 0; adj[active].y = 0; draw(); } }, '●'), arrow('▶', 0.12, 0),
            h('span'), arrow('▼', 0, 0.12), h('span'),
          ),
          hint,
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn--sm btn--ghost', onclick: () => { adj[active] = { z: 1, x: 0, y: 0 }; sync(); } }, 'Reset foto ini'),
            h('button', { class: 'btn btn--sm btn--ghost', onclick: () => { const z = adj[active].z; adj.forEach((a) => { a.z = z; }); sync(); } }, 'Samakan zoom'),
            h('button', { class: 'btn btn--sm btn--ghost', onclick: () => { adj.forEach((_, i) => { adj[i] = { z: 1, x: 0, y: 0 }; }); sync(); } }, 'Reset semua'),
          ),
          h('div', { class: 'adj__actions' }, h('button', { class: 'btn btn--primary btn--block', onclick: () => close(true) }, '✓ Terapkan')),
        ),
      ),
    ),
  );
  document.body.append(overlay);
  sync();
}
