# Menghubungkan dua Google Spreadsheet

Aplikasi membaca Google Spreadsheet **privat** dari backend lokal. Link biasa memberi Spreadsheet ID, tetapi tetap diperlukan izin akses. Tidak perlu Publish to Web, memberi akses “Anyone with the link”, atau memindahkan perhitungan bisnis ke aplikasi.

## 0. Pastikan sumbernya benar

Gunakan **file Google Sheets asli** yang menjadi sumber dua Excel unggahan, atau salinan yang telah disetujui organisasi. Jangan menggunakan link PDF/export, link tab saja, atau workbook XLSX dalam Office-editing mode; gunakan dokumen Google Sheets native yang struktur tab dan rumusnya telah diperiksa.

WETTY v2 harus mempunyai `KERTAS KERJA GKP DONI`, `REKAP HASIL SAMPING`, `Rekap Pemasukan per Mitra`, dan **`Data Mitra `** (spasi ujung ditangani jika nama unik). Biodata/kapasitas/hyperlink dibaca dari kolom A–Y, persediaan dari range sampai AM92. MAKLOON harus mempunyai 41 tab detail dengan nama yang sama. `IMPORTRANGE` pada spreadsheet tetap bergantung pada izin dan rumus Google Sheets yang dikelola staf. Aplikasi membaca hasil yang tersedia, tidak memperbaiki izin sumber eksternal atau menghitung ulang formula.

## 1. Siapkan Google Cloud project dan API

Buka Google Cloud Console: https://console.cloud.google.com/

Pilih/buat project yang diizinkan. Buka **APIs & Services → Library**, cari **Google Sheets API**, pilih **Enable**. Proyek aplikasi ini tidak menggunakan layanan komputasi Google berbayar atau API AI. Hak membuat project/service account/key mengikuti kebijakan akun organisasi; jangan mengubah kebijakan organisasi sendiri.

## 2. Buat service account

Buka **IAM & Admin → Service Accounts → Create service account**. Nama bebas, misalnya `gkp-monitor-local`.

Untuk membaca dua dokumen yang dibagikan langsung, **tidak perlu memberi role Owner/Editor Google Cloud project** atau domain-wide delegation. Izin file diberikan pada langkah Share, bukan melalui role project yang terlalu luas.

Simpan email yang berbentuk:

```text
gkp-monitor-local@NAMA_PROJECT.iam.gserviceaccount.com
```

Jika pembuatan service account/key dibatasi organisasi, minta administrator menyiapkan jalur akses yang disetujui. Jangan menerbitkan data ke publik untuk menghindari batasan tersebut. Paket ini mengimplementasikan service-account JSON; belum mengimplementasikan login OAuth pengguna.

## 3. Buat JSON key dan simpan hanya lokal

Buka service account tadi → **Keys → Add key → Create new key → JSON**. Pindahkan file ke:

```text
GKP-Monitor/
  secrets/
    google-service-account.json
```

Jangan sekadar mengganti ekstensi file lain menjadi JSON. Isi harus key service account, bukan API key atau OAuth client ID. Jangan salin private key ke frontend, upload ke GitHub, atau kirim melalui chat. JSON asli digunakan backend untuk menandatangani permintaan token.

## 4. Share kedua file kepada service account sebagai Viewer

Pada Google Spreadsheet WETTY → **Share** → masukkan email service account → pilih **Viewer** → simpan.

Ulangi untuk Google Spreadsheet MAKLOON. Izin terhadap file WETTY tidak otomatis berlaku pada MAKLOON. Role Viewer proyek Google Cloud bukan pengganti Share pada dokumen Google Sheets.

Tidak perlu memberikan Editor. Backend paket ini hanya menggunakan scope `https://www.googleapis.com/auth/spreadsheets.readonly`.

## 5. Ambil ID kedua file, bukan gid

Contoh link ilustratif:

```text
https://docs.google.com/spreadsheets/d/1CONTOH_ID_FILE_PANJANG/edit#gid=123456789
```

Spreadsheet ID = bagian sesudah `/d/` dan sebelum `/edit`:

```text
1CONTOH_ID_FILE_PANJANG
```

`gid=123456789` mengacu tab dan **bukan** nilai yang dimasukkan ke `GOOGLE_SHEET_WETTY_ID`. Masukkan ID saja, bukan URL lengkap. Nama tab/range sudah ditetapkan di `config/source-map.json` dan `config/partners.json`.

## 6. Isi .env, tetap mode Excel untuk uji awal

`.env` dibuat otomatis pada pertama kali `npm run dev`. Buka file tersebut di editor. Jangan mengedit `.env.example` saja.

```dotenv
DATA_SOURCE=excel
PORT=5173
SYNC_INTERVAL_SECONDS=60
GOOGLE_APPLICATION_CREDENTIALS=./secrets/google-service-account.json
GOOGLE_SHEET_WETTY_ID=GANTI_DENGAN_ID_WETTY
GOOGLE_SHEET_MAKLOON_ID=GANTI_DENGAN_ID_MAKLOON
EXCEL_WETTY_PATH=./data/source/wetty.xlsx
EXCEL_MAKLOON_PATH=./data/source/makloon.xlsx
ENABLE_DETAIL_CHECKS=true
MAP_TILES_ENABLED=true
```

Simpan. Uji dari root proyek:

```powershell
npm run sheets:check
```

Perintah ini membaca kredensial, autentikasi Google, nama tab, range, header, identitas mitra, dan nilai sumber; **tidak mengganti database dan tidak mengedit spreadsheet**. Bila berhasil, ada pesan `OK: 41 mitra, 2 sumber` beserta jumlah profil/lokasi dan kebutuhan yang belum dipetakan. Itu keberhasilan koneksi/struktur, **bukan pengesahan definisi semua KPI**.

Panel “Sumber & koneksi” menyediakan tombol uji yang sama. Setelah mengedit `.env`, restart aplikasi sebelum menggunakan tombol agar konfigurasi baru termuat. Tiga indikator “Ada” pada panel hanya berarti config/file tersedia, bukan akses Google telah berhasil.

## 7. Aktifkan mode live

Ganti satu baris:

```dotenv
DATA_SOURCE=google_sheets
```

Hentikan terminal aplikasi memakai `Ctrl+C`, lalu:

```powershell
npm run dev
```

Buka `http://localhost:5173`. Pastikan label **Google Sheets · read-only** muncul, lihat **Riwayat ETL**, tanggal sumber, serta beberapa mitra dan total sumber. Bila akses gagal, snapshot Excel sebelumnya boleh tetap terlihat, tetapi tampil peringatan bahwa mode terbaru belum tersinkron. Jangan menganggapnya data live hanya karena halaman tetap menampilkan angka.

## 8. Cara memeriksa pembaruan

Pada **salinan uji yang diizinkan**, ubah nilai pada kolom sumber yang telah dipetakan, simpan, lalu klik **Sinkronkan**. Jangan mengubah data operasional sekadar untuk demo. Cocokkan angka per mitra, total, dan timestamp. Kembalikan perubahan uji setelah selesai.

Scheduler berjalan lagi 60 detik **setelah** siklus sebelumnya selesai; bukan setiap tepat detik ke-0. Lama jaringan/Google recalculation dapat menambah latensi. Laptop, internet, dan terminal harus aktif. Tidak ada ETL ketika laptop mati atau proses berhenti.

## Kesalahan umum

| Pesan/keadaan | Periksa |
|---|---|
| Isi `GOOGLE_SHEET_*_ID` | Masukkan ID file, bukan link lengkap atau gid |
| File service account belum ada | Path, nama file `.json`, dan penamaan Windows yang menyembunyikan ekstensi |
| 401 / autentikasi ditolak | Key masih aktif, format JSON asli, jam laptop sinkron |
| 403 / akses ditolak | Sheets API aktif pada project service account; kedua file di-Share Viewer; kebijakan domain |
| 404 | ID salah atau akun tidak punya akses pada file |
| 400 / range tidak valid | Nama tab/header berubah, sumber masih XLSX atau range mapping salah |
| 429 | Tunggu lalu naikkan interval menjadi 300 detik; jangan terus menekan Sinkronkan |
| Header atau master berubah | Hentikan penggunaan angka baru, periksa mapping. Jangan mematikan validasi agar lolos |
| Rumus sumber error/hasil IMPORTRANGE belum tersedia | Periksa langsung di Google Sheets; ETL bukan mesin kalkulasi ulang |

## Kembali ke Excel

Set `DATA_SOURCE=excel`, restart. Sumber lokal dibaca kembali. Tidak perlu menghapus database.

## Referensi resmi

- Kredensial dan service account: https://developers.google.com/workspace/guides/create-credentials
- Service-account OAuth: https://developers.google.com/identity/protocols/oauth2/service-account
- Pembacaan banyak range: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/batchGet
- Nilai formula terhitung: https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueRenderOption
- Kuota dan retry: https://developers.google.com/workspace/sheets/api/limits

Koneksi ke akun Google pengguna **belum diuji live** pada paket ini. Pengujian adaptor menggunakan respons simulasi berbasis nilai Excel aktual dan key uji sementara; tidak membuktikan izin akun Anda.

## Khusus revisi v2

File `config/locations.json` sudah memuat 60 lokasi dari spreadsheet/log resolver pengguna. Jangan memindahkan hasil resolver secara manual. Metadata hyperlink Google dibaca otomatis. Cache hanya digunakan jika identitas dan hyperlink tetap cocok. Link yang berubah menjadi status pending; jalankan `npm run coordinates:resolve` dari project kemudian Sinkronkan untuk mencoba melengkapinya. Tidak ada perkiraan alamat atau pemakaian titik lama secara diam-diam.

`MAP_TILES_ENABLED` hanya mengatur basemap OpenStreetMap, bukan izin membaca Google Sheets. Google Sheets key tetap dibutuhkan hanya untuk sumber data live, bukan menampilkan titik dari paket Excel.

Cell metadata: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/cells
Kebijakan tile: https://operations.osmfoundation.org/policies/tiles/
