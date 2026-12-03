# GKP Monitor — Revisi v2.0.0

Paket dashboard lokal lengkap: monitoring 41 mitra, biodata dan kapasitas, kontak WhatsApp, peta mitra/gudang, serta persediaan gudang yang dapat ditelusuri ke mitra asal. Tampilan dan definisi KPI v1 dipertahankan; Excel WETTY diperbarui ke unggahan **(2)**.

**Sudah termasuk dua Excel sumber terbaru yang tersedia dan 60 koordinat. Tidak perlu menggabungkan paket resolver atau mengunggah berkas hasilnya lagi.** Default adalah snapshot Excel, bukan Google Sheets live.

## Mulai langsung

Prasyarat: **Node.js minimal 22.16** (versi pengujian: 22.16.0). Tidak memerlukan Python, Docker, npm dependency, akun Supabase, atau Google Maps API key.

1. Hentikan dashboard lama dengan `Ctrl+C` agar port 5173 tidak bentrok.
2. Ekstrak ZIP ke **folder baru**. Jangan jalankan dari dalam tampilan ZIP.
3. Buka terminal di folder `GKP-Monitor` yang memuat `package.json`.
4. Jalankan:

```powershell
npm run dev
```

Buka **http://localhost:5173**. Pada Windows tersedia `RUN_WINDOWS.bat`. Bila PowerShell memblokir `npm.ps1`, gunakan `npm.cmd run dev`. **Tidak perlu `npm install`**.

Startup otomatis membuat `.env`, database SQLite, dan hasil ETL. Biarkan terminal terbuka; `Ctrl+C` menghentikan aplikasi. Peringatan experimental SQLite pada Node 22 bukan kegagalan ETL.

### Beralih dari v1

Jangan menimpa folder lama. ZIP ini sudah memuat source dan data lengkap. Jangan salin database/runtime, Excel lama, atau `config/locations.json` lama ke v2. Jika sebelumnya telah mengaktifkan Google Sheets, konfigurasi `.env` dan key service account milikmu boleh disalin dengan hati-hati ke root dan `secrets/` v2. Coba mode Excel dahulu, uji koneksi, lalu aktifkan live. Jangan menaruh key pada `public/`.

## Fitur revisi

| Bagian | Yang tersedia |
|---|---|
| Dashboard utama | Enam KPI, dua panel wajib setor, grafik, tabel 41 mitra, kg/ton, pencarian/filter dan CSV yang tetap mengikuti rancangan awal |
| Detail mitra | Tab **Biodata & lokasi**, pemilik/PIC/alamat, kontak WhatsApp, kapasitas dengan satuan asli, mesin, klasifikasi, administrasi, peta; tab monitoring/setoran dan sumber lama dipertahankan |
| Peta lokasi | 60 entitas berkoordinat: 41 mitra monitoring, 14 gudang, 5 mitra tambahan; pencarian, filter kelompok, zoom/pan/fit, pilih titik, buka detail/Maps, salin koordinat |
| Titik bersamaan | 60 entitas membentuk 58 titik unik; popup titik gabungan menampilkan kedua entitas, tidak menghapus salah satunya |
| Gudang & persediaan | 15 label gudang: 14 profil plus Trucuk III yang belum mempunyai profil/GPS terverifikasi; pencarian, profil, lokasi, IN/SO/sisa bekatul dan menir, HGL masuk, filter komoditas/mitra, sumber sel dan CSV |
| Kualitas data | Nilai negatif, lokasi kosong, konflik identitas, total sumber, data belum dipetakan dan log ETL tetap terlihat |
| Koneksi | Excel atau Google Sheets readonly; hyperlink GPS dibaca dari metadata sel, bukan hanya teks yang terlihat |

**WhatsApp membuka percakapan, tidak mengirim pesan otomatis.** Nomor invalid/kosong tidak diubah menjadi tautan palsu. Nomor tujuan harus memang aktif di WhatsApp; aplikasi tidak dapat mengecek kepemilikan/keaktifannya.

## Peta dan koordinat

- `config/locations.json` sudah memuat 16 koordinat dari spreadsheet dan 44 koordinat dari log resolver yang dikirim pengguna. Tidak ada pencarian alamat perkiraan. Sumber setiap koordinat tersimpan; titik belum diverifikasi lapangan.
- **UD. Sobat Padi** adalah satu mitra tambahan yang lokasi sumbernya kosong. Tetap ada di daftar, tanpa marker.
- **Trucuk III** adalah label inventory terpisah, bukan salah satu 14 profil gudang. Tidak diberi pin Trucuk secara otomatis.
- Widget peta JavaScript lokal menggunakan proyeksi Web Mercator dan tile OpenStreetMap. Tidak memakai Leaflet/CDN/dependency eksternal. Internet diperlukan untuk gambar peta dasar, bukan untuk membaca data Excel/koordinat.
- Saat jaringan tile gagal, aplikasi menampilkan peringatan dan titik tetap pada koordinatnya, tanpa mengklaim grid sebagai peta jalan. Klik “Buka Google Maps” menggunakan hyperlink asli.
- Atribusi OpenStreetMap selalu tampil. Tile hanya diminta untuk tampilan aktif, tanpa prefetch/download area/offline bulk. Jangan menggunakan server tile publik untuk trafik besar tanpa mengevaluasi kebijakannya.
- Untuk menonaktifkan akses tile eksternal: tambahkan `MAP_TILES_ENABLED=false` pada `.env`, lalu restart.
- Tautan GPS yang berubah tidak diam-diam memakai koordinat lama. Untuk mencoba melengkapi tautan baru, jalankan `npm run coordinates:resolve`, lalu sinkronkan. **Tidak perlu menjalankan ini untuk 60 titik bawaan**. Koneksi ke tautan Google diperlukan hanya untuk proses resolver opsional tersebut.

## Sumber data

| Berkas dalam paket | Asal |
|---|---|
| `data/source/wetty.xlsx` | `REKAP GILING GKP 2026 (DATA WETTY) (2).xlsx`, 17 tab, termasuk `Data Mitra ` |
| `data/source/makloon.xlsx` | `LAPORAN OLAH GKP MAKLOON 2026(1).xlsx`, 49 tab |
| `config/locations.json` | Koordinat sumber + log resolver pengguna, 60/61 entri |

Workbook disalin byte-for-byte. Aplikasi tidak mengubah Excel atau Google Sheets. Mode Excel membaca cached values, tidak menghitung ulang rumus. Salin ekspor terbaru berstruktur sama hanya saat ETL tidak berjalan, lalu Sinkronkan. Perubahan angka dari v1 berasal dari snapshot WETTY yang lebih baru, bukan pengubahan rumus bisnis.

**Paket berisi data operasional, alamat dan kontak nyata. Jangan unggah ZIP atau Excel ke repository publik.** `.gitignore` sudah mengecualikan `.env`, sumber Excel, kredensial, koordinat dan runtime, tetapi tetap periksa berkas sebelum publikasi.

## Batas informasi yang dijaga

- Target dan kekurangan setoran belum mempunyai sumber resmi: tetap **—**, bukan nol atau estimasi rendemen.
- HGL adalah **pemasukan fisik**, bukan stok saat ini; tidak ada SO/sisa HGL rekaan.
- Bekatul/menir menggunakan **IN, SO, dan Sisa Stok Rekap**. SO tidak diubah labelnya menjadi pengeluaran fisik.
- Sisa negatif dipertahankan dan ditandai. `IN − SO` hanya pemeriksaan, tidak menimpa sisa sumber.
- Empat profil gudang tidak memiliki kolom persediaan pada rekap terpilih; tampil “tidak tersedia”, bukan nol.
- Kapasitas ton/jam tidak dikonversi ke ton/hari tanpa jam operasi.
- Pemetaan profil CV Nikmat Ketenangan Hati terhadap ID M033 (`… & SJE`) ditandai **perlu verifikasi**, bukan pengesahan bahwa badan usaha identik.
- Data 61 profil tidak mengubah cakupan KPI menjadi 61 mitra. Master monitoring tetap 41.

Mapping revisi: [docs/REVISI_V2.md](docs/REVISI_V2.md). Dokumen rancangan/bukti v1 dipertahankan sebagai arsip dan bukan acuan angka terbaru.

## Google Sheets

Panduan lengkap: [docs/KONEKSI_GOOGLE_SHEETS.md](docs/KONEKSI_GOOGLE_SHEETS.md).

Aktifkan Sheets API → buat service account yang diizinkan organisasi → simpan key di `secrets/google-service-account.json` → share WETTY dan MAKLOON sebagai **Viewer** → isi kedua ID file di `.env` → jalankan `npm run sheets:check` → baru ganti `DATA_SOURCE=google_sheets` dan restart.

```dotenv
DATA_SOURCE=excel
PORT=5173
SYNC_INTERVAL_SECONDS=60
GOOGLE_APPLICATION_CREDENTIALS=./secrets/google-service-account.json
GOOGLE_SHEET_WETTY_ID=
GOOGLE_SHEET_MAKLOON_ID=
EXCEL_WETTY_PATH=./data/source/wetty.xlsx
EXCEL_MAKLOON_PATH=./data/source/makloon.xlsx
ENABLE_DETAIL_CHECKS=true
MAP_TILES_ENABLED=true
```

WETTY live harus memiliki tab biodata terbaru. Spasi di ujung nama `Data Mitra ` ditangani bila kecocokan unik. Adapter membaca hyperlink/rich text melalui metadata Google Sheets, bukan menebak dari nama tempat.

Google mode menjadwalkan sinkronisasi lagi 60 detik setelah proses sebelumnya selesai. Laptop, internet dan server harus tetap aktif. Koneksi ke spreadsheet pengguna belum diuji live karena kredensial/ID tidak tersedia pada sesi pembangunan. Mode Excel sudah teruji dengan sumber asli.

## Perintah

```text
npm run dev                 Server lokal + ETL startup
npm start                   Sama dengan dev
npm run etl                 Satu eksekusi ETL
npm run sheets:check        Uji baca/struktur Google tanpa mengganti database
npm run coordinates:resolve Lengkapi hanya hyperlink GPS baru yang belum dicache
npm test                    46 pengujian otomatis
npm run check               Pemeriksaan sintaks 30 modul
```

## Stack dan keamanan

Frontend HTML/CSS/JavaScript ES modules, backend dan ETL Node.js, SQLite bawaan `node:sqlite`. Seluruh kode aplikasi berjalan lokal; data tidak dikirim ke Supabase/Vercel/AI. Browser meminta gambar tile peta ke OpenStreetMap ketika diaktifkan. Membuka WA/Maps memang membuka layanan tersebut.

Server terikat `127.0.0.1`, tidak memiliki login multiuser dan tidak dirancang dipublikasikan. Jangan memakai tunnel atau membuka port ke jaringan untuk data nyata. File SQLite/Excel tidak dienkripsi oleh aplikasi. Service-account JSON tidak pernah disajikan oleh static server; scope Sheets hanya baca. Kredensial tidak disertakan pada ZIP.

## Kendala umum

| Kendala | Tindakan |
|---|---|
| `node`/`npm` tidak dikenal | Pasang Node 22.16+ lalu buka terminal baru |
| `npm.ps1` diblokir | `npm.cmd run dev` atau `RUN_WINDOWS.bat` |
| Port 5173 terpakai | Hentikan versi lama; atau ubah PORT di `.env` dan restart |
| Peta abu-abu / tile gagal | Pastikan internet; periksa firewall eksternal. Data/titik lokal tetap tersedia. Jangan mematikan pengamanan organisasi |
| Profil tidak muncul setelah menyalin project | Gunakan paket v2 di folder baru, bukan runtime/data lama |
| GPS baru belum punya marker | Baca status; jalankan resolver opsional, lalu Sinkronkan. Tidak ada pin tebakan |
| Google 403/404 | Periksa API, ID dan Share Viewer pada kedua file |
| Data lama bertahan saat sync gagal | Baca label snapshot dan log; ini perlindungan agar data valid tidak hilang |

## Pengujian

[docs/HASIL_PENGUJIAN_V2.md](docs/HASIL_PENGUJIAN_V2.md) mencatat hasil Node, source, API, UI desktop/mobile, dan uji ZIP ekstraksi bersih. UI diuji melalui harness Chromium yang menjalankan source modul dan menjembatani API lokal karena policy browser lingkungan pengujian memblokir navigasi langsung ke localhost. Peta dasar online dan akun Google pengguna belum diverifikasi live; Windows belum dijalankan langsung di lingkungan ini.
