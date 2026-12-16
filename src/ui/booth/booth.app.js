/**
 * Aplikasi Booth (layar pengunjung).
 * Alur: Idle → Setup (frame, jumlah foto, timer) → Capture → Review → Result (cetak)
 */
import { LAYOUTS, PHOTO_FILTERS } from '../../core/config.js';
import { $, h, sleep, downloadBlob, timestampName } from '../../core/utils.js';
import { settingsService } from '../../services/settings.service.js';
import { cameraService } from '../../services/camera.service.js';
import { templateService } from '../../services/template.service.js';
import { composerService } from '../../services/composer.service.js';
import { printService } from '../../services/print.service.js';
import { galleryService } from '../../services/gallery.service.js';
import { soundService } from '../../services/sound.service.js';
import { toast } from '../components/toast.js';
import { pinDialog } from '../components/modal.js';
import { templatePreviewURL } from '../components/template-preview.js';
import { brandingService } from '../../services/branding.service.js';
import { animationService } from '../../services/animation.service.js';
import { openAnimationDialog } from '../components/animation-dialog.js';
import { openAdjustDialog } from '../components/adjust-dialog.js';

class BoothApp {
  settings = null;
  templates = [];
  session = this.#emptySession();
  #idleTimer = null;
  #captureAbort = false;
  #cameraReady = false;

  #emptySession() {
    return {
      template: null,
      shotCount: 0,
      countdown: 5,
      shots: [], // Blob[]
      shotURLs: [], // objectURL[]
      selected: [], // index foto terpilih untuk slot (urut)
      result: null, // { composed, sheet, layout }
      resultURL: '',
      galleryId: null,
      usedPhotos: [], // foto yang masuk ke frame (untuk animasi)
      adjust: [], // geser & zoom per slot { z, x, y }
      gradeOn: true, // auto color grading untuk sesi ini
      lives: [], // rekaman gerak per foto { frames, shutterIndex }
      usedLives: [],
      filter: 'normal',
      copies: 1,
    };
  }

  async init() {
    this.settings = await settingsService.load();
    // v1.4: tampilan pengambilan foto baru → pratinjau pas slot menjadi bawaan (sekali saja)
    if (!this.settings.guideMigrated) {
      this.settings = await settingsService.update({ guideMigrated: true, captureGuide: this.settings.captureGuide === 'off' ? 'off' : 'crop' });
    }
    soundService.enabled = this.settings.sound;
    await brandingService.load();
    await templateService.init();
    this.#applyBranding();
    document.body.dataset.screen = 'idle';
    this.current = 'idle';
    this.#bindEvents();
    this.#startIdleWatcher();
    await this.#startCamera();
    cameraService.watchDevices();
    cameraService.on('devicechange', () => this.#onDeviceChange());
    cameraService.on('disconnected', () => {
      this.#cameraReady = false;
      this.#showCameraAlert('Kamera terputus. Sambungkan kembali kamera — sistem akan mendeteksi otomatis.');
    });
    cameraService.on('warning', (m) => toast(m, 'warn'));
  }

  // ---------- Kamera ----------
  async #startCamera() {
    const video = $('#camera');
    if (!cameraService.isSecureContext) {
      this.#showCameraAlert('Akses kamera butuh http://localhost atau HTTPS. Jalankan lewat start-booth.bat / server.js.');
      return;
    }
    try {
      const info = await cameraService.start(video, {
        deviceId: this.settings.cameraId,
        resolution: this.settings.resolution,
      });
      video.classList.toggle('is-mirrored', this.settings.mirrorPreview);
      this.#cameraReady = true;
      this.#showCameraAlert('');
      console.info('[Booth] Kamera aktif:', info);
    } catch (err) {
      this.#cameraReady = false;
      this.#showCameraAlert(err.message);
    }
  }

  async #onDeviceChange() {
    if (!this.#cameraReady) {
      toast('Perangkat kamera berubah, mencoba menyambung…', 'info');
      await this.#startCamera();
    }
  }

  #showCameraAlert(msg) {
    const el = $('#idle-alert');
    el.hidden = !msg;
    el.textContent = msg ? `⚠ ${msg}` : '';
  }

  // ---------- Navigasi layar ----------
  show(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('is-active', s.id === `screen-${name}`));
    document.body.dataset.screen = name;
    this.current = name;
  }

  #applyBranding() {
    $('#idle-event').textContent = this.settings.eventName;
    $('#idle-welcome').textContent = this.settings.welcomeText;
    $('#idle-date').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    document.title = `${this.settings.eventName} — Photobooth`;

    // Logo usaha
    const url = brandingService.logoURL;
    const logo = $('#idle-logo');
    logo.hidden = !url;
    if (url) {
      logo.src = url;
      logo.className = `idle__logo idle__logo--${this.settings.logoSize}`;
    }
    // Jika ada logo & nama acara disembunyikan, logo menjadi identitas utama
    $('#idle-event').hidden = !!url && !this.settings.showEventName;
    const badge = $('#brand-badge');
    badge.hidden = !url || !this.settings.showLogoOnScreens;
    if (url) badge.src = url;
  }

  #bindEvents() {
    $('#btn-start').addEventListener('click', () => this.openSetup());
    $('#screen-idle').addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      this.openSetup();
    });
    document.querySelectorAll('[data-action="home"]').forEach((b) => b.addEventListener('click', () => this.reset()));
    $('#btn-admin').addEventListener('click', (e) => { e.stopPropagation(); this.#openAdmin(); });
    $('#btn-begin').addEventListener('click', () => this.beginCapture());
    $('#btn-cancel-capture').addEventListener('click', () => { this.#captureAbort = true; });
    $('#btn-restart').addEventListener('click', () => this.beginCapture());
    $('#btn-compose').addEventListener('click', () => this.composeResult());
    $('#btn-back-review').addEventListener('click', () => this.show('review'));
    $('#btn-print').addEventListener('click', () => this.print());
    $('#btn-download').addEventListener('click', () => this.download());
    $('#btn-grade').addEventListener('click', () => this.#toggleGrade());
    $('#btn-adjust').addEventListener('click', () => this.openAdjust());
    window.addEventListener('pb-update', () => { if (this.current === 'idle') location.reload(); });
    $('#btn-gif').addEventListener('click', () => this.openAnimation('gif'));
    $('#btn-video').addEventListener('click', () => this.openAnimation('video'));
    $('#btn-finish').addEventListener('click', () => this.#showThanks());
    $('#copies-minus').addEventListener('click', () => this.#setCopies(this.session.copies - 1));
    $('#copies-plus').addEventListener('click', () => this.#setCopies(this.session.copies + 1));
    window.addEventListener('resize', () => this.current === 'capture' && this.#layoutViewfinder(this.#curSlot));

    // Pintasan keyboard operator: Ctrl+Shift+A → admin
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') return this.#openAdmin();
      if (document.querySelector('.modal-overlay') || e.repeat) return;
      // Tombol jepret / clicker presentasi: Spasi, Enter, PageDown
      if (![' ', 'Enter', 'PageDown'].includes(e.key)) return;
      if (this.current === 'idle') { e.preventDefault(); this.openSetup(); }
      else if (this.current === 'setup') { e.preventDefault(); this.beginCapture(); }
      else if (this.current === 'review' && !$('#btn-compose').disabled) { e.preventDefault(); this.composeResult(); }
    });
  }

  async #openAdmin() {
    const pin = await pinDialog();
    if (pin === null) return;
    if (pin === String(this.settings.adminPin)) {
      cameraService.stop();
      sessionStorage.setItem('pb-admin', '1');
      location.href = 'admin.html';
    } else toast('PIN salah', 'error');
  }

  // ---------- Idle / kiosk ----------
  #startIdleWatcher() {
    const resetTimer = () => {
      clearTimeout(this.#idleTimer);
      const sec = Number(this.settings.idleTimeout) || 0;
      if (!sec) return;
      this.#idleTimer = setTimeout(() => {
        if (['setup', 'review', 'result'].includes(this.current)) this.reset();
      }, sec * 1000);
    };
    ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
  }

  reset() {
    this.#captureAbort = true;
    this.session.shotURLs.forEach((u) => URL.revokeObjectURL(u));
    if (this.session.resultURL) URL.revokeObjectURL(this.session.resultURL);
    this.session = this.#emptySession();
    if (window.__pbUpdateReady) return location.reload();
    this.show('idle');
  }

  // ---------- Setup ----------
  async openSetup() {
    if (!this.#cameraReady) {
      await this.#startCamera();
      if (!this.#cameraReady) return toast('Kamera belum siap. Hubungi operator.', 'error');
    }
    this.templates = await templateService.getAll({ includeDisabled: false });
    if (!this.templates.length) return toast('Belum ada template aktif. Tambahkan di Panel Admin.', 'error');

    this.session.countdown = this.settings.defaultCountdown;
    this.session.copies = Number(this.settings.defaultCopies) || 1;
    this.show('setup');
    await this.#renderTemplates();
    this.#selectTemplate(this.session.template?.id || this.templates[0].id);
  }

  async #renderTemplates() {
    const grid = $('#template-grid');
    grid.replaceChildren();
    for (const t of this.templates) {
      const img = h('img', { alt: t.name, loading: 'lazy' });
      const card = h('button', { class: 'template-card', dataset: { id: t.id }, onclick: () => this.#selectTemplate(t.id) },
        h('div', { class: `template-card__thumb template-card__thumb--${t.layout}` }, img),
        h('div', { class: 'template-card__body' },
          h('strong', {}, t.name),
          h('span', { class: 'template-card__meta' }, `${t.slots.length} foto · ${LAYOUTS[t.layout].label}`),
        ),
      );
      grid.append(card);
      templatePreviewURL(t, 360).then((u) => { img.src = u; });
    }
  }

  #selectTemplate(id) {
    const t = this.templates.find((x) => x.id === id) || this.templates[0];
    this.session.template = t;
    document.querySelectorAll('.template-card').forEach((c) => c.classList.toggle('is-selected', c.dataset.id === t.id));

    const opts = [...new Set([...this.settings.shotOptions.map(Number), t.slots.length])].filter((n) => n > 0).sort((a, b) => a - b);
    this.session.shotCount = t.slots.length;
    this.#renderChips('#shot-options', opts, this.session.shotCount, (v) => {
      this.session.shotCount = v;
      this.#updateSummary();
    }, (v) => (v === t.slots.length ? 'Pas' : ''));

    this.#renderChips('#countdown-options', this.settings.countdownOptions.map(Number), this.session.countdown, (v) => {
      this.session.countdown = v;
      this.#updateSummary();
    }, () => '', (v) => `${v} dtk`);
    this.#updateSummary();
  }

  #renderChips(sel, values, active, onPick, badgeFn = () => '', labelFn = (v) => String(v)) {
    const host = $(sel);
    host.replaceChildren(
      ...values.map((v) => h('button', {
        class: `chip ${v === active ? 'is-active' : ''}`,
        onclick: (e) => {
          host.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
          e.currentTarget.classList.add('is-active');
          onPick(v);
        },
      }, labelFn(v), badgeFn(v) ? h('small', { class: 'chip__badge' }, badgeFn(v)) : null)),
    );
  }

  #updateSummary() {
    const { template: t, shotCount, countdown } = this.session;
    const slots = t.slots.length;
    let hint = '';
    if (shotCount > slots) hint = `Frame ini memuat ${slots} foto. Setelah sesi, pilih ${slots} foto terbaik dari ${shotCount}.`;
    else if (shotCount < slots) hint = `Frame memuat ${slots} foto; ${shotCount} foto akan diulang mengisi semua slot.`;
    else hint = `Pas untuk ${slots} slot frame ini.`;
    $('#shot-hint').textContent = hint;
    $('#setup-summary').innerHTML =
      `<span>${shotCount}× jepret</span><span>${countdown} detik / foto</span><span>${LAYOUTS[t.layout].driverPaper === '4x6-2split' ? '2 strip 2×6' : '1 lembar 4×6'}</span>`;
  }

  // ---------- Capture ----------
  async beginCapture() {
    this.session.shots = [];
    this.session.shotURLs.forEach((u) => URL.revokeObjectURL(u));
    this.session.shotURLs = [];
    this.session.selected = [];
    this.session.lives = [];
    await this.#runCapture([...Array(this.session.shotCount).keys()]);
  }

  /** @param {number[]} indexes indeks foto yang diambil (untuk ambil ulang satuan) */
  async #runCapture(indexes) {
    this.#captureAbort = false;
    this.show('capture');
    const vf = $('#viewfinder');
    if (vf.srcObject !== cameraService.stream) vf.srcObject = cameraService.stream;
    vf.classList.toggle('is-mirrored', this.settings.mirrorPreview);
    vf.play?.().catch(() => {});
    $('#vf-freeze').hidden = true;
    this.#layoutViewfinder(indexes[0] ?? 0);
    const renderThumbs = (active = -1) => {
      const t = this.session.template;
      $('#capture-thumbs').replaceChildren(...Array.from({ length: this.session.shotCount }, (_, i) => {
        const slot = t?.slots[i % t.slots.length];
        const done = !!this.session.shotURLs[i];
        return h('div', {
          class: `thumb ${done ? 'is-done' : ''} ${i === active ? 'is-next' : ''}`,
          style: { '--ar': slot ? slot.w / slot.h : 1.5 },
        }, done ? h('img', { src: this.session.shotURLs[i], alt: '' }) : h('span', {}, i + 1));
      }));
      $('#capture-dots').replaceChildren(...Array.from({ length: this.session.shotCount }, (_, i) =>
        h('i', { class: this.session.shotURLs[i] ? 'is-done' : i === active ? 'is-now' : '' })));
    };
    renderThumbs(indexes[0]);

    for (let n = 0; n < indexes.length; n++) {
      const idx = indexes[n];
      $('#capture-progress').textContent = indexes.length === 1 && this.session.shots.length > 1
        ? `Ambil ulang foto ${idx + 1}`
        : `Foto ${idx + 1} dari ${this.session.shotCount}`;
      $('#vf-freeze').hidden = true;
      this.#layoutViewfinder(idx);
      renderThumbs(idx);

      this.#showPose(true);
      if (this.settings.liveEnabled) {
        cameraService.startLiveBuffer({
          fps: this.settings.liveFps, keepSeconds: this.settings.liveBefore, mirror: this.settings.mirrorCapture,
        });
        $('#live-dot').hidden = false;
      }
      const ok = await this.#countdown(this.session.countdown);
      this.#showPose(false);
      if (!ok) { cameraService.stopLiveBuffer(0, true); $('#live-dot').hidden = true; return this.#abortCapture(); }

      const blob = await this.#snap();
      if (this.settings.liveEnabled) {
        this.session.lives[idx] = await cameraService.stopLiveBuffer(this.settings.liveAfter * 1000);
        $('#live-dot').hidden = true;
      }
      if (this.session.shotURLs[idx]) URL.revokeObjectURL(this.session.shotURLs[idx]);
      this.session.shots[idx] = blob;
      this.session.shotURLs[idx] = URL.createObjectURL(blob);
      // Bekukan hasil jepretan di viewfinder agar peserta langsung melihat fotonya
      const fz = $('#vf-freeze');
      fz.src = this.session.shotURLs[idx];
      fz.hidden = false;
      renderThumbs(indexes[n + 1] ?? -1);

      if (n < indexes.length - 1) {
        await sleep(Math.max(this.settings.delayBetweenShots, 900));
        if (this.#captureAbort) return this.#abortCapture();
      }
    }
    await sleep(900);
    $('#vf-freeze').hidden = true;
    this.#openReview();
  }

  #abortCapture() {
    this.#countdownUI('');
    $('#vf-freeze').hidden = true;
    if (this.session.shots.filter(Boolean).length === this.session.shotCount) this.#openReview();
    else this.openSetup();
  }

  #countdownUI(text, restart = false) {
    const el = $('#countdown');
    $('#countdown-num').textContent = text;
    el.classList.toggle('is-on', text !== '');
    if (restart) {
      el.classList.remove('tick');
      void el.offsetWidth;
      el.classList.add('tick');
    }
  }

  async #countdown(sec) {
    for (let s = sec; s > 0; s--) {
      if (this.#captureAbort) { this.#countdownUI(''); return false; }
      this.#countdownUI(String(s), true);
      soundService.tick();
      await sleep(1000);
    }
    this.#countdownUI('');
    return !this.#captureAbort;
  }

  async #snap() {
    soundService.shutter();
    if (this.settings.flashEffect) {
      const f = $('#flash');
      f.classList.remove('is-on');
      void f.offsetWidth;
      f.classList.add('is-on');
    }
    return cameraService.capture({ mirror: this.settings.mirrorCapture });
  }

  /**
   * Ukuran viewfinder: mengikuti rasio slot (mode "crop" → yang terlihat = yang tercetak)
   * atau rasio kamera penuh (mode soft/slot dengan panduan di dalamnya).
   */
  #curSlot = 0;
  #layoutViewfinder(slotIndex = 0) {
    this.#curSlot = slotIndex;
    const stage = $('#capture-stage');
    const vf = $('#vf');
    const guide = $('#capture-ghost');
    const cam = $('#camera');
    const t = this.session.template;
    const mode = this.settings.captureGuide || 'crop';
    const camAr = cam.videoWidth ? cam.videoWidth / cam.videoHeight : 16 / 9;
    const slot = t?.slots[slotIndex % t.slots.length];
    const slotAr = slot ? slot.w / slot.h : camAr;
    const ar = mode === 'crop' ? slotAr : camAr;
    const W = stage.clientWidth, H = stage.clientHeight;
    let w = Math.min(W, H * ar), hgt = w / ar;
    if (hgt > H) { hgt = H; w = H * ar; }
    vf.style.width = `${Math.floor(w)}px`;
    vf.style.height = `${Math.floor(hgt)}px`;
    vf.dataset.mode = mode;

    if (mode === 'crop' || mode === 'off' || !slot) { guide.hidden = true; return; }
    // Panduan slot di dalam bingkai kamera penuh (persen, jadi ikut ukuran viewfinder)
    let gw = 1, gh = camAr / slotAr;
    if (gh > 1) { gh = 1; gw = slotAr / camAr; }
    Object.assign(guide.style, {
      left: `${(1 - gw) * 50}%`, top: `${(1 - gh) * 50}%`, width: `${gw * 100}%`, height: `${gh * 100}%`,
    });
    guide.classList.toggle('vf__guide--dim', mode === 'slot');
    guide.hidden = false;
  }

  #poseIdx = Math.floor(Math.random() * 100);
  #showPose(on) {
    const el = $('#pose-prompt');
    const list = this.settings.poseList || [];
    if (!on || !this.settings.posePrompts || !list.length) { el.textContent = ''; el.classList.remove('is-on'); return; }
    el.textContent = list[this.#poseIdx++ % list.length];
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
  }

  async #showThanks() {
    if (!this.settings.thankYouScreen) return this.reset();
    this.show('thanks');
    await sleep(3200);
    if (this.current === 'thanks') this.reset();
  }

  // ---------- Filter ----------
  #renderFilters() {
    const group = $('#filter-group');
    group.hidden = !this.settings.filtersEnabled;
    $('#filter-options').replaceChildren(...Object.entries(PHOTO_FILTERS).map(([id, f]) => h('button', {
      class: `chip ${id === this.session.filter ? 'is-active' : ''}`,
      onclick: () => this.#applyFilter(id),
    }, f.label)));
  }

  #gradeOpts() {
    return { enabled: this.session.gradeOn, strength: Number(this.settings.autoGradeStrength) || 70, wb: !!this.settings.autoGradeWB };
  }

  #renderOpts() {
    return { filter: this.session.filter, grade: this.#gradeOpts(), adjust: this.session.adjust };
  }

  #renderGradeToggle() {
    const on = this.session.gradeOn;
    const btn = $('#btn-grade');
    btn.textContent = `✨ Auto Warna: ${on ? 'Aktif' : 'Mati'}`;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
    $('#grade-group').hidden = !this.settings.showGradeToggle;
    $('#btn-adjust').hidden = !this.settings.allowAdjust;
  }

  async #toggleGrade() {
    this.session.gradeOn = !this.session.gradeOn;
    this.#renderGradeToggle();
    await this.#rerender();
  }

  async #applyFilter(id) {
    if (id === this.session.filter) return;
    this.session.filter = id;
    this.#renderFilters();
    await this.#rerender();
  }

  async openAdjust() {
    const { template, usedPhotos } = this.session;
    if (!usedPhotos.length) return;
    $('#btn-adjust').disabled = true;
    try {
      await openAdjustDialog({
        template, photos: usedPhotos, grade: this.#gradeOpts(), filter: this.session.filter, adjust: this.session.adjust,
        onApply: async (adj) => { this.session.adjust = adj; await this.#rerender(); },
      });
    } finally { $('#btn-adjust').disabled = false; }
  }

  /** Susun ulang hasil dengan opsi sesi terkini (antrian: permintaan terakhir selalu diproses). */
  async #rerender() {
    this.#rerenderPending = true;
    if (this.#filterBusy) return;
    this.#filterBusy = true;
    $('#result-loading').hidden = false;
    try {
      while (this.#rerenderPending) {
        this.#rerenderPending = false;
        const result = await composerService.render(this.session.template, this.session.usedPhotos, this.#renderOpts());
        this.session.result = result;
        if (this.session.resultURL) URL.revokeObjectURL(this.session.resultURL);
        this.session.resultURL = URL.createObjectURL(result.sheet);
        $('#result-img').src = this.session.resultURL;
        if (this.session.galleryId) await galleryService.updateResult(this.session.galleryId, { sheet: result.sheet, composed: result.composed, filter: this.session.filter });
      }
    } catch (err) {
      console.error(err);
      toast(`Gagal menyusun foto: ${err.message}`, 'error');
    } finally {
      this.#filterBusy = false;
      $('#result-loading').hidden = true;
    }
  }
  #filterBusy = false;
  #rerenderPending = false;

  // ---------- Review ----------
  #openReview() {
    const { template: t, shotCount } = this.session;
    const slots = t.slots.length;
    const selectMode = shotCount > slots;
    if (!this.session.selected.length || this.session.selected.length !== Math.min(slots, shotCount)) {
      this.session.selected = [...Array(Math.min(slots, shotCount)).keys()];
    }
    $('#review-title').textContent = selectMode ? `Pilih ${slots} Foto` : 'Tinjau Foto';
    $('#review-hint').textContent = selectMode
      ? `Ketuk foto untuk memilih/membatalkan. Urutan ketukan = urutan pada frame. Terpilih: ${this.session.selected.length}/${slots}`
      : (this.settings.allowRetake ? 'Kurang puas? Ketuk "Ambil Ulang" pada foto tertentu.' : '');
    this.show('review');
    this.#renderReview(selectMode);
  }

  #renderReview(selectMode) {
    const grid = $('#review-grid');
    const slots = this.session.template.slots.length;
    grid.replaceChildren(...this.session.shotURLs.map((url, i) => {
      const order = this.session.selected.indexOf(i);
      return h('figure', {
        class: `shot ${selectMode ? 'shot--selectable' : ''} ${order >= 0 && selectMode ? 'is-selected' : ''}`,
        onclick: selectMode ? () => this.#toggleSelect(i) : null,
      },
      h('img', { src: url, alt: `Foto ${i + 1}` }),
      selectMode && order >= 0 ? h('span', { class: 'shot__order' }, order + 1) : null,
      h('figcaption', {},
        h('span', {}, `#${i + 1}`),
        this.settings.allowRetake
          ? h('button', { class: 'btn btn--sm btn--ghost', onclick: (e) => { e.stopPropagation(); this.#runCapture([i]); } }, '↺ Ambil Ulang')
          : null,
      ));
    }));
    $('#btn-compose').disabled = selectMode && this.session.selected.length !== slots;
  }

  #toggleSelect(i) {
    const slots = this.session.template.slots.length;
    const sel = this.session.selected;
    const at = sel.indexOf(i);
    if (at >= 0) sel.splice(at, 1);
    else if (sel.length < slots) sel.push(i);
    else return toast(`Maksimal ${slots} foto. Batalkan pilihan lain dulu.`, 'warn');
    $('#review-hint').textContent = `Ketuk foto untuk memilih/membatalkan. Urutan ketukan = urutan pada frame. Terpilih: ${sel.length}/${slots}`;
    this.#renderReview(true);
  }

  // ---------- Result ----------
  async composeResult() {
    const { template: t, shots, shotCount } = this.session;
    const photos = shotCount > t.slots.length
      ? this.session.selected.map((i) => shots[i])
      : shots.filter(Boolean);

    this.show('result');
    $('#result-loading').hidden = false;
    $('#result-img').removeAttribute('src');

    try {
      this.session.filter = 'normal';
      this.session.adjust = [];
      this.session.gradeOn = !!this.settings.autoGrade;
      this.session.usedLives = shotCount > t.slots.length
        ? this.session.selected.map((i) => this.session.lives[i])
        : shots.map((_, i) => this.session.lives[i]).filter(Boolean).length === shots.filter(Boolean).length
          ? shots.map((_, i) => this.session.lives[i]) : [];
      this.#renderFilters();
      this.#renderGradeToggle();
      const result = await composerService.render(t, photos, this.#renderOpts());
      this.session.result = result;
      if (this.session.resultURL) URL.revokeObjectURL(this.session.resultURL);
      this.session.resultURL = URL.createObjectURL(result.sheet);
      $('#result-img').src = this.session.resultURL;
      $('#result-img').className = `is-${t.layout}`;
      $('#result-meta').textContent = `${t.name} · ${LAYOUTS[t.layout].label}`;
      this.#setCopies(this.session.copies);
      $('#btn-download').hidden = !this.settings.allowDownload;
      this.session.usedPhotos = photos;
      $('#anim-actions').hidden = !this.settings.animationEnabled || !this.settings.allowDownload;
      $('#btn-video').hidden = !animationService.videoFormat;
      soundService.success();

      if (this.settings.saveToGallery && this.session.galleryId) {
        await galleryService.updateResult(this.session.galleryId, { sheet: result.sheet, composed: result.composed, filter: 'normal' });
      } else if (this.settings.saveToGallery) {
        const item = await galleryService.add({
          sheet: result.sheet, composed: result.composed, layout: t.layout,
          templateId: t.id, templateName: t.name, shots: shotCount,
        });
        this.session.galleryId = item.id;
      }
      if (this.settings.autoPrint) this.print();
    } catch (err) {
      console.error(err);
      toast(`Gagal menyusun foto: ${err.message}`, 'error');
    } finally {
      $('#result-loading').hidden = true;
    }
  }

  #setCopies(n) {
    const max = Number(this.settings.maxCopies) || 4;
    this.session.copies = Math.max(1, Math.min(max, n));
    $('#copies-value').textContent = this.session.copies;
    // Strip: 1 lembar = 2 strip
    const isStrip = this.session.template?.layout === 'strip';
    $('#btn-print').textContent = isStrip
      ? `🖨 Cetak · ${this.session.copies * 2} strip`
      : `🖨 Cetak · ${this.session.copies} lembar`;
  }

  async print() {
    const r = this.session.result;
    if (!r) return;
    const btn = $('#btn-print');
    btn.disabled = true;
    toast('Mengirim ke printer…', 'info');
    try {
      await printService.print(r.sheet, { copies: this.session.copies, layout: r.layout });
      if (this.session.galleryId) await galleryService.incrementPrint(this.session.galleryId, this.session.copies);
      toast('Foto dikirim ke printer. Tunggu hasil cetak ±15 detik.', 'success', 5000);
    } catch (err) {
      toast(`Gagal mencetak: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  openAnimation(kind) {
    const { result, template, usedPhotos } = this.session;
    if (!result || !usedPhotos.length) return;
    openAnimationDialog({
      kind,
      lives: this.session.usedLives,
      filter: this.session.filter,
      grade: this.#gradeOpts(),
      adjust: this.session.adjust,
      template,
      photos: usedPhotos,
      composed: result.composed,
      settings: this.settings,
      onSaved: (media) => {
        if (this.session.galleryId) galleryService.attachMedia(this.session.galleryId, media);
      },
    });
  }

  download() {
    if (!this.session.result) return;
    downloadBlob(this.session.result.sheet, `${timestampName('photobooth')}.jpg`);
  }
}

const app = new BoothApp();
app.init().catch((err) => {
  console.error(err);
  toast(`Gagal memulai aplikasi: ${err.message}`, 'error', 8000);
});
window.__booth = app; // untuk debugging
