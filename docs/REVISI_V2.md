# Revisi v2: biodata, koordinat dan persediaan

## Sumber nyata dan batasnya

WETTY unggahan (2), 17 tab; MAKLOON unggahan lama yang tersedia, 49 tab. Workbook tidak diubah. Pembaca tidak merekalkulasi rumus. Angka mengikuti snapshot masing-masing sumber, bukan otomatis tanggal hari ini.

## Mapping tambahan

| Sumber | Isi yang dibaca |
|---|---|
| `Data Mitra !A1:Y2000` (nama tab dicocokkan setelah trim bila unik) | 61 profil bernama; kelompok dicocokkan berdasarkan master nama/alias, bukan nomor baris |
| B/C/D/E/F/G | Nama, pemilik/PJ, HP, alamat, label+hyperlink Maps, PIC |
| H/I | Kapasitas drying/penggilingan dengan satuan asli |
| J–P | Jaminan, surat penawaran, negosiasi, penunjukan, tanggal/nomor PK, pajak |
| Q–V | Husker/whitener/polisher dan kapasitas |
| W–Y | Kategori kapasitas dan konfigurasi mesin |
| `REKAP HASIL SAMPING!A1:AM92` | Seluruh IN/SO/sisa pada range relevan, bukan hanya IN |
| Bekatul baris 5–45 | IN C:M, SO O:Y, sisa AB:AL; total N46/Z46/AM46 |
| Menir baris 50–90 | IN C:M, SO O:Y, sisa AB:AL; total N91/Z91/AM91 |
| `KERTAS KERJA GKP DONI!L6:U46` | HGL fisik masuk per gudang, **bukan stok HGL** |

Sumber IN utama, pengecekan HGL dan 41 tab detail MAKLOON tetap digunakan. Rekap dan detail tidak dijumlahkan bersama.

## Identitas, kelompok dan lokasi

- 41 profil utama terhubung ke 41 master monitoring; satu hubungan M033 berstatus review karena nama rekap `CV Nikmat Ketenangan Hati & SJE` tidak persis sama dengan biodata. Data kuantum tetap menggunakan master/sumber asli.
- 6 mitra tambahan dan 14 profil gudang disimpan terpisah, tidak menaikkan penyebut KPI.
- Lokasi: 16 titik dari teks koordinat sumber + 44 dari log resolver pengguna = 60/61. Provenance disimpan, verifikasi lapangan tidak diklaim.
- UD Sobat Padi lokasi kosong. Tidak diberi titik di tengah wilayah.
- Dua pasangan lokasi identik: Aneka Tani mitra/gudang dan Ridho Illahi/Kembangbahu. Peta memuat 58 posisi untuk 60 entitas, popup mempertahankan kedua identitas.
- Cache koordinat memakai kecocokan nama ternormalisasi **dan URL persis sama**. URL berubah -> lokasi pending, bukan pin lama.
- Sel GPS berupa label/hyperlink dibaca dari relationship XLSX; Google Sheets memakai cell metadata (hyperlink/textFormatRuns/formattedValue) selain batchGet nilai. Bukan pencarian geocoding berdasarkan nama.

## Gudang

`config/warehouses.json` mendefinisikan 14 profil + label inventory Trucuk III yang tidak punya profil terkonfirmasi. Alias eksplisit meliputi KARNGKEMBANG/Karangkembang. Trucuk III tidak disatukan dengan Trucuk.

11 kelompok gudang mempunyai blok hasil samping. Empat profil (Baureno, Kedungpring, Lamongrejo, Sukorejo) belum memiliki kolom pada rekap persediaan yang dipilih; tidak diberi stok nol. Rincian menunjukkan sumber sel, mitra asal, komoditas, IN, SO dan sisa.

Ada 16 sel sisa negatif pada snapshot ini. Nilai dipertahankan, warna/peringatan review muncul, dan angka sumber dapat ditelusuri. IN−SO hanya pemeriksaan, bukan kalkulasi pengganti SISA. SO belum ditetapkan sebagai bukti pergerakan fisik barang. Tidak ada transaksi mutasi/stok opname/reorder otomatis.

## Angka kontrol snapshot baru

| Sel | Nilai |
|---|---:|
| KERTAS KERJA GKP DONI!E47 | 169521768 |
| KERTAS KERJA GKP DONI!F47 | 167969443 |
| KERTAS KERJA GKP DONI!V47 | 87053500 |
| REKAP HASIL SAMPING!N46 / Z46 / AM46 | 8579280 / 7154275 / 1425005 |
| REKAP HASIL SAMPING!N91 / Z91 / AM91 | 1486351 / 1228927 / 257424 |

Kelima pemeriksaan KPI dan keenam pemeriksaan inventory cocok pada snapshot paket. Ini rekonsiliasi angka sumber, bukan pengesahan kewajiban bisnis atau kondisi gudang aktual.

## Endpoint tambahan

- `/api/warehouses` dan `/api/warehouses/:id` — metadata/totals/rincian.
- `/api/locations.geojson` — koordinat [longitude, latitude], tanpa nomor HP.
- `/api/inventory.csv` — seluruh baris/komoditas termasuk status dan sumber (bukan hanya tampilan terfilter).

## Peta aktual

Komponen lokal native Web Mercator, bukan Leaflet atau layanan Google Maps JavaScript. Peta dasar OpenStreetMap via tile standar, atribusi selalu ada; browser cache normal dan tile tampilan aktif saja. Pointer pan, zoom, fit, keyboard, filter, daftar lokasi dan marker gabungan disertakan. Internet memuat basemap; fallback offline diberi label jelas. Tidak ada API key peta.

## Belum diklaim

Target/kekurangan setoran belum disahkan; HGL stok tidak tersedia; lokasi belum diverifikasi fisik; live Google Sheets dan peta dasar online belum diuji di lingkungan pembangunan. Windows belum dites langsung. Lihat laporan pengujian untuk batas metode browser.
