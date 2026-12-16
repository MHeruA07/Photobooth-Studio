import { $, h, downloadBlob, formatDate, timestampName } from '../../../core/utils.js';
import { LAYOUTS } from '../../../core/config.js';
import { galleryService } from '../../../services/gallery.service.js';
import { printService } from '../../../services/print.service.js';
import { confirmDialog } from '../../components/modal.js';

let ctx;
let urls = [];

async function render() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  const items = await galleryService.list();
  const host = $('#gallery');
  if (!items.length) {
    host.replaceChildren(h('p', { class: 'empty' }, 'Belum ada foto. Hasil sesi akan muncul di sini.'));
    return;
  }
  host.replaceChildren(...items.map((it) => {
    const url = URL.createObjectURL(it.sheet);
    urls.push(url);
    return h('figure', { class: 'g-item' },
      h('img', { src: url, alt: '', loading: 'lazy' }),
      h('figcaption', {},
        h('strong', {}, formatDate(it.createdAt)),
        h('span', { class: 'hint' }, `${it.templateName} · ${LAYOUTS[it.layout]?.label || it.layout} · dicetak ${it.printCount}×${it.media?.length ? ` · ${it.media.length} animasi/video` : ''}`),
        h('div', { class: 'btn-row' },
          h('button', {
            class: 'btn btn--sm',
            onclick: async () => {
              await printService.print(it.sheet, { copies: 1, layout: it.layout });
              await galleryService.incrementPrint(it.id);
              render();
            },
          }, 'Cetak ulang'),
          h('button', { class: 'btn btn--sm btn--ghost', onclick: () => downloadBlob(it.sheet, `${timestampName('photobooth')}.jpg`) }, 'Unduh'),
          ...(it.media || []).map((m) => h('button', {
            class: 'btn btn--sm btn--ghost',
            onclick: () => downloadBlob(m.blob, `${timestampName(m.kind === 'video' ? 'video' : 'animasi')}.${m.ext}`),
          }, m.kind === 'video' ? `⬇ Video ${m.ext.toUpperCase()}` : '⬇ GIF')),
          h('button', {
            class: 'btn btn--sm btn--ghost',
            onclick: async () => {
              if (await confirmDialog({ title: 'Hapus foto ini?', okText: 'Hapus', danger: true })) {
                await galleryService.remove(it.id);
                render();
              }
            },
          }, 'Hapus'),
        ),
      ),
    );
  }));
}

export default {
  async mount(c) {
    ctx = c;
    $('#gallery-clear').addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Hapus semua foto di galeri?', message: 'Tindakan ini tidak dapat dibatalkan.', okText: 'Hapus semua', danger: true })) {
        await galleryService.clear();
        ctx.toast('Galeri dikosongkan', 'success');
        render();
      }
    });
  },
  show: render,
};
