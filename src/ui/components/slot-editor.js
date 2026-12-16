/**
 * Editor slot foto visual: geser & ubah ukuran area foto di atas frame.
 * Koordinat disimpan dalam piksel template (300 DPI).
 */
import { h, blobToImage } from '../../core/utils.js';
import { LAYOUTS } from '../../core/config.js';
import { templateService } from '../../services/template.service.js';

export function openSlotEditor(template) {
  return new Promise(async (resolve) => {
    const tpl = { ...template };
    const overlayURL = template.overlay ? URL.createObjectURL(template.overlay) : '';
    let slots = tpl.slots.map((s) => ({ ...s }));
    let active = slots.length ? 0 : -1;

    const overlayImg = template.overlay ? await blobToImage(template.overlay) : null;
    const stage = h('div', { class: 'slot-stage' });
    const frame = h('div', { class: 'slot-frame', style: { aspectRatio: `${tpl.width} / ${tpl.height}` } });
    const layer = h('div', { class: 'slot-layer' });
    if (overlayURL) frame.append(h('img', { class: 'slot-overlay', src: overlayURL, alt: '' }));
    frame.append(layer);
    stage.append(frame);

    const list = h('div', { class: 'slot-list' });
    const nameInput = h('input', { class: 'input', value: tpl.name });

    const pct = (v, total) => `${(v / total) * 100}%`;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    function renderSlots() {
      layer.replaceChildren(...slots.map((s, i) => {
        const el = h('div', {
          class: `slot-box ${i === active ? 'is-active' : ''}`,
          style: { left: pct(s.x, tpl.width), top: pct(s.y, tpl.height), width: pct(s.w, tpl.width), height: pct(s.h, tpl.height) },
        }, h('span', { class: 'slot-box__num' }, i + 1), h('span', { class: 'slot-box__handle' }));
        el.addEventListener('pointerdown', (e) => startDrag(e, i, e.target.classList.contains('slot-box__handle') ? 'resize' : 'move'));
        return el;
      }));
      renderList();
    }

    function renderList() {
      list.replaceChildren(...slots.map((s, i) => {
        const num = (key) => h('input', {
          class: 'input input--num', type: 'number', value: Math.round(s[key]),
          onchange: (e) => { s[key] = Number(e.target.value) || 0; renderSlots(); },
        });
        return h('div', { class: `slot-row ${i === active ? 'is-active' : ''}`, onclick: () => { active = i; renderSlots(); } },
          h('strong', {}, `#${i + 1}`),
          h('label', {}, 'X', num('x')), h('label', {}, 'Y', num('y')),
          h('label', {}, 'L', num('w')), h('label', {}, 'T', num('h')),
          h('button', { class: 'btn btn--sm btn--ghost', title: 'Naikkan urutan', onclick: (e) => { e.stopPropagation(); move(i, -1); } }, '↑'),
          h('button', { class: 'btn btn--sm btn--ghost', title: 'Hapus', onclick: (e) => { e.stopPropagation(); slots.splice(i, 1); active = -1; renderSlots(); } }, '✕'),
        );
      }));
      if (!slots.length) list.append(h('p', { class: 'hint' }, 'Belum ada slot. Klik "Tambah slot" atau "Deteksi otomatis".'));
    }

    function move(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= slots.length) return;
      [slots[i], slots[j]] = [slots[j], slots[i]];
      active = j;
      renderSlots();
    }

    function startDrag(e, i, mode) {
      e.preventDefault();
      e.stopPropagation();
      active = i;
      const rect = frame.getBoundingClientRect();
      const k = tpl.width / rect.width;
      const s = slots[i];
      const start = { x: e.clientX, y: e.clientY, sx: s.x, sy: s.y, sw: s.w, sh: s.h };
      const onMove = (ev) => {
        const dx = (ev.clientX - start.x) * k;
        const dy = (ev.clientY - start.y) * k;
        if (mode === 'move') {
          s.x = clamp(start.sx + dx, 0, tpl.width - s.w);
          s.y = clamp(start.sy + dy, 0, tpl.height - s.h);
        } else {
          s.w = clamp(start.sw + dx, 40, tpl.width - s.x);
          s.h = clamp(start.sh + dy, 40, tpl.height - s.y);
        }
        s.x = Math.round(s.x); s.y = Math.round(s.y); s.w = Math.round(s.w); s.h = Math.round(s.h);
        renderSlots();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      renderSlots();
    }

    async function autoDetect() {
      if (!overlayImg) return;
      const c = document.createElement('canvas');
      c.width = tpl.width;
      c.height = tpl.height;
      c.getContext('2d').drawImage(overlayImg, 0, 0, tpl.width, tpl.height);
      slots = templateService.detectSlots(c);
      active = slots.length ? 0 : -1;
      renderSlots();
    }

    function addSlot() {
      const w = Math.round(tpl.width * 0.6), hh = Math.round(w * 0.75);
      slots.push({ x: Math.round((tpl.width - w) / 2), y: Math.round((tpl.height - hh) / 2), w, h: hh });
      active = slots.length - 1;
      renderSlots();
    }

    const close = (result) => {
      overlay.remove();
      if (overlayURL) URL.revokeObjectURL(overlayURL);
      resolve(result);
    };

    const overlay = h('div', { class: 'modal-overlay' },
      h('div', { class: 'modal modal--editor' },
        h('div', { class: 'editor__head' },
          h('div', {},
            h('h3', { class: 'modal__title' }, 'Editor Slot Foto'),
            h('p', { class: 'hint' }, `${LAYOUTS[tpl.layout].label} · ${tpl.width}×${tpl.height}px · Geser kotak untuk memindah, tarik sudut kanan-bawah untuk mengubah ukuran.`),
          ),
          h('button', { class: 'btn btn--ghost btn--sm', onclick: () => close(null) }, 'Tutup'),
        ),
        h('div', { class: 'editor__body' },
          stage,
          h('div', { class: 'editor__side' },
            h('label', { class: 'field' }, h('span', { class: 'label' }, 'Nama'), nameInput),
            h('div', { class: 'btn-row' },
              h('button', { class: 'btn btn--sm', onclick: addSlot }, '+ Tambah slot'),
              overlayImg ? h('button', { class: 'btn btn--sm', onclick: autoDetect }, '✨ Deteksi otomatis') : null,
            ),
            list,
            h('div', { class: 'editor__actions' },
              h('button', { class: 'btn btn--ghost', onclick: () => close(null) }, 'Batal'),
              h('button', {
                class: 'btn btn--primary',
                onclick: () => close({ ...template, name: nameInput.value.trim() || template.name, slots }),
              }, template.builtin ? 'Simpan sebagai salinan' : 'Simpan'),
            ),
          ),
        ),
      ),
    );
    document.body.append(overlay);
    renderSlots();
  });
}
