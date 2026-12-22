import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { ROOT } from '../config.mjs';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function readZipXml(filePath) {
  const buffer = fs.readFileSync(filePath);
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('File XLSX Pengadaan tidak valid.');
  const count = buffer.readUInt16LE(eocd + 10);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  let off = cdOffset;
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(off + 10);
    const comp = buffer.readUInt32LE(off + 20);
    const size = buffer.readUInt32LE(off + 24);
    const nl = buffer.readUInt16LE(off + 28);
    const el = buffer.readUInt16LE(off + 30);
    const cl = buffer.readUInt16LE(off + 32);
    const lo = buffer.readUInt32LE(off + 42);
    const name = buffer.subarray(off + 46, off + 46 + nl).toString('utf8');
    entries.set(name, { method, comp, size, lo });
    off += 46 + nl + el + cl;
  }
  const read = name => {
    const e = entries.get(name);
    if (!e) return null;
    const nl = buffer.readUInt16LE(e.lo + 26);
    const el = buffer.readUInt16LE(e.lo + 28);
    const chunk = buffer.subarray(e.lo + 30 + nl + el, e.lo + 30 + nl + el + e.comp);
    return (e.method === 0 ? chunk : inflateRawSync(chunk, { maxOutputLength: 64 * 1024 * 1024 })).toString('utf8');
  };
  const attrs = s => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
  const unesc = s => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  const wbXml = read('xl/workbook.xml');
  const relsXml = read('xl/_rels/workbook.xml.rels');
  const rels = new Map([...relsXml.matchAll(/<Relationship\b([^>]*?)\/?\s*>/g)].map(m => {
    const a = attrs(m[1]);
    return [a.Id, a.Target];
  }));
  const sheets = new Map([...wbXml.matchAll(/<sheet\b([^>]*?)\/?\s*>/g)].map(m => {
    const a = attrs(m[1]);
    const target = rels.get(a['r:id']);
    return [unesc(a.name).trim(), target.startsWith('/') ? target.slice(1) : path.posix.normalize('xl/' + target)];
  }));
  const sstXml = read('xl/sharedStrings.xml') || '';
  const shared = [...sstXml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m =>
    [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => unesc(t[1])).join('')
  );

  const readSheetRows = name => {
    const sheetPath = sheets.get(name.trim());
    if (!sheetPath) return [];
    const xml = read(sheetPath);
    if (!xml) return [];
    const rows = [];
    for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rNum = Number(attrs(r[1]).r);
      const cells = {};
      for (const cm of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ca = attrs(cm[1]);
        const cb = cm[2] || '';
        const mRef = /^([A-Z]+)(\d+)$/.exec(ca.r || '');
        if (!mRef) continue;
        let v = '';
        const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(cb);
        if (ca.t === 's' && vm) v = shared[Number(vm[1])] ?? '';
        else if (ca.t === 'inlineStr') {
          v = [...cb.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => unesc(t[1])).join('');
        } else if (vm) {
          v = unesc(vm[1]);
        }
        const trimmed = String(v).replace(/\s+/g, ' ').trim();
        if (trimmed !== '') cells[mRef[1]] = trimmed;
      }
      if (Object.keys(cells).length) rows.push({ r: rNum, c: cells });
    }
    return rows;
  };

  return { sheetNames: [...sheets.keys()], readSheetRows };
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim();
  if (!s || s === '-' || s.startsWith('#') || s.startsWith('Err:')) return 0;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function excelSerialToIso(v) {
  if (!v) return null;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const n = Number(s);
  if (Number.isFinite(n) && n >= 30000 && n <= 70000) {
    return new Date(Math.round((n - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
  }
  return null;
}

function normalizeRegion(raw) {
  const s = String(raw || '').toUpperCase();
  if (s.includes('BOJONEGORO')) return 'Bojonegoro';
  if (s.includes('LAMONGAN')) return 'Lamongan';
  if (s.includes('TUBAN')) return 'Tuban';
  return raw ? String(raw).trim() : 'Lainnya';
}

function parsePoRows(rows, kind) {
  // GKP PSO & JAGUNG PSO share similar ERP layout; stop before bottom summary tables
  const out = [];
  let lastPo = { mitra: '', gudang: '', sku: '', poNo: '', poDate: null, dueDate: null, qtyKg: 0, priceRp: 0, totalRp: 0 };
  const startRow = kind === 'jagung' ? 8 : 9;

  for (const row of rows) {
    if (row.r < startRow) continue;
    const c = row.c;
    const b = c.B || '';
    // Skip month subtotal / grand total / trailing mini-table
    if (/^(JUMLAH|TOTAL|SUBTOTAL)/i.test(b)) continue;
    if (kind === 'gabah-beras' && row.r >= 2725 && !c.E && !c.D) continue;
    if (!c.B && !c.E && !c.K && !c.O && !c.H) continue;
    // Detect trailing non-ERP table rows (e.g. Lunas summary at row 2732)
    if (c.F && /lunas/i.test(c.F)) continue;
    if (c.E && !/^PO/i.test(c.E) && !lastPo.poNo) continue;

    const isNewPo = Boolean(c.E && /^PO/i.test(c.E)) || Boolean(c.A && /^\d+(\.\d+)?$/.test(c.A) && c.B);
    const poNo = c.E || lastPo.poNo;
    const mitra = c.B || lastPo.mitra;
    const gudang = c.C || lastPo.gudang;
    const sku = c.D || lastPo.sku;
    const poDate = excelSerialToIso(c.F) || (isNewPo ? null : lastPo.poDate);
    const dueDate = excelSerialToIso(c.G) || (isNewPo ? null : lastPo.dueDate);
    const qtyKg = toNum(c.H);
    const priceRp = toNum(c.I);
    const totalRp = toNum(c.J);

    if (kind === 'jagung') {
      // JAGUNG PSO: K=LHPK No, L=LHPK Tgl, M=LHPK Qty, N=TMS, O=IN No, P=IN Tgl
      const qcNo = c.K || '';
      const qcDate = excelSerialToIso(c.L);
      const qcKg = toNum(c.M);
      const tmsKg = toNum(c.N);
      const inNo = c.O || '';
      const inDate = excelSerialToIso(c.P);
      if (!mitra && !poNo) continue;
      if (isNewPo) lastPo = { mitra, gudang, sku, poNo, poDate, dueDate, qtyKg, priceRp, totalRp };
      out.push({
        no: c.A ? Math.round(toNum(c.A)) : null,
        mitra,
        gudang: normalizeRegion(gudang) !== 'Lainnya' ? normalizeRegion(gudang) : gudang,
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
        inKg: qcKg,
        sisaPoKg: 0
      });
    } else {
      // GKP PSO: K=LHPK No, L=LHPK Tgl, M=LHPK Qty, N=TMS, O=IN No, P=IN Tgl, Q=IN Qty, R=Sisa PO
      const qcNo = c.K || '';
      const qcDate = excelSerialToIso(c.L);
      const qcKg = toNum(c.M);
      const tmsKg = toNum(c.N);
      const inNo = c.O || '';
      const inDate = excelSerialToIso(c.P);
      const inKg = toNum(c.Q);
      const sisaPoKg = toNum(c.R);
      if (!mitra && !poNo) continue;
      if (isNewPo) lastPo = { mitra, gudang, sku, poNo, poDate, dueDate, qtyKg, priceRp, totalRp };
      out.push({
        no: c.A ? Math.round(toNum(c.A)) : null,
        mitra,
        gudang: normalizeRegion(gudang) !== 'Lainnya' ? normalizeRegion(gudang) : gudang,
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
      });
    }
  }
  return out;
}

export function extractPengadaanData(config = {}) {
  const filePath = config.pengadaanFilePath || path.join(ROOT, 'data/source/pengadaan.xlsx');
  if (!fs.existsSync(filePath)) {
    throw new Error(`File sumber Pengadaan tidak ditemukan: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  const wb = readZipXml(filePath);

  // ===== 1. GABAH / BERAS =====
  const kodamRows = wb.readSheetRows('KODAM');
  const gkpBulanRows = wb.readSheetRows('GKPBULAN');
  const rekapGkpRows = wb.readSheetRows('REKAP GKP');
  const targetRealRows = wb.readSheetRows('Target Realisasi');
  const gkpPoRows = wb.readSheetRows('GKP PSO');
  const berasKomRows = wb.readSheetRows('Beras KOM');

  const gkpRegions = [];
  let gkpPeriodDate = '2026-12-22';
  for (const row of kodamRows) {
    if (row.r === 3 && row.c.A) {
      const m = /(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})/.exec(row.c.A);
      if (m) {
        const months = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
        const mi = months.indexOf(m[2].toUpperCase());
        if (mi >= 0) gkpPeriodDate = `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      }
    }
    if (row.r >= 7 && row.r <= 9 && row.c.B) {
      const name = normalizeRegion(row.c.B);
      const targetKg = toNum(row.c.D) * 1000;
      const realizedPrevKg = toNum(row.c.H) * 1000;
      const realizedTodayKg = toNum(row.c.L) * 1000;
      const realizedKg = toNum(row.c.P) * 1000;
      const setaraTargetKg = toNum(row.c.F) * 1000;
      const setaraRealizedKg = toNum(row.c.R) * 1000;
      gkpRegions.push({
        name,
        targetKg,
        realizedPrevKg,
        realizedTodayKg,
        realizedKg,
        remainingKg: targetKg - realizedKg,
        achievementPct: targetKg > 0 ? (realizedKg / targetKg) * 100 : 0,
        setaraTargetKg,
        setaraRealizedKg,
        setaraPct: setaraTargetKg > 0 ? (setaraRealizedKg / setaraTargetKg) * 100 : 0
      });
    }
  }

  // Monthly GKP from GKPBULAN (sum regions cleanly to avoid column N/O double-count in source!)
  const gkpMonthly = MONTH_LABELS.map((label, idx) => ({
    month: label,
    index: idx + 1,
    totalKg: 0,
    regions: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
  }));
  const gkpCols = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];
  for (const row of gkpBulanRows) {
    const reg = normalizeRegion(row.c.A);
    if (!['Bojonegoro', 'Lamongan', 'Tuban'].includes(reg)) continue;
    gkpCols.forEach((col, i) => {
      const val = toNum(row.c[col]);
      gkpMonthly[i].regions[reg] += val;
      gkpMonthly[i].totalKg += val;
    });
  }

  // Vendors from REKAP GKP (rows 7..92, split by subtotal markers BOJONEGORO/TUBAN/LAMONGAN)
  const gkpVendors = [];
  let currentGkpRegion = 'Bojonegoro';
  let gkpMppKg = 0;
  let gkpPetaniKg = 0;
  for (const row of rekapGkpRows) {
    if (row.r < 7 || row.r > 94) continue;
    const b = String(row.c.B || '').trim();
    if (/^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(b)) {
      if (b.toUpperCase() === 'BOJONEGORO') currentGkpRegion = 'Tuban';
      else if (b.toUpperCase() === 'TUBAN') currentGkpRegion = 'Lamongan';
      continue;
    }
    if (/^TOTAL$/i.test(b) || !row.c.A || !b) continue;
    const totalKg = toNum(row.c.H);
    const prevKg = toNum(row.c.F);
    const todayKg = toNum(row.c.G);
    const cat = String(row.c.C || 'LAINNYA').trim().toUpperCase();
    if (cat === 'MPP') gkpMppKg += totalKg;
    else gkpPetaniKg += totalKg;
    gkpVendors.push({
      no: gkpVendors.length + 1,
      name: b,
      category: cat,
      region: currentGkpRegion,
      desa: row.c.D || '',
      kecamatan: row.c.E || '',
      prevKg,
      todayKg,
      totalKg
    });
  }

  // Mitra target vs realization from Target Realisasi
  const gkpTargets = [];
  for (const row of targetRealRows) {
    if (row.r < 8) continue;
    const name = String(row.c.B || '').trim();
    if (!name || /^JUMLAH/i.test(name)) continue;
    const targetTon = toNum(row.c.E);
    const realGkpTon = toNum(row.c.H);
    const realBerasTon = toNum(row.c.K);
    const realSetaraTon = toNum(row.c.L);
    const sisaSetaraTon = toNum(row.c.M);
    gkpTargets.push({
      name,
      region: row.c.C || '',
      registered: row.c.D || '—',
      targetKg: targetTon * 1000,
      realGkpKg: realGkpTon * 1000,
      realBerasKg: realBerasTon * 1000,
      realSetaraKg: realSetaraTon * 1000,
      remainingKg: sisaSetaraTon * 1000,
      achievementPct: targetTon > 0 ? (realSetaraTon / targetTon) * 100 : null
    });
  }

  const gkpTransactions = parsePoRows(gkpPoRows, 'gabah-beras');
  const gkpPoValueRp = gkpTransactions.reduce((s, t) => s + (t.totalRp || 0), 0);
  const gkpTargetKg = gkpRegions.reduce((s, r) => s + r.targetKg, 0);
  const gkpRealizedKg = gkpRegions.reduce((s, r) => s + r.realizedKg, 0);
  const gkpPrevKg = gkpRegions.reduce((s, r) => s + r.realizedPrevKg, 0);
  const gkpTodayKg = gkpRegions.reduce((s, r) => s + r.realizedTodayKg, 0);
  const setaraTargetKg = gkpRegions.reduce((s, r) => s + r.setaraTargetKg, 0);
  const setaraRealizedKg = gkpRegions.reduce((s, r) => s + r.setaraRealizedKg, 0);

  // Also summarize Beras KOM as secondary info note
  let berasKomPoKg = 0;
  let berasKomQcKg = 0;
  let berasKomValueRp = 0;
  for (const row of berasKomRows) {
    if (String(row.c.B || '').toUpperCase() === 'TOTAL') {
      berasKomPoKg = toNum(row.c.H);
      berasKomValueRp = toNum(row.c.J);
      berasKomQcKg = toNum(row.c.P);
    }
  }

  const gabahBeras = {
    id: 'gabah-beras',
    title: 'Pengadaan Gabah / Beras',
    subtitle: 'Serapan GKP PSO, konversi Setara Beras, perbandingan target per wilayah, dan transaksi ERP.',
    sourceSheets: ['KODAM', 'Realisasi', 'REKAP GKP', 'GKPBULAN', 'Target Realisasi', 'GKP PSO'],
    periodDate: gkpPeriodDate,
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
      secondaryNote: `Beras KOM: ${(berasKomQcKg / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} ton (Rp ${(berasKomValueRp / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M)`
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

  // ===== 2. JAGUNG =====
  const rekapJpkRows = wb.readSheetRows('REKAP JPK');
  const jagungBulanRows = wb.readSheetRows('JAGUNGBULAN');
  const jagungPoRows = wb.readSheetRows('JAGUNG PSO');

  const jpkVendors = [];
  let jpkCurrentRegion = 'Bojonegoro';
  const jpkRegionReal = { Bojonegoro: 0, Tuban: 0, Lamongan: 0 };
  const jpkRegionTarget = { Bojonegoro: 0, Tuban: 0, Lamongan: 0 };
  let jpkCurahKg = 0;
  let jpk50Kg = 0;

  for (const row of rekapJpkRows) {
    if (row.r < 7) continue;
    const b = String(row.c.B || '').trim();
    const f = String(row.c.F || '').trim();
    // Parse region subtotal rows
    if (/^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(b) && row.r >= 50 && row.r <= 133 && !row.c.A) {
      const reg = normalizeRegion(b);
      if (row.r <= 131 && toNum(row.c.I) > 0 && row.c.G) {
        jpkRegionReal[reg] = toNum(row.c.I);
        if (reg === 'Bojonegoro') jpkCurrentRegion = 'Tuban';
        else if (reg === 'Tuban') jpkCurrentRegion = 'Lamongan';
      }
      continue;
    }
    // Parse kemasan summary block (rows 134..136, shares rows with target summary!)
    if (row.r >= 134 && row.r <= 136) {
      const h = String(row.c.H || '').toUpperCase();
      if (h.includes('CURAH')) jpkCurahKg = toNum(row.c.I);
      if (h.includes('50')) jpk50Kg = toNum(row.c.I);
    }
    // Parse target summary block (rows 134..138)
    if (row.r >= 134 && /^(BOJONEGORO|TUBAN|LAMONGAN)$/i.test(b)) {
      const reg = normalizeRegion(b);
      jpkRegionTarget[reg] = toNum(row.c.C);
      continue;
    }
    if (row.r >= 132) continue;
    if (!row.c.A || !b) continue;

    const totalKg = toNum(row.c.I);
    const prevKg = toNum(row.c.G);
    const todayKg = toNum(row.c.H);
    const kemasan = f || '50 KG';
    const ket = String(row.c.C || 'LAINNYA').trim().toUpperCase();
    // Determine region cleanly from KETERANGAN when available
    let reg = jpkCurrentRegion;
    if (/BOJONEGORO/i.test(ket)) reg = 'Bojonegoro';
    else if (/TUBAN/i.test(ket)) reg = 'Tuban';
    else if (/LAMONGAN/i.test(ket)) reg = 'Lamongan';

    jpkVendors.push({
      no: jpkVendors.length + 1,
      name: b,
      category: ket,
      kemasan: kemasan.toUpperCase(),
      region: reg,
      desa: row.c.D || '',
      kecamatan: row.c.E || '',
      prevKg,
      todayKg,
      totalKg
    });
  }

  // Monthly Jagung from JAGUNGBULAN
  const jagungMonthly = MONTH_LABELS.map((label, idx) => ({
    month: label,
    index: idx + 1,
    totalKg: 0,
    regions: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
  }));
  const jCols = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];
  let jActiveRegion = 'Bojonegoro';
  for (const row of jagungBulanRows) {
    if (row.r < 7) continue;
    const a = String(row.c.A || '').trim().toUpperCase();
    const d = String(row.c.D || '').trim().toUpperCase();
    if (a.startsWith('TOTAL')) {
      if (a.includes('BOJONEGORO')) jActiveRegion = 'Tuban';
      else if (a.includes('TUBAN')) jActiveRegion = 'Lamongan';
      continue;
    }
    if (!row.c.A || !row.c.C) continue;
    let reg = jActiveRegion;
    if (d.includes('BOJONEGORO')) reg = 'Bojonegoro';
    else if (d.includes('TUBAN')) reg = 'Tuban';
    else if (d.includes('LAMONGAN')) reg = 'Lamongan';
    jCols.forEach((col, i) => {
      const val = toNum(row.c[col]);
      jagungMonthly[i].regions[reg] += val;
      jagungMonthly[i].totalKg += val;
    });
  }

  // Fallback region realized totals from vendor sums if subtotal row missed any
  for (const reg of ['Bojonegoro', 'Lamongan', 'Tuban']) {
    if (!jpkRegionReal[reg]) {
      jpkRegionReal[reg] = jpkVendors.filter(v => v.region === reg).reduce((s, v) => s + v.totalKg, 0);
    }
  }
  if (!jpkCurahKg && !jpk50Kg) {
    for (const v of jpkVendors) {
      if (String(v.kemasan || '').includes('CURAH')) jpkCurahKg += v.totalKg;
      else jpk50Kg += v.totalKg;
    }
  }

  const jagungRegions = ['Lamongan', 'Tuban', 'Bojonegoro'].map(name => {
    const targetKg = jpkRegionTarget[name] || 0;
    const realizedKg = jpkRegionReal[name] || 0;
    return {
      name,
      targetKg,
      realizedPrevKg: realizedKg,
      realizedTodayKg: 0,
      realizedKg,
      remainingKg: targetKg - realizedKg,
      achievementPct: targetKg > 0 ? (realizedKg / targetKg) * 100 : 0
    };
  });

  // Group Jagung by Keterangan (Polres/Instansi) for targets-like summary table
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

  const jagungTransactions = parsePoRows(jagungPoRows, 'jagung');
  const jagungPoValueRp = jagungTransactions.reduce((s, t) => s + (t.totalRp || 0), 0);
  const jagungTargetKg = jagungRegions.reduce((s, r) => s + r.targetKg, 0);
  const jagungRealizedKg = jagungRegions.reduce((s, r) => s + r.realizedKg, 0);

  const jagung = {
    id: 'jagung',
    title: 'Pengadaan Jagung',
    subtitle: 'Serapan Jagung Pipil Kering (JPK/PSO), komposisi kemasan 50 kg vs curah, dan transaksi ERP.',
    sourceSheets: ['REKAP JPK', 'JAGUNGBULAN', 'JAGUNG PSO'],
    periodDate: gkpPeriodDate,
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
      secondaryNote: `Curah: ${(jpkCurahKg / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} ton (${jagungRealizedKg > 0 ? ((jpkCurahKg / jagungRealizedKg) * 100).toFixed(1) : 0}%)`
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
    .update(`${stat.size}:${stat.mtimeMs}:${gkpRealizedKg}:${jagungRealizedKg}:${gkpTransactions.length}:${jagungTransactions.length}`)
    .digest('hex')
    .slice(0, 16);

  return {
    mode: 'excel',
    sourceFile: 'data/source/pengadaan.xlsx',
    updatedAt: stat.mtime.toISOString(),
    periodDate: gkpPeriodDate,
    contentHash,
    sheetCount: wb.sheetNames.length,
    commodities: {
      'gabah-beras': gabahBeras,
      jagung
    }
  };
}
