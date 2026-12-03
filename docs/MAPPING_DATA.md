> **Arsip v1.** Dokumen ini mencatat rancangan/bukti versi awal. Untuk implementasi dan snapshot terbaru lihat README.md, REVISI_V2.md dan HASIL_PENGUJIAN_V2.md.

# Pemetaan dan kontrak angka

## Sumber aktual

Dua workbook memuat 16 + 49 tab. Paket tidak mengimpor semua 65 tab ke tabel dashboard. Sumber utama dibaca dari 3 tab WETTY dan 41 tab detail MAKLOON, dengan range terpilih. Inventaris menyeluruh tersedia pada `03_INVENTARIS_65_SHEET.csv`.

| KPI | Tab WETTY | Range |
|---|---|---|
| GKP pengadaan | KERTAS KERJA GKP DONI | E6:E46; nama B6:B46 |
| GKP sudah diolah | KERTAS KERJA GKP DONI | F6:F46 |
| HGL fisik masuk | KERTAS KERJA GKP DONI | V6:V46; gudang L6:U46 |
| Bekatul IN | REKAP HASIL SAMPING | N5:N45; gudang C5:M45 |
| Menir IN | REKAP HASIL SAMPING | N50:N90; gudang C50:M90 |
| Hasil samping masuk | Agregat dua IN di atas | Bekatul + menir, tanpa SO/stok/pembayaran |
| Target dan kekurangan HGL/HS | Belum disahkan | NULL / “—” |

Validasi header utama termasuk penanda TOTAL B47, B46, B91. Penambahan/pergeseran baris harus memicu pemeriksaan mapping, bukan dibaca diam-diam. Master mitra bersifat konfigurasi stabil `M001`–`M041`, bukan primary key nomor baris.

Tanggal sumber dibaca dari A1 masing-masing tab utama. Pada unggahan: GKP/HGL 2 November 2026, hasil samping 28 Oktober 2026. Waktu ETL adalah waktu membaca, bukan waktu staf mengubah data.

## Pembanding

- WETTY `Rekap Pemasukan per Mitra!B2:D42`: banding HGL fisik per mitra. Alias belum disahkan tidak digabung otomatis.
- MAKLOON 41 tab: identitas C2, kota C6, pengadaan K6, pengolahan Q6, HGL ERP S6, menir produksi V6, bekatul produksi W6.
- HGL ERP/produksi dibandingkan sebagai **basis berbeda**, bukan substitusi realisasi fisik atau perhitungan shortfall.
- Empat pasangan nama detail perlu disahkan: UD Pangestu/PANG, UD–CV Sumber Padi Unggul/SPU, CV Nikmat Ketenangan Hati & SJE/SJENKH, Wahyu Mulia–Mulya/WM. Identitas detail yang belum pasti tidak dipakai untuk menimpa angka utama.
- `Rekap All` tidak dipilih menjadi sumber tunggal karena cakupan nama/nilai pada snapshot tidak lengkap.

## Total kontrol pada file unggahan

| Ukuran | Nilai sumber (kg) |
|---|---:|
| PO GKP | 168949930 |
| GKP ERP sudah olah | 167436263 |
| HGL fisik masuk | 86731050 |
| Bekatul IN | 8512406 |
| Menir IN | 1476044 |
| Bekatul + menir IN | 9988450 |

Lima angka pertama dicocokkan dengan sel TOTAL masing-masing sumber. Total gabungan hanya menjumlahkan bekatul dan menir valid. Baris TOTAL tidak dimasukkan lagi sebagai transaksi/mitra.

## Mengisi target/kekurangan setelah sumber resmi ditemukan

`config/optional-metrics.json` mempunyai slot `hgl_due`, `hgl_short`, `byproduct_due`, `byproduct_short`, serta rincian bekatul/menir. Semuanya nonaktif secara default.

Aktifkan hanya setelah kolom, definisi, satuan, periode, dan nama mitra dikonfirmasi oleh pemilik data. Contoh **struktur konfigurasi**, bukan kolom resmi:

```json
{
  "enabled": true,
  "approved": true,
  "book": "wetty",
  "sheet": "NAMA_TAB_RESMI",
  "range": "A1:E42",
  "startRow": 2,
  "endRow": 42,
  "nameCol": "B",
  "valueCol": "D",
  "headerCell": "D1",
  "expectedHeader": "TEKS_HEADER_RESMI",
  "unit": "kg",
  "definition": "Definisi yang telah disahkan pemilik data, periode dan cakupannya"
}
```

Jangan menyalin contoh dan menandainya approved tanpa konfirmasi. Mapping aktif membaca nilai **langsung** dari sumber; aplikasi tidak melakukan `target = pengadaan × rendemen` atau `kurang = target − realisasi`. Sel target/kurang yang sudah dihitung oleh spreadsheet boleh dibaca setelah definisinya disahkan.

Nama mitra harus cocok dengan master atau alias yang disahkan. Tidak ada fuzzy matching. Struktur lebih kompleks dari range baris per mitra memerlukan penyesuaian adapter/parser; bukan mengganti angka di frontend.

`config/source-map.json` memuat `definitionsApproved: false`. Hanya ubah setelah definisi pengadaan, GKP/GKG, satuan, dan cakupan hasil samping disahkan. Terlepas dari flag itu, semua KPI wajib tetap harus mempunyai cakupan 41/41 agar kelengkapan data dinyatakan penuh.

## Kebijakan kualitas

- Nilai `0` sah berbeda dari sel kosong (`missing`), error (`error`), dan sumber belum dipetakan (`unmapped`).
- Error sel tidak membatalkan seluruh aplikasi: nilai itu NULL, total ditandai parsial, issue tercatat.
- Header bergeser, mitra utama hilang/ganda/asing, file/tab wajib hilang: publikasi snapshot baru ditolak. Snapshot valid terakhir tetap ada.
- Nilai negatif dianggap perlu pemeriksaan, bukan dibalik otomatis.
- Deduplikasi berdasarkan isi snapshot; sinkronisasi identik hanya menambah log, bukan menggandakan kuantum.
- Penyimpanan: maksimum 20 versi snapshot terakhir plus current jika diperlukan; 200 run ETL disimpan, 40 ditampilkan. Ini bukan histori transaksi lengkap.
- Agregasi dilakukan dengan desimal string/BigInt; pembulatan kg/ton hanya pada tampilan. Nilai tepat dan sel asal dapat dilihat di Asal angka.
