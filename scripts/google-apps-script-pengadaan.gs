/**
 * ============================================================================
 * SCRIPT SINKRONISASI REALTIME: MASTER DATA PENGADAAN 2026
 * PERUM BULOG KANTOR CABANG BOJONEGORO (DIVISI PENGADAAN)
 * ============================================================================
 *
 * Sumber Data:
 *   LAPORAN PENGADAAN 2026
 *   https://docs.google.com/spreadsheets/d/16yaRiBKDl5SSMQN0an7Jd94eYIVSnd9r9IRSYCKnPCM/edit
 *
 * Tab yang Otomatis Dibuat & Diisi di Spreadsheet "Master Data Pengadaan":
 *   1. Master Ringkasan Wilayah  (Target vs Realisasi Gabah/Beras & Jagung + Setara Beras)
 *   2. Master Tren Bulanan       (Tren serapan Jan-Des per komoditas & wilayah)
 *   3. Master Vendor GKP         (Rekap vendor Gabah/Beras: MPP vs Petani/Poktan)
 *   4. Master Target Mitra       (Target vs Realisasi Setara Beras per Mitra Pangan)
 *   5. Master Vendor Jagung      (Rekap vendor/petani Jagung Pipil Kering & Kemasan)
 *   6. Master Transaksi PO       (Transaksi ERP PO/LHPK/Inbound Gabah/Beras & Jagung)
 *
 * CARA PASANG (CUKUP 1X):
 *   1. Buat Google Spreadsheet baru, beri nama: "Master Data Pengadaan".
 *   2. Klik menu: Ekstensi -> Apps Script.
 *   3. Hapus isi default Code.gs, lalu paste seluruh isi file ini -> Simpan (Ctrl+S).
 *   4. Di toolbar atas Apps Script, pilih fungsi: "installPengadaanRealtimeTrigger"
 *      lalu klik Jalankan (Run) dan izinkan akses Google Sheets.
 *   5. Selesai! Semua 6 tab Master Data Pengadaan langsung terisi otomatis dan akan
 *      dicek otomatis setiap 1 menit (hanya tulis ulang & push ke Vercel bila ada perubahan).
 *
 *   (Opsional) Atur bagikan Spreadsheet "Master Data Pengadaan" menjadi
 *   "Siapa saja yang memiliki link -> Pelihat (Viewer)" agar Dashboard bisa membacanya
 *   secara realtime tanpa login Google.
 */

const PGD_CONFIG = {
  // ID Spreadsheet Sumber: LAPORAN PENGADAAN 2026 (cukup punya akses Lihat / Viewer)
  SOURCE_SPREADSHEET_ID: '16yaRiBKDl5SSMQN0an7Jd94eYIVSnd9r9IRSYCKnPCM',

  // Nama Tab Sumber (mendukung variasi nama tab di Google Sheets vs Excel)
  SOURCE_SHEETS: {
    KODAM: ['KODAM'],
    GKP_BULAN: ['GKP/BULAN', 'GKPBULAN'],
    REKAP_GKP: ['REKAP GKP'],
    TARGET_REALISASI: ['Target Realisasi', 'TARGET REALISASI'],
    GKP_PSO: ['GKP PSO'],
    BERAS_KOM: ['Beras KOM', 'BERAS KOM'],
    REKAP_JPK: ['REKAP JPK'],
    JAGUNG_BULAN: ['JAGUNG/BULAN', 'JAGUNGBULAN'],
    JAGUNG_PSO: ['JAGUNG PSO']
  },

  // Nama 6 Tab Tujuan di Spreadsheet "Master Data Pengadaan"
  TARGET_SHEETS: {
    RINGKASAN: 'Master Ringkasan Wilayah',
    BULANAN: 'Master Tren Bulanan',
    VENDOR_GKP: 'Master Vendor GKP',
    TARGET_MITRA: 'Master Target Mitra',
    VENDOR_JAGUNG: 'Master Vendor Jagung',
    TRANSAKSI_PO: 'Master Transaksi PO'
  },

  // === Integrasi Push Realtime ke Dashboard Vercel (opsional, isi setelah deploy) ===
  VERCEL_SYNC_URL: 'https://dashboard-bulog-bojonegoro.vercel.app/api/cron-sync',
  VERCEL_SYNC_SECRET: '' // Sama dengan SYNC_SECRET di Vercel (atau simpan di Script Properties: VERCEL_SYNC_SECRET)
};

const PGD_MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/**
 * Menu Custom di Google Sheets agar bisa sync 1x klik dari toolbar.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('⚡ Pengadaan Sync')
    .addItem('Sinkronkan Semua Data Pengadaan Sekarang', 'syncMasterDataPengadaanManual')
    .addItem('Aktifkan Auto-Sync Realtime (Tiap 1 Menit)', 'installPengadaanRealtimeTrigger')
    .addSeparator()
    .addItem('Kirim Sinyal Update ke Dashboard Vercel', 'notifyPengadaanDashboardManual')
    .addToUi();
}

function syncMasterDataPengadaanManual() {
  syncMasterDataPengadaan(false);
}

function notifyPengadaanDashboardManual() {
  var res = notifyPengadaanDashboard_('manual_menu');
  try {
    SpreadsheetApp.getUi().alert(res ? ('Push Vercel: HTTP ' + res.code) : 'Push dilewati: VERCEL_SYNC_URL / VERCEL_SYNC_SECRET belum diisi.');
  } catch (e) {}
}

// ======================== HELPER PARSING & FORMAT ========================

function pgdGetSheet_(ss, candidateNames) {
  for (var i = 0; i < candidateNames.length; i++) {
    var sh = ss.getSheetByName(candidateNames[i]);
    if (sh) return sh;
  }
  // Fallback case-insensitive + abaikan spasi/slash
  var all = ss.getSheets();
  var norm = function(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var targets = candidateNames.map(norm);
  for (var j = 0; j < all.length; j++) {
    if (targets.indexOf(norm(all[j].getName())) >= 0) return all[j];
  }
  return null;
}

function pgdNum_(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v).trim();
  if (!s || s === '-' || s.charAt(0) === '#' || s.indexOf('Err:') === 0) return 0;
  s = s.replace(/[\u00a0 ]/g, '');
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (s.indexOf(',') >= 0) {
    if (/^[+-]?\d{1,3}(?:,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  var n = Number(s);
  return isFinite(n) ? n : 0;
}

function pgdStr_(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\s+/g, ' ').trim();
}

function pgdNormRegion_(raw) {
  var s = String(raw || '').toUpperCase();
  if (s.indexOf('BOJONEGORO') >= 0) return 'Bojonegoro';
  if (s.indexOf('LAMONGAN') >= 0) return 'Lamongan';
  if (s.indexOf('TUBAN') >= 0) return 'Tuban';
  return raw ? pgdStr_(raw) : 'Lainnya';
}

function pgdFormatDateIso_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  if (typeof v === 'number' && v >= 30000 && v <= 70000) {
    var d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  var s = pgdStr_(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})$/.exec(s);
  if (dmy) {
    var dd = Number(dmy[1]), mm = Number(dmy[2]), yy = Number(dmy[3]);
    if (mm > 12 && dd <= 12) { var tmp = dd; dd = mm; mm = tmp; }
    return yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }
  return '';
}

function pgdParsePeriodDate_(text) {
  var m = /(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})/.exec(String(text || ''));
  if (!m) return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  var months = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  var mi = months.indexOf(m[2].toUpperCase());
  if (mi < 0) return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  return m[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
}

function pgdReadValues_(ss, sheetCandidates) {
  var sh = pgdGetSheet_(ss, sheetCandidates);
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return [];
  return sh.getRange(1, 1, lastRow, lastCol).getValues();
}

// ======================== PARSER TIAP MODUL ========================

function pgdParsePoRows_(values, kind) {
  var out = [];
  var lastPo = { mitra: '', gudang: '', sku: '', poNo: '', poDate: '', dueDate: '', qtyKg: 0, priceRp: 0, totalRp: 0 };
  var startRow = kind === 'JAGUNG' ? 7 : 8; // 0-indexed (row 8 untuk Jagung, row 9 untuk GKP)

  for (var r = startRow; r < values.length; r++) {
    var row = values[r];
    if (!row) continue;
    var a = pgdStr_(row[0]);
    var b = pgdStr_(row[1]);
    var c = pgdStr_(row[2]);
    var d = pgdStr_(row[3]);
    var e = pgdStr_(row[4]);
    var f = row[5];
    var g = row[6];
    var h = pgdNum_(row[7]);
    var qcCell = pgdStr_(row[10]);
    var inCell = pgdStr_(row[14]);

    // Deteksi dinamis akhir tabel transaksi ERP (tanpa hardcode nomor baris 2725)
    if (/^(GRAND\s+)?TOTAL$/i.test(b) || /^(GRAND\s+)?TOTAL$/i.test(a)) {
      if (out.length >= 100 && !e && !qcCell && !inCell) break;
      continue;
    }
    if (/^(JUMLAH|SUBTOTAL)/i.test(b)) continue;
    if (pgdStr_(f) && /lunas/i.test(pgdStr_(f))) continue;
    if (!b && !e && !qcCell && !inCell && !h) continue;
    if (e && !/^PO/i.test(e) && !lastPo.poNo) continue;

    // Abaikan baris ringkasan bawah yang bukan baris PO maupun pengiriman lanjutan
    var hasDeliveryData = Boolean(qcCell || inCell || pgdNum_(row[12]) > 0 || pgdNum_(row[16]) > 0);
    if (!e && !d && !hasDeliveryData && h === 0) continue;

    var isNewPo = Boolean(e && /^PO/i.test(e)) || Boolean(a && /^\d+(\.\d+)?$/.test(a) && b);
    var poNo = e || lastPo.poNo;
    var mitra = b || lastPo.mitra;
    var gudangRaw = c || lastPo.gudang;
    var sku = d || lastPo.sku;
    var poDate = pgdFormatDateIso_(f) || (isNewPo ? '' : lastPo.poDate);
    var dueDate = pgdFormatDateIso_(g) || (isNewPo ? '' : lastPo.dueDate);
    var qtyKg = h;
    var priceRp = pgdNum_(row[8]);
    var totalRp = pgdNum_(row[9]);

    var qcNo = pgdStr_(row[10]);
    var qcDate = pgdFormatDateIso_(row[11]);
    var qcKg = pgdNum_(row[12]);
    var tmsKg = pgdNum_(row[13]);
    var inNo = pgdStr_(row[14]);
    var inDate = pgdFormatDateIso_(row[15]);
    var inKg = kind === 'JAGUNG' ? qcKg : pgdNum_(row[16]);
    var sisaPoKg = kind === 'JAGUNG' ? 0 : pgdNum_(row[17]);

    if (!mitra && !poNo) continue;
    if (isNewPo) {
      lastPo = { mitra: mitra, gudang: gudangRaw, sku: sku, poNo: poNo, poDate: poDate, dueDate: dueDate, qtyKg: qtyKg, priceRp: priceRp, totalRp: totalRp };
    }

    var normGudang = pgdNormRegion_(gudangRaw);
    out.push([
      out.length + 1,
      kind,
      mitra,
      normGudang !== 'Lainnya' ? normGudang : gudangRaw,
      sku,
      poNo,
      poDate,
      dueDate,
      qtyKg,
      priceRp,
      totalRp,
      qcNo,
      qcDate,
      qcKg,
      tmsKg,
      inNo,
      inDate,
      inKg,
      sisaPoKg
    ]);
  }
  return out;
}

function pgdExtractAll_(srcSs) {
  // 1. KODAM (Gabah/Beras per Wilayah)
  var kodamVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.KODAM);
  var periodDate = pgdParsePeriodDate_(kodamVals[2] ? kodamVals[2][0] : '');
  var gkpRegions = [];
  for (var r = 6; r <= 8 && r < kodamVals.length; r++) {
    var row = kodamVals[r];
    if (!row || !pgdStr_(row[1])) continue;
    var regName = pgdNormRegion_(row[1]);
    var targetKg = Math.round(pgdNum_(row[3]) * 1000 * 100) / 100;
    var prevKg = Math.round(pgdNum_(row[7]) * 1000 * 100) / 100;
    var todayKg = Math.round(pgdNum_(row[11]) * 1000 * 100) / 100;
    var realKg = Math.round(pgdNum_(row[15]) * 1000 * 100) / 100;
    var setaraTargetKg = Math.round(pgdNum_(row[5]) * 1000 * 100) / 100;
    var setaraRealKg = Math.round(pgdNum_(row[17]) * 1000 * 100) / 100;
    gkpRegions.push({
      region: regName,
      targetKg: targetKg,
      prevKg: prevKg,
      todayKg: todayKg,
      realKg: realKg,
      remainingKg: targetKg - realKg,
      pct: targetKg > 0 ? Number(((realKg / targetKg) * 100).toFixed(2)) : 0,
      setaraTargetKg: setaraTargetKg,
      setaraRealKg: setaraRealKg,
      setaraPct: setaraTargetKg > 0 ? Number(((setaraRealKg / setaraTargetKg) * 100).toFixed(2)) : 0
    });
  }

  // 2. Beras KOM (Catatan sekunder)
  var berasKomVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.BERAS_KOM);
  var berasKomQcKg = 0, berasKomValueRp = 0;
  for (var bk = 0; bk < berasKomVals.length; bk++) {
    if (pgdStr_(berasKomVals[bk][1]).toUpperCase() === 'TOTAL') {
      berasKomValueRp = pgdNum_(berasKomVals[bk][9]);
      berasKomQcKg = pgdNum_(berasKomVals[bk][15]);
    }
  }
  var berasKomNote = 'Beras KOM: ' + (berasKomQcKg / 1000).toFixed(1).replace('.', ',') + ' ton (Rp ' + (berasKomValueRp / 1e9).toFixed(2).replace('.', ',') + ' M)';

  // 3. GKP/BULAN
  var gkpBulanVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.GKP_BULAN);
  var gkpMonthlyByReg = {
    Bojonegoro: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Lamongan:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Tuban:      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  };
  for (var gb = 0; gb < gkpBulanVals.length; gb++) {
    var reg = pgdNormRegion_(gkpBulanVals[gb][0]);
    if (!gkpMonthlyByReg[reg]) continue;
    for (var m = 0; m < 12; m++) {
      gkpMonthlyByReg[reg][m] += pgdNum_(gkpBulanVals[gb][m + 1]);
    }
  }

  // 4. REKAP GKP (Vendor Gabah/Beras) - deteksi akhir tabel dinamis di baris TOTAL
  var rekapGkpVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.REKAP_GKP);
  var gkpVendors = [];
  var curGkpReg = 'Bojonegoro';
  for (var vg = 6; vg < rekapGkpVals.length; vg++) {
    var vr = rekapGkpVals[vg];
    if (!vr) continue;
    var vName = pgdStr_(vr[1]);
    if (/^TOTAL$/i.test(vName) || /^TOTAL$/i.test(pgdStr_(vr[0]))) {
      if (gkpVendors.length >= 10) break;
      continue;
    }
    if (/^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(vName)) {
      if (vName.toUpperCase() === 'BOJONEGORO') curGkpReg = 'Tuban';
      else if (vName.toUpperCase() === 'TUBAN') curGkpReg = 'Lamongan';
      continue;
    }
    if (!pgdStr_(vr[0]) || !vName) continue;
    gkpVendors.push([
      gkpVendors.length + 1,
      vName,
      pgdStr_(vr[2]).toUpperCase() || 'LAINNYA',
      curGkpReg,
      pgdStr_(vr[3]),
      pgdStr_(vr[4]),
      pgdNum_(vr[5]),
      pgdNum_(vr[6]),
      pgdNum_(vr[7])
    ]);
  }

  // 5. Target Realisasi (Mitra Pangan)
  var targetVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.TARGET_REALISASI);
  var targetMitra = [];
  for (var tm = 7; tm < targetVals.length; tm++) {
    var tr = targetVals[tm];
    if (!tr) continue;
    var mName = pgdStr_(tr[1]);
    if (!mName || /^JUMLAH/i.test(mName)) continue;
    var tTargetKg = Math.round(pgdNum_(tr[4]) * 1000 * 100) / 100;
    var tGkpKg = Math.round(pgdNum_(tr[7]) * 1000 * 100) / 100;
    var tBerasKg = Math.round(pgdNum_(tr[10]) * 1000 * 100) / 100;
    var tSetaraKg = Math.round(pgdNum_(tr[11]) * 1000 * 100) / 100;
    var tSisaKg = Math.round(pgdNum_(tr[12]) * 1000 * 100) / 100;
    var tPct = tTargetKg > 0 ? Number(((tSetaraKg / tTargetKg) * 100).toFixed(2)) : '';
    targetMitra.push([
      targetMitra.length + 1,
      mName,
      pgdStr_(tr[2]),
      pgdStr_(tr[3]) || '-',
      tTargetKg,
      tGkpKg,
      tBerasKg,
      tSetaraKg,
      tSisaKg,
      tPct
    ]);
  }

  // 6. REKAP JPK (Vendor & Target Jagung) - deteksi akhir tabel dinamis di baris TOTAL
  var rekapJpkVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.REKAP_JPK);
  var jpkVendors = [];
  var jpkCurReg = 'Bojonegoro';
  var jpkRegReal = { Bojonegoro: 0, Tuban: 0, Lamongan: 0 };
  var jpkRegTarget = { Bojonegoro: 0, Tuban: 0, Lamongan: 0 };
  var jpkCurahKg = 0, jpk50Kg = 0;
  var jpkAfterTotal = false;

  for (var rj = 6; rj < rekapJpkVals.length; rj++) {
    var jr = rekapJpkVals[rj];
    if (!jr) continue;
    var jName = pgdStr_(jr[1]);
    var jNo = pgdStr_(jr[0]);

    if (!jpkAfterTotal) {
      if (/^TOTAL$/i.test(jName) || /^TOTAL$/i.test(jNo)) {
        if (jpkVendors.length >= 10) jpkAfterTotal = true;
        continue;
      }
      // Subtotal wilayah (tanpa nomor di kol A)
      if (/^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(jName) && !jNo) {
        var jReg = pgdNormRegion_(jName);
        if (pgdNum_(jr[8]) > 0 && pgdStr_(jr[6]) !== '') {
          jpkRegReal[jReg] = pgdNum_(jr[8]);
          if (jReg === 'Bojonegoro') jpkCurReg = 'Tuban';
          else if (jReg === 'Tuban') jpkCurReg = 'Lamongan';
        }
        continue;
      }
      if (!jNo || !jName) continue;

      var ket = pgdStr_(jr[2]).toUpperCase() || 'LAINNYA';
      var kemasan = pgdStr_(jr[5]).toUpperCase() || '50 KG';
      var vReg = jpkCurReg;
      if (/BOJONEGORO/i.test(ket)) vReg = 'Bojonegoro';
      else if (/TUBAN/i.test(ket)) vReg = 'Tuban';
      else if (/LAMONGAN/i.test(ket)) vReg = 'Lamongan';

      jpkVendors.push([
        jpkVendors.length + 1,
        jName,
        ket,
        vReg,
        pgdStr_(jr[3]),
        pgdStr_(jr[4]),
        kemasan,
        pgdNum_(jr[6]),
        pgdNum_(jr[7]),
        pgdNum_(jr[8])
      ]);
    } else {
      // Blok ringkasan kemasan & target per wilayah setelah baris TOTAL
      var hTxt = pgdStr_(jr[7]).toUpperCase();
      if (hTxt.indexOf('CURAH') >= 0 && pgdNum_(jr[8]) > 0) jpkCurahKg = pgdNum_(jr[8]);
      if (hTxt.indexOf('50') >= 0 && pgdNum_(jr[8]) > 0) jpk50Kg = pgdNum_(jr[8]);
      if (/^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(jName) && pgdNum_(jr[2]) > 0) {
        jpkRegTarget[pgdNormRegion_(jName)] = pgdNum_(jr[2]);
      }
    }
  }

  // Fallback jika subtotal wilayah / kemasan kosong
  ['Bojonegoro', 'Lamongan', 'Tuban'].forEach(function(regKey) {
    if (!jpkRegReal[regKey]) {
      var s = 0;
      for (var k = 0; k < jpkVendors.length; k++) {
        if (jpkVendors[k][3] === regKey) s += jpkVendors[k][9];
      }
      jpkRegReal[regKey] = s;
    }
  });
  if (!jpkCurahKg && !jpk50Kg) {
    for (var k2 = 0; k2 < jpkVendors.length; k2++) {
      if (String(jpkVendors[k2][6]).indexOf('CURAH') >= 0) jpkCurahKg += jpkVendors[k2][9];
      else jpk50Kg += jpkVendors[k2][9];
    }
  }

  var jagungRegions = ['Lamongan', 'Tuban', 'Bojonegoro'].map(function(regKey) {
    var tgt = jpkRegTarget[regKey] || 0;
    var rl = jpkRegReal[regKey] || 0;
    return {
      region: regKey,
      targetKg: tgt,
      prevKg: rl,
      todayKg: 0,
      realKg: rl,
      remainingKg: tgt - rl,
      pct: tgt > 0 ? Number(((rl / tgt) * 100).toFixed(2)) : 0,
      setaraTargetKg: '',
      setaraRealKg: '',
      setaraPct: ''
    };
  });
  var jpkTotalKg = jpkRegReal.Lamongan + jpkRegReal.Tuban + jpkRegReal.Bojonegoro;
  var jagungNote = 'Kemasan 50 Kg: ' + (jpk50Kg / 1000).toFixed(1).replace('.', ',') + ' ton | Curah: ' + (jpkCurahKg / 1000).toFixed(1).replace('.', ',') + ' ton (' + (jpkTotalKg > 0 ? ((jpkCurahKg / jpkTotalKg) * 100).toFixed(1) : '0') + '%)';

  // 7. JAGUNGBULAN
  var jagungBulanVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.JAGUNG_BULAN);
  var jagungMonthlyByReg = {
    Bojonegoro: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Lamongan:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Tuban:      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  };
  var jActiveReg = 'Bojonegoro';
  for (var jb = 6; jb < jagungBulanVals.length; jb++) {
    var jbr = jagungBulanVals[jb];
    if (!jbr) continue;
    var aTxt = pgdStr_(jbr[0]).toUpperCase();
    var dTxt = pgdStr_(jbr[3]).toUpperCase();
    if (aTxt.indexOf('TOTAL') === 0) {
      if (aTxt.indexOf('BOJONEGORO') >= 0) jActiveReg = 'Tuban';
      else if (aTxt.indexOf('TUBAN') >= 0) jActiveReg = 'Lamongan';
      continue;
    }
    if (!aTxt || !pgdStr_(jbr[2])) continue;
    var jbReg = jActiveReg;
    if (dTxt.indexOf('BOJONEGORO') >= 0) jbReg = 'Bojonegoro';
    else if (dTxt.indexOf('TUBAN') >= 0) jbReg = 'Tuban';
    else if (dTxt.indexOf('LAMONGAN') >= 0) jbReg = 'Lamongan';
    for (var jm = 0; jm < 12; jm++) {
      jagungMonthlyByReg[jbReg][jm] += pgdNum_(jbr[jm + 4]);
    }
  }

  // 8. Transaksi ERP PO (GKP PSO + JAGUNG PSO)
  var gkpPoVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.GKP_PSO);
  var jagungPoVals = pgdReadValues_(srcSs, PGD_CONFIG.SOURCE_SHEETS.JAGUNG_PSO);
  var gkpPoRows = pgdParsePoRows_(gkpPoVals, 'GABAH_BERAS');
  var jagungPoRows = pgdParsePoRows_(jagungPoVals, 'JAGUNG');
  var allPoRows = gkpPoRows.concat(jagungPoRows);
  for (var pIdx = 0; pIdx < allPoRows.length; pIdx++) {
    allPoRows[pIdx][0] = pIdx + 1;
  }

  return {
    periodDate: periodDate,
    gkpRegions: gkpRegions,
    jagungRegions: jagungRegions,
    berasKomNote: berasKomNote,
    jagungNote: jagungNote,
    gkpMonthlyByReg: gkpMonthlyByReg,
    jagungMonthlyByReg: jagungMonthlyByReg,
    gkpVendors: gkpVendors,
    targetMitra: targetMitra,
    jpkVendors: jpkVendors,
    allPoRows: allPoRows
  };
}

// ======================== WRITER & STYLING ========================

function pgdGetOrCreateSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function pgdWriteStyledTable_(sheet, bannerRow, headers, dataRows, totalRow, numberColIndexes, pctColIndexes) {
  var rows = [bannerRow, headers];
  for (var i = 0; i < dataRows.length; i++) rows.push(dataRows[i]);
  if (totalRow) rows.push(totalRow);

  sheet.clear();
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);

  // Styling Hijau Divisi Pengadaan
  sheet.getRange(1, 1, 1, headers.length).setBackground('#E8F5E9').setFontColor('#14532D').setFontWeight('bold');
  sheet.getRange(2, 1, 1, headers.length).setBackground('#14532D').setFontColor('#FFFFFF').setFontWeight('bold');
  if (totalRow) {
    sheet.getRange(rows.length, 1, 1, headers.length).setBackground('#F0FDF4').setFontColor('#14532D').setFontWeight('bold');
  }
  sheet.setFrozenRows(2);

  var bodyCount = rows.length - 2;
  if (bodyCount > 0) {
    for (var n = 0; n < (numberColIndexes || []).length; n++) {
      sheet.getRange(3, numberColIndexes[n], bodyCount, 1).setNumberFormat('#,##0');
    }
    for (var p = 0; p < (pctColIndexes || []).length; p++) {
      sheet.getRange(3, pctColIndexes[p], bodyCount, 1).setNumberFormat('0.00"%"');
    }
  }
}

function pgdComputeHash_(data) {
  var poQty = 0, poVal = 0, poQc = 0, poTms = 0, poIn = 0, poSisa = 0, poDocs = 0;
  for (var i = 0; i < data.allPoRows.length; i++) {
    var p = data.allPoRows[i];
    poQty += p[8] || 0;
    poVal += p[10] || 0;
    poQc += p[13] || 0;
    poTms += p[14] || 0;
    poIn += p[17] || 0;
    poSisa += p[18] || 0;
    if (p[11]) poDocs++;
    if (p[15]) poDocs++;
  }
  var vGkpSum = data.gkpVendors.reduce(function(s, v) { return s + (v[8] || 0); }, 0);
  var vJpkSum = data.jpkVendors.reduce(function(s, v) { return s + (v[9] || 0); }, 0);
  var tMitraSum = data.targetMitra.reduce(function(s, m) { return s + (m[7] || 0); }, 0);
  var sig = [
    data.periodDate,
    data.gkpRegions.map(function(x) { return x.region + ':' + x.targetKg + ':' + x.realKg + ':' + x.setaraRealKg; }).join(','),
    data.jagungRegions.map(function(x) { return x.region + ':' + x.targetKg + ':' + x.realKg; }).join(','),
    data.gkpVendors.length + ':' + vGkpSum,
    data.targetMitra.length + ':' + tMitraSum,
    data.jpkVendors.length + ':' + vJpkSum,
    data.allPoRows.length + ':' + poQty + ':' + poVal + ':' + poQc + ':' + poTms + ':' + poIn + ':' + poSisa + ':' + poDocs,
    data.berasKomNote,
    data.jagungNote
  ].join('|');
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sig);
  return digest.map(function(b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('').slice(0, 24);
}

// ======================== FUNGSI UTAMA SINKRONISASI ========================

/**
 * Sinkronisasi seluruh 6 tab Master Data Pengadaan dari LAPORAN PENGADAAN 2026.
 * @param {boolean} skipIfUnchanged Jika true (dipanggil trigger 1 menit), lewati penulisan bila data tidak berubah.
 */
function syncMasterDataPengadaan(skipIfUnchanged) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    Logger.log('[Pengadaan Sync] Dilewati karena proses sync lain sedang berjalan.');
    return;
  }

  try {
    var masterSs = SpreadsheetApp.getActiveSpreadsheet();
    var srcSs = SpreadsheetApp.openById(PGD_CONFIG.SOURCE_SPREADSHEET_ID);
    var data = pgdExtractAll_(srcSs);
    var hash = pgdComputeHash_(data);

    var props = PropertiesService.getScriptProperties();
    var prevHash = props.getProperty('PENGADAAN_LAST_HASH') || '';
    if (skipIfUnchanged === true && hash === prevHash) {
      Logger.log('[Pengadaan Sync] Tidak ada perubahan data (hash=' + hash + ').');
      return;
    }

    var nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm:ss') + ' WIB';

    // --- 1. Master Ringkasan Wilayah ---
    var h1 = [
      'KOMODITAS', 'WILAYAH', 'TARGET (KG)', 'REALISASI S/D KEMARIN (KG)',
      'REALISASI HARI INI (KG)', 'REALISASI S/D HARI INI (KG)', 'SISA / SURPLUS (KG)',
      'CAPAIAN (%)', 'TARGET SETARA BERAS (KG)', 'REALISASI SETARA BERAS (KG)',
      'CAPAIAN SETARA (%)', 'PERIODE DATA', 'CATATAN'
    ];
    var b1 = new Array(h1.length).fill('');
    b1[0] = 'MASTER DATA PENGADAAN 2026 - RINGKASAN PER WILAYAH (PERUM BULOG KC BOJONEGORO)';
    b1[8] = 'Periode: ' + data.periodDate;
    b1[11] = 'Update: ' + nowStr;

    var rows1 = [];
    var gTgt = 0, gPrev = 0, gToday = 0, gReal = 0, gSetTgt = 0, gSetReal = 0;
    data.gkpRegions.forEach(function(r) {
      gTgt += r.targetKg; gPrev += r.prevKg; gToday += r.todayKg; gReal += r.realKg;
      gSetTgt += r.setaraTargetKg; gSetReal += r.setaraRealKg;
      rows1.push(['GABAH_BERAS', r.region, r.targetKg, r.prevKg, r.todayKg, r.realKg, r.remainingKg, r.pct, r.setaraTargetKg, r.setaraRealKg, r.setaraPct, data.periodDate, '']);
    });
    rows1.push([
      'GABAH_BERAS', 'TOTAL', gTgt, gPrev, gToday, gReal, gTgt - gReal,
      gTgt > 0 ? Number(((gReal / gTgt) * 100).toFixed(2)) : 0,
      gSetTgt, gSetReal,
      gSetTgt > 0 ? Number(((gSetReal / gSetTgt) * 100).toFixed(2)) : 0,
      data.periodDate, data.berasKomNote
    ]);

    var jTgt = 0, jPrev = 0, jToday = 0, jReal = 0;
    data.jagungRegions.forEach(function(r) {
      jTgt += r.targetKg; jPrev += r.prevKg; jToday += r.todayKg; jReal += r.realKg;
      rows1.push(['JAGUNG', r.region, r.targetKg, r.prevKg, r.todayKg, r.realKg, r.remainingKg, r.pct, '', '', '', data.periodDate, '']);
    });
    rows1.push([
      'JAGUNG', 'TOTAL', jTgt, jPrev, jToday, jReal, jTgt - jReal,
      jTgt > 0 ? Number(((jReal / jTgt) * 100).toFixed(2)) : 0,
      '', '', '', data.periodDate, data.jagungNote
    ]);

    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.RINGKASAN),
      b1, h1, rows1, null, [3, 4, 5, 6, 7, 9, 10], [8, 11]
    );

    // --- 2. Master Tren Bulanan ---
    var h2 = ['KOMODITAS', 'WILAYAH'].concat(PGD_MONTH_LABELS).concat(['TOTAL (KG)']);
    var b2 = new Array(h2.length).fill('');
    b2[0] = 'MASTER DATA PENGADAAN 2026 - TREN REALISASI BULANAN (KG)';
    b2[11] = 'Update: ' + nowStr;

    var rows2 = [];
    ['GABAH_BERAS', 'JAGUNG'].forEach(function(kom) {
      var map = kom === 'GABAH_BERAS' ? data.gkpMonthlyByReg : data.jagungMonthlyByReg;
      var totArr = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      ['Bojonegoro', 'Lamongan', 'Tuban'].forEach(function(reg) {
        var arr = map[reg] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        var sum = 0;
        for (var i = 0; i < 12; i++) { sum += arr[i]; totArr[i] += arr[i]; }
        rows2.push([kom, reg].concat(arr).concat([sum]));
      });
      var grand = totArr.reduce(function(a, b) { return a + b; }, 0);
      rows2.push([kom, 'TOTAL'].concat(totArr).concat([grand]));
    });
    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.BULANAN),
      b2, h2, rows2, null, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], []
    );

    // --- 3. Master Vendor GKP ---
    var h3 = ['NO', 'NAMA VENDOR', 'KATEGORI', 'WILAYAH', 'DESA / KELURAHAN', 'KECAMATAN', 'S/D KEMARIN (KG)', 'HARI INI (KG)', 'TOTAL S/D HARI INI (KG)'];
    var b3 = new Array(h3.length).fill('');
    b3[0] = 'MASTER DATA PENGADAAN 2026 - REKAP VENDOR GABAH / BERAS (' + data.gkpVendors.length + ' VENDOR)';
    b3[6] = 'Update: ' + nowStr;
    var sumVPrev = 0, sumVToday = 0, sumVTot = 0;
    data.gkpVendors.forEach(function(v) { sumVPrev += v[6]; sumVToday += v[7]; sumVTot += v[8]; });
    var tot3 = ['', 'TOTAL (' + data.gkpVendors.length + ' VENDOR)', '', 'Semua Wilayah', '', '', sumVPrev, sumVToday, sumVTot];
    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.VENDOR_GKP),
      b3, h3, data.gkpVendors, tot3, [7, 8, 9], []
    );

    // --- 4. Master Target Mitra ---
    var h4 = ['NO', 'NAMA MITRA', 'WILAYAH', 'STATUS TERDAFTAR', 'TARGET SETARA BERAS (KG)', 'REALISASI GKP (KG)', 'REALISASI BERAS (KG)', 'REALISASI SETARA BERAS (KG)', 'SISA / SURPLUS SETARA (KG)', 'CAPAIAN (%)'];
    var b4 = new Array(h4.length).fill('');
    b4[0] = 'MASTER DATA PENGADAAN 2026 - TARGET & REALISASI MITRA PANGAN (' + data.targetMitra.length + ' MITRA)';
    b4[7] = 'Update: ' + nowStr;
    var t1 = 0, t2 = 0, t3 = 0, t4 = 0, t5 = 0;
    data.targetMitra.forEach(function(m) { t1 += m[4]; t2 += m[5]; t3 += m[6]; t4 += m[7]; t5 += m[8]; });
    var tot4 = ['', 'TOTAL (' + data.targetMitra.length + ' MITRA)', '', '', t1, t2, t3, t4, t5, t1 > 0 ? Number(((t4 / t1) * 100).toFixed(2)) : 0];
    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.TARGET_MITRA),
      b4, h4, data.targetMitra, tot4, [5, 6, 7, 8, 9], [10]
    );

    // --- 5. Master Vendor Jagung ---
    var h5 = ['NO', 'NAMA VENDOR', 'KETERANGAN / INSTANSI', 'WILAYAH', 'DESA', 'KECAMATAN', 'KEMASAN', 'S/D KEMARIN (KG)', 'HARI INI (KG)', 'TOTAL S/D HARI INI (KG)'];
    var b5 = new Array(h5.length).fill('');
    b5[0] = 'MASTER DATA PENGADAAN 2026 - REKAP VENDOR JAGUNG PIPIL KERING (' + data.jpkVendors.length + ' VENDOR)';
    b5[7] = 'Update: ' + nowStr;
    var jv1 = 0, jv2 = 0, jv3 = 0;
    data.jpkVendors.forEach(function(v) { jv1 += v[7]; jv2 += v[8]; jv3 += v[9]; });
    var tot5 = ['', 'TOTAL (' + data.jpkVendors.length + ' VENDOR)', '', 'Semua Wilayah', '', '', '', jv1, jv2, jv3];
    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.VENDOR_JAGUNG),
      b5, h5, data.jpkVendors, tot5, [8, 9, 10], []
    );

    // --- 6. Master Transaksi PO ---
    var h6 = [
      'NO', 'KOMODITAS', 'MITRA / PEMASOK', 'WILAYAH / GUDANG', 'SKU', 'NO PO',
      'TGL PO', 'TGL BERLAKU', 'KUANTUM PO (KG)', 'HARGA (RP)', 'TOTAL NILAI (RP)',
      'NO LHPK', 'TGL LHPK', 'KUANTUM LHPK (KG)', 'TMS (KG)', 'NO INBOUND',
      'TGL INBOUND', 'KUANTUM IN (KG)', 'SISA PO (KG)'
    ];
    var b6 = new Array(h6.length).fill('');
    b6[0] = 'MASTER DATA PENGADAAN 2026 - TRANSAKSI ERP PO (' + data.allPoRows.length + ' BARIS)';
    b6[14] = 'Update: ' + nowStr;
    var poQty = 0, poVal = 0, poQc = 0, poTms = 0, poIn = 0, poSisa = 0;
    data.allPoRows.forEach(function(p) {
      poQty += p[8]; poVal += p[10]; poQc += p[13]; poTms += p[14]; poIn += p[17]; poSisa += p[18];
    });
    var tot6 = ['', 'TOTAL', data.allPoRows.length + ' Baris Transaksi', '', '', '', '', '', poQty, '', poVal, '', '', poQc, poTms, '', '', poIn, poSisa];
    pgdWriteStyledTable_(
      pgdGetOrCreateSheet_(masterSs, PGD_CONFIG.TARGET_SHEETS.TRANSAKSI_PO),
      b6, h6, data.allPoRows, tot6, [9, 10, 11, 14, 15, 18, 19], []
    );

    // Hapus tab default "Sheet1" jika masih kosong dan bukan bagian dari 6 tab Master
    var defaultSheet = masterSs.getSheetByName('Sheet1');
    if (defaultSheet && defaultSheet.getLastRow() === 0 && masterSs.getSheets().length > 1) {
      masterSs.deleteSheet(defaultSheet);
    }

    props.setProperty('PENGADAAN_LAST_HASH', hash);
    Logger.log('[Pengadaan Sync] Berhasil! 6 tab Master Data Pengadaan diperbarui (PO: ' + data.allPoRows.length + ' baris).');
    notifyPengadaanDashboard_('pengadaan_changed_' + hash);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Dipanggil otomatis setiap 1 menit oleh Trigger Realtime.
 */
function autoSyncPengadaanRealtime() {
  syncMasterDataPengadaan(true);
}

/**
 * Jalankan fungsi ini 1x untuk:
 * 1) Langsung membuat & mengisi seluruh 6 tab Master Data Pengadaan
 * 2) Mengaktifkan trigger otomatis setiap 1 menit (LAPORAN PENGADAAN 2026 -> Master Data Pengadaan -> Vercel)
 */
function installPengadaanRealtimeTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'autoSyncPengadaanRealtime') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('autoSyncPengadaanRealtime')
    .timeBased()
    .everyMinutes(1)
    .create();

  // Langsung jalankan tarik data pertama sekarang
  syncMasterDataPengadaan(false);

  try {
    SpreadsheetApp.getUi().alert(
      'Master Data Pengadaan SIAP & Auto-Sync Realtime AKTIF!\n\n' +
      '• 6 tab Master Data sudah otomatis dibuat dan diisi dari LAPORAN PENGADAAN 2026.\n' +
      '• Setiap 1 menit script otomatis mengecek perubahan sumber dan memperbarui Master Data Pengadaan.'
    );
  } catch (e) {
    Logger.log('Master Data Pengadaan SIAP & Auto-Sync Realtime AKTIF!');
  }
}

/**
 * Mengirim sinyal ke Dashboard Vercel (/api/cron-sync) bila VERCEL_SYNC_URL & VERCEL_SYNC_SECRET terisi.
 */
function notifyPengadaanDashboard_(reason) {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('VERCEL_SYNC_URL') || PGD_CONFIG.VERCEL_SYNC_URL || '').trim();
  var secret = (props.getProperty('VERCEL_SYNC_SECRET') || PGD_CONFIG.VERCEL_SYNC_SECRET || '').trim();
  if (!url || !secret) {
    Logger.log('[Pengadaan Push] Dilewati: VERCEL_SYNC_URL / VERCEL_SYNC_SECRET belum diisi.');
    return null;
  }
  try {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Sync-Secret': secret },
      payload: JSON.stringify({ source: 'apps_script_pengadaan', reason: reason || 'sync', at: new Date().toISOString() }),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    Logger.log('[Pengadaan Push] HTTP ' + code + ': ' + res.getContentText().slice(0, 200));
    return { code: code, body: res.getContentText() };
  } catch (err) {
    Logger.log('[Pengadaan Push] Gagal menghubungi Vercel: ' + err.message);
    return null;
  }
}

