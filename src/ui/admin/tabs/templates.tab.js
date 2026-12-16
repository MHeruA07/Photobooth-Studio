import { $, h, downloadBlob } from '../../../core/utils.js';
import { LAYOUTS } from '../../../core/config.js';
import { templateService } from '../../../services/template.service.js';
import { templatePreviewURL } from '../../components/template-preview.js';
import { openSlotEditor } from '../../components/slot-editor.js';
import { confirmDialog } from '../../components/modal.js';

let ctx;

function renderSpec() {
  const spec = LAYOUTS[$('#tpl-layout').value];
  const { w, h: hh, inchW, inchH } = spec.canvas;
  $('#tpl-spec').innerHTML =
    `Ukuran file: <b>${w} × ${hh} px</b> (${inchW}" × ${inchH}" @ 300 DPI) · Kertas driver: <code>${spec.driverPaper}</code>` +
    (spec.driverPaper === '4x6-2split' ? ' · Strip otomatis digandakan menjadi 2 pada satu lembar 4×6.' : '') +
    ' · Beri jarak aman ±3 mm (35 px) dari tepi karena printer bisa sedikit memotong.';
}

async function handleFile(file) {
  if (!file) return;
  if (file.type !== 'image/png') return ctx.toast('Gunakan file PNG dengan area transparan.', 'error');
  try {
    const { template, warnings } = await templateService.createFromFile(file, {
      name: $('#tpl-name').value.trim(),
      layout: $('#tpl-layout').value,
    });
    warnings.forEach((w) => ctx.toast(w, 'warn', 7000));
    ctx.toast(`Template "${template.name}" ditambahkan — ${template.slots.length} slot terdeteksi`, 'success');
    $('#tpl-name').value = '';
    await render();
    // Langsung buka editor agar penyedia dapat memeriksa slot
    editTemplate(template);
  } catch (e) {
    ctx.toast(`Gagal mengunggah: ${e.message}`, 'error');
  }
}

async function editTemplate(tpl) {
  const result = await openSlotEditor(tpl);
  if (!result) return;
  const saved = await templateService.update(result);
  ctx.toast(tpl.builtin ? `Disimpan sebagai "${saved.name}"` : 'Template disimpan', 'success');
  render();
}

async function render() {
  const list = await templateService.getAll();
  const host = $('#tpl-list');
  host.replaceChildren(...list.map((t) => {
    const img = h('img', { alt: t.name });
    templatePreviewURL(t, 300).then((u) => { img.src = u; });
    return h('article', { class: `tpl-item ${t.enabled ? '' : 'is-disabled'}` },
      h('div', { class: 'tpl-item__thumb' }, img),
      h('div', { class: 'tpl-item__body' },
        h('strong', {}, t.name),
        h('span', { class: 'hint' }, `${LAYOUTS[t.layout].label} · ${t.slots.length} slot${t.builtin ? ' · bawaan' : ''}`),
        h('label', { class: 'switch switch--sm' },
          h('input', { type: 'checkbox', checked: t.enabled, onchange: async (e) => { await templateService.setEnabled(t.id, e.target.checked); render(); } }),
          h('span', {}, 'Tampil di booth')),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn btn--sm', onclick: () => editTemplate(t) }, 'Edit slot'),
          t.overlay ? h('button', { class: 'btn btn--sm btn--ghost', onclick: () => downloadBlob(t.overlay, `${t.name}.png`) }, 'Unduh PNG') : null,
          !t.builtin ? h('button', {
            class: 'btn btn--sm btn--ghost',
            onclick: async () => {
              if (await confirmDialog({ title: 'Hapus template?', message: t.name, okText: 'Hapus', danger: true })) {
                await templateService.remove(t.id);
                render();
              }
            },
          }, 'Hapus') : null,
        ),
      ),
    );
  }));
}

export default {
  async mount(c) {
    ctx = c;
    $('#tpl-layout').addEventListener('change', renderSpec);
    $('#tpl-file').addEventListener('change', (e) => { handleFile(e.target.files[0]); e.target.value = ''; });
    const drop = $('#tpl-drop');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));
    renderSpec();
  },
  show: render,
};
