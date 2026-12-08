/**
 * ============================================================================
 * SCRIPT SINKRONISASI REALTIME: MASTER DATA REPROSES BERAS 2026
 * PERUM BULOG KANTOR CABANG BOJONEGORO
 * ============================================================================
 *
 * CARA PASANG DI SPREADSHEET "Master Data Operasi":
 * 1. Buka Google Sheets "Master Data Operasi" -> Ekstensi -> Apps Script.
 * 2. Klik tombol "+" di samping "File" -> pilih "Skrip" -> beri nama: ReprosesSync
 *    (JANGAN hapus Code.gs milik GKP yang sudah ada — file ini aman berdampingan!)
 * 3. Paste seluruh isi file ini ke ReprosesSync.gs lalu klik Simpan (Ctrl+S).
 * 4. Pastikan REPRO_CONFIG.VERCEL_SYNC_URL dan REPRO_CONFIG.VERCEL_SYNC_SECRET terisi
 *    (atau otomatis membaca dari Script Properties yang sudah ada).
 * 5. Pilih fungsi "syncMasterDataReproses" di toolbar atas lalu klik Jalankan (Run)
 *    untuk menarik data pertama kali dan membuat sheet "Master Data Reproses".
 * 6. Pilih fungsi "installReprosesRealtimeTrigger" lalu klik Jalankan (Run)
 *    untuk mengaktifkan auto-sync realtime tiap 1 menit dari "REBAG REPROSES 2026"
 *    -> "Master Data Reproses" -> Dashboard Vercel!
 */

const REPRO_CONFIG = {
  // Nama Sheet RAW (IMPORTRANGE) di dalam "Master Data Operasi" — prioritas utama
  RAW_SHEET_NAME: 'RAW_REPROSES',

  // Cadangan ID (atau URL) Spreadsheet Sumber: REBAG REPROSES 2026 (jika RAW_REPROSES belum dibuat/belum Allow Access)
  SOURCE_SPREADSHEET_ID: '1yUJGLmI-TeDt6tyBdulDEoKYGO6GSjiiq7DUu0MmOhw',
  SOURCE_SHEET_NAME: 'REKAP REPROSES 2026',

  // ID Spreadsheet Tujuan: Master Data Operasi (dipakai otomatis jika script dijalankan standalone seperti project ReprosesSync)
  TARGET_SPREADSHEET_ID: '15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg',
  // Nama Sheet Tujuan di "Master Data Operasi" (tidak mengganggu sheet GKP / Rebag)
  TARGET_SHEET_NAME: 'Master Data Reproses',

  // Push Realtime ke Dashboard Vercel (kosongkan jika sudah tersimpan di Script Properties)
  VERCEL_SYNC_URL: 'https://dashboard-bulog-bojonegoro.vercel.app/api/cron-sync',
  VERCEL_SYNC_SECRET: '', // Isi dengan SYNC_SECRET Vercel Anda (atau biarkan kosong jika sudah ada di Script Properties)

  // Kuantum Izin SDI yang terkonfirmasi dari spreadsheet sumber
  KNOWN_SDI_QUOTAS: {
    'SDI-6361/DO301/PG.02.06/24082026': 687000,
    'SDI-6569/DO301/PG.02.06/31082026': 2285000,
    'SDI-8235/DO301/PG.02.06/04112026': 758370
  }
};

function reproParseNum_(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  var s = String(val).trim();
  if (!s || s === '-' || s.charAt(0) === '#') return 0;
  s = s.replace(/%/g, '').replace(/[\u00a0 ]/g, '');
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

function reproParseSusutPct_(val) {
  if (val === null || val === undefined || val === '') return '';
  var s = String(val).trim();
  if (!s || s === '-' || s === '1:1' || s.charAt(0) === '#') return '';
  var hadPct = s.indexOf('%') >= 0;
  var n = reproParseNum_(s);
  if (!isFinite(n) || n <= 0) return '';
  if (!hadPct && n < 1) return Number((n * 100).toFixed(2));
  return Number(n.toFixed(2));
}

function reproFormatDateIso_(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  if (typeof val === 'number' && val > 30000 && val < 70000) {
    var ms = Math.round((val - 25569) * 86400 * 1000);
    return Utilities.formatDate(new Date(ms), 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})$/.exec(s);
  if (dmy) {
    var day = Number(dmy[1]);
    var mon = Number(dmy[2]);
    var yr = Number(dmy[3]);
    if (mon > 12 && day <= 12) {
      var tmp = day;
      day = mon;
      mon = tmp;
    }
    return yr + '-' + String(mon).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  }
  return '';
}

function reproCleanGudang_(name) {
  var s = String(name || '').replace(/\s+/g, ' ').trim();
  if (!s) return 'Lainnya';
  var low = s.toLowerCase();
  if (low === 'sumengko') return 'Sumengko';
  if (low === 'karkem' || low === 'karang kembang') return 'Karkem';
  if (low === 'wire') return 'Wire';
  if (low === 'sukorejo') return 'Sukorejo';
  if (low === 'kalitidu') return 'Kalitidu';
  return s;
}

function reproExtractSkuAndType_(skuCol, prodCol) {
  var combined = (String(skuCol || '') + ' ' + String(prodCol || '')).trim();
  var m = /\[?([A-Z]\d{7}[A-Z])\]?/i.exec(combined);
  var sku = m ? m[1].toUpperCase() : String(skuCol || '').replace(/[\[\]]/g, '').trim();
  var up = combined.toUpperCase();
  var jenis = 'Lainnya';
  if (up.indexOf('VIETNAM') >= 0 || sku === 'A0010013Y') jenis = 'LN Vietnam';
  else if (up.indexOf('PAKISTAN') >= 0 || sku === 'A0010009Y') jenis = 'LN Pakistan';
  else if (up.indexOf('HASIL GILING') >= 0 || sku === 'B0010193Z') jenis = 'DN HGL';
  else if (up.indexOf('MEDIUM') >= 0 || sku === 'A0010042Z') jenis = 'DN Medium';
  return { sku: sku || '-', jenis: jenis };
}

function reproDeriveStatus_(item) {
  if (item.bahanUtama <= 0 && item.hasilInInduk <= 0 && item.scrap <= 0) return 'Perlu Tinjau';
  if (item.hasilInInduk > 0 && Math.abs((item.hasilInInduk + item.scrap) - item.totalBahan) > 5) return 'Perlu Tinjau';
  if (item.baRampung > 0 && item.hasilInInduk > 0 && Math.abs(item.baRampung - item.hasilInInduk) > 5) return 'Perlu Tinjau';
  if (item.baRampung > 0 || item.noBaRampung) return 'Selesai (BA Rampung)';
  if (item.hasilInInduk > 0) return 'Menunggu BA Rampung';
  return 'Dalam Proses';
}

/**
 * Membaca dan membersihkan tab "REKAP REPROSES 2026" dari spreadsheet sumber.
 * Menangani:
 * - Baris 2-lapis (MO Reguler + baris Kemasan Karplas)
 * - Baris 3-lapis (MO Mixing 1:1 + baris Mixing + baris Kemasan Karplas, termasuk pola R490+)
 * - Pewarisan Nomor SDI & Kuantum Izin SDI
 * - Normalisasi format angka Indonesia ('1.320,00'), persentase susut, dan tanggal
 */
function extractSpreadsheetId_(idOrUrl) {
  var s = String(idOrUrl || '').trim();
  var m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(s);
  return m ? m[1] : s;
}

function parseRekapReprosesSource_(masterSs) {
  var values = null;

  // 1. Prioritas Utama: Baca dari tab RAW_REPROSES (hasil IMPORTRANGE di Master Data Operasi)
  var rawSheet = masterSs.getSheetByName(REPRO_CONFIG.RAW_SHEET_NAME);
  if (rawSheet) {
    var rawValues = rawSheet.getDataRange().getValues();
    var firstCell = rawValues.length && rawValues[0].length ? String(rawValues[0][0] || '') : '';
    var hasValidData = rawValues.length > 5 && firstCell.indexOf('#REF!') < 0 && firstCell.indexOf('#ERROR!') < 0 && firstCell.indexOf('Loading') < 0;
    if (hasValidData) {
      values = rawValues;
      Logger.log('[Reproses Sync] Membaca dari tab lokal "' + REPRO_CONFIG.RAW_SHEET_NAME + '" (' + rawValues.length + ' baris).');
    } else {
      Logger.log('[Reproses Sync] Tab "' + REPRO_CONFIG.RAW_SHEET_NAME + '" belum siap/belum Allow Access, mencoba fallback openById...');
    }
  }

  // 2. Cadangan: Baca langsung dari REBAG REPROSES 2026 jika RAW_REPROSES belum ada
  if (!values) {
    var srcId = extractSpreadsheetId_(REPRO_CONFIG.SOURCE_SPREADSHEET_ID);
    if (!srcId || srcId.indexOf('PASTE_') === 0) {
      throw new Error('Tab "' + REPRO_CONFIG.RAW_SHEET_NAME + '" belum siap dan SOURCE_SPREADSHEET_ID belum diisi.');
    }
    var srcSs = SpreadsheetApp.openById(srcId);
    var srcSheet = srcSs.getSheetByName(REPRO_CONFIG.SOURCE_SHEET_NAME);
    if (!srcSheet) {
      throw new Error('Sheet "' + REPRO_CONFIG.SOURCE_SHEET_NAME + '" tidak ditemukan di spreadsheet sumber.');
    }
    values = srcSheet.getDataRange().getValues();
  }
  var currentSdi = null;
  var records = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row || row.length === 0) continue;

    var colA = String(row[0] !== undefined ? row[0] : '').trim();
    var colB = String(row[1] !== undefined ? row[1] : '').trim();
    var colC = String(row[2] !== undefined ? row[2] : '').trim();
    var colD = String(row[3] !== undefined ? row[3] : '').trim();
    var colE = String(row[4] !== undefined ? row[4] : '').trim();

    if (/^SDI-/i.test(colB)) {
      currentSdi = colB;
      continue;
    }
    if (/^SDI-/i.test(colA)) {
      currentSdi = colA;
      continue;
    }

    if (!/^MO\//i.test(colE)) continue;

    var bahanUtama = reproParseNum_(row[6]);
    var mitra = colB ? colB.replace(/\s+/g, ' ').trim() : '';
    if (!mitra && bahanUtama === 0) continue;

    var gudang = reproCleanGudang_(colC);
    var spk = colD || '-';
    var tanggal = reproFormatDateIso_(row[5]);
    var bulan = tanggal ? tanggal.slice(0, 7) : (spk.indexOf('/04/') >= 0 ? '2026-04' : '2026-00');

    var sdi = currentSdi;
    if (!sdi) {
      var spkMonthMatch = /\/(\d{2})\/2026\//.exec(spk);
      var spkMonth = spkMonthMatch ? spkMonthMatch[1] : (tanggal ? tanggal.slice(5, 7) : '');
      if (spkMonth === '04' || spkMonth === '05' || spkMonth === '06') sdi = 'Tanpa No. SDI (April 2026)';
      else if (spkMonth === '07') sdi = 'Tanpa No. SDI (Juli 2026)';
      else sdi = 'Tanpa No. SDI';
    }

    var susutPct = reproParseSusutPct_(row[7]);
    var skuInfo = reproExtractSkuAndType_(row[8], row[9]);
    var hasilInInduk = reproParseNum_(row[29]) || reproParseNum_(row[26]) || reproParseNum_(row[23]);
    var baRampung = reproParseNum_(row[32]);
    var scrap = reproParseNum_(row[34]);
    var noInInduk = String(row[27] !== undefined ? row[27] : '').trim();
    var noBaRampung = String(row[30] !== undefined ? row[30] : '').trim();
    var noScrap = String(row[33] !== undefined ? row[33] : '').trim();

    var bahanMixing = 0;
    var gudangMixing = '-';
    var kemasanLembar = 0;

    // Scan maksimal 2 baris anak di bawah baris MO untuk Mixing 1:1 dan Kemasan Karplas
    // Penting: cek Kemasan dan Mixing sebagai DUA if terpisah (bukan else-if)
    // karena mulai baris 490, kolom C/G/H (Mixing) berada satu baris dengan kolom J/M (Kemasan).
    for (var look = 1; look <= 2 && i + look < values.length; look++) {
      var sub = values[i + look];
      if (!sub) continue;
      var subB = String(sub[1] !== undefined ? sub[1] : '').trim();
      var subE = String(sub[4] !== undefined ? sub[4] : '').trim();
      if (/^MO\//i.test(subE) || /^SDI-/i.test(subB)) break;

      var subC = String(sub[2] !== undefined ? sub[2] : '').trim();
      var subG = reproParseNum_(sub[6]);
      var subH = String(sub[7] !== undefined ? sub[7] : '').trim();
      var subI = String(sub[8] !== undefined ? sub[8] : '').trim();
      var subJ = String(sub[9] !== undefined ? sub[9] : '').trim();
      var subAll = (subI + ' ' + subJ).toUpperCase();

      if (subAll.indexOf('D020') >= 0 || subAll.indexOf('KEMASAN') >= 0 || subAll.indexOf('KARPLAS') >= 0) {
        kemasanLembar += reproParseNum_(sub[12]) || reproParseNum_(sub[15]) || reproParseNum_(sub[18]);
      }

      if (subH === '1:1' || (subG > 0 && subAll.indexOf('BERAS') >= 0)) {
        bahanMixing += subG;
        if (subC) gudangMixing = reproCleanGudang_(subC);
      }
    }

    var totalBahan = bahanUtama + bahanMixing;
    var tipeProses = bahanMixing > 0 ? 'Mixing 1:1' : 'Reguler';
    var sdiQuota = REPRO_CONFIG.KNOWN_SDI_QUOTAS[sdi] || '';

    var item = {
      no: records.length + 1,
      sdi: sdi,
      sdiQuota: sdiQuota,
      spk: spk,
      mo: colE,
      tanggal: tanggal,
      bulan: bulan,
      mitra: mitra,
      gudang: gudang,
      gudangMixing: gudangMixing,
      tipeProses: tipeProses,
      jenisBahan: skuInfo.jenis,
      skuBahan: skuInfo.sku,
      bahanUtama: bahanUtama,
      bahanMixing: bahanMixing,
      totalBahan: totalBahan,
      susutPct: susutPct,
      hasilInInduk: hasilInInduk,
      baRampung: baRampung,
      scrap: scrap,
      kemasanLembar: kemasanLembar,
      noInInduk: noInInduk,
      noBaRampung: noBaRampung,
      noScrap: noScrap
    };
    item.status = reproDeriveStatus_(item);
    records.push(item);
  }

  return records;
}

function computeReproHash_(records) {
  var raw = JSON.stringify(records);
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw, Utilities.Charset.UTF_8);
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

/**
 * Mengirim sinyal push ke Dashboard Vercel (/api/cron-sync) agar data Reproses langsung tampil realtime.
 */
function notifyReprosesDashboard_(reason) {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('VERCEL_SYNC_URL') || REPRO_CONFIG.VERCEL_SYNC_URL || '').trim();
  var secret = (props.getProperty('VERCEL_SYNC_SECRET') || REPRO_CONFIG.VERCEL_SYNC_SECRET || '').trim();
  if (!url || !secret) {
    Logger.log('[Reproses Push] Dilewati: VERCEL_SYNC_URL / VERCEL_SYNC_SECRET belum diisi.');
    return null;
  }

  try {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Sync-Secret': secret },
      payload: JSON.stringify({
        source: 'google_apps_script_reproses',
        reason: reason || 'reproses_sync',
        at: new Date().toISOString()
      }),
      muteHttpExceptions: true
    });
    Logger.log('[Reproses Push] HTTP ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
    return res.getResponseCode();
  } catch (err) {
    Logger.log('[Reproses Push] Gagal menghubungi Vercel: ' + err.message);
    return null;
  }
}

/**
 * FUNGSI UTAMA (Manual / Paksa Sinkron):
 * Tarik semua data dari REBAG REPROSES 2026 -> tulis ke "Master Data Reproses" -> push realtime ke Vercel.
 */
function syncMasterDataReproses(skipIfUnchanged) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    Logger.log('[Reproses Sync] Sinkronisasi lain sedang berjalan, dilewati.');
    return;
  }

  try {
    var masterSs = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(extractSpreadsheetId_(REPRO_CONFIG.TARGET_SPREADSHEET_ID));
    var records = parseRekapReprosesSource_(masterSs);
    var hash = computeReproHash_(records);
    var props = PropertiesService.getScriptProperties();
    var prevHash = props.getProperty('REPROSES_LAST_HASH') || '';

    if (skipIfUnchanged === true && hash === prevHash) {
      Logger.log('[Reproses Sync] Tidak ada perubahan data (' + records.length + ' MO).');
      return;
    }

    var sheet = masterSs.getSheetByName(REPRO_CONFIG.TARGET_SHEET_NAME);
    if (!sheet) {
      sheet = masterSs.insertSheet(REPRO_CONFIG.TARGET_SHEET_NAME);
    }

    var nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm:ss') + ' WIB';
    var headers = [
      'NO',
      'NO SDI',
      'KUANTUM IZIN SDI (KG)',
      'NO SPK / PK',
      'NO PESANAN (MO)',
      'TANGGAL',
      'BULAN',
      'MITRA MAKLOON',
      'GUDANG UTAMA',
      'GUDANG MIXING',
      'TIPE PROSES',
      'JENIS BERAS BAHAN',
      'SKU BAHAN',
      'BAHAN UTAMA (KG)',
      'BAHAN MIXING (KG)',
      'TOTAL BAHAN (KG)',
      'SUSUT (%)',
      'HASIL REPROSES IN INDUK (KG)',
      'BA RAMPUNG (KG)',
      'SCRAP (KG)',
      'KEMASAN KARPLAS (LBR)',
      'NO IN INDUK',
      'NO BA RAMPUNG',
      'NO SCRAP',
      'STATUS'
    ];

    var rows = [];
    var banner = new Array(headers.length).fill('');
    banner[0] = 'MASTER DATA REPROSES BERAS 2026 - PERUM BULOG KC BOJONEGORO';
    banner[13] = 'Total MO: ' + records.length;
    banner[20] = 'Update: ' + nowStr;
    rows.push(banner);
    rows.push(headers);

    var sumUtama = 0, sumMixing = 0, sumTotalBahan = 0, sumHasil = 0, sumBa = 0, sumScrap = 0, sumKarplas = 0;

    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      sumUtama += r.bahanUtama;
      sumMixing += r.bahanMixing;
      sumTotalBahan += r.totalBahan;
      sumHasil += r.hasilInInduk;
      sumBa += r.baRampung;
      sumScrap += r.scrap;
      sumKarplas += r.kemasanLembar;

      rows.push([
        r.no,
        r.sdi,
        r.sdiQuota,
        r.spk,
        r.mo,
        r.tanggal,
        r.bulan,
        r.mitra,
        r.gudang,
        r.gudangMixing,
        r.tipeProses,
        r.jenisBahan,
        r.skuBahan,
        r.bahanUtama,
        r.bahanMixing,
        r.totalBahan,
        r.susutPct,
        r.hasilInInduk,
        r.baRampung,
        r.scrap,
        r.kemasanLembar,
        r.noInInduk,
        r.noBaRampung,
        r.noScrap,
        r.status
      ]);
    }

    var susutTotal = sumTotalBahan > 0 ? Number((((sumTotalBahan - sumHasil) / sumTotalBahan) * 100).toFixed(2)) : 0;
    rows.push([
      '', 'TOTAL', '', '', records.length + ' MO', '', '', 'SEMUA MITRA', '', '', '', '', '',
      sumUtama, sumMixing, sumTotalBahan, susutTotal, sumHasil, sumBa, sumScrap, sumKarplas,
      '', '', '', 'REKAP'
    ]);

    sheet.clear();
    sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);

    // Styling rapi (Header biru BULOG, format angka ribuan & persentase, baris total)
    sheet.getRange(1, 1, 1, headers.length).setBackground('#EAF2FC').setFontColor('#0C2647').setFontWeight('bold');
    sheet.getRange(2, 1, 1, headers.length).setBackground('#184E8E').setFontColor('#FFFFFF').setFontWeight('bold');
    sheet.getRange(rows.length, 1, 1, headers.length).setBackground('#F3F6FA').setFontWeight('bold');
    sheet.setFrozenRows(2);

    var dataRowCount = rows.length - 2;
    if (dataRowCount > 0) {
      sheet.getRange(3, 3, dataRowCount, 1).setNumberFormat('#,##0');
      sheet.getRange(3, 14, dataRowCount, 3).setNumberFormat('#,##0');
      sheet.getRange(3, 17, dataRowCount, 1).setNumberFormat('0.00"%"');
      sheet.getRange(3, 18, dataRowCount, 4).setNumberFormat('#,##0');
    }

    props.setProperty('REPROSES_LAST_HASH', hash);
    Logger.log('[Reproses Sync] Berhasil! ' + records.length + ' MO ditulis ke "' + REPRO_CONFIG.TARGET_SHEET_NAME + '".');

    notifyReprosesDashboard_('reproses_changed_' + records.length + '_mo');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Dipanggil otomatis setiap 1 menit oleh Trigger Realtime.
 * Hanya menulis ulang sheet & push ke Vercel bila ada perubahan di REBAG REPROSES 2026.
 */
function autoSyncReprosesRealtime() {
  syncMasterDataReproses(true);
}

/**
 * Jalankan fungsi ini 1x untuk mengaktifkan sinkronisasi otomatis tiap 1 menit:
 * REBAG REPROSES 2026 -> Master Data Reproses -> Dashboard Vercel.
 */
function installReprosesRealtimeTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'autoSyncReprosesRealtime') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('autoSyncReprosesRealtime')
    .timeBased()
    .everyMinutes(1)
    .create();

  // Sekaligus lakukan tarik data pertama sekarang
  syncMasterDataReproses(false);

  try {
    SpreadsheetApp.getUi().alert(
      'Auto-Sync Realtime Reproses AKTIF!\n\n' +
      'Setiap 1 menit script otomatis mengecek "REBAG REPROSES 2026".\n' +
      'Jika ada perubahan, tab "Master Data Reproses" dan Dashboard Vercel langsung diperbarui otomatis.'
    );
  } catch (e) {
    Logger.log('Auto-Sync Realtime Reproses AKTIF!');
  }
}

