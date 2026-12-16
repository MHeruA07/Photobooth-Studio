import { $, h } from '../../../core/utils.js';
import { ANIMATION_ASPECTS, ANIMATION_STYLES } from '../../../core/config.js';
import { animationService } from '../../../services/animation.service.js';
import { gradeService } from '../../../services/grade.service.js';
import { blobToImage, canvasToBlob } from '../../../core/utils.js';

const parseList = (str, min, max) =>
  [...new Set(str.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= min && n <= max))].sort((a, b) => a - b);

export default {
  async mount(ctx) {
    const fill = () => {
      const s = ctx.settings.get();
      $('#set-shots').value = s.shotOptions.join(', ');
      $('#set-countdowns').value = s.countdownOptions.join(', ');
      $('#set-default-countdown').value = s.defaultCountdown;
      $('#set-delay').value = s.delayBetweenShots;
      $('#set-retake').checked = s.allowRetake;
      $('#set-flash').checked = s.flashEffect;
      $('#set-sound').checked = s.sound;
    };
    fill();

    $('#session-save').addEventListener('click', async () => {
      const shotOptions = parseList($('#set-shots').value, 1, 12);
      const countdownOptions = parseList($('#set-countdowns').value, 1, 30);
      if (!shotOptions.length || !countdownOptions.length) return ctx.toast('Isi minimal satu opsi jumlah foto dan hitung mundur.', 'error');
      let defaultCountdown = Number($('#set-default-countdown').value) || countdownOptions[0];
      if (!countdownOptions.includes(defaultCountdown)) defaultCountdown = countdownOptions[0];
      await ctx.settings.update({
        shotOptions,
        countdownOptions,
        defaultCountdown,
        delayBetweenShots: Math.max(0, Number($('#set-delay').value) || 0),
        allowRetake: $('#set-retake').checked,
        flashEffect: $('#set-flash').checked,
        sound: $('#set-sound').checked,
      });
      fill();
      ctx.toast('Pengaturan sesi disimpan', 'success');
    });

    // ----- Foto & warna -----
    const fillPhoto = () => {
      const s = ctx.settings.get();
      $('#set-guide').value = s.captureGuide;
      $('#set-adjust').checked = s.allowAdjust;
      $('#set-grade').checked = s.autoGrade;
      $('#set-grade-strength').value = s.autoGradeStrength;
      $('#grade-strength-val').textContent = s.autoGradeStrength;
      $('#set-grade-wb').checked = s.autoGradeWB;
      $('#set-grade-toggle').checked = s.showGradeToggle;
    };
    fillPhoto();
    let testBlob = null;
    const refreshTest = async () => {
      if (!testBlob) return;
      const strength = Number($('#set-grade-strength').value);
      const wb = $('#set-grade-wb').checked;
      const img = await blobToImage(testBlob);
      const graded = await gradeService.graded(testBlob, img, { enabled: true, strength, wb });
      const show = async (el, src) => {
        const c = document.createElement('canvas');
        const k = Math.min(1, 420 / (src.naturalWidth || src.width));
        c.width = Math.round((src.naturalWidth || src.width) * k);
        c.height = Math.round((src.naturalHeight || src.height) * k);
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        if (el.src.startsWith('blob:')) URL.revokeObjectURL(el.src);
        el.src = URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9));
      };
      await show($('#grade-before'), img);
      await show($('#grade-after'), graded);
      $('#grade-test-pair').hidden = false;
    };
    $('#grade-test-file').addEventListener('change', (e) => { testBlob = e.target.files[0] || null; e.target.value = ''; refreshTest(); });
    $('#set-grade-strength').addEventListener('input', (e) => { $('#grade-strength-val').textContent = e.target.value; });
    $('#set-grade-strength').addEventListener('change', refreshTest);
    $('#set-grade-wb').addEventListener('change', refreshTest);
    $('#photo-save').addEventListener('click', async () => {
      await ctx.settings.update({
        captureGuide: $('#set-guide').value,
        allowAdjust: $('#set-adjust').checked,
        autoGrade: $('#set-grade').checked,
        autoGradeStrength: Number($('#set-grade-strength').value),
        autoGradeWB: $('#set-grade-wb').checked,
        showGradeToggle: $('#set-grade-toggle').checked,
      });
      fillPhoto();
      ctx.toast('Pengaturan foto & warna disimpan', 'success');
    });

    // ----- Live Photo & interaktif -----
    const fillLive = () => {
      const s = ctx.settings.get();
      $('#set-live').checked = s.liveEnabled;
      $('#set-live-before').value = s.liveBefore;
      $('#set-live-after').value = s.liveAfter;
      $('#set-filters').checked = s.filtersEnabled;
      $('#set-pose').checked = s.posePrompts;
      $('#set-pose-list').value = s.poseList.join('\n');
      $('#set-thanks').checked = s.thankYouScreen;
    };
    fillLive();
    $('#live-save').addEventListener('click', async () => {
      await ctx.settings.update({
        liveEnabled: $('#set-live').checked,
        liveBefore: Math.max(0.4, Math.min(3, Number($('#set-live-before').value) || 1.2)),
        liveAfter: Math.max(0.2, Math.min(2, Number($('#set-live-after').value) || 0.6)),
        filtersEnabled: $('#set-filters').checked,
        posePrompts: $('#set-pose').checked,
        poseList: $('#set-pose-list').value.split('\n').map((x) => x.trim()).filter(Boolean),
        thankYouScreen: $('#set-thanks').checked,
      });
      fillLive();
      ctx.toast('Pengaturan Live Photo & interaktif disimpan', 'success');
    });

    // ----- Animasi & video -----
    const opt = (v, label) => h('option', { value: v }, label);
    $('#set-anim-style').replaceChildren(...Object.entries(ANIMATION_STYLES).map(([k, v]) => opt(k, v)));
    $('#set-anim-aspect').replaceChildren(...Object.entries(ANIMATION_ASPECTS).map(([k, v]) => opt(k, v.label)));
    const fmt = animationService.videoFormat;
    $('#anim-support').textContent = fmt
      ? `Browser ini merekam video sebagai ${fmt.ext.toUpperCase()}.`
      : 'Browser ini tidak mendukung perekaman video; hanya GIF yang tersedia. Gunakan Chrome/Edge terbaru.';

    const fillAnim = () => {
      const s = ctx.settings.get();
      $('#set-anim-enabled').checked = s.animationEnabled;
      $('#set-anim-style').value = s.animationStyle;
      $('#set-anim-aspect').value = s.animationAspect;
      $('#set-anim-duration').value = s.animationPhotoDuration;
      $('#set-gif-width').value = String(s.gifWidth);
    };
    fillAnim();

    $('#anim-save').addEventListener('click', async () => {
      await ctx.settings.update({
        animationEnabled: $('#set-anim-enabled').checked,
        animationStyle: $('#set-anim-style').value,
        animationAspect: $('#set-anim-aspect').value,
        animationPhotoDuration: Math.max(0.3, Math.min(5, Number($('#set-anim-duration').value) || 1.2)),
        gifWidth: Number($('#set-gif-width').value) || 480,
      });
      fillAnim();
      ctx.toast('Pengaturan animasi disimpan', 'success');
    });
  },
};
