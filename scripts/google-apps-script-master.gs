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
  ID_REBAG: '1yUJGLmI-TeDt6tyBdulDEoKYGO6GSjiiq7DUu0MmOhw',

  // Nama Sheet Tujuan di Master Spreadsheet
  TARGET_SHEET_NAME: 'Master Data',
  TARGET_REBAG_SHEET_NAME: 'Master Data Rebag',
  REBAG_SOURCE_SHEET: 'REKAP REBAGGING 2026',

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
    .addItem('Sinkronkan Data GKP Sekarang', 'syncMasterData')
    .addItem('Sinkronkan Master Data Rebag', 'syncMasterRebag')
    .addItem('Sinkronkan Semua (GKP + Rebag)', 'syncAllMasterData')
    .addItem('Kirim Update ke Dashboard Vercel', 'notifyDashboardSync')
    .addSeparator()
    .addItem('Aktifkan Auto-Push Realtime (~5 detik)', 'installRealtimeTriggers')
    .addToUi();
}

function syncAllMasterData() {
  syncMasterData();
  syncMasterRebag();
}

function normalizeRebagLocKey_(str) {
  return String(str || '')
    .toUpperCase()
    .replace(/\b(KOMPLEKS\s+PERGUDANGAN|JP\s+PT\.?\s*BGRLI|JP\s+PT\.?\s*JPLB|BGR\s*LI|GUDANG|PT\.?|CV\.?|UD\.?|RICEMILL|TUBAN)\b/g, ' ')
    .replace(/[^A-Z0-9]/g, '');
}

function parseRebagDateValue_(val) {
  if (!val) return null;
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    const iso = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    return { iso: iso, year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)), monthKey: iso.slice(0, 7) };
  }
  const s = String(val).trim();
  if (!s) return null;
  let y, m, d;
  let m1 = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m1) {
    y = Number(m1[1]); m = Number(m1[2]); d = Number(m1[3]);
    if (m > 12 && d <= 12) { const tmp = m; m = d; d = tmp; }
  } else {
    let m2 = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (!m2) return null;
    d = Number(m2[1]); m = Number(m2[2]); y = Number(m2[3]);
    if (m > 12 && d <= 12) { const tmp = m; m = d; d = tmp; }
  }
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const iso = y + '-' + mm + '-' + dd;
  return { iso: iso, year: y, month: m, monthKey: y + '-' + mm };
}

function buildMakloonProfilLookup_(masterSs) {
  const sheet = masterSs.getSheetByName('RAW_MAKLOON_PROFIL');
  const entries = [];
  if (!sheet) return entries;
  const rows = sheet.getDataRange().getValues();
  for (let r = 0; r < rows.length; r++) {
    const no = parseNumber(rows[r][0]);
    const name = String(rows[r][1] || '').trim();
    if (!no || !name) continue;
    const isGudang = no >= 48 || /^(KOMPLEKS\s+PERGUDANGAN|JP\s+PT\.|GUDANG|SPP\b)/i.test(name);
    entries.push({
      no: no,
      name: name,
      category: isGudang ? 'Gudang' : 'Mitra',
      key: normalizeRebagLocKey_(name)
    });
  }
  return entries;
}

function classifyRebagLocation_(rawName, profilEntries) {
  const raw = String(rawName || '').trim();
  if (!raw) return { category: 'Lainnya', mappedName: '' };
  const upper = raw.toUpperCase();
  const key = normalizeRebagLocKey_(raw);

  // 1. Prioritaskan exact match agar "UD BAROKAH DWI" tidak tertukar dengan "CV. Barokah"
  for (let i = 0; i < profilEntries.length; i++) {
    const p = profilEntries[i];
    if (p.key && key && p.key === key) {
      return { category: p.category, mappedName: p.name };
    }
  }

  // 2. Fallback substring match (urutkan dari nama terpanjang ke terpendek)
  const sorted = profilEntries.slice().sort(function(a, b) {
    return (b.key ? b.key.length : 0) - (a.key ? a.key.length : 0);
  });
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (p.key && key && p.key.length >= 5 && (key.indexOf(p.key) !== -1 || p.key.indexOf(key) !== -1)) {
      return { category: p.category, mappedName: p.name };
    }
  }

  const warehouseKeywords = ['KARANGKEMBANG', 'KARANG KEMBANG', 'WIRE', 'SUMENGKO', 'SUKOREJO', 'KEDUNGPRING', 'BAURENO', 'SUGIHWARAS', 'TRUCUK', 'GEDONGOMBO', 'SUKOWATI', 'BABAT', 'LAMONGREJO', 'KEMBANGBAHU', 'ANEKA TANI', 'SPP'];
  for (let i = 0; i < warehouseKeywords.length; i++) {
    if (upper.indexOf(warehouseKeywords[i]) !== -1) {
      return { category: 'Gudang', mappedName: raw };
    }
  }
  if (/^(CV|UD|PT)\b/i.test(upper) || upper.indexOf('HARVEST') !== -1 || upper.indexOf('RICEMILL') !== -1) {
    return { category: 'Mitra', mappedName: raw };
  }
  return { category: 'Gudang', mappedName: raw };
}

/**
 * Tarik data REKAP REBAGGING 2026 ke sheet "Master Data Rebag"
 */
function syncMasterRebag() {
  const masterSs = SpreadsheetApp.getActiveSpreadsheet();
  let targetSheet = masterSs.getSheetByName(CONFIG.TARGET_REBAG_SHEET_NAME);
  if (!targetSheet) {
    targetSheet = masterSs.insertSheet(CONFIG.TARGET_REBAG_SHEET_NAME);
  }

  const rebagSs = SpreadsheetApp.openById(CONFIG.ID_REBAG);
  const srcSheet = rebagSs.getSheetByName(CONFIG.REBAG_SOURCE_SHEET);
  if (!srcSheet) {
    throw new Error('Sheet "' + CONFIG.REBAG_SOURCE_SHEET + '" tidak ditemukan di spreadsheet Rebag.');
  }

  const values = srcSheet.getDataRange().getValues();
  const profilEntries = buildMakloonProfilLookup_(masterSs);

  // Cari baris header utama (NO, NO SDI, JENIS REBAGGING, GUDANG, ...)
  let headerIdx = -1;
  for (let r = 0; r < Math.min(values.length, 20); r++) {
    const c0 = String(values[r][0] || '').trim().toUpperCase();
    const c2 = String(values[r][2] || '').trim().toUpperCase();
    const c3 = String(values[r][3] || '').trim().toUpperCase();
    if (c0 === 'NO' && (c2.indexOf('JENIS') !== -1 || c3.indexOf('GUDANG') !== -1)) {
      headerIdx = r;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 2;

  const output = [];
  let sumKuantum = 0;
  let sumSak = 0;
  let sumBiaya = 0;

  for (let r = headerIdx + 1; r < values.length; r++) {
    const row = values[r];
    const c0 = String(row[0] || '').trim();
    const c1 = String(row[1] || '').trim();
    const jenisRaw = String(row[2] || '').trim().toUpperCase();
    const gudangRaw = String(row[3] || '').trim();
    const notaDinas = String(row[4] || '').trim();
    const noMo = String(row[5] || '').trim();
    const tglParsed = parseRebagDateValue_(row[6]);
    const kuantum = parseNumber(row[7]);
    const tarif = parseNumber(row[8]);
    const biaya = parseNumber(row[9]);

    const joinedCheck = (c0 + ' ' + c1 + ' ' + jenisRaw + ' ' + gudangRaw).toUpperCase();
    if (c0.toUpperCase() === 'TOTAL' || c1.toUpperCase() === 'TOTAL' || jenisRaw === 'TOTAL' || joinedCheck.indexOf('ADM ERP') !== -1 || joinedCheck.indexOf('REKAP PENGAMBILAN') !== -1) {
      break;
    }

    // Lewati baris lanjutan (sub-baris MO tanpa nomor/kuantum)
    if (!c0 && kuantum <= 0) continue;
    if (jenisRaw !== 'SPHP' && jenisRaw !== 'BANPANG') continue;
    if (kuantum <= 0) continue;

    const sakDivisor = jenisRaw === 'SPHP' ? 5 : 10;
    const totalSak = kuantum / sakDivisor;
    const loc = classifyRebagLocation_(gudangRaw, profilEntries);

    sumKuantum += kuantum;
    sumSak += totalSak;
    sumBiaya += biaya;

    output.push([
      c0 || (output.length + 1),
      c1,
      jenisRaw,
      gudangRaw,
      loc.category,
      loc.mappedName,
      notaDinas,
      noMo,
      tglParsed ? tglParsed.iso : '',
      tglParsed ? tglParsed.monthKey : '',
      tglParsed ? tglParsed.year : '',
      kuantum,
      kuantum,
      totalSak,
      tarif,
      biaya
    ]);
  }

  targetSheet.clearContents();
  const headers = [[
    'NO',
    'NO SDI',
    'JENIS REBAG',
    'GUDANG / MITRA',
    'KATEGORI LOKASI',
    'NAMA PROFIL TERPETAKAN',
    'NO NOTA DINAS',
    'NO PESANAN PENGOLAHAN (MO)',
    'TANGGAL REBAG',
    'BULAN',
    'TAHUN',
    'KUANTUM REBAG (KG)',
    'TOTAL KUANTUM (KG)',
    'TOTAL SAK BERAS (SAK)',
    'TARIF (RP)',
    'BIAYA REBAGGING (RP)'
  ]];

  targetSheet.getRange(1, 1, 1, headers[0].length)
    .setValues(headers)
    .setFontWeight('bold')
    .setBackground('#1b5e20')
    .setFontColor('#ffffff');

  if (output.length > 0) {
    targetSheet.getRange(2, 10, output.length, 1).setNumberFormat('@');
    targetSheet.getRange(2, 1, output.length, headers[0].length).setValues(output);
    const totalRowIdx = output.length + 2;
    targetSheet.getRange(totalRowIdx, 1, 1, headers[0].length).setValues([[
      'TOTAL', '', output.length + ' Proses', '', '', '', '', '', '', '', '',
      sumKuantum, sumKuantum, sumSak, '', sumBiaya
    ]]).setFontWeight('bold').setBackground('#e8f5e9');
  }

  targetSheet.setFrozenRows(1);
  Logger.log('[Master Data Rebag] Berhasil sinkron ' + output.length + ' baris rebagging.');
  notifyDashboardSync('sync_rebag');
}

