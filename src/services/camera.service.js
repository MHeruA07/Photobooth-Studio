/**
 * Layanan kamera: mendeteksi perangkat video yang terhubung (webcam USB,
 * kamera bawaan, capture card HDMI dari DSLR/mirrorless, dll), memantau
 * colok/cabut perangkat secara real-time, dan mengambil gambar resolusi penuh.
 */
import { EventBus } from '../core/event-bus.js';

class CameraService extends EventBus {
  stream = null;
  video = null;
  activeDeviceId = '';
  #watching = false;

  get isSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  get isSecureContext() {
    return window.isSecureContext;
  }

  /**
   * Daftar kamera yang terhubung. Jika label kosong (izin belum diberikan),
   * minta izin dulu agar nama perangkat terbaca.
   */
  async listDevices({ requestPermission = true } = {}) {
    if (!this.isSupported) return [];
    let devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const needLabels = devices.length && devices.every((d) => !d.label);
    if (requestPermission && (needLabels || devices.length === 0) && !this.stream) {
      try {
        const tmp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        tmp.getTracks().forEach((t) => t.stop());
        devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      } catch (err) {
        this.emit('error', this.#explain(err));
      }
    }
    return devices.map((d, i) => ({
      deviceId: d.deviceId,
      label: d.label || `Kamera ${i + 1}`,
      groupId: d.groupId,
    }));
  }

  /** Pantau colok/cabut kamera. Memicu event 'devicechange' dengan daftar terbaru. */
  watchDevices() {
    if (this.#watching || !this.isSupported) return;
    this.#watching = true;
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      const list = await this.listDevices({ requestPermission: false });
      this.emit('devicechange', list);
      // Jika kamera aktif tercabut
      if (this.activeDeviceId && !list.some((d) => d.deviceId === this.activeDeviceId)) {
        this.emit('disconnected', this.activeDeviceId);
      }
    });
  }

  /**
   * Mulai stream kamera ke elemen <video>.
   * @param {HTMLVideoElement} videoEl
   * @param {{deviceId?: string, resolution?: string}} opts
   */
  async start(videoEl, { deviceId = '', resolution = '1920x1080' } = {}) {
    this.stop();
    const [w, h] = resolution.split('x').map(Number);
    const constraints = {
      audio: false,
      video: {
        width: { ideal: w },
        height: { ideal: h },
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      },
    };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      // Fallback: perangkat yang dipilih tidak tersedia -> pakai kamera mana pun
      if (deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
        this.emit('warning', 'Kamera terpilih tidak ditemukan, memakai kamera lain yang tersedia.');
        return this.start(videoEl, { deviceId: '', resolution });
      }
      throw new Error(this.#explain(err));
    }
    const track = this.stream.getVideoTracks()[0];
    this.activeDeviceId = track.getSettings().deviceId || deviceId;
    track.addEventListener('ended', () => this.emit('disconnected', this.activeDeviceId));

    this.video = videoEl;
    videoEl.srcObject = this.stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await videoEl.play().catch(() => {});
    await this.#waitForFrame(videoEl);
    this.emit('started', this.info());
    return this.info();
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  info() {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return null;
    const s = track.getSettings();
    return { label: track.label, deviceId: s.deviceId, width: s.width, height: s.height, frameRate: s.frameRate };
  }

  /**
   * Ambil satu frame dari stream dengan resolusi asli sensor.
   * @returns {Promise<Blob>} JPEG
   */
  async capture({ mirror = true } = {}) {
    const v = this.video;
    if (!v || !v.videoWidth) throw new Error('Kamera belum siap.');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
  }

  // ---------- Live Photo ----------
  #live = null;

  /**
   * Mulai merekam frame kecil secara bergulir (ring buffer) untuk efek Live Photo.
   * Hanya N detik terakhir yang disimpan, sehingga memori tetap kecil.
   */
  startLiveBuffer({ fps = 12, keepSeconds = 1.2, width = 480, mirror = true } = {}) {
    this.stopLiveBuffer(0, true);
    const v = this.video;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round((v.videoHeight / v.videoWidth) * width);
    const ctx = c.getContext('2d');
    if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }

    const live = { frames: [], keep: Math.max(1, Math.round(keepSeconds * fps)), capped: false, timer: 0 };
    const grab = () => {
      if (!v.videoWidth) return;
      ctx.drawImage(v, 0, 0, c.width, c.height);
      live.frames.push(new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)));
      if (!live.capped && live.frames.length > live.keep) live.frames.shift();
    };
    grab();
    live.timer = setInterval(grab, 1000 / fps);
    this.#live = live;
  }

  /**
   * Panggil TEPAT saat jepret: lanjut merekam `afterMs`, lalu hentikan.
   * @returns {Promise<{frames: Blob[], shutterIndex: number}|null>}
   *   shutterIndex = indeks frame pada saat tombol jepret (titik "beku" Live Photo)
   */
  async stopLiveBuffer(afterMs = 600, discard = false) {
    const live = this.#live;
    if (!live) return null;
    this.#live = null;
    if (discard) { clearInterval(live.timer); return null; }
    live.capped = true; // frame sesudah jepret tidak membuang frame sebelum jepret
    const shutterIndex = Math.max(0, live.frames.length - 1);
    await new Promise((r) => setTimeout(r, afterMs));
    clearInterval(live.timer);
    const frames = await Promise.all(live.frames);
    return frames.every(Boolean) ? { frames, shutterIndex } : null;
  }

  #waitForFrame(v) {
    return new Promise((resolve) => {
      if (v.videoWidth) return resolve();
      const t = setTimeout(resolve, 4000);
      v.addEventListener('loadedmetadata', () => { clearTimeout(t); resolve(); }, { once: true });
    });
  }

  #explain(err) {
    const map = {
      NotAllowedError: 'Izin kamera ditolak. Izinkan akses kamera pada browser (ikon gembok di address bar).',
      NotFoundError: 'Tidak ada kamera yang terdeteksi. Periksa kabel USB / capture card.',
      NotReadableError: 'Kamera sedang dipakai aplikasi lain (Zoom, OBS, dll). Tutup aplikasi tersebut.',
      OverconstrainedError: 'Resolusi/kamera yang diminta tidak didukung perangkat.',
      SecurityError: 'Akses kamera diblokir. Jalankan lewat http://localhost atau HTTPS.',
    };
    return map[err?.name] || err?.message || 'Gagal mengakses kamera.';
  }
}

export const cameraService = new CameraService();
