/**
 * Dialog pembuat animasi (GIF) / video dari foto sesi.
 * Pengunjung memilih gaya & ukuran, melihat pratinjau, lalu mengunduh.
 */
import { h, downloadBlob, timestampName } from '../../core/utils.js';
import { ANIMATION_ASPECTS, ANIMATION_STYLES, LIVE_STYLES } from '../../core/config.js';
import { animationService } from '../../services/animation.service.js';

const STYLE_SHORT = { slideshow: 'Slideshow', stopmotion: 'Stop-motion', reveal: 'Reveal', live: '● Live Photo', liveframe: '● Frame Hidup' };
const ASPECT_SHORT = { story: '9:16', portrait: '4:5', square: '1:1' };

/**
 * @param {{kind: 'gif'|'video', template, photos: Blob[], composed: Blob, settings, onSaved?: (res) => void}} o
 */
export function openAnimationDialog({ kind, template, photos, composed, settings, onSaved, lives = [], filter = 'normal', grade = null, adjust = [] }) {
  const liveOK = animationService.hasLive(lives);
  const styles = Object.fromEntries(Object.entries(ANIMATION_STYLES).filter(([k]) => liveOK || !LIVE_STYLES.includes(k)));
  let style = styles[settings.animationStyle] ? settings.animationStyle : (liveOK ? 'live' : 'slideshow');
  let aspect = settings.animationAspect;
  let busy = false;
  let prepRef = null;
  let result = null;
  let resultURL = '';

  const isVideo = kind === 'video';
  const fmt = animationService.videoFormat;

  const preview = h('div', { class: 'anim__preview' }, h('p', { class: 'hint' }, 'Pilih gaya lalu tekan "Buat".'));
  const bar = h('div', { class: 'anim__bar' }, h('span'));
  const status = h('p', { class: 'anim__status' }, isVideo
    ? (fmt ? `Format: ${fmt.ext.toUpperCase()}` : 'Browser tidak mendukung perekaman video.')
    : 'Format: GIF animasi (berulang)');
  const btnMake = h('button', { class: 'btn btn--primary', onclick: make }, isVideo ? '🎬 Buat Video' : '🎞 Buat GIF');
  const btnDownload = h('button', { class: 'btn btn--accent', disabled: true, onclick: () => result && downloadBlob(result.blob, `${timestampName(isVideo ? 'video' : 'animasi')}.${result.ext}`) }, '⬇ Unduh');

  const chipRow = (values, current, label, onPick) => {
    const row = h('div', { class: 'chips chips--sm' });
    const render = (active) => row.replaceChildren(...Object.keys(values).map((k) => h('button', {
      class: `chip ${k === active ? 'is-active' : ''}`,
      title: values[k],
      onclick: () => { if (busy) return; onPick(k); render(k); },
    }, label[k])));
    render(current);
    return row;
  };

  async function make() {
    if (busy) return;
    if (isVideo && !fmt) return;
    busy = true;
    btnMake.disabled = true;
    btnDownload.disabled = true;
    bar.firstChild.style.width = '0%';
    bar.classList.add('is-on');
    status.textContent = 'Menyiapkan…';
    try {
      const prep = await animationService.prepare({
        template, photos, composed, lives, filter, grade, adjust, style, aspect, forGif: !isVideo, photoDuration: settings.animationPhotoDuration,
        watermarkOnFrame: !(template.builtin && settings.logoOnBuiltinTemplates),
      });
      prepRef = prep;
      const onProgress = (p) => {
        bar.firstChild.style.width = `${Math.round(p * 100)}%`;
        status.textContent = isVideo ? `Merekam video… ${Math.round(p * 100)}%` : `Menyusun GIF… ${Math.round(p * 100)}%`;
      };
      result = isVideo
        ? await animationService.recordVideo(prep, { onProgress })
        : await animationService.makeGIF(prep, { width: settings.gifWidth, onProgress });

      if (resultURL) URL.revokeObjectURL(resultURL);
      resultURL = URL.createObjectURL(result.blob);
      preview.replaceChildren(isVideo
        ? h('video', { src: resultURL, autoplay: true, loop: true, muted: true, playsinline: true, controls: true })
        : h('img', { src: resultURL, alt: 'Animasi' }));
      status.textContent = `Selesai · ${(result.blob.size / 1024 / 1024).toFixed(1)} MB · ${result.ext.toUpperCase()}`;
      btnDownload.disabled = false;
      onSaved?.({ ...result, kind, style, aspect });
    } catch (e) {
      console.error(e);
      status.textContent = `Gagal: ${e.message}`;
    } finally {
      prepRef?.dispose?.(); prepRef = null;
      busy = false;
      btnMake.disabled = false;
      bar.classList.remove('is-on');
    }
  }

  const close = () => {
    if (busy) return;
    overlay.remove();
    if (resultURL) URL.revokeObjectURL(resultURL);
  };

  const overlay = h('div', { class: 'modal-overlay' },
    h('div', { class: 'modal modal--anim' },
      h('div', { class: 'anim__head' },
        h('h3', { class: 'modal__title' }, isVideo ? 'Simpan sebagai Video' : 'Simpan sebagai Animasi GIF'),
        h('button', { class: 'btn btn--ghost btn--sm', onclick: close }, 'Tutup'),
      ),
      h('div', { class: 'anim__body' },
        preview,
        h('div', { class: 'anim__side' },
          h('h4', { class: 'label' }, 'Gaya'),
          chipRow(styles, style, STYLE_SHORT, (v) => { style = v; }),
          h('h4', { class: 'label' }, 'Ukuran'),
          chipRow(ANIMATION_ASPECTS, aspect, ASPECT_SHORT, (v) => { aspect = v; }),
          bar,
          status,
          h('div', { class: 'anim__actions' }, btnMake, btnDownload),
        ),
      ),
    ),
  );
  document.body.append(overlay);
}
