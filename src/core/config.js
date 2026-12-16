/**
 * Konfigurasi global aplikasi Photobooth.
 * Semua ukuran cetak dihitung pada 300 DPI (resolusi native HiTi P525L).
 */

export const APP = {
  name: 'Photobooth Studio',
  version: '1.4.0',
  dbName: 'photobooth-db',
  dbVersion: 1,
};

export const DPI = 300;

/** Ukuran kertas & format output (piksel @300 DPI). */
export const PAPER = {
  // Kertas fisik HiTi P525L: 4" x 6" (102 x 152 mm)
  SHEET_PORTRAIT: { w: 1200, h: 1800, inchW: 4, inchH: 6 },
  SHEET_LANDSCAPE: { w: 1800, h: 1200, inchW: 6, inchH: 4 },
  // Satu strip 2" x 6" (dicetak 2x berdampingan lalu dipotong printer: mode 4x6-2split)
  STRIP: { w: 600, h: 1800, inchW: 2, inchH: 6 },
};

/**
 * Jenis layout template.
 *  - single-portrait  : 1 frame penuh 4x6 tegak
 *  - single-landscape : 1 frame penuh 6x4 mendatar
 *  - strip            : 1 strip 2x6, otomatis digandakan menjadi 2 strip pada kertas 4x6 (2 split, cut)
 */
export const LAYOUTS = {
  'single-portrait': {
    label: '4×6 Tegak (1 frame)',
    canvas: PAPER.SHEET_PORTRAIT,
    sheet: PAPER.SHEET_PORTRAIT,
    driverPaper: '4x6',
  },
  'single-landscape': {
    label: '6×4 Mendatar (1 frame)',
    canvas: PAPER.SHEET_LANDSCAPE,
    sheet: PAPER.SHEET_LANDSCAPE,
    driverPaper: '4x6',
  },
  strip: {
    label: '2×6 Strip (4x6-2 split, dipotong)',
    canvas: PAPER.STRIP,
    sheet: PAPER.SHEET_PORTRAIT,
    driverPaper: '4x6-2split',
  },
};

/** Pengaturan bawaan (dapat diubah di Panel Admin, disimpan di IndexedDB). */
export const DEFAULT_SETTINGS = {
  eventName: 'Photobooth Studio',
  welcomeText: 'Sentuh layar untuk mulai berfoto',
  adminPin: '1234',

  // Kamera
  cameraId: '',
  resolution: '1920x1080',
  mirrorPreview: true,
  mirrorCapture: true,

  // Sesi foto
  shotOptions: [1, 2, 3, 4, 6, 8],
  countdownOptions: [3, 5, 10],
  defaultCountdown: 5,
  delayBetweenShots: 1500, // ms jeda setelah jepret sebelum hitung mundur berikutnya
  allowRetake: true,
  flashEffect: true,
  sound: true,

  // Cetak
  defaultCopies: 1,
  maxCopies: 4,
  autoPrint: false,
  allowDownload: true,
  saveToGallery: true,

  // Template
  disabledTemplates: [], // id template yang disembunyikan dari layar booth
  showBuiltinTemplates: true,

  // Branding (file logo disimpan terpisah oleh branding.service)
  logoSize: 'md', // sm | md | lg
  showEventName: true,
  showLogoOnScreens: true, // logo kecil di pojok layar sesi
  logoOnBuiltinTemplates: true, // logo dicetak pada template bawaan

  // Animasi & video
  animationEnabled: true,
  animationStyle: 'slideshow', // slideshow | stopmotion | reveal
  animationAspect: 'story', // story | portrait | square
  animationPhotoDuration: 1.2, // detik per foto
  gifWidth: 480,

  // Live Photo: rekam potongan gerak singkat di sekitar setiap jepretan
  liveEnabled: true,
  liveBefore: 1.2, // detik sebelum jepret
  liveAfter: 0.6, // detik sesudah jepret
  liveFps: 12,

  // Fitur interaktif
  filtersEnabled: true,
  posePrompts: true,
  poseList: [
    'Gaya peace ✌️', 'Ekspresi kaget 😲', 'Senyum lebar 😁', 'Pose keren 😎', 'Bentuk hati 🫶',
    'Saling rangkul 🤗', 'Gaya model 💃', 'Ekspresi lucu 🤪', 'Tunjuk kamera 👉', 'Lompat! 🦘',
  ],
  // Foto & warna
  captureGuide: 'crop', // crop = pratinjau sama persis dengan isi slot | soft = kamera penuh + garis putus-putus | slot = kamera penuh, luar slot digelapkan | off
  allowAdjust: true, // tombol "Atur Foto" (geser & zoom per foto) di layar hasil
  autoGrade: true, // color grading otomatis per foto
  autoGradeStrength: 70, // 0–100
  autoGradeWB: true, // ikut menyeimbangkan warna putih
  showGradeToggle: true, // tombol Auto Warna di layar hasil

  guideMigrated: false,
  thankYouScreen: true,

  // Kiosk
  idleTimeout: 90, // detik tanpa interaksi -> kembali ke layar awal
};

/** Preset ukuran animasi/video. */
export const ANIMATION_ASPECTS = {
  story: { label: 'Story 9:16 (1080×1920)', w: 1080, h: 1920 },
  portrait: { label: 'Portrait 4:5 (1080×1350)', w: 1080, h: 1350 },
  square: { label: 'Square 1:1 (1080×1080)', w: 1080, h: 1080 },
};

export const ANIMATION_STYLES = {
  slideshow: 'Slideshow — foto bergantian dengan zoom halus, ditutup hasil frame',
  stopmotion: 'Stop-motion — foto berganti cepat seperti flipbook',
  reveal: 'Reveal — frame terisi foto satu per satu',
  live: 'Live Photo — tiap foto "hidup" sesaat (gerak maju-mundur) lalu membeku',
  liveframe: 'Frame Hidup — semua foto di dalam frame bergerak bersamaan (ala koran sihir)',
};

/** Gaya yang membutuhkan rekaman gerak Live Photo. */
export const LIVE_STYLES = ['live', 'liveframe'];

/** Filter foto (CSS/canvas filter). Diterapkan saat menyusun hasil — foto asli tetap utuh. */
export const PHOTO_FILTERS = {
  normal: { label: 'Normal', css: 'none' },
  vivid: { label: 'Vivid', css: 'saturate(1.35) contrast(1.08)' },
  warm: { label: 'Hangat', css: 'sepia(0.22) saturate(1.2) brightness(1.03)' },
  cool: { label: 'Sejuk', css: 'saturate(0.95) hue-rotate(-12deg) brightness(1.03) contrast(1.02)' },
  vintage: { label: 'Vintage', css: 'sepia(0.55) contrast(0.92) brightness(1.05) saturate(0.85)' },
  bw: { label: 'Hitam Putih', css: 'grayscale(1) contrast(1.15)' },
  noir: { label: 'Noir', css: 'grayscale(1) contrast(1.45) brightness(0.92)' },
};

export const STORES = {
  TEMPLATES: 'templates',
  GALLERY: 'gallery',
  SETTINGS: 'settings',
};
