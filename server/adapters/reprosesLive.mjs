import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from '../config.mjs';
import { parseCsv } from './csv.mjs';
import { readXlsx } from './xlsx.mjs';
import { normalizeName, columnName } from '../etl/values.mjs';

const DEFAULT_REPROSES_SHEET_ID = '1yUJGLmI-TeDt6tyBdulDEoKYGO6GSjiiq7DUu0MmOhw';

const KNOWN_SDI_QUOTAS = {
  'SDI-6361/DO301/PG.02.06/24082026': 687000,
  'SDI-6569/DO301/PG.02.06/31082026': 2285000,
  'SDI-8235/DO301/PG.02.06/04112026': 758370
};

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val).trim();
  if (!s || s === '-' || s.startsWith('#')) return 0;
  s = s.replace(/%/g, '').replace(/[\u00a0 ]/g, '');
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

function parseSusutPct(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  if (!s || s === '-' || s === '1:1' || s.startsWith('#')) return null;
  const hadPct = s.includes('%');
  const n = parseNum(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Excel stores 4% as 0.04; raw text '6.6' or '9,57%' means 6.6% / 9.57%
  if (!hadPct && n < 1) return Number((n * 100).toFixed(2));
  return Number(n.toFixed(2));
}

function excelSerialToIso(serial) {
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 30000 || n > 70000) return null;
  const ms = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function parseDateIso(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' || /^\d{5}(?:\.\d+)?$/.test(String(val).trim())) {
    return excelSerialToIso(val);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})$/.exec(s);
  if (dmy) {
    let day = Number(dmy[1]), mon = Number(dmy[2]), yr = Number(dmy[3]);
    // Fix occasional MM/DD/YYYY typo when month > 12
    if (mon > 12 && day <= 12) [day, mon] = [mon, day];
    return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function extractSkuAndType(skuCol, prodCol) {
  const combined = `${skuCol || ''} ${prodCol || ''}`.trim();
  const skuMatch = /\[?([A-Z]\d{7}[A-Z])\]?/i.exec(combined);
  const sku = skuMatch ? skuMatch[1].toUpperCase() : (skuCol ? String(skuCol).replace(/[\[\]]/g, '').trim() : '');
  const up = combined.toUpperCase();
  let jenis = 'Lainnya';
  if (up.includes('VIETNAM') || sku === 'A0010013Y') jenis = 'LN Vietnam';
  else if (up.includes('PAKISTAN') || sku === 'A0010009Y') jenis = 'LN Pakistan';
  else if (up.includes('HASIL GILING') || sku === 'B0010193Z') jenis = 'DN HGL';
  else if (up.includes('MEDIUM') || sku === 'A0010042Z') jenis = 'DN Medium';
  return { sku: sku || '-', jenis };
}

function cleanMitra(name) {
  return String(name || '').replace(/\s+/g, ' ').trim();
}

function cleanGudang(name) {
  const s = String(name || '').replace(/\s+/g, ' ').trim();
  if (/^karang\s*kembang$/i.test(s)) return 'Karang Kembang';
  return s || 'Lainnya';
}

function deriveStatus(row) {
  const anomalies = [];
  if (row.hasilInInduk > 0 && row.baRampung > 0 && Math.abs(row.hasilInInduk - row.baRampung) > 1) {
    anomalies.push(`Selisih IN Induk (${row.hasilInInduk.toLocaleString('id-ID')} kg) vs BA Rampung (${row.baRampung.toLocaleString('id-ID')} kg)`);
  }
  if (row.totalBahan > 0 && row.hasilInInduk > 0 && row.scrap > 0) {
    const delta = Math.abs(row.totalBahan - row.hasilInInduk - row.scrap);
    if (delta > 50) {
      anomalies.push(`Selisih neraca bahan vs (hasil + scrap): ${delta.toLocaleString('id-ID')} kg`);
    }
  }
  let status = 'Proses';
  if (anomalies.length) status = 'Perlu Tinjau';
  else if (row.noBaRampung && row.baRampung > 0) status = 'Selesai (BA Rampung)';
  else if (row.noInInduk && row.hasilInInduk > 0) status = 'Menunggu BA Rampung';
  return { status, anomalies };
}

function parseRawRekapGrid(rows) {
  // rows is 0-indexed array of arrays representing Excel rows 1..N, cols A..AI (0..34)
  let currentSdi = null;
  const records = [];
  const rawIssues = [];

  for (let i = 3; i < rows.length; i++) {
    const r = rows[i] || [];
    const excelRow = i + 1;
    const colB = String(r[1] ?? '').trim();
    const colD = String(r[3] ?? '').trim();
    const colE = String(r[4] ?? '').trim();

    if (/^SDI-/i.test(colB)) {
      currentSdi = colB;
      continue;
    }

    // Detect genuine MO row
    if (!/^MO\//i.test(colE)) continue;

    const bahanUtama = parseNum(r[6]);
    const mitra = cleanMitra(colB);
    const gudang = cleanGudang(r[2]);
    const spk = colD || '-';
    const tanggal = parseDateIso(r[5]);

    if (!mitra && bahanUtama === 0) {
      rawIssues.push({
        code: 'EMPTY_MO_ROW',
        severity: 'warning',
        row: excelRow,
        mo: colE,
        message: `Baris ${excelRow} (${colE}) tidak memiliki mitra, SPK, atau kuantum bahan.`
      });
      continue;
    }

    // Look ahead up to 2 sub-rows for Mixing 1:1 and Kemasan Karplas
    let bahanMixing = 0;
    let gudangMixing = '-';
    let kemasanLembar = 0;

    for (let look = 1; look <= 2 && i + look < rows.length; look++) {
      const sub = rows[i + look] || [];
      const subE = String(sub[4] ?? '').trim();
      if (/^MO\//i.test(subE) || /^SDI-/i.test(String(sub[1] ?? '').trim())) break;
      const subH = String(sub[7] ?? '').trim();
      const subI = String(sub[8] ?? '').trim();
      const subJ = String(sub[9] ?? '').trim();
      const subAll = `${subI} ${subJ}`.toUpperCase();

      if (subAll.includes('D020') || subAll.includes('KEMASAN') || subAll.includes('KARPLAS')) {
        kemasanLembar += parseNum(sub[12]) || parseNum(sub[15]) || parseNum(sub[18]);
      }
      if (subH === '1:1' || (parseNum(sub[6]) > 0 && subAll.includes('BERAS'))) {
        bahanMixing += parseNum(sub[6]);
        if (sub[2]) gudangMixing = cleanGudang(sub[2]);
      }
    }

    // Determine SDI label if block preceded first SDI header
    let sdi = currentSdi;
    if (!sdi) {
      const spkMonth = /\/(\d{2})\/2026\//.exec(spk)?.[1] || (tanggal ? tanggal.slice(5, 7) : '');
      if (spkMonth === '04' || spkMonth === '05' || spkMonth === '06') sdi = 'Tanpa No. SDI (April 2026)';
      else if (spkMonth === '07') sdi = 'Tanpa No. SDI (Juli 2026)';
      else sdi = 'Tanpa No. SDI';
    }

    const totalBahan = bahanUtama + bahanMixing;
    const susutPct = parseSusutPct(r[7]);
    const hasilInInduk = parseNum(r[29]) || parseNum(r[26]) || parseNum(r[23]);
    const baRampung = parseNum(r[32]);
    const scrap = parseNum(r[34]);
    const { sku, jenis } = extractSkuAndType(r[8], r[9]);
    const tipeProses = bahanMixing > 0 ? 'Mixing 1:1' : 'Reguler';
    const noInInduk = String(r[27] ?? '').trim() || null;
    const noBaRampung = String(r[30] ?? '').trim() || null;
    const noScrap = String(r[33] ?? '').trim() || null;

    const item = {
      no: records.length + 1,
      sourceRow: excelRow,
      sdi,
      sdiQuota: KNOWN_SDI_QUOTAS[sdi] ?? null,
      spk,
      mo: colE,
      tanggal,
      bulan: tanggal ? tanggal.slice(0, 7) : (spk.includes('/04/') ? '2026-04' : '2026-00'),
      mitra,
      gudang,
      gudangMixing,
      tipeProses,
      jenisBahan: jenis,
      skuBahan: sku,
      bahanUtama,
      bahanMixing,
      totalBahan,
      susutPct,
      hasilInInduk,
      baRampung,
      scrap,
      kemasanLembar,
      noInInduk,
      noBaRampung,
      noScrap
    };

    const { status, anomalies } = deriveStatus(item);
    item.status = status;
    item.anomalies = anomalies;
    for (const msg of anomalies) {
      rawIssues.push({ code: 'RECONCILIATION_ANOMALY', severity: 'warning', row: excelRow, mo: colE, mitra, message: `${colE} (${mitra}): ${msg}` });
    }
    records.push(item);
  }

  return { records, issues: rawIssues };
}

function parseMasterDataReprosesCsv(csvRows) {
  const hdrIdx = csvRows.findIndex(r => normalizeName(r?.[1]) === 'NO SDI' || normalizeName(r?.[4]).includes('NO PESANAN'));
  if (hdrIdx < 0) return null;

  const records = [];
  const issues = [];
  for (let i = hdrIdx + 1; i < csvRows.length; i++) {
    const r = csvRows[i];
    if (!r) continue;
    const mo = String(r[4] ?? '').trim();
    if (!/^MO\//i.test(mo)) continue;

    const sdi = String(r[1] ?? '').trim() || 'Tanpa No. SDI';
    const sdiQuotaRaw = parseNum(r[2]);
    const bahanUtama = parseNum(r[13]);
    const bahanMixing = parseNum(r[14]);
    const totalBahan = parseNum(r[15]) || (bahanUtama + bahanMixing);
    const tanggal = parseDateIso(r[5]);

    const item = {
      no: records.length + 1,
      sourceRow: i + 1,
      sdi,
      sdiQuota: sdiQuotaRaw > 0 ? sdiQuotaRaw : (KNOWN_SDI_QUOTAS[sdi] ?? null),
      spk: String(r[3] ?? '').trim() || '-',
      mo,
      tanggal,
      bulan: String(r[6] ?? '').trim() || (tanggal ? tanggal.slice(0, 7) : '2026-00'),
      mitra: cleanMitra(r[7]),
      gudang: cleanGudang(r[8]),
      gudangMixing: String(r[9] ?? '').trim() || '-',
      tipeProses: String(r[10] ?? '').trim() || (bahanMixing > 0 ? 'Mixing 1:1' : 'Reguler'),
      jenisBahan: String(r[11] ?? '').trim() || 'Lainnya',
      skuBahan: String(r[12] ?? '').trim() || '-',
      bahanUtama,
      bahanMixing,
      totalBahan,
      susutPct: parseSusutPct(r[16]),
      hasilInInduk: parseNum(r[17]),
      baRampung: parseNum(r[18]),
      scrap: parseNum(r[19]),
      kemasanLembar: parseNum(r[20]),
      noInInduk: String(r[21] ?? '').trim() || null,
      noBaRampung: String(r[22] ?? '').trim() || null,
      noScrap: String(r[23] ?? '').trim() || null
    };

    const { status, anomalies } = deriveStatus(item);
    item.status = String(r[24] ?? '').trim() || status;
    item.anomalies = anomalies;
    for (const msg of anomalies) {
      issues.push({ code: 'RECONCILIATION_ANOMALY', severity: 'warning', row: i + 1, mo, mitra: item.mitra, message: `${mo} (${item.mitra}): ${msg}` });
    }
    records.push(item);
  }
  return records.length ? { records, issues } : null;
}

function parseSupportingSheetsFromXlsx(filePath) {
  try {
    if (!fs.existsSync(filePath)) return { batches: [], pengambilan: [] };
    const wb = readXlsx(filePath, [
      { sheet: 'Sheet3', range: 'A1:Q29' },
      { sheet: 'Pengambilan REPRO SUMENGKO', range: 'A1:J5' },
      { sheet: 'Pengambilan REPRO KARKEM', range: 'A1:J5' }
    ]);

    const batches = [];
    const s3 = wb.sheets['Sheet3']?.cells || {};
    const addBatchRange = (gudang, startRow, endRow) => {
      for (let r = startRow; r <= endRow; r++) {
        const adm = parseNum(s3['D' + r]);
        if (!adm) continue;
        const real = parseNum(s3['E' + r]);
        const beras = parseNum(s3['F' + r]);
        const reject = parseNum(s3['G' + r]);
        const katul = parseNum(s3['H' + r]);
        const menir = parseNum(s3['I' + r]);
        const tglRaw = s3['B' + r];
        batches.push({
          gudang,
          batch: s3['C' + r] ?? '-',
          periode: /^\d{5}$/.test(String(tglRaw || '')) ? excelSerialToIso(tglRaw) : String(tglRaw || '-'),
          kuantumAdm: adm,
          kuantumReal: real,
          beras,
          reject,
          katul,
          menir,
          susutPct: adm > 0 ? Number((((adm - beras) / adm) * 100).toFixed(2)) : 0,
          hasilSampingPct: adm > 0 ? Number((((reject + katul + menir) / adm) * 100).toFixed(2)) : 0
        });
      }
    };
    addBatchRange('Sumengko', 5, 12);
    addBatchRange('Karang Kembang', 20, 22);

    const pengambilan = [];
    const ps = wb.sheets['Pengambilan REPRO SUMENGKO']?.cells || {};
    if (ps.C3) {
      pengambilan.push({
        gudang: 'Sumengko',
        berasDiambil: parseNum(ps.C3),
        hasilReproses: parseNum(ps.F3),
        salurBanpang: parseNum(ps.G3),
        sisaStok: parseNum(ps.J3)
      });
    }
    const pk = wb.sheets['Pengambilan REPRO KARKEM']?.cells || {};
    if (pk.C3) {
      pengambilan.push({
        gudang: 'Karang Kembang',
        berasDiambil: parseNum(pk.C3),
        hasilReproses: parseNum(pk.F3),
        salurBanpang: parseNum(pk.G3),
        sisaStok: parseNum(pk.J3)
      });
    }

    const nilaiHasilSamping = {
      katulKg: parseNum(s3.N16),
      katulRp: parseNum(s3.P16),
      rejectKg: parseNum(s3.N17),
      rejectRp: parseNum(s3.P17),
      menirKg: parseNum(s3.N18),
      menirRp: parseNum(s3.P18),
      totalRp: parseNum(s3.P19)
    };

    return { batches, pengambilan, nilaiHasilSamping };
  } catch {
    return { batches: [], pengambilan: [], nilaiHasilSamping: null };
  }
}

function aggregateDataset(records, issues, meta, extras = {}) {
  const sum = fn => records.reduce((acc, r) => acc + (fn(r) || 0), 0);

  const totalBahanUtama = sum(r => r.bahanUtama);
  const totalMixing = sum(r => r.bahanMixing);
  const totalBahan = sum(r => r.totalBahan);
  const totalHasil = sum(r => r.hasilInInduk);
  const totalBaRampung = sum(r => r.baRampung);
  const totalScrap = sum(r => r.scrap);
  const totalKemasan = sum(r => r.kemasanLembar);

  const rendemenHasilPct = totalBahan > 0 ? Number(((totalHasil / totalBahan) * 100).toFixed(2)) : 0;
  const susutAktualPct = totalBahan > 0 ? Number((((totalBahan - totalHasil) / totalBahan) * 100).toFixed(2)) : 0;
  const scrapPct = totalBahan > 0 ? Number(((totalScrap / totalBahan) * 100).toFixed(2)) : 0;

  const moWithBa = records.filter(r => r.noBaRampung && r.baRampung > 0).length;
  const moWaitingBa = records.filter(r => r.status === 'Menunggu BA Rampung').length;
  const moReview = records.filter(r => r.status === 'Perlu Tinjau').length;
  const moMixing = records.filter(r => r.tipeProses === 'Mixing 1:1').length;

  const groupBy = (keyFn, extraInit = () => ({})) => {
    const map = new Map();
    for (const r of records) {
      const k = keyFn(r);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          moCount: 0,
          bahanUtama: 0,
          bahanMixing: 0,
          totalBahan: 0,
          hasilInInduk: 0,
          baRampung: 0,
          scrap: 0,
          kemasanLembar: 0,
          moWithBa: 0,
          moWaitingBa: 0,
          mitraSet: new Set(),
          gudangSet: new Set(),
          spkSet: new Set(),
          sdiSet: new Set(),
          jenisSet: new Set(),
          ...extraInit(r)
        });
      }
      const g = map.get(k);
      g.moCount++;
      g.bahanUtama += r.bahanUtama;
      g.bahanMixing += r.bahanMixing;
      g.totalBahan += r.totalBahan;
      g.hasilInInduk += r.hasilInInduk;
      g.baRampung += r.baRampung;
      g.scrap += r.scrap;
      g.kemasanLembar += r.kemasanLembar;
      if (r.noBaRampung && r.baRampung > 0) g.moWithBa++;
      if (r.status === 'Menunggu BA Rampung') g.moWaitingBa++;
      if (r.mitra) g.mitraSet.add(r.mitra);
      if (r.gudang) g.gudangSet.add(r.gudang);
      if (r.spk && r.spk !== '-') g.spkSet.add(r.spk);
      if (r.sdi) g.sdiSet.add(r.sdi);
      if (r.jenisBahan) g.jenisSet.add(r.jenisBahan);
    }
    return [...map.values()].map(g => ({
      ...g,
      mitras: [...g.mitraSet],
      gudangs: [...g.gudangSet],
      spks: [...g.spkSet],
      sdis: [...g.sdiSet],
      jenisList: [...g.jenisSet],
      rendemenPct: g.totalBahan > 0 ? Number(((g.hasilInInduk / g.totalBahan) * 100).toFixed(2)) : 0,
      susutPct: g.totalBahan > 0 ? Number((((g.totalBahan - g.hasilInInduk) / g.totalBahan) * 100).toFixed(2)) : 0,
      baProgressPct: g.hasilInInduk > 0 ? Number(((g.baRampung / g.hasilInInduk) * 100).toFixed(2)) : 0,
      shareHasilPct: totalHasil > 0 ? Number(((g.hasilInInduk / totalHasil) * 100).toFixed(2)) : 0,
      mitraSet: undefined,
      gudangSet: undefined,
      spkSet: undefined,
      sdiSet: undefined,
      jenisSet: undefined
    }));
  };

  const bySdi = groupBy(r => r.sdi, r => ({ quota: r.sdiQuota })).map(s => {
    // For mixing SDI (SDI-8235), quota compares against bahanUtama (non-mixing quota); otherwise totalBahan
    const basisForQuota = s.bahanMixing > 0 ? s.bahanUtama : s.totalBahan;
    return {
      ...s,
      quotaProgressPct: s.quota ? Number(((basisForQuota / s.quota) * 100).toFixed(2)) : null,
      quotaRemaining: s.quota ? Math.max(0, s.quota - basisForQuota) : null
    };
  });

  const byMitra = groupBy(r => r.mitra).sort((a, b) => b.hasilInInduk - a.hasilInInduk);
  const byGudang = groupBy(r => r.gudang).sort((a, b) => b.hasilInInduk - a.hasilInInduk);
  const bySpk = groupBy(r => r.spk, r => ({ sdi: r.sdi, mitra: r.mitra, gudang: r.gudang, tipeProses: r.tipeProses }));
  const byMonth = groupBy(r => r.bulan).sort((a, b) => a.key.localeCompare(b.key));
  const byJenis = groupBy(r => r.jenisBahan).sort((a, b) => b.totalBahan - a.totalBahan);

  const payload = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    sourceMode: meta.sourceMode,
    sourceLabel: meta.sourceLabel,
    totals: {
      moCount: records.length,
      moReguler: records.length - moMixing,
      moMixing,
      sdiCount: bySdi.length,
      mitraCount: byMitra.length,
      gudangCount: byGudang.length,
      spkCount: bySpk.length,
      bahanUtama: totalBahanUtama,
      bahanMixing: totalMixing,
      totalBahan,
      hasilInInduk: totalHasil,
      baRampung: totalBaRampung,
      scrap: totalScrap,
      kemasanLembar: totalKemasan,
      rendemenHasilPct,
      susutAktualPct,
      scrapPct,
      moWithBa,
      moWaitingBa,
      moReview,
      baProgressPct: totalHasil > 0 ? Number(((totalBaRampung / totalHasil) * 100).toFixed(2)) : 0
    },
    bySdi,
    byMitra,
    byGudang,
    bySpk,
    byMonth,
    byJenis,
    records,
    issues,
    batches: extras.batches || [],
    pengambilan: extras.pengambilan || [],
    nilaiHasilSamping: extras.nilaiHasilSamping || null
  };

  payload.contentHash = 'reproses_' + createHash('sha256').update(JSON.stringify({ totals: payload.totals, records: payload.records })).digest('hex');
  return payload;
}

async function fetchSheetCsv(spreadsheetId, sheetName, headersZero = false) {
  const hdrParam = headersZero ? '&headers=0' : '';
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv${hdrParam}&sheet=${encodeURIComponent(sheetName)}&_ts=${Date.now()}`;
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} membaca ${sheetName}`);
  return parseCsv(await res.text());
}

export async function extractReprosesData(config = {}) {
  const masterSheetId = config.masterSheetId || process.env.GOOGLE_SHEET_MASTER_ID || '15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg';
  const reprosesSheetId = config.reprosesSheetId || process.env.GOOGLE_SHEET_REPROSES_ID || DEFAULT_REPROSES_SHEET_ID;
  const localFile = path.resolve(ROOT, process.env.EXCEL_REPROSES_PATH || './data/source/rebag-reproses.xlsx');
  const extras = parseSupportingSheetsFromXlsx(localFile);

  // 1. Primary: Read clean flat table "Master Data Reproses" from Master Data Operasi (Google Sheets)
  if (config.mode !== 'excel') {
    try {
      const masterCsv = await fetchSheetCsv(masterSheetId, 'Master Data Reproses', true);
      const parsed = parseMasterDataReprosesCsv(masterCsv);
      if (parsed && parsed.records.length > 0) {
        const sdiSet = new Set(parsed.records.map(r => r.sdi));
        const hasValidColumns = sdiSet.size > 1 || parsed.records.some(r => r.baRampung > 0 || r.scrap > 0);
        if (hasValidColumns) {
          return aggregateDataset(parsed.records, parsed.issues, {
            sourceMode: 'gsheets_master',
            sourceLabel: 'Google Sheets · Master Data Reproses (Live)'
          }, extras);
        }
        console.warn('[reprosesLive] Master Data Reproses masih berisi format kolom lama (perlu re-run Apps Script), beralih ke RAW_REPROSES.');
      }
    } catch (e) {
      console.warn('[reprosesLive] Tab Master Data Reproses belum tersedia:', e.message);
    }

    // 1b. Secondary Live: Read "RAW_REPROSES" directly from Master Data Operasi (IMPORTRANGE)
    try {
      const rawMasterCsv = await fetchSheetCsv(masterSheetId, 'RAW_REPROSES', true);
      const parsedRawMaster = parseRawRekapGrid(rawMasterCsv);
      if (parsedRawMaster.records.length > 0) {
        return aggregateDataset(parsedRawMaster.records, parsedRawMaster.issues, {
          sourceMode: 'gsheets_raw_master',
          sourceLabel: 'Google Sheets · Master Data Operasi / RAW_REPROSES (Live)'
        }, extras);
      }
    } catch (e) {
      console.warn('[reprosesLive] Tab RAW_REPROSES belum tersedia:', e.message);
    }

    // 2. Fallback Live: Read directly from REBAG REPROSES 2026 -> REKAP REPROSES 2026 (Google Sheets)
    try {
      const rawCsv = await fetchSheetCsv(reprosesSheetId, 'REKAP REPROSES 2026', true);
      const parsed = parseRawRekapGrid(rawCsv);
      if (parsed.records.length > 0) {
        return aggregateDataset(parsed.records, parsed.issues, {
          sourceMode: 'gsheets_raw',
          sourceLabel: 'Google Sheets · REKAP REPROSES 2026 (Live Langsung)'
        }, extras);
      }
    } catch (e) {
      console.warn('[reprosesLive] Gagal baca langsung REBAG REPROSES 2026:', e.message);
    }
  }

  // 3. Local Excel fallback: data/source/rebag-reproses.xlsx
  if (fs.existsSync(localFile)) {
    const wb = readXlsx(localFile, [{ sheet: 'REKAP REPROSES 2026', range: 'A1:AI620' }]);
    const sheet = wb.sheets['REKAP REPROSES 2026'];
    const grid = [];
    for (let r = 1; r <= 620; r++) {
      const rowArr = [];
      let hasAny = false;
      for (let c = 1; c <= 35; c++) {
        const val = sheet.cells[columnName(c) + r];
        rowArr.push(val === undefined ? null : val);
        if (val !== undefined) hasAny = true;
      }
      grid.push(hasAny ? rowArr : []);
    }
    const parsed = parseRawRekapGrid(grid);
    return aggregateDataset(parsed.records, parsed.issues, {
      sourceMode: 'excel_local',
      sourceLabel: 'Snapshot Excel · REBAG REPROSES 2026.xlsx'
    }, extras);
  }

  throw new Error('Sumber data Reproses belum tersedia (tab Master Data Reproses maupun file lokal tidak ditemukan).');
}
