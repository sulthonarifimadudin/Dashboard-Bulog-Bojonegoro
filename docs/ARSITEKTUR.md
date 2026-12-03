> **Arsip v1.** Dokumen ini mencatat rancangan/bukti versi awal. Untuk implementasi dan snapshot terbaru lihat README.md, REVISI_V2.md dan HASIL_PENGUJIAN_V2.md.

# Arsitektur paket lokal

```text
Excel snapshot ─┐
               ├─ adapter → transform + quality checks → atomic SQLite snapshot → HTTP API → browser
Google Sheets ─┘                   │                           │
                                  └─ staging lokal             └─ ETL logs
```

Frontend HTML/CSS/JavaScript ES modules berjalan di browser. Server Node menyajikan aset, API, scheduler, dan kode ETL. SQLite file dibuat otomatis. Semua bagian mulai dengan satu `npm run dev`. Implementasi aktual bukan React/Python; rancangan awal di RANCANGAN_AWAL.md dipertahankan sebagai konteks kebutuhan, bukan petunjuk stack yang dijalankan.

## Struktur

```text
public/            UI, routing hash, chart bar, tabel, stylesheet
server/adapters/   Excel cached-value reader dan Google Sheets readonly adapter
server/etl/        exact-decimal conversion, identity mapping, validation, pipeline lock
server/store.mjs   transaksi SQLite, snapshot, retensi dan run logs
server/http.mjs    API dan static server localhost
server/index.mjs   startup, scheduler, shutdown
config/            source-map, partner master, optional metric contracts
scripts/           dev launcher, CLI ETL/check, syntax check
tests/             pengujian Node tanpa dependency
secrets/           JSON Google milik pengguna (tidak disertakan)
data/source/       dua Excel asli pengguna
data/runtime/      SQLite, staging, lock; dibuat otomatis, jangan dipublikasikan
```

## Endpoint

| Metode / path | Isi |
|---|---|
| GET /api/health | Ketersediaan backend, mode, busy |
| GET /api/state | Dataset + status + kesiapan config tanpa key |
| GET /api/dashboard | KPI/cakupan/tanggal sumber |
| GET /api/partners | 41 mitra |
| GET /api/partners/M001 | Detail satu mitra |
| GET /api/sync/status | ETL aktif, last success, 40 run |
| POST /api/sync | Jalankan ETL saat tidak busy |
| POST /api/check-sheets | Uji live readonly; tidak menulis database |
| GET /api/export.csv | Semua 41 mitra dan status nilai |

API mutasi lokal perlu `X-GKP-Request: local`, JSON content type, origin sesuai. Host dibatasi localhost/127.0.0.1. Server menolak path di luar public dan memasang CSP/anti-frame. Ini lapisan perlindungan lokal, **bukan pengganti autentikasi untuk deployment publik**.

## Pembaca Excel

Membaca ZIP/XML cached values pada range tertentu, shared strings, angka, boolean, error, inline string. Bukan Excel engine umum. Tidak mengevaluasi rumus, tidak mendukung ZIP64/enkripsi. Batas ukuran file 125 MB, XML entry 64 MB, total selected XML 400 MB untuk menahan pemakaian memori tidak terkendali. Dirancang dan diuji untuk dua workbook yang disertakan.

## Concurrency dan kegagalan

Hanya satu pipeline berjalan per waktu; lock file mencatat PID. Publish menggunakan transaksi SQLite, sehingga dashboard tidak melihat setengah dataset dari run baru. Read/read antar-file Google tetap tidak transaksi bersama. Timeout/retry bersifat terbatas; error sanitasi tidak mencetak private key. Jangan menjalankan banyak instance aplikasi untuk satu direktori data.

Mode Excel hanya startup/manual, mode Google memakai timer setelah siklus selesai. UI polling status 1,5 detik ketika sinkronisasi berlangsung, refresh state berkala 30 detik ketika idle. Tidak ada proses cloud setelah laptop mati.

## Migrasi nanti

Adapter dan transform terpisah dari UI. Migrasi PostgreSQL/Supabase dapat mengganti store serta model keamanan; deployment scheduler/API memerlukan desain ulang batas waktu dan kredensial. Tidak ada klaim tinggal mengganti connection string agar otomatis production-ready.
