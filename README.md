# Photobooth Studio

Sistem photobooth berbasis web yang berjalan **offline** di laptop/PC booth, dan bisa **dipublish online** (HTTPS) bila diperlukan. Dioptimalkan untuk printer foto **HiTi P525L** — kertas 4" × 6" (102 × 152 mm) untuk 1 frame, atau **4x6-2 split** (dua strip 2" × 6", dipotong otomatis).

## Fitur

| Area | Fitur |
|---|---|
| Kamera | Deteksi otomatis semua kamera (webcam USB, kamera bawaan, capture card HDMI dari DSLR/mirrorless); pemantauan colok/cabut real-time; pilih resolusi (HD–4K); cermin pratinjau/hasil; uji jepret |
| Sesi foto | Pengunjung memilih frame, **jumlah pengambilan foto** (mis. 1/2/3/4/6/8) dan **durasi hitung mundur** (mis. 3/5/10 dtk); panduan bingkai crop di layar; efek flash & suara; ambil ulang per foto; pilih foto terbaik bila jepretan > slot |
| Template | 6 template bawaan + **unggah PNG transparan oleh penyedia**; area transparan **terdeteksi otomatis** jadi slot; editor slot visual (geser, ubah ukuran, urutan) |
| Cetak | Output 300 DPI tepat ukuran: 1200×1800 px (4×6) — strip 600×1800 otomatis digandakan jadi 2 strip; template mendatar otomatis diputar; jumlah cetak; mode cetak tanpa dialog (kiosk) |
| Branding | **Logo usaha** diunggah dari admin → tampil di halaman utama (3 ukuran), pojok layar sesi, template bawaan, dan watermark video/GIF |
| Animasi & video | Dari foto sesi: **GIF animasi** dan **video MP4/WebM**; gaya Slideshow / Stop-motion / Reveal; ukuran 9:16, 4:5, 1:1 |
| Live Photo | Tiap jepretan merekam gerak ±1,8 detik (1,2 dtk sebelum + 0,6 dtk sesudah). Dipakai gaya **Live Photo** (klip diputar lalu membeku di momen jepret, lencana LIVE) dan **Frame Hidup** (semua slot frame bergerak bersamaan, loop mulus) untuk GIF & video |
| Atur Foto | Di layar hasil: **geser & zoom tiap foto** di dalam slot frame (seret, slider, atau tombol panah) — pratinjau sama persis dengan hasil cetak. Template bawaan landscape (16:9) tersedia |
| Auto Warna | **Color grading otomatis per foto** (keseimbangan putih, levels, kecerahan, kontras, vibrance). Bisa aktif/nonaktif di admin dan lewat tombol di layar hasil; kekuatan 0–100% |
| Galeri | Semua hasil tersimpan lokal: cetak ulang, unduh foto + GIF/video, hapus, statistik |
| Sistem | PIN admin, nama acara, auto-reset saat idle, ekspor/impor pengaturan, PWA offline |

## Menjalankan (offline)

> Browser hanya mengizinkan akses kamera di `http://localhost` atau `https://`. Karena itu aplikasi **tidak bisa dibuka dengan klik dua kali index.html** — jalankan lewat server lokal yang sudah disediakan.

1. Pasang **Node.js** (sekali saja): https://nodejs.org
2. Windows: klik dua kali **`start-booth.bat`** → browser terbuka di `http://localhost:8080`.
   Linux/macOS: `./start-booth.sh` atau `npm start`.
3. Untuk acara: pakai **`start-kiosk.bat`** → Chrome layar penuh + **cetak langsung tanpa dialog** ke printer default.
4. Panel admin: ikon ⚙ di pojok kanan atas layar awal, atau `Ctrl+Shift+A`. **PIN bawaan: `1234`** (segera ganti di tab Sistem).

Tanpa Node.js? Jika Python terpasang: `python -m http.server 8080`, lalu buka `http://localhost:8080`.

Setelah dibuka sekali, aplikasi tersimpan di cache (Service Worker) sehingga tetap jalan tanpa internet.

## Publish online

Folder ini adalah situs statis — upload apa adanya ke hosting **HTTPS** mana pun: GitHub Pages, Netlify, Vercel, Cloudflare Pages, atau hosting sekolah/kantor. Tidak perlu build. Catatan:
- Data (template, galeri, pengaturan) tersimpan di **browser masing-masing perangkat** (IndexedDB), bukan di server. Gunakan *Ekspor/Impor pengaturan* untuk memindahkan konfigurasi.
- Setiap rilis baru, naikkan `CACHE_VERSION` di `sw.js` agar cache offline diperbarui.

## Pengaturan printer HiTi P525L

1. Instal driver HiTi P525L terbaru, jadikan **printer default**.
2. *Printing Preferences* → **Paper Size**:
   - Template 4×6 / 6×4 → **`4x6`**
   - Template strip → **`4x6-2split`** (printer memotong jadi 2 strip 2×6)
3. Orientasi **Portrait** (template mendatar sudah diputar otomatis oleh sistem), aktifkan borderless bila ada.
4. Dialog cetak Chrome (jika tidak memakai kiosk): Margin **None**, Scale **Default/100%**.
5. Jika acara memakai strip dan 4×6 bergantian: tambahkan printer kedua di Windows dengan driver yang sama, lalu set default kertas berbeda di masing-masing.

Gunakan tombol **Uji 4×6** / **Uji 2 strip** di tab *Cetak* untuk memeriksa posisi & garis potong sebelum acara.

## Foto landscape, Atur Foto, dan Auto Warna

- **Layar pengambilan foto (v1.4):** viewfinder berbingkai dengan latar blur, hitung mundur berbentuk cincin, saran pose di dalam bingkai, hasil jepretan dibekukan sesaat, dan strip thumbnail yang mengikuti rasio slot. Mode bawaan *Pratinjau pas slot* (yang terlihat = yang tercetak). Bisa diubah di Admin → Sesi Foto → *Foto & warna* (pas slot / kamera penuh + garis putus-putus / gelapkan di luar slot / tanpa panduan).
- Foto hasil yang melayang di layar utama sudah dihapus di v1.4.
- **Slot landscape:** foto kamera berbentuk 16:9. Slot yang hampir 16:9 (mis. template *Strip Landscape — 4 Foto*, *4×6 Landscape — 2/3 Foto*, *6×4 Mendatar*) menampilkan hampir seluruh foto. Untuk template sendiri, buat lubang foto berbentuk landscape.
- **Atur Foto:** tombol di layar hasil. Pilih foto → seret untuk menggeser, slider/tombol +/− untuk zoom (100–400%). "Samakan zoom" dan "Reset" tersedia. Perubahan ikut ke cetakan, galeri, GIF, dan video. Bisa disembunyikan dari admin.
- **Auto Warna:** dihitung per foto dari histogramnya; foto asli tidak diubah. Aktif/nonaktif & kekuatan diatur di admin (ada uji sebelum/sesudah dengan foto contoh); tombol di layar hasil memungkinkan mematikannya per sesi. Koreksi sengaja lembut (batas ±10% keseimbangan putih, ±25% kecerahan).
- **Pembaruan aplikasi:** setelah mengganti file dengan versi baru, booth memuat versi baru otomatis saat kembali ke layar awal.
- **Saran pose tidak terlihat?** Pada Windows dengan "Animation effects" dimatikan, versi lama menyembunyikannya; sudah diperbaiki di v1.3.

## Logo usaha

Admin → **Logo & Branding** → unggah logo (PNG transparan disarankan; JPG/WEBP/SVG juga bisa, maks 10 MB).
- Ukuran logo di halaman utama: Kecil / Sedang / Besar; nama acara bisa disembunyikan agar logo jadi identitas utama.
- Opsional: logo kecil di pojok layar sesi & hasil, dan logo tercetak di footer template bawaan.
- Template unggahan sendiri tidak diubah — sertakan logo langsung di desain PNG-nya.
- Logo tidak ikut di file *Ekspor pengaturan*; unggah ulang di perangkat lain.

## Animasi GIF & video

Di layar hasil, pengunjung menekan **🎞 Animasi GIF** atau **🎬 Video**, memilih gaya & ukuran, lalu **Unduh**. File juga tersimpan di galeri admin.

| Gaya | Isi |
|---|---|
| Slideshow | Foto bergantian dengan crossfade & zoom halus, ditutup hasil frame |
| Stop-motion | Foto berganti cepat seperti flipbook (3× putaran), ditutup hasil frame |
| Reveal | Frame terisi foto satu per satu dengan kilatan flash |
| Live Photo | Tiap foto diputar dari rekaman geraknya, lalu membeku dengan kilatan lembut |
| Frame Hidup | Seluruh foto di dalam frame bergerak (maju-mundur) — GIF-nya berulang mulus |

Gaya Live hanya muncul jika sesi punya rekaman gerak (diaktifkan di Admin → Sesi Foto). Filter yang dipilih ikut ke semua animasi.

- Video direkam di browser: **MP4 (H.264)** di Chrome/Edge versi baru, selain itu **WebM**. Durasi ±5–12 detik, 1080 px.
- GIF dibuat offline (pustaka `gifenc`, MIT) — lebar 360/480/640 px, berulang terus, cocok untuk WhatsApp/Instagram.
- Pengaturan bawaan (gaya, ukuran, durasi per foto, lebar GIF, aktif/nonaktif) di Admin → **Sesi Foto**. Tombol muncul hanya jika *Tampilkan tombol unduh* aktif.

## Membuat template frame (untuk penyedia)

| Layout | Ukuran PNG | Hasil cetak |
|---|---|---|
| Strip 2×6 | **600 × 1800 px** | 2 strip identik di 1 lembar 4×6, dipotong |
| 4×6 Tegak | **1200 × 1800 px** | 1 lembar |
| 6×4 Mendatar | **1800 × 1200 px** | 1 lembar (diputar saat cetak) |

- Format **PNG** dengan **area foto transparan** (dilubangi). Sistem mendeteksi lubang-lubang itu sebagai slot dan mengurutkannya atas→bawah, kiri→kanan.
- Simpan elemen penting minimal **35 px (±3 mm)** dari tepi.
- Setelah unggah, editor slot terbuka otomatis — periksa, geser, atau tambah slot manual bila perlu.
- Contoh siap uji ada di folder `samples/`.

**Jumlah foto vs jumlah slot:** jika pengunjung memilih jepretan lebih banyak dari slot, mereka diminta memilih foto terbaik (urutan ketukan = urutan di frame). Jika lebih sedikit, foto diulang mengisi slot.

## Struktur proyek

```
photobooth/
├── index.html                  # Layar booth (pengunjung)
├── admin.html                  # Panel admin (penyedia/operator)
├── sw.js                       # Service worker — cache offline
├── manifest.webmanifest        # PWA manifest
├── server.js                   # Server lokal tanpa dependensi
├── start-booth.bat / .sh       # Jalankan server + buka browser
├── start-kiosk.bat             # Chrome kiosk + cetak tanpa dialog
├── package.json
├── assets/
│   ├── css/  base.css · booth.css · admin.css
│   └── icons/icon.svg
├── samples/                    # Contoh frame PNG (strip, 4x6, 6x4)
└── src/
    ├── core/                   # Fondasi, tanpa ketergantungan UI
    │   ├── config.js           # Ukuran kertas, layout, pengaturan bawaan
    │   ├── storage.js          # Wrapper IndexedDB
    │   ├── event-bus.js
    │   └── utils.js
    ├── services/               # Logika bisnis
    │   ├── camera.service.js   # Deteksi & kontrol kamera
    │   ├── template.service.js # CRUD template + deteksi slot otomatis
    │   ├── builtin-templates.js
    │   ├── composer.service.js # Susun foto → frame → lembar 4x6
    │   ├── print.service.js    # Cetak 4x6 tanpa margin
    │   ├── gallery.service.js
    │   ├── settings.service.js
    │   ├── sound.service.js
    │   ├── grade.service.js     # Auto color grading
    │   ├── branding.service.js  # Logo usaha
    │   └── animation.service.js # GIF & video dari foto sesi
    ├── vendor/gifenc.esm.js    # Encoder GIF (MIT), disertakan agar offline
    ├── ui/
    │   ├── components/         # toast, modal/PIN, slot-editor, template-preview, animation-dialog, adjust-dialog
    │   ├── booth/booth.app.js  # Alur layar booth
    │   └── admin/
    │       ├── admin.app.js    # Shell admin & navigasi
    │       └── tabs/           # dashboard, camera, branding, templates, session, print, gallery, system
    └── pwa/register-sw.js
```

Alur data: `camera.service` → foto (Blob) → `composer.service` (slot template + overlay) → lembar 1200×1800 → `print.service` / `gallery.service`.

## Tips operasional

- Kamera DSLR/mirrorless: sambungkan HDMI → **capture card USB** (muncul sebagai webcam), atau gunakan software webcam bawaan pabrikan.
- Matikan sleep/screensaver laptop dan notifikasi Windows selama acara.
- Kamera dipakai aplikasi lain (Zoom/OBS) akan menyebabkan error "kamera sedang dipakai".
- Browser yang didukung: Chrome / Edge terbaru (direkomendasikan untuk kiosk-printing).
