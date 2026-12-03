# Hasil pengujian GKP Monitor v2

Lingkungan: Node.js 22.16.0, Linux, Chromium headless. Bukti di `docs/test-evidence-v2/`.

## Hasil otomatis

- `npm test`: **46 lulus, 0 gagal**. Meliputi suite v1 yang dipertahankan, hyperlink XLSX dan tab dengan trailing space, Google metadata/readonly, 61 profil, 60 koordinat, unit kapasitas dan WhatsApp, identitas/mapping, persediaan mitra×gudang×komoditas, negatif dan total, idempotency/failure preservation, API/security/GeoJSON, parser koordinat dan proyeksi peta.
- `npm run check`: **30 modul lolos pemeriksaan sintaks**.
- `npm run coordinates:resolve`: **60 tersedia, 0 hyperlink pending, 1 sumber kosong**. Cache tidak diubah dan tidak perlu melakukan panggilan Maps pada seed yang sudah lengkap.
- 41 master monitoring tetap 41; 61 profil tidak ikut menjadi penyebut KPI.
- 14 profil gudang berkoordinat; satu label inventory Trucuk III terpisah tanpa pin/profile.
- 5 kontrol KPI dan 6 kontrol persediaan cocok dengan total sumber. 16 sel sisa negatif dipertahankan.

## Browser: 11 kelompok pemeriksaan

Dashboard asli; biodata/WA/kapasitas; inventory mitra dan dialog sumber; daftar/detail/filter gudang; negatif/HGL hanya masuk/Trucuk III; peta 60 entitas 58 posisi/filter/popup; zoom/pan/fit/offline; panel lama; lima route pada 390px; lima route pada 768px; navigasi drawer mobile. Tidak ada page error atau console error selain kegagalan tile jaringan yang memang diharapkan pada lingkungan ini. Screenshot disertakan.

**Metode:** kebijakan browser lingkungan ini memblokir navigasi langsung ke localhost. Harness Chromium memuat source JS/CSS yang sama, dengan jembatan fetch ke HTTP API lokal yang nyata. HTTP server/API diuji terpisah. Ini **bukan** klaim uji browser-ke-localhost E2E langsung. Tile peta eksternal tidak berhasil dimuat di lingkungan ini; fallback offline dan URL/atribusi/CSP/interaksi diuji, bukan gambar peta jalan online. Tidak ada lokasi pengguna yang diverifikasi secara fisik.

## Uji ekstraksi bersih

Lihat `test-evidence-v2/clean-extraction.json`: hasil menjalankan arsip yang diekstrak ke path baru (mengandung spasi), `npm run dev` tanpa npm install, first-boot database, endpoint aset/GeoJSON/inventory, suite pengujian, sintaks dan sumber byte-identical. Evidence dihasilkan dari paket ekstraksi, bukan inferensi dari source.

## Belum diuji live

- Google Spreadsheet akun pengguna, karena ID/kredensial tidak tersedia. Adapter telah diuji memakai mock realistis termasuk metadata hyperlink.
- WhatsApp/account validity; href yang benar diuji, pesan tidak dikirim.
- Peta dasar OSM online dan masing-masing tujuan Google Maps. Koordinat dari hasil resolver pengguna dimasukkan dengan provenance.
- PC Windows pengguna; tidak mengklaim Windows sudah dijalankan. BAT/command tetap disediakan untuk Node yang kompatibel.

## Perbaikan dari pemeriksaan UI

Marker ganda di Aneka Tani tertutup marker terdekat akibat stacking order setara. Diperbaiki dengan z-index marker gabungan lebih tinggi dan diverifikasi ulang melalui klik popup. Salah satu selector harness drawer mobile diperbaiki agar menunjuk tombol menu yang sebenarnya; bukan perubahan perilaku aplikasi.
