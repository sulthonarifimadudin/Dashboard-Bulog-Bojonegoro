/**
 * SCRIPT SINKRONISASI OTOMATIS MASTER DATA DASHBOARD PENGOLAHAN GKP 2026
 * PERUM BULOG KANTOR CABANG BOJONEGORO
 * 
 * Script ini otomatis menarik data dari 3 spreadsheet sumber:
 * 1. Wetty (KERTAS KERJA GKP DONI & REKAP HASIL SAMPING)
 * 2. Giling MPP (rekap baru)
 * 3. Makloon (Profil)
 * 
 * Lalu mengisinya ke sheet "Master Data" lengkap dengan persentase & total.
 */

const CONFIG = {
  // ID Spreadsheet Sumber
  ID_WETTY: '1kj03vzNAtnPiBqW8BJOWuU5IUEdCV4NyEDn5p2ji5PM',
  ID_MPP: '1Ftm0NU4YZoDwsysqWpVLg2JuUrKAIX_WPRLXpvqg_eY',
  ID_MAKLOON: '1z9C7MBVTQkVR9lSjgcO1ZMa2q6Ghp5GJf3oiMKD-8Rk',

  // Nama Sheet Tujuan di Master Spreadsheet
  TARGET_SHEET_NAME: 'Master Data',

  // === Integrasi Push Realtime ke Vercel + Supabase ===
  // Isi setelah deploy Vercel (atau simpan lewat Script Properties: VERCEL_SYNC_URL & VERCEL_SYNC_SECRET)
  VERCEL_SYNC_URL: '',    // Contoh: 'https://gkp-monitor-bulog.vercel.app/api/cron-sync'
  VERCEL_SYNC_SECRET: '', // Harus sama dengan SYNC_SECRET (atau CRON_SECRET) di Environment Variables Vercel
  REALTIME_DEBOUNCE_MS: 4000 // Tunggu 4 detik setelah edit terakhir sebelum kirim ke Vercel (~5 detik sampai dashboard)
};

function normalizeText(str) {
  if (!str) return '';
  return String(str)
    .toUpperCase()
    .replace(/^(CV\.|UD\.|PT\.)\s*/i, '')
    .replace(/[^A-Z0-9]/g, '');
}

function parseNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

/**
 * Fungsi Utama: Jalankan fungsi ini untuk sync manual atau via timer
 */
function syncMasterData() {
  const masterSs = SpreadsheetApp.getActiveSpreadsheet();
  let targetSheet = masterSs.getSheetByName(CONFIG.TARGET_SHEET_NAME);
  if (!targetSheet) {
    targetSheet = masterSs.insertSheet(CONFIG.TARGET_SHEET_NAME, 0);
  }

  // 1. Ambil data dari Spreadsheet WETTY
  const wettySs = SpreadsheetApp.openById(CONFIG.ID_WETTY);
  const wettyGkpSheet = wettySs.getSheetByName('KERTAS KERJA GKP DONI');
  const wettyHsSheet = wettySs.getSheetByName('REKAP HASIL SAMPING');
  const wettyUpdateText = wettyGkpSheet.getRange('A1').getValue() || 'UPDATE DATA 2026';

  // Baca Kertas Kerja GKP (Baris 6 s/d 46)
  // Kol B: Nama Mitra, Kol E: PO GKP, Kol F: ERP Sudah Olah, Kol V: Total Fisik Masuk Gudang
  const wettyGkpValues = wettyGkpSheet.getRange('B6:V46').getValues();

  // Baca Rekap Hasil Samping
  // Bekatul: baris 5 s/d 45 (Kol B: Nama, Kol N: IN Total)
  const wettyHsBranValues = wettyHsSheet.getRange('B5:N45').getValues();
  // Menir: baris 50 s/d 90 (Kol B: Nama, Kol N: IN Total)
  const wettyHsRiceValues = wettyHsSheet.getRange('B50:N90').getValues();

  // 2. Ambil data dari Spreadsheet GILING MPP
  const mppSs = SpreadsheetApp.openById(CONFIG.ID_MPP);
  const mppSheet = mppSs.getSheetByName('rekap baru');
  // Baris 6 s/d 46, Kol B: Nama Mitra, Kol G: Total GKP s/d hari ini
  const mppValues = mppSheet ? mppSheet.getRange('B6:G46').getValues() : [];

  // 3. Ambil data Wilayah dari Spreadsheet MAKLOON
  const makloonSs = SpreadsheetApp.openById(CONFIG.ID_MAKLOON);
  const profilSheet = makloonSs.getSheetByName('Profil');
  // Baris 7 s/d 47, Kol B: Nama Mitra, Kol D: Kota/Wilayah
  const profilValues = profilSheet ? profilSheet.getRange('B7:D47').getValues() : [];

  // Peta Wilayah
  const cityMap = new Map();
  for (let r = 0; r < profilValues.length; r++) {
    const nameKey = normalizeText(profilValues[r][0]);
    const city = profilValues[r][2];
    if (nameKey && city) cityMap.set(nameKey, String(city).trim());
  }

  // Peta Giling MPP (Cadangan jika pengadaan butuh dicek)
  const mppMap = new Map();
  for (let r = 0; r < mppValues.length; r++) {
    const nameKey = normalizeText(mppValues[r][0]);
    const gkpProc = parseNumber(mppValues[r][5]);
    if (nameKey) mppMap.set(nameKey, gkpProc);
  }

  // Peta Hasil Samping
  const branMap = new Map();
  for (let r = 0; r < wettyHsBranValues.length; r++) {
    const nameKey = normalizeText(wettyHsBranValues[r][0]);
    const qty = parseNumber(wettyHsBranValues[r][12]); // Kol N adalah index 12
    if (nameKey) branMap.set(nameKey, qty);
  }

  const riceMap = new Map();
  for (let r = 0; r < wettyHsRiceValues.length; r++) {
    const nameKey = normalizeText(wettyHsRiceValues[r][0]);
    const qty = parseNumber(wettyHsRiceValues[r][12]); // Kol N adalah index 12
    if (nameKey) riceMap.set(nameKey, qty);
  }

  // 4. Susun Baris Tabel Master
  const outputRows = [];

  // Header Banner
  outputRows.push(['MASTER DATA DASHBOARD PENGOLAHAN GKP 2026 - PERUM BULOG KC BOJONEGORO', '', '', '', '', String(wettyUpdateText), '', '', '', '', '', '', '', 'Terakhir Sinkron: ' + new Date().toLocaleString('id-ID')]);
  
  // Header Kolom
  outputRows.push([
    'NO',
    'ID MITRA',
    'KODE MITRA',
    'NAMA MITRA',
    'WILAYAH',
    'GKP PENGADAAN (KG)',
    'GKP SUDAH DIOLAH (KG)',
    'REALISASI GKP OLAH (%)',
    'HGL MASUK GUDANG (KG)',
    'RENDEMEN HGL (%)',
    'BEKATUL MASUK (KG)',
    'MENIR MASUK (KG)',
    'HASIL SAMPING MASUK (KG)',
    'TOTAL RENDEMEN PRODUK (%)'
  ]);

  let sumProc = 0;
  let sumMilled = 0;
  let sumHgl = 0;
  let sumBran = 0;
  let sumRice = 0;
  let sumByproduct = 0;

  for (let i = 0; i < wettyGkpValues.length; i++) {
    const no = i + 1;
    const partnerId = 'M' + String(no).padStart(3, '0');
    const rawName = String(wettyGkpValues[i][0]).trim();
    if (!rawName) continue;

    const normKey = normalizeText(rawName);
    const wilayah = cityMap.get(normKey) || 'Bojonegoro';

    let gkpProc = parseNumber(wettyGkpValues[i][3]); // Kol E (index 3 dari B..V)
    if (gkpProc === 0 && mppMap.has(normKey)) gkpProc = mppMap.get(normKey);

    const gkpMilled = parseNumber(wettyGkpValues[i][4]); // Kol F (index 4 dari B..V)
    const hglIn = parseNumber(wettyGkpValues[i][20]);    // Kol V (index 20 dari B..V)

    const bekatulIn = branMap.get(normKey) || 0;
    const menirIn = riceMap.get(normKey) || 0;
    const hasilSampingIn = bekatulIn + menirIn;

    const realisasiOlah = gkpProc > 0 ? (gkpMilled / gkpProc) * 100 : 0;
    const rendemenHgl = gkpMilled > 0 ? (hglIn / gkpMilled) * 100 : 0;
    const rendemenTotal = gkpMilled > 0 ? ((hglIn + hasilSampingIn) / gkpMilled) * 100 : 0;

    sumProc += gkpProc;
    sumMilled += gkpMilled;
    sumHgl += hglIn;
    sumBran += bekatulIn;
    sumRice += menirIn;
    sumByproduct += hasilSampingIn;

    outputRows.push([
      no,
      partnerId,
      '-', // Kode mitra
      rawName,
      wilayah,
      gkpProc,
      gkpMilled,
      Number(realisasiOlah.toFixed(2)),
      hglIn,
      Number(rendemenHgl.toFixed(2)),
      bekatulIn,
      menirIn,
      hasilSampingIn,
      Number(rendemenTotal.toFixed(2))
    ]);
  }

  // Baris Total (Row 44)
  const totalRealisasi = sumProc > 0 ? (sumMilled / sumProc) * 100 : 0;
  const totalRendHgl = sumMilled > 0 ? (sumHgl / sumMilled) * 100 : 0;
  const totalRendAll = sumMilled > 0 ? ((sumHgl + sumByproduct) / sumMilled) * 100 : 0;

  outputRows.push([
    '',
    'TOTAL',
    'ALL',
    'TOTAL KESELURUHAN (41 MITRA)',
    'Semua Wilayah',
    sumProc,
    sumMilled,
    Number(totalRealisasi.toFixed(2)),
    sumHgl,
    Number(totalRendHgl.toFixed(2)),
    sumBran,
    sumRice,
    sumByproduct,
    Number(totalRendAll.toFixed(2))
  ]);

  // 5. Tulis ke Spreadsheet & Styling
  targetSheet.clear();
  const range = targetSheet.getRange(1, 1, outputRows.length, outputRows[0].length);
  range.setValues(outputRows);

  // Format Angka & Tampilan
  const totalRows = outputRows.length;
  // Format Ribuan (Kg): Kol F, G, I, K, L, M
  targetSheet.getRange(3, 6, totalRows - 2, 2).setNumberFormat('#,##0');
  targetSheet.getRange(3, 9, totalRows - 2, 1).setNumberFormat('#,##0');
  targetSheet.getRange(3, 11, totalRows - 2, 3).setNumberFormat('#,##0');

  // Format Desimal Persen (%): Kol H, J, N
  targetSheet.getRange(3, 8, totalRows - 2, 1).setNumberFormat('0.00"%"');
  targetSheet.getRange(3, 10, totalRows - 2, 1).setNumberFormat('0.00"%"');
  targetSheet.getRange(3, 14, totalRows - 2, 1).setNumberFormat('0.00"%"');

  // Styling Header (Baris 2)
  const headerRange = targetSheet.getRange(2, 1, 1, outputRows[0].length);
  headerRange.setBackground('#1B4D3E').setFontColor('#FFFFFF').setFontWeight('bold');

  // Styling Total (Baris Terakhir)
  const totalRange = targetSheet.getRange(totalRows, 1, 1, outputRows[0].length);
  totalRange.setBackground('#F3F4F6').setFontWeight('bold');

  targetSheet.autoResizeColumns(1, outputRows[0].length);

  Logger.log('Sinkronisasi Master Data berhasil! Total baris: ' + totalRows);
  notifyDashboardSync('syncMasterData');
}

/**
 * Mengirim sinyal ke Vercel (/api/cron-sync) agar langsung tarik data baru & simpan ke Supabase.
 */
function notifyDashboardSync(reason) {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty('VERCEL_SYNC_URL') || CONFIG.VERCEL_SYNC_URL || '').trim();
  const secret = (props.getProperty('VERCEL_SYNC_SECRET') || CONFIG.VERCEL_SYNC_SECRET || '').trim();
  if (!url || !secret) {
    Logger.log('[Dashboard Push] Dilewati: VERCEL_SYNC_URL / VERCEL_SYNC_SECRET belum diisi.');
    return null;
  }

  try {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Sync-Secret': secret },
      payload: JSON.stringify({ source: 'google_apps_script', reason: reason || 'manual', at: new Date().toISOString() }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    Logger.log('[Dashboard Push] HTTP ' + code + ': ' + res.getContentText().slice(0, 200));
    return { code: code, body: res.getContentText() };
  } catch (err) {
    Logger.log('[Dashboard Push] Gagal menghubungi Vercel: ' + err.message);
    return null;
  }
}

/**
 * Trigger Installable (onEdit / onChange):
 * Saat ada edit di spreadsheet, tunggu 4 detik (debounce) supaya edit beruntun digabung,
 * lalu langsung dorong update ke Vercel -> Supabase -> Dashboard (~5 detik).
 * Hemat kuota: 0 request saat tidak ada yang mengedit.
 */
function onSheetChangeRealtime(e) {
  const cache = CacheService.getDocumentCache();
  const token = String(Date.now()) + '_' + Math.random().toString(36).slice(2, 8);
  cache.put('GKP_REALTIME_TOKEN', token, 30);

  Utilities.sleep(CONFIG.REALTIME_DEBOUNCE_MS || 4000);

  // Jika ada edit lebih baru selama 4 detik terakhir, biarkan eksekusi terbaru yang mengirim
  if (cache.get('GKP_REALTIME_TOKEN') !== token) return;

  // Cegah pengiriman ganda terlalu rapat (lock singkat)
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(5000)) return;
  try {
    notifyDashboardSync(e && e.changeType ? 'change:' + e.changeType : 'edit');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pasang trigger otomatis (onEdit & onChange) cukup 1x klik dari menu ⚡ Dashboard Sync.
 */
function installRealtimeTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const existing = ScriptApp.getProjectTriggers();
  for (let i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'onSheetChangeRealtime') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('onSheetChangeRealtime').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('onSheetChangeRealtime').forSpreadsheet(ss).onChange().create();
  SpreadsheetApp.getUi().alert('Trigger Realtime aktif! Setiap perubahan di spreadsheet akan otomatis dikirim ke Dashboard (~5 detik).');
}

/**
 * Buat Menu Custom di Google Sheets agar bisa sync 1x klik
 */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('⚡ Dashboard Sync')
    .addItem('Sinkronkan Data Sekarang', 'syncMasterData')
    .addItem('Kirim Update ke Dashboard Vercel', 'notifyDashboardSync')
    .addSeparator()
    .addItem('Aktifkan Auto-Push Realtime (~5 detik)', 'installRealtimeTriggers')
    .addToUi();
}

