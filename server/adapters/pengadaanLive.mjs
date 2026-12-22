import { createHash } from 'node:crypto';
import { parseCsv } from './csv.mjs';
import { extractPengadaanData } from './pengadaanLocal.mjs';

const DEFAULT_PENGADAAN_MASTER_ID = '1cSh8elFljL4hqZPd1RkYq2JTjBy5m4yXRTYL43jV100';
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseIdNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val).trim();
  if (!s || s === '-' || s.startsWith('#')) return 0;
  s = s.replace(/%/g, '').replace(/^Rp\s*/i, '').replace(/[\u00a0 ]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (s.includes(',')) {
    if (/^[+-]?\d{1,3}(?:,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function normRegion(raw) {
  const s = String(raw || '').toUpperCase();
  if (s.includes('BOJONEGORO')) return 'Bojonegoro';
  if (s.includes('LAMONGAN')) return 'Lamongan';
  if (s.includes('TUBAN')) return 'Tuban';
  return raw ? String(raw).trim() : 'Lainnya';
}

function parseTimestampFromBanner(rows) {
  for (let r = 0; r < Math.min(2, rows.length); r++) {
    const joined = (rows[r] || []).join(' ');
    const m = /Update:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4}\s+\d{2}:\d{2}:\d{2}(?:\s*WIB)?)/i.exec(joined);
    if (m) return m[1].trim();
  }
  return '';
}

function findDataStartRow(rows, matcher) {
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    if (matcher(rows[i] || [])) return i;
  }
  return 1;
}

export function buildPengadaanDatasetFromSheets(sheets, meta = {}) {
  const ringkasanRows = sheets.ringkasan || [];
  const bulananRows = sheets.bulanan || [];
  const vendorGkpRows = sheets.vendorGkp || [];
  const targetMitraRows = sheets.targetMitra || [];
  const vendorJagungRows = sheets.vendorJagung || [];
  const poRows = sheets.transaksiPo || [];

  const updateLabel = parseTimestampFromBanner(ringkasanRows);
  let periodDate = '2026-12-22';

  // --- 1. Ringkasan Wilayah ---
  const gkpRegions = [];
  const jagungRegions = [];
  let gkpSecondaryNote = '';
  let jagungSecondaryNote = '';

  const rStart = findDataStartRow(ringkasanRows, r => {
    const k = String(r[0] || '').trim().toUpperCase();
    return k === 'GABAH_BERAS' || k === 'JAGUNG';
  });

  for (let i = rStart; i < ringkasanRows.length; i++) {
    const r = ringkasanRows[i] || [];
    const kom = String(r[0] || '').trim().toUpperCase();
    const reg = String(r[1] || '').trim();
    if (!kom || !reg) continue;
    const isTotal = reg.toUpperCase() === 'TOTAL';
    const pDate = String(r[11] || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(pDate)) periodDate = pDate.slice(0, 10);
    const note = String(r[12] || '').trim();

    if (isTotal) {
      if (kom === 'GABAH_BERAS' && note) gkpSecondaryNote = note;
      if (kom === 'JAGUNG' && note) jagungSecondaryNote = note;
      continue;
    }

    const targetKg = parseIdNum(r[2]);
    const realizedPrevKg = parseIdNum(r[3]);
    const realizedTodayKg = parseIdNum(r[4]);
    const realizedKg = parseIdNum(r[5]);
    const remainingKg = targetKg - realizedKg;
    const achievementPct = targetKg > 0 ? (realizedKg / targetKg) * 100 : 0;

    if (kom === 'GABAH_BERAS') {
      const setaraTargetKg = parseIdNum(r[8]);
      const setaraRealizedKg = parseIdNum(r[9]);
      gkpRegions.push({
        name: normRegion(reg),
        targetKg,
        realizedPrevKg,
        realizedTodayKg,
        realizedKg,
        remainingKg,
        achievementPct,
        setaraTargetKg,
        setaraRealizedKg,
        setaraPct: setaraTargetKg > 0 ? (setaraRealizedKg / setaraTargetKg) * 100 : 0
      });
    } else if (kom === 'JAGUNG') {
      jagungRegions.push({
        name: normRegion(reg),
        targetKg,
        realizedPrevKg,
        realizedTodayKg,
        realizedKg,
        remainingKg,
        achievementPct
      });
    }
  }

  // --- 2. Tren Bulanan ---
  const initMonthly = () => MONTH_LABELS.map((month, idx) => ({
    month,
    index: idx + 1,
    totalKg: 0,
    regions: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
  }));
  const gkpMonthly = initMonthly();
  const jagungMonthly = initMonthly();

  const bStart = findDataStartRow(bulananRows, r => {
    const k = String(r[0] || '').trim().toUpperCase();
    return k === 'GABAH_BERAS' || k === 'JAGUNG';
  });
  for (let i = bStart; i < bulananRows.length; i++) {
    const r = bulananRows[i] || [];
    const kom = String(r[0] || '').trim().toUpperCase();
    const reg = String(r[1] || '').trim();
    if (!kom || !reg || reg.toUpperCase() === 'TOTAL') continue;
    const normReg = normRegion(reg);
    if (!['Bojonegoro', 'Lamongan', 'Tuban'].includes(normReg)) continue;
    const targetArr = kom === 'JAGUNG' ? jagungMonthly : gkpMonthly;
    for (let m = 0; m < 12; m++) {
      const val = parseIdNum(r[m + 2]);
      targetArr[m].regions[normReg] += val;
      targetArr[m].totalKg += val;
    }
  }

  // --- 3. Vendor GKP ---
  const gkpVendors = [];
  let gkpMppKg = 0;
  let gkpPetaniKg = 0;
  const vgStart = findDataStartRow(vendorGkpRows, r => /^\d+$/.test(String(r[0] || '').trim()));
  for (let i = vgStart; i < vendorGkpRows.length; i++) {
    const r = vendorGkpRows[i] || [];
    const no = String(r[0] || '').trim();
    const name = String(r[1] || '').trim();
    if (!name || !/^\d+$/.test(no) || /^TOTAL/i.test(name)) continue;
    const category = String(r[2] || 'LAINNYA').trim().toUpperCase();
    const totalKg = parseIdNum(r[8]);
    if (category === 'MPP') gkpMppKg += totalKg;
    else gkpPetaniKg += totalKg;
    gkpVendors.push({
      no: Number(no),
      name,
      category,
      region: normRegion(r[3]),
      desa: String(r[4] || '').trim(),
      kecamatan: String(r[5] || '').trim(),
      prevKg: parseIdNum(r[6]),
      todayKg: parseIdNum(r[7]),
      totalKg
    });
  }

  // --- 4. Target Mitra ---
  const gkpTargets = [];
  const tmStart = findDataStartRow(targetMitraRows, r => /^\d+$/.test(String(r[0] || '').trim()));
  for (let i = tmStart; i < targetMitraRows.length; i++) {
    const r = targetMitraRows[i] || [];
    const no = String(r[0] || '').trim();
    const name = String(r[1] || '').trim();
    if (!name || !/^\d+$/.test(no) || /^TOTAL/i.test(name)) continue;
    const targetKg = parseIdNum(r[4]);
    const realGkpKg = parseIdNum(r[5]);
    const realBerasKg = parseIdNum(r[6]);
    const realSetaraKg = parseIdNum(r[7]);
    const remainingKg = parseIdNum(r[8]);
    gkpTargets.push({
      name,
      region: String(r[2] || '').trim(),
      registered: String(r[3] || '—').trim(),
      targetKg,
      realGkpKg,
      realBerasKg,
      realSetaraKg,
      remainingKg,
      achievementPct: targetKg > 0 ? (realSetaraKg / targetKg) * 100 : null
    });
  }

  // --- 5. Vendor Jagung ---
  const jpkVendors = [];
  let jpk50Kg = 0;
  let jpkCurahKg = 0;
  const vjStart = findDataStartRow(vendorJagungRows, r => /^\d+$/.test(String(r[0] || '').trim()));
  for (let i = vjStart; i < vendorJagungRows.length; i++) {
    const r = vendorJagungRows[i] || [];
    const no = String(r[0] || '').trim();
    const name = String(r[1] || '').trim();
    if (!name || !/^\d+$/.test(no) || /^TOTAL/i.test(name)) continue;
    const kemasan = String(r[6] || '50 KG').trim().toUpperCase();
    const totalKg = parseIdNum(r[9]);
    if (kemasan.includes('CURAH')) jpkCurahKg += totalKg;
    else jpk50Kg += totalKg;
    jpkVendors.push({
      no: Number(no),
      name,
      category: String(r[2] || 'LAINNYA').trim().toUpperCase(),
      region: normRegion(r[3]),
      desa: String(r[4] || '').trim(),
      kecamatan: String(r[5] || '').trim(),
      kemasan,
      prevKg: parseIdNum(r[7]),
      todayKg: parseIdNum(r[8]),
      totalKg
    });
  }

  // --- 6. Transaksi PO ---
  const gkpTransactions = [];
  const jagungTransactions = [];
  const pStart = findDataStartRow(poRows, r => /^\d+$/.test(String(r[0] || '').trim()));
  for (let i = pStart; i < poRows.length; i++) {
    const r = poRows[i] || [];
    const no = String(r[0] || '').trim();
    const kom = String(r[1] || '').trim().toUpperCase();
    if (!/^\d+$/.test(no) || (kom !== 'GABAH_BERAS' && kom !== 'JAGUNG')) continue;
    const item = {
      no: Number(no),
      mitra: String(r[2] || '').trim(),
      gudang: String(r[3] || '').trim(),
      sku: String(r[4] || '').trim(),
      poNo: String(r[5] || '').trim(),
      poDate: String(r[6] || '').trim() || null,
      dueDate: String(r[7] || '').trim() || null,
      qtyKg: parseIdNum(r[8]),
      priceRp: parseIdNum(r[9]),
      totalRp: parseIdNum(r[10]),
      qcNo: String(r[11] || '').trim(),
      qcDate: String(r[12] || '').trim() || null,
      qcKg: parseIdNum(r[13]),
      tmsKg: parseIdNum(r[14]),
      inNo: String(r[15] || '').trim(),
      inDate: String(r[16] || '').trim() || null,
      inKg: parseIdNum(r[17]),
      sisaPoKg: parseIdNum(r[18])
    };
    if (kom === 'JAGUNG') jagungTransactions.push(item);
    else gkpTransactions.push(item);
  }

  // Aggregate Gabah / Beras
  const gkpTargetKg = gkpRegions.reduce((s, r) => s + r.targetKg, 0);
  const gkpRealizedKg = gkpRegions.reduce((s, r) => s + r.realizedKg, 0);
  const gkpPrevKg = gkpRegions.reduce((s, r) => s + r.realizedPrevKg, 0);
  const gkpTodayKg = gkpRegions.reduce((s, r) => s + r.realizedTodayKg, 0);
  const setaraTargetKg = gkpRegions.reduce((s, r) => s + r.setaraTargetKg, 0);
  const setaraRealizedKg = gkpRegions.reduce((s, r) => s + r.setaraRealizedKg, 0);
  const gkpPoValueRp = gkpTransactions.reduce((s, t) => s + (t.totalRp || 0), 0);

  const gabahBeras = {
    id: 'gabah-beras',
    title: 'Pengadaan Gabah / Beras',
    subtitle: 'Serapan GKP PSO, konversi Setara Beras, perbandingan target per wilayah, dan transaksi ERP.',
    sourceSheets: ['Master Ringkasan Wilayah', 'Master Tren Bulanan', 'Master Vendor GKP', 'Master Target Mitra', 'Master Transaksi PO'],
    periodDate,
    summary: {
      targetKg: gkpTargetKg,
      realizedKg: gkpRealizedKg,
      realizedPrevKg: gkpPrevKg,
      realizedTodayKg: gkpTodayKg,
      remainingKg: gkpTargetKg - gkpRealizedKg,
      achievementPct: gkpTargetKg > 0 ? (gkpRealizedKg / gkpTargetKg) * 100 : 0,
      vendorCount: gkpVendors.length,
      poCount: gkpTransactions.filter(t => t.qtyKg > 0).length,
      txCount: gkpTransactions.length,
      poValueRp: gkpPoValueRp,
      highlightLabel: 'Setara Beras',
      highlightValueKg: setaraRealizedKg,
      highlightTargetKg: setaraTargetKg,
      highlightPct: setaraTargetKg > 0 ? (setaraRealizedKg / setaraTargetKg) * 100 : 0,
      secondaryNote: gkpSecondaryNote
    },
    regions: gkpRegions,
    monthly: gkpMonthly,
    breakdownTitle: 'Komposisi Sumber Serapan (MPP vs Petani/Poktan)',
    breakdown: [
      { label: 'MPP (Mitra Pangan Pengadaan)', valueKg: gkpMppKg, pct: gkpRealizedKg > 0 ? (gkpMppKg / gkpRealizedKg) * 100 : 0, tone: 'emerald' },
      { label: 'Petani / Poktan / Gapoktan', valueKg: gkpPetaniKg, pct: gkpRealizedKg > 0 ? (gkpPetaniKg / gkpRealizedKg) * 100 : 0, tone: 'teal' }
    ],
    vendors: gkpVendors.sort((a, b) => b.totalKg - a.totalKg),
    targets: gkpTargets.sort((a, b) => b.realSetaraKg - a.realSetaraKg),
    transactions: gkpTransactions
  };

  // Aggregate Jagung
  const jagungTargetKg = jagungRegions.reduce((s, r) => s + r.targetKg, 0);
  const jagungRealizedKg = jagungRegions.reduce((s, r) => s + r.realizedKg, 0);
  const jagungPoValueRp = jagungTransactions.reduce((s, t) => s + (t.totalRp || 0), 0);

  const jpkGroups = new Map();
  for (const v of jpkVendors) {
    const k = v.category || 'LAINNYA';
    if (!jpkGroups.has(k)) jpkGroups.set(k, { name: k, region: v.region, vendorCount: 0, realKg: 0, kemasan50: 0, curah: 0 });
    const g = jpkGroups.get(k);
    g.vendorCount += 1;
    g.realKg += v.totalKg;
    if (String(v.kemasan || '').includes('CURAH')) g.curah += v.totalKg;
    else g.kemasan50 += v.totalKg;
  }

  const jagung = {
    id: 'jagung',
    title: 'Pengadaan Jagung',
    subtitle: 'Serapan Jagung Pipil Kering (JPK/PSO), komposisi kemasan 50 kg vs curah, dan transaksi ERP.',
    sourceSheets: ['Master Ringkasan Wilayah', 'Master Tren Bulanan', 'Master Vendor Jagung', 'Master Transaksi PO'],
    periodDate,
    summary: {
      targetKg: jagungTargetKg,
      realizedKg: jagungRealizedKg,
      realizedPrevKg: jagungRealizedKg,
      realizedTodayKg: 0,
      remainingKg: jagungTargetKg - jagungRealizedKg,
      achievementPct: jagungTargetKg > 0 ? (jagungRealizedKg / jagungTargetKg) * 100 : 0,
      vendorCount: jpkVendors.length,
      poCount: jagungTransactions.filter(t => t.qtyKg > 0).length,
      txCount: jagungTransactions.length,
      poValueRp: jagungPoValueRp,
      highlightLabel: 'Kemasan 50 Kg',
      highlightValueKg: jpk50Kg,
      highlightTargetKg: jagungRealizedKg,
      highlightPct: jagungRealizedKg > 0 ? (jpk50Kg / jagungRealizedKg) * 100 : 0,
      secondaryNote: jagungSecondaryNote || `Curah: ${(jpkCurahKg / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} ton (${jagungRealizedKg > 0 ? ((jpkCurahKg / jagungRealizedKg) * 100).toFixed(1) : 0}%)`
    },
    regions: jagungRegions,
    monthly: jagungMonthly,
    breakdownTitle: 'Komposisi Kemasan Jagung (50 Kg vs Curah)',
    breakdown: [
      { label: 'Polos 50 Kg', valueKg: jpk50Kg, pct: jagungRealizedKg > 0 ? (jpk50Kg / jagungRealizedKg) * 100 : 0, tone: 'emerald' },
      { label: 'Curah', valueKg: jpkCurahKg, pct: jagungRealizedKg > 0 ? (jpkCurahKg / jagungRealizedKg) * 100 : 0, tone: 'teal' }
    ],
    vendors: jpkVendors.sort((a, b) => b.totalKg - a.totalKg),
    targets: [...jpkGroups.values()].sort((a, b) => b.realKg - a.realKg).map(g => ({
      name: g.name,
      region: g.region,
      registered: `${g.vendorCount} vendor`,
      targetKg: 0,
      realGkpKg: g.kemasan50,
      realBerasKg: g.curah,
      realSetaraKg: g.realKg,
      remainingKg: 0,
      achievementPct: jagungRealizedKg > 0 ? (g.realKg / jagungRealizedKg) * 100 : 0
    })),
    transactions: jagungTransactions
  };

  const contentHash = createHash('sha256')
    .update(`${periodDate}:${gkpRealizedKg}:${jagungRealizedKg}:${gkpTransactions.length}:${jagungTransactions.length}:${updateLabel}`)
    .digest('hex')
    .slice(0, 16);

  return {
    mode: 'gsheets_live',
    sourceFile: 'Google Sheets · Master Data Pengadaan',
    sheetId: meta.sheetId || DEFAULT_PENGADAAN_MASTER_ID,
    updatedAt: new Date().toISOString(),
    sheetUpdatedLabel: updateLabel || null,
    periodDate,
    contentHash,
    sheetCount: 6,
    commodities: {
      'gabah-beras': gabahBeras,
      jagung
    }
  };
}

export async function extractPengadaanLive(config = {}) {
  const sheetId = String(config.pengadaanMasterSheetId || DEFAULT_PENGADAAN_MASTER_ID).trim();
  const fetchCsv = async (sheetName) => {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&_ts=${Date.now()}`;
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          signal: AbortSignal.timeout(20000)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (/^\s*<!doctype html/i.test(text)) {
          throw new Error(`Akses publik belum aktif untuk tab "${sheetName}". Pastikan akses spreadsheet diatur "Siapa saja yang memiliki link -> Pelihat".`);
        }
        return parseCsv(text);
      } catch (e) {
        lastErr = e;
        if (attempt < 3) await new Promise(r => setTimeout(r, 300 * attempt));
      }
    }
    throw new Error(`Gagal membaca tab "${sheetName}" dari Master Data Pengadaan (${lastErr?.message || 'error'})`);
  };

  try {
    const ringkasan = await fetchCsv('Master Ringkasan Wilayah');
    const bulanan = await fetchCsv('Master Tren Bulanan');
    const vendorGkp = await fetchCsv('Master Vendor GKP');
    const targetMitra = await fetchCsv('Master Target Mitra');
    const vendorJagung = await fetchCsv('Master Vendor Jagung');
    const transaksiPo = await fetchCsv('Master Transaksi PO');
    return buildPengadaanDatasetFromSheets(
      { ringkasan, bulanan, vendorGkp, targetMitra, vendorJagung, transaksiPo },
      { sheetId }
    );
  } catch (err) {
    console.warn('[pengadaanLive] Gagal membaca Google Sheets live, mencoba fallback Excel lokal:', err.message);
    try {
      const local = extractPengadaanData(config);
      return {
        ...local,
        fallbackReason: err.message
      };
    } catch {
      throw err;
    }
  }
}
