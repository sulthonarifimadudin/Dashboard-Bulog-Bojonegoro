# Panduan Deploy Gratis: Vercel + Supabase + Google Sheets Realtime

Arsitektur cloud:
- **Vercel**: menyajikan frontend (`public/`), API backend + ETL (`api/index.mjs`), dan Cron Harian anti-pause (`vercel.json`).
- **Supabase (PostgreSQL)**: menyimpan snapshot dashboard & riwayat ETL (`supabase/schema.sql`).
- **Google Sheets (Apps Script)**: otomatis mendorong update ke Vercel ~4–5 detik setelah edit selesai (`scripts/google-apps-script-master.gs`), plus polling dashboard tiap 5 detik.

---

## Langkah 1 — Siapkan Database Supabase (Gratis)
1. Buka [supabase.com](https://supabase.com) → buat **New Project** (pilih region terdekat: **Singapore**).
2. Buka menu **SQL Editor → New Query**, salin seluruh isi file `supabase/schema.sql`, lalu klik **Run**.
3. Buka **Project Settings → API**, catat dua nilai ini:
   - **Project URL** → untuk `SUPABASE_URL`
   - **service_role secret** → untuk `SUPABASE_SERVICE_ROLE_KEY` *(jangan pernah dibagikan ke publik/frontend!)*

---

## Langkah 2 — Upload ke GitHub Private & Deploy ke Vercel (Gratis)
1. Buat repository **Private** baru di GitHub, lalu push kode project ini.
   - Pastikan `.env`, `secrets/`, `data/source/*.xlsx`, dan `data/runtime/*.sqlite` **tidak ikut ter-push** (sudah masuk `.gitignore`).
   - *Opsional untuk peta 60 titik lengkap*: karena `config/locations.json` dan `data/runtime/clean-dataset-template.json` ada di `.gitignore`, untuk repo **Private** kamu boleh menyertakannya dengan:
     ```powershell
     git add -f config/locations.json data/runtime/clean-dataset-template.json
     ```
2. Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repo GitHub Private kamu.
3. Di menu **Environment Variables**, isi variabel berikut:

| Variable | Contoh / Keterangan |
|---|---|
| `DATA_SOURCE` | `gsheets_live` |
| `GOOGLE_SHEET_MASTER_ID` | `15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg` |
| `SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | *(paste service_role key dari Supabase)* |
| `AUTH_REQUIRED` | `true` |
| `AUTH_SECRET` | *(buat string acak panjang minimal 32 karakter)* |
| `CRON_SECRET` | *(buat string acak panjang untuk Vercel Cron)* |
| `SYNC_SECRET` | *(buat string acak panjang untuk Google Apps Script)* |
| `MAP_TILES_ENABLED` | `true` |

4. Klik **Deploy**. Setelah selesai, catat domain Vercel kamu, misalnya `https://gkp-monitor-bulog.vercel.app`.
   - Cron harian di `vercel.json` otomatis berjalan tiap jam **08.00 WIB** (`0 1 * * *` UTC) agar data pagi selalu segar dan **Supabase tidak pernah kena pause 7 hari**.

---

## Langkah 3 — Aktifkan Auto-Push Realtime (~5 Detik) di Google Sheets
1. Buka Google Spreadsheet Master Data → menu **Extensions → Apps Script**.
2. Ganti isi script dengan versi terbaru dari `scripts/google-apps-script-master.gs`.
3. Isi 2 nilai di bagian `CONFIG` (atau lebih aman simpan lewat **Project Settings → Script Properties**):
   - `VERCEL_SYNC_URL` = `https://NAMA-PROJECT-KAMU.vercel.app/api/cron-sync`
   - `VERCEL_SYNC_SECRET` = *(harus sama persis dengan `SYNC_SECRET` di Vercel)*
4. Simpan script, muat ulang tab Google Sheets, lalu klik menu **⚡ Dashboard Sync → Aktifkan Auto-Push Realtime (~5 detik)** dan izinkan akses saat diminta Google.

---

## Cara Kerja Update ~5 Detik (Hemat Kuota Gratis)
- **Saat ada yang mengedit Google Sheets**: trigger `onSheetChangeRealtime` menunggu 4 detik (*debounce* agar edit beruntun tidak mengirim request berkali-kali), lalu mengirim 1 sinyal `POST` ke Vercel → Vercel menarik data & menyimpan ke Supabase → browser staf yang sedang terbuka (polling `/api/state` tiap 5 detik) langsung menampilkan angka terbaru.
- **Saat tidak ada yang mengedit**: **0 request** dikirim (aman dari limit kuota gratis Google Apps Script & Vercel).
- **Saat `syncMasterData()` dijalankan**: juga otomatis mendorong update ke Vercel.
- **Saat libur panjang >7 hari**: Cron harian Vercel tetap jalan sehingga Supabase tetap aktif.

---

## Catatan Keamanan Penting
- Di mode cloud Vercel, **kotak hint password bawaan otomatis disembunyikan** dari layar login.
- Akun `operasi` otomatis hanya melihat **Divisi Operasi** di Portal Utama; akun `admin` melihat semua 6 divisi.
- Untuk mengganti password atau menambah akun tanpa mengubah file di Git, kamu dapat mengisi Environment Variable `USERS_JSON` di Vercel dengan format array JSON seperti di `config/users.json`.

