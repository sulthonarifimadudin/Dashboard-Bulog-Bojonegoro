> **Arsip v1.** Dokumen ini mencatat rancangan/bukti versi awal. Untuk implementasi dan snapshot terbaru lihat README.md, REVISI_V2.md dan HASIL_PENGUJIAN_V2.md.

# Hasil pengujian paket lokal

Tanggal verifikasi: 5 November 2026. Lingkungan: Linux, Node.js v22.16.0, Chromium headless.

## Otomatis Node

`npm test`: **19 lulus, 0 gagal**. `npm run check`: **21 file JavaScript/MJS lulus pemeriksaan sintaks**.

Pengujian mencakup angka Indonesia/eksponen/zero/blank/error, penjumlahan desimal, identitas tanpa fuzzy, cached values Excel aktual, 41 mitra, total kontrol, header berubah, duplikasi, sel error/total parsial, empat identitas detail, baris TOTAL bergeser, cakupan wajib parsial, pemetaan range Google, CSV injection, idempotensi SQLite, retensi snapshot saat gagal, overlap, keamanan Host/Origin/API, JWT read-only dan batchGet melalui respons simulasi.

Lihat `test-evidence/node-tests.txt` dan `syntax-check.txt`. Nilai kontrol mengikuti **snapshot Excel yang disertakan**, bukan data live yang akan berubah.

## UI Chromium

Delapan kelompok uji berhasil, tanpa page error atau console error:

1. Enam kartu, dua panel target, angka aktual, dan dua kartu kekurangan kosong.
2. Grafik semua 41 mitra dan empty state untuk metrik yang belum dipetakan.
3. Pencarian, detail mitra, tabel gudang, asal sel, dan angka pembanding.
4. Empat kebutuhan belum dipetakan muncul pada panel kualitas.
5. Panduan koneksi, log ETL, dan validasi konfigurasi Google kosong.
6. Modal asal angka, Escape, satuan kg/ton.
7. Tombol sinkronisasi dan hasil tidak berubah/idempotent.
8. Viewport 390 px tanpa overflow halaman, navigasi mobile; tabel mempunyai scroll internal.

**Metode dan batas bukti:** browser lingkungan uji memblokir navigasi localhost lewat kebijakan administrator. UI dijalankan dalam harness render offline Chromium menggunakan source HTML/CSS/JavaScript yang sama, localStorage simulasi, dan fetch bridge ke API HTTP lokal yang benar-benar berjalan. Modul dirangkai oleh harness untuk pengujian; artefak aplikasi tetap ES modules biasa. Ini menguji DOM/interaksi/layout dan API, tetapi bukan bukti pengujian browser-ke-localhost end-to-end secara langsung. HTTP routing, MIME, keamanan, startup, dan endpoint diuji terpisah.

Screenshot dan `browser-report.json` ada di `test-evidence/`. Pengujian setelah perbaikan overflow membandingkan lebar halaman terhadap **390 px**, bukan hanya terhadap `innerWidth` yang dapat ikut melebar.

## Koneksi Google

Adaptor diuji dengan JWT bertanda tangan key sementara dan respons simulasi yang berisi nilai Excel aktual. Verifikasi memastikan scope readonly dan semua akses spreadsheet memakai GET/batchGet; POST hanya untuk token OAuth.

**Belum diuji ke Google Sheets live milik pengguna**: Spreadsheet ID, key service account dan izin belum tersedia. `npm run sheets:check` tanpa ID gagal secara terarah sebelum jaringan keluar. Pengguna harus menjalankan uji itu setelah mengisi config.

## Belum termasuk pengesahan

- Tidak ada uji pada PC Windows/macOS milik pengguna; `RUN_WINDOWS.bat` disediakan tetapi belum dieksekusi di Windows.
- Node.js 24 belum dieksekusi dalam lingkungan uji ini; pengujian aktual memakai 22.16.
- Target/kekurangan setoran, GKP/GKG, satuan hasil samping dan identitas detail yang ambigu belum disahkan pemilik data.
- Tidak dilakukan uji beban besar, audit keamanan independen, atau deployment publik.
- Peninjauan kode dilakukan sendiri; tidak ada klaim review independen.

Paket adalah implementasi lokal yang dapat dijalankan, bukan sertifikasi bahwa semua definisi bisnis PDF sudah selesai.

## Ekstraksi ZIP bersih

ZIP diekstrak ke direktori baru **dengan spasi pada path**. Tanpa `.env`/database/dependency terpasang, `npm run dev` berhasil membuat config dan SQLite otomatis, menyajikan 41 mitra, lima total kontrol yang cocok dan empat kebutuhan kosong yang aman. HTTP HTML/module/CSS/SVG mempunyai status/content type yang sesuai.

Pada direktori hasil ekstraksi tersebut, `npm test`, `npm run check`, dan `npm run etl` lulus. Uji `npm run sheets:check` tanpa ID gagal dengan pesan konfigurasi yang tepat. Bukti: `test-evidence/clean-extraction.json`.
