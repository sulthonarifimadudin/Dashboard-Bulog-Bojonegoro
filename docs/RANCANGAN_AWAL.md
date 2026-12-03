> **Arsip v1.** Dokumen ini mencatat rancangan/bukti versi awal. Untuk implementasi dan snapshot terbaru lihat README.md, REVISI_V2.md dan HASIL_PENGUJIAN_V2.md.

# Rancangan implementasi lokal — Dashboard Monitoring Pengolahan GKP, 41 Mitra Bulog

**Versi:** 0.1 — rancangan berbasis file unggahan  
**Tanggal pemeriksaan:** 5 November 2026  
**Status:** spesifikasi untuk pembangunan frontend, backend, dan ETL lokal; bukan aplikasi yang sudah dapat dijalankan.

## 1. Dasar, tujuan, dan batasan

Acuan kebutuhan: `Rancangan_Dashboard_Monitoring_GKP_41_Mitra_Bulog_Revisi.pdf`, khususnya bagian 1–6 pada halaman 1–2. Website memantau data pengolahan GKP secara agregat untuk 41 mitra dan secara terperinci per mitra. Google Spreadsheet tetap menjadi sumber utama.

Sumber data yang diperiksa:

- **WETTY:** `REKAP GILING GKP 2026 (DATA WETTY) (1).xlsx` — 16 tab.
- **MAKLOON:** `LAPORAN OLAH GKP MAKLOON 2026(1).xlsx` — 49 tab.

Pemeriksaan menggunakan struktur dan nilai tersimpan pada ekspor XLSX. Belum ada pengujian koneksi ke Google Sheets asli. Alamat sel di dokumen ini berlaku untuk snapshot unggahan, bukan jaminan alamat tersebut tidak akan bergeser.

**Sistem tidak membuat aturan rendemen, menetapkan kontrak, menentukan kuantum hasil samping, atau mengubah proses bisnis.** Target dan kekurangan setoran mengikuti sumber resmi yang dikelola staf. Agregasi untuk tampilan diperbolehkan hanya untuk nilai dengan definisi, satuan, periode, dan cakupan yang sama.

Semua kebutuhan PDF tetap tercantum, termasuk yang sumbernya belum terkonfirmasi. Komponen UI dapat dibangun lebih dulu, tetapi kebutuhan data belum dinyatakan selesai hanya karena kartunya sudah muncul.

## 2. Pendekatan lokal yang diusulkan

Dua pendekatan yang relevan:

| Pendekatan | Kelebihan | Batasan |
|---|---|---|
| Frontend, API, ETL, database semuanya lokal | Dapat diuji memakai Excel tanpa akun cloud; mudah memeriksa data dan log | Sinkronisasi hanya berjalan ketika proses di laptop aktif |
| Frontend dan ETL lokal, database Supabase cloud | PostgreSQL dan layanan cloud tersedia lebih awal | Perlu akun, jaringan, kredensial, serta pengaturan keamanan cloud sejak awal |

**Usulan untuk tahap ini: semuanya lokal.** Ini pilihan rancangan, bukan keputusan teknologi yang dianggap sudah disetujui pengguna.

| Bagian | Usulan |
|---|---|
| Frontend | React + Vite + TypeScript |
| Antarmuka | Tailwind CSS + komponen shadcn/ui |
| Grafik | Recharts |
| Tabel | TanStack Table |
| Backend/API | Python + FastAPI |
| ETL | Modul Python terpisah dari komponen UI |
| Database/cache awal | SQLite dalam satu file lokal |
| Sinkronisasi | Worker lokal tunggal; manual dan berkala |
| Input awal | Dua Excel unggahan |
| Input selanjutnya | Google Sheets API, akses read-only |

Vite dan FastAPI menyediakan server pengembangan lokal [T1][T2]. SQLite sesuai untuk penyimpanan lokal yang sederhana [T3]. Paket ini tidak mengharuskan Supabase, Vercel, Firebase, atau VPS untuk tahap pengujian lokal.

Frontend berbicara ke API, bukan langsung ke SQLite/Google Sheets. Dengan kontrak API tetap, pergantian sumber Excel ke Sheets tidak mengharuskan penulisan ulang halaman.

**Catatan migrasi:** mengganti SQLite ke PostgreSQL/Supabase tetap memerlukan migrasi skema dan pengujian tipe data. Kode ETL Python tidak otomatis menjadi Supabase Edge Function; hosting Python atau penulisan ulang untuk runtime yang dipilih adalah keputusan deployment berikutnya.

## 3. Jejak kebutuhan PDF ke rancangan

| ID | Kebutuhan PDF | Total seluruh mitra | Detail mitra | Status sumber saat ini |
|---|---|---|---|---|
| K01 | Kuantum GKP pengadaan | Kartu dan tabel | Angka per mitra | Kolom kandidat ditemukan; definisi perlu disahkan |
| K02 | Kuantum GKP giling / GKG | Kartu dan tabel | Angka per mitra | Kolom GKP ERP sudah olah ditemukan; GKG belum terkonfirmasi |
| K03 | HGL masuk gudang Bulog | Kartu dan tabel | Total serta rincian gudang | Kolom fisik ditemukan |
| K04 | Hasil samping masuk gudang Bulog | Kartu dan tabel | Rincian komoditas/gudang | IN bekatul dan menir ditemukan; cakupan komoditas perlu disahkan |
| K05 | Kekurangan setoran HGL | Kartu, tabel, grafik jika tersedia | Angka kekurangan | Sumber resmi belum terkonfirmasi |
| K06 | Kekurangan setoran hasil samping | Kartu, tabel, grafik jika tersedia | Angka kekurangan per komoditas | Sumber resmi belum terkonfirmasi |
| K07 | HGL dan hasil samping yang harus disetorkan | Dua panel target | Target HGL dan target hasil samping | Sumber resmi belum terkonfirmasi |

PDF halaman 1 menyebut kuantum wajib setor untuk total dan per mitra. Karena itu, meskipun daftar kartu pada halaman 2 berisi enam KPI, rancangan ini tetap menyediakan **enam kartu utama plus dua panel kuantum wajib setor**. Kebutuhan ketujuh tidak dihilangkan.

## 4. Sheet yang digunakan dan fungsi masing-masing

### 4.1 Sumber utama usulan untuk angka dashboard

| Kebutuhan | Sumber WETTY | Range snapshot | Pembacaan dan batasan |
|---|---|---|---|
| Daftar mitra awal | `KERTAS KERJA GKP DONI` | `B6:B46` | 41 nama; kandidat master, bukan otomatis daftar resmi |
| Pengadaan GKP | `KERTAS KERJA GKP DONI` | `E6:E46` | Header `PO GKP`; perlu pengesahan bahwa ini definisi pengadaan yang dimaksud |
| GKP giling | `KERTAS KERJA GKP DONI` | `F6:F46` | Header `KUANTUM GKP ERP SUDAH OLAH (KG)` |
| HGL fisik masuk gudang | `KERTAS KERJA GKP DONI` | `V6:V46` | Header `TOTAL KUANTUM FISIK MASUK GUDANG` |
| Rincian HGL per gudang | `KERTAS KERJA GKP DONI` | Header `L3:U3`, nilai `L6:U46` | Rincian dari total V, bukan angka tambahan yang dijumlahkan lagi |
| Bekatul masuk | `REKAP HASIL SAMPING` | Nama `B5:B45`, total `N5:N45`, gudang `C5:M45` | Hanya blok **IN**, bukan SO atau SISA STOK |
| Menir masuk | `REKAP HASIL SAMPING` | Nama `B50:B90`, total `N50:N90`, gudang `C50:M90` | Hanya blok **IN** |

Header gudang bekatul ada di `C4:M4`, header menir di `C49:M49`. Satuan data IN hasil samping harus dicatat dan disahkan dalam kontrak data; jangan mengandalkan bentuk angka saja.

**Tidak ada keputusan bahwa dua tab saja sudah memenuhi seluruh PDF.** Dua tab tersebut adalah kandidat utama untuk angka yang sudah jelas lokasinya; pemeriksaan identitas, pembanding, dan sumber target/kekurangan tetap diperlukan.

### 4.2 Pembanding dan penelusuran asal angka

| File | Sheet | Peran |
|---|---|---|
| WETTY | `Rekap Pemasukan per Mitra` | Bandingkan HGL fisik kolom D dengan total fisik V |
| WETTY | `Fisik VS ADM HGL (PINDAH SINI)` | Telusuri blok gudang; pisahkan fisik dengan administrasi ERP |
| WETTY | `KERTAS KERJA HS DONI` | Pembanding produksi dan pembayaran hasil samping, bukan kekurangan setoran |
| WETTY | `Rekap Pengolahan GKP 2026` | Telusuri MO, SKU, dan dokumen IN apabila ada selisih |
| WETTY | `Rekap BoM 2026` | Referensi kuantum per MO; belum boleh dianggap target setoran |
| MAKLOON | `a` | Telusuri pengadaan, lokasi makloon, kuantum angkutan dan PO |
| MAKLOON | 41 tab detail mitra | Cocokkan total dan dokumen per mitra; bukan dijumlahkan lagi dengan rekap |
| MAKLOON | `Rekap All` | Pembanding; tidak dipakai sebagai sumber tunggal |
| MAKLOON | `Profil` | Referensi nama/kota, bukan otomatis master final |

Daftar 41 tab detail:

```text
AI, AJ, AJP, ASAP, ATS, BA, BAS, BDW, BS, DS, DKM,
DTFS, FAP, FM, HRP, JBU, JL, JPT, JUN, KL, LJ, LT,
MT, MM, MPKS, PANG, PSK, RI, S, SBR, SD, SEP,
SJENKH, SKB, SPP, SPU, ST, TJK, WM, VAN, 9B
```

Pada 41 tab tersebut, identitas berada di `C2`, total pengadaan di `K6`, total GKP olah di `Q6`, HGL ERP di `S6`, menir di `V6`, dan bekatul di `W6` dalam snapshot yang diperiksa. Semua lima sel total tersebut memiliki nilai numerik pada 41 tab; ini tidak membuktikan angka antar sumber sudah sama.

Validasi harus memeriksa header dan batas blok setiap kali struktur berubah. Jangan menganggap semua baris PO sepadan satu-ke-satu dengan baris MO. Dokumen dapat terpecah ke beberapa baris, produk, atau gudang. Nomor MO/PO saja belum tentu kunci unik baris transaksi.

### 4.3 Temuan yang memengaruhi pilihan sumber

1. `MAKLOON/Rekap All!B7:B46` berisi 40 nama. Kolom D dan E masing-masing hanya memiliki 31 nilai terisi; `G7:G46` hanya memiliki 18 nilai HGL IN terisi. Mengandalkan tab ini saja akan menyembunyikan kekosongan data.
2. `WETTY/KERTAS KERJA GKP DONI` mempunyai 41 nama dan 41 nilai terisi pada E, F, dan V.
3. `WETTY/REKAP HASIL SAMPING` mempunyai 41 baris bekatul dan 41 baris menir.
4. `MAKLOON/Profil!B7:B49` memuat 43 entri. Semua entri tidak boleh langsung dimasukkan ke daftar 41 mitra.
5. `WETTY/Data GKP!E1` berlabel `Target Setara Beras`, dan `M1` berlabel `Sisa Target Setara Beras`. Kolom target memang ada, tetapi belum ada bukti bahwa definisinya sama dengan kewajiban/kekurangan setoran HGL pada PDF.
6. Kolom `K` pada `KERTAS KERJA GKP DONI` berlabel `ESTIMASI RENDEMEN 52 %`; bukan otomatis target HGL.
7. Kolom `W` pada tab yang sama adalah selisih fisik dan administrasi; bukan otomatis kekurangan setoran.
8. Data produksi juga mengenal broken/reject/butir kuning. Sampai cakupan KPI hasil samping disahkan, angka IN yang tersedia diberi label **bekatul + menir**, bukan diklaim mencakup semua jenis hasil samping.
9. Beberapa formula menggunakan `IMPORTRANGE`. Nilai tersimpan di ekspor bukan jaminan bahwa sumber eksternal sedang mutakhir.

Angka pembanding bukan tambahan untuk total. Perbedaan dicatat, bukan dirata-ratakan, ditimpa, atau dipilih berdasarkan nilai yang lebih besar.

### 4.4 Data yang tidak menjadi fitur utama tahap awal

Pembayaran jasa, biaya makloon, nomor nota dinas, drying jagung, nomor telepon, kapasitas dryer, dan analisis kualitas laboratorium tidak dijadikan KPI utama karena tidak diminta dalam PDF. Nama tab dan perannya tetap dicatat dalam inventaris; tidak ada file sumber yang dihapus atau diubah.

SO dan sisa stok dapat dibaca untuk penelusuran, tetapi bukan pengganti kekurangan setoran. Fitur keuangan/persediaan terpisah tidak ditambahkan ke scope awal.

## 5. Rancangan frontend

### 5.1 Halaman Dashboard Keseluruhan

Enam kartu utama mengikuti PDF: GKP pengadaan, GKP giling/GKG, HGL masuk, hasil samping masuk, kekurangan HGL, dan kekurangan hasil samping. Dua panel tambahan menampilkan kuantum wajib setor HGL dan hasil samping agar tabel kebutuhan halaman 1 tetap terpenuhi.

Grafik berupa perbandingan antar mitra untuk metrik terpilih, bukan tren waktu yang belum didukung data. Semua mitra tetap dapat diakses; pembatasan jumlah batang di layar tidak boleh menyembunyikan baris mitra dari tabel.

Tabel rekap menampilkan nama/kode mitra, pengadaan, GKP olah, HGL wajib/masuk/kurang, hasil samping wajib/masuk/kurang, dan status data. Kelompok hasil samping dapat diperluas ke bekatul dan menir. Pencarian, pengurutan, dan filter mitra/status data tersedia. Filter gudang hanya memengaruhi metrik yang memang mempunyai rincian gudang.

Status di bagian atas: mode Excel atau Google Sheets, sinkronisasi terakhir berhasil, tanggal pembaruan sumber bila tersedia, jumlah mitra yang terpetakan, dan cakupan data tiap KPI.

**Perilaku ketika data belum tersedia:** tampilkan `—` dengan alasan `Sumber belum terkonfirmasi`; jangan tampilkan 0. Grafik kekurangan dan perbandingan target tidak menampilkan data rekaan. Angka draf yang pemaknaannya belum disahkan diberi label sumber asli dan penanda validasi.

### 5.2 Halaman Detail Mitra

Bagian pengadaan/pengolahan menampilkan GKP pengadaan serta GKP olah sesuai definisi sumber. Bagian HGL menampilkan wajib setor, realisasi fisik gudang, dan kekurangan. Bagian hasil samping menampilkan wajib setor, realisasi, dan kekurangan per komoditas yang datanya terkonfirmasi.

Rincian gudang menampilkan angka yang dapat ditelusuri dari sumber. Panel kecil “Asal angka” berisi nama workbook, tab, sel/range, basis fisik/ERP, tanggal sumber, dan status pembacaan. Dokumen transaksi bukan halaman wajib PDF; dapat dibuka untuk penelusuran apabila diperlukan.

### 5.3 Panel status sinkronisasi

Ini fitur pendukung pipeline, bukan modul bisnis baru. Tampilkan run terakhir, sumber yang gagal, kesalahan formula/format, identitas belum terpetakan, dan perbedaan antar sumber. Tombol “Sinkronkan” meminta ETL berjalan sekali; bukan meminta pengguna menekan refresh halaman untuk memicu ETL tanpa kontrol.

Tidak ada halaman input kuantum, edit target, perhitungan rendemen, atau penetapan kontrak.

## 6. Alur ETL lokal

```text
Excel snapshot  ATAU  Google Sheets API (read-only)
    -> ekstraksi nilai + metadata sumber
    -> staging satu run
    -> pemetaan identitas dan normalisasi
    -> validasi tipe, unit, header, cakupan
    -> rekonsiliasi terhadap pembanding
    -> snapshot database yang dipublikasikan secara konsisten
    -> FastAPI
    -> frontend React
```

**Extract.** Mode Excel membaca nilai tersimpan dan metadata formula tanpa menjalankan ulang formula Google Sheets. Jika hasil formula tidak tersedia, sel diberi status missing/error. Mode Google Sheets menggunakan Spreadsheet ID, daftar range yang disetujui, serta `values.batchGet`. `UNFORMATTED_VALUE` mengembalikan nilai hasil perhitungan tanpa format tampilan [T4][T5]. Formula error tetap harus diperiksa; pilihan render bukan jaminan seluruh sumber bebas error.

**Transform.** Normalisasi spasi, nama alias, tipe angka, tanggal, satuan, dan struktur gudang ke baris terstruktur. Perubahan tipe tidak boleh mengubah definisi bisnis. Nomor PO/MO dan kode disimpan sebagai teks; jangan membuang nol di depan. Gunakan nilai desimal, bukan pembulatan sebelum agregasi. SQLite dapat menyimpan nilai desimal kanonis sebagai teks dan dihitung dengan Decimal pada backend; migrasi PostgreSQL memakai NUMERIC dengan presisi yang ditetapkan.

**Validasi.** Pastikan nama/header sesuai kontrak, angka bisa dibaca, tidak ada identitas ambigu, dan baris total tidak ikut dianggap mitra. Nilai kosong, formula error, angka nol, dan sumber belum terpetakan merupakan keadaan yang berbeda.

**Rekonsiliasi.** Bandingkan total terhadap rincian dan pembanding yang mempunyai definisi sama. Perbedaan fisik versus ERP tidak langsung menjadi kesalahan aritmetika atau kekurangan. Simpan nilai kedua sumber serta alasannya. Data sumber tidak diubah.

**Load.** Untuk rekap kecil, gunakan penggantian snapshot tervalidasi, bukan append seluruh baris setiap menit. Impor ulang konten identik tidak menggandakan angka. Simpan history hanya ketika konten berubah; log run boleh bertambah. Pergeseran/hilangnya baris harus menghasilkan pemeriksaan, bukan menyisakan angka lama yang terlihat sebagai data baru.

**Publish.** Jangan mencampurkan potongan setengah run dengan snapshot lama tanpa penanda. Bila kegagalan teknis merusak data utama, pertahankan snapshot sebelumnya dengan label stale. Kekurangan sumber target yang sudah dinyatakan dalam konfigurasi tidak memaksa seluruh pengembangan berhenti, tetapi coverage keseluruhan tetap berstatus belum lengkap.

## 7. Penjadwalan dan lokasi eksekusi

Frontend, API, worker ETL, dan file SQLite berada di laptop. Rancangan port: frontend `127.0.0.1:5173`, backend `127.0.0.1:8000`.

Mode Excel: impor saat diminta atau ketika file berubah, tidak menganggap pembacaan ulang file lama sebagai pembaruan bisnis.

Mode Sheets: usulan interval awal **60 detik**, dapat diubah. Ini mengikuti contoh polling 30–60 detik pada PDF, dengan interval final tetap disesuaikan hasil pengujian. Gunakan satu worker, satu run aktif, lock agar tombol manual dan jadwal tidak bertabrakan, timeout, retry terbatas dengan backoff untuk kegagalan sementara, dan log kegagalan.

Pembacaan sumber ringkas dapat dijadwalkan lebih sering; validasi transaksi detail dijalankan saat impor awal, saat pemetaan berubah, atau ketika ada selisih. Tidak perlu membaca seluruh workbook ke browser setiap kali pengguna membuka halaman.

Saat laptop mati, tidur, atau worker berhenti, sinkronisasi berhenti. Ini bukan layanan online 24 jam.

## 8. Cara menyambungkan Google Spreadsheet

1. Pemilik file memastikan kedua spreadsheet sumber yang benar beserta akses baca aplikasi.
2. Buat Google Cloud project dan aktifkan Google Sheets API.
3. Buat service account untuk aplikasi. Untuk file tertentu, Google mendukung pembagian akses langsung ke alamat email service account [T6].
4. Share setiap spreadsheet sumber ke email tersebut sebagai **Viewer**, sesuai kebijakan organisasi. Tidak perlu Publish to Web/Anyone with the link.
5. Kredensial disimpan di folder lokal `secrets/`, di luar direktori publik frontend. Jangan unggah private key ke percakapan atau GitHub.
6. Catat **Spreadsheet ID** masing-masing file. Pada pola URL berikut, bagian setelah `/d/` adalah ID file; `gid` mengacu ke tab, bukan ID seluruh spreadsheet:

   ```text
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit#gid=SHEET_ID
   ```

7. Isi ID file dan path kredensial pada konfigurasi backend. Daftar tab/range disimpan dalam mapping terpisah agar dapat diperbarui tanpa mengubah komponen UI.
8. Backend meminta izin `spreadsheets.readonly`, membaca metadata/header, lalu menjalankan satu dry-run. Bandingkan nama dan nilai dengan spreadsheet sebelum mode berkala diaktifkan.
9. Ganti `DATA_SOURCE=excel` menjadi `DATA_SOURCE=google_sheets` hanya setelah uji koneksi berhasil.

`batchGet` mendukung beberapa range **dalam satu spreadsheet**; dua file memerlukan pembacaan terpisah [T4]. Respons dan waktu pengambilannya harus dicatat per sumber; dua pembacaan tersebut bukan transaksi atomik lintas-file.

Jika kebijakan organisasi melarang pembuatan key atau pembagian akses ke service account, gunakan mekanisme OAuth/admin yang diizinkan, bukan mempublikasikan file sebagai jalan pintas. `IMPORTRANGE` dapat dibaca melalui hasil yang tersedia pada sheet yang diberi akses; verifikasi sumber eksternal tetap membutuhkan izin tersendiri apabila diperlukan.

Contoh konfigurasi ada di `05_KONFIGURASI_CONTOH.env`. Itu hanya contoh, tidak berisi kredensial atau ID file live.

## 9. Kontrak data, penyimpanan, dan API usulan

### 9.1 Struktur data

- `mitra` dan `mitra_alias`: ID permanen, nama, alias per sumber, status persetujuan. Alias ambigu tidak digabung otomatis.
- `source_mapping`: source ID, sheet ID/nama, header/range, unit, basis fisik/ERP, versi mapping dan status persetujuan definisi.
- `etl_runs`: waktu mulai/akhir, hasil, sumber, hash, dan jumlah baris.
- `staging_cells`: nilai asli, tipe/error, sheet/sel, run ID. Hanya rentang relevan, bukan semua informasi personal dalam workbook.
- `metric_snapshot`: per run/mitra/metric/komoditas, nilai desimal nullable, unit, status, basis, dan provenance.
- `warehouse_snapshot`: rincian per mitra/komoditas/gudang. Jangan menyamakan TRUCUK dengan TRUCUK III tanpa mapping resmi.
- `data_quality_issues`: masalah struktural, identitas, formula, cakupan, atau perbedaan sumber.
- `published_snapshot`: pointer ke snapshot yang lolos gate teknis, dengan indikator kelengkapan bisnis terpisah.

Target yang belum jelas bukan angka 0 pada tabel. Nilai disimpan `NULL` dengan alasan. API mengirim nilai desimal sebagai string untuk menjaga angka sumber; frontend boleh mengonversi untuk posisi grafik, bukan sebagai dasar perhitungan akuntabilitas.

### 9.2 Endpoint rancangan

| Endpoint | Kegunaan |
|---|---|
| `GET /api/overview` | KPI, cakupan, sumber dan freshness |
| `GET /api/mitra` | Tabel rekap, pencarian/filter/pengurutan |
| `GET /api/mitra/{id}` | Detail mitra, target/realisasi/kekurangan dan gudang |
| `GET /api/sync/status` | Run terakhir dan masalah data |
| `POST /api/sync` | Meminta satu run sinkronisasi lokal; tidak mengedit spreadsheet |

Endpoint mutasi lokal tetap dibatasi ke loopback dan origin frontend yang ditentukan. Tidak memakai CORS wildcard. Jangan menaruh credential Google di environment frontend atau bundle JavaScript.

Login organisasi belum diperlukan untuk pengujian satu pengguna di loopback, tetapi akses jaringan/LAN/publik adalah perubahan scope keamanan dan memerlukan autentikasi/otorisasi. Lokal bukan alasan menaruh data sensitif di repo publik.

## 10. Source gap yang tetap terbuka

1. Definisi GKP pengadaan: PO GKP, angkutan masuk, atau realisasi pengadaan tertentu.
2. Definisi GKP giling / GKG: field yang ditemukan adalah GKP ERP sudah olah; sumber GKG belum dipastikan.
3. Definisi resmi kuantum HGL wajib setor dan kekurangannya.
4. Definisi resmi kuantum hasil samping wajib setor dan kekurangannya.
5. Cakupan hasil samping: hanya bekatul/menir atau termasuk broken/reject; serta satuan IN.
6. Pengesahan master 41 mitra beserta alias dan cakupan periode data.
7. Spreadsheet live dan akses baca yang diizinkan.

Ini **tidak menghapus fitur dari PDF**. Frontend dan kontrak API tetap menampung semua kebutuhan. Yang diblokir adalah pengisian angka final tanpa dasar.

Jika sumber wajib setor/kekurangan memang belum direkap, usulan berikutnya adalah tab penyajian terpisah yang disetujui pemilik data, bukan ETL menetapkan target sendiri. Kolom yang diperlukan: mitra ID, periode, komoditas, wajib setor, realisasi, kekurangan, unit, tanggal data, dan referensi. Jangan membuat tab ini atau mengisi angka tanpa keputusan pemilik sumber.

## 11. Bukti pemeriksaan snapshot

Pemeriksaan penjumlahan berikut cocok dengan nilai total tersimpan. Ini bukti aritmetika snapshot, bukan pengesahan definisi bisnis atau uji koneksi live.

| Range WETTY | Sel total | Nilai tersimpan | Pemeriksaan |
|---|---|---:|---|
| `KERTAS KERJA GKP DONI!E6:E46` | E47 | 168949930 | Jumlah 41 nilai cocok |
| `KERTAS KERJA GKP DONI!F6:F46` | F47 | 167436263 | Jumlah 41 nilai cocok |
| `KERTAS KERJA GKP DONI!V6:V46` | V47 | 86731050 | Jumlah 41 nilai cocok |
| `Rekap Pemasukan per Mitra!D2:D42` | D43 | 86731050 | Jumlah 41 nilai cocok |
| `REKAP HASIL SAMPING!N5:N45` | N46 | 8512406 | Jumlah 41 nilai cocok |
| `REKAP HASIL SAMPING!N50:N90` | N91 | 1476044 | Jumlah 41 nilai cocok |

Pada 82 baris IN hasil samping, total N cocok dengan penjumlahan nilai numerik C:M menggunakan perilaku SUM sumber. Sel kosong tidak otomatis diubah menjadi 0 dalam penyimpanan ETL.

Tanggal pada header juga berbeda: `KERTAS KERJA GKP DONI!A1` menyebut 2 November 2026 pukul 17.00 WIB; `REKAP HASIL SAMPING!A1` menyebut 28 Oktober 2026 pukul 17.30. Tanggal sinkronisasi aplikasi tidak boleh dipakai menggantikan tanggal pembaruan bisnis tersebut.

## 12. Kriteria penerimaan sebelum disebut lengkap

1. Tujuh kelompok kebutuhan PDF tampil pada rekap total dan detail setiap mitra.
2. Daftar 41 mitra disahkan; alias tidak ambigu dan tidak ada mitra hilang karena perbedaan nama.
3. Setiap KPI mempunyai sumber, definisi, unit, periode, basis dan status yang dapat ditelusuri.
4. Target/kekurangan mempunyai sumber resmi. Selama belum ada, status pemenuhan PDF masih belum lengkap.
5. Total sama dengan penjumlahan detail dalam cakupan yang sama; subtotal tidak terhitung dua kali.
6. Baris kosong, `#N/A`, `#REF!`, `#DIV/0!`, angka nol, dan komoditas yang tidak tercakup dibedakan.
7. Impor ulang dan perubahan urutan baris tidak menggandakan nilai. Penghapusan baris terdeteksi.
8. Kegagalan sinkronisasi tidak mengosongkan dashboard atau membuat data lama tampak baru.
9. Mode Excel diberi label snapshot; mode Google Sheets baru disebut terhubung setelah benar-benar diuji.
10. Semua secret berada di backend dan tidak masuk source control.
11. Grafik/tabel tidak memberi kesan bahwa total parsial adalah total lengkap 41 mitra.
12. Perbedaan sumber diungkapkan, bukan dibetulkan diam-diam.

## 13. Urutan implementasi

Bangun kontrak data dan mapping terlebih dahulu, lalu adaptor Excel serta pengujian ETL menggunakan file unggahan. Setelah itu buat API, frontend overview/detail, dan panel status. Tambahkan adaptor Google Sheets dengan kontrak yang sama, uji dry-run, lalu aktifkan worker lokal. Finalisasi metrik yang masih terbuka hanya setelah definisi sumber disahkan.

Rancangan struktur folder untuk implementasi:

```text
gkp-dashboard/
  frontend/
  backend/
    app/api/
    app/etl/adapters/
    app/etl/validation/
    app/storage/
    tests/
  config/
    source_mapping.json
    mitra_aliases.json
  data/input/
  data/snapshots/
  secrets/
  docs/
  .env.example
  .gitignore
```

`data/`, `secrets/`, `.env` asli, log sensitif dan database operasional tidak dimasukkan ke repo publik. Belum ada source code aplikasi atau launcher dalam paket rancangan ini.

## 14. Isi paket dan sumber teknis

- `01_RANCANGAN_IMPLEMENTASI_LOKAL.md`: spesifikasi ini.
- `02_MAPPING_SUMBER_KPI.csv`: mapping field, range, peran dan status.
- `03_INVENTARIS_65_SHEET.csv`: inventaris semua tab; bukan klaim audit bisnis seluruh transaksi.
- `04_BUKTI_PEMERIKSAAN.json`: hash sumber dan hasil pemeriksaan terukur.
- `05_KONFIGURASI_CONTOH.env`: contoh konfigurasi tanpa rahasia.

Rujukan kebutuhan bisnis: PDF unggahan halaman 1–3. Rujukan data: nama workbook/tab/range yang disebut eksplisit dalam dokumen dan CSV. Informasi teknis berikut berasal dari dokumentasi resmi, terpisah dari isi PDF pengguna:

[T1] Vite, Getting Started: `https://vite.dev/guide/`  
[T2] FastAPI, Run a Server Manually: `https://fastapi.tiangolo.com/deployment/manually/`  
[T3] SQLite, Appropriate Uses: `https://www.sqlite.org/whentouse.html`  
[T4] Google Sheets, spreadsheets.values.batchGet: `https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/batchGet`  
[T5] Google Sheets, ValueRenderOption: `https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueRenderOption`  
[T6] Google Workspace, Create access credentials: `https://developers.google.com/workspace/guides/create-credentials`
