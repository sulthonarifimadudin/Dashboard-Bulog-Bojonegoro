function parseCsv(text) {
  const rows = [];
  let row = [];
  let val = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { val += '"'; i++; }
        else inQuotes = false;
      } else {
        val += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(val);
      val = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(val);
      rows.push(row);
      row = [];
      val = '';
    } else if (ch === '\n') {
      row.push(val);
      rows.push(row);
      row = [];
      val = '';
    } else {
      val += ch;
    }
  }
  if (val.length > 0 || row.length > 0) {
    row.push(val);
    rows.push(row);
  }
  return rows;
}

function parseNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v).trim().replace(/^Rp\s*/i, '').replace(/\s+/g, '');
  if (!s) return 0;
  // Handle Indonesian/English thousand & decimal separators safely
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^\d+,\d+$/.test(s)) {
    s = s.replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeRebagDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  let y, m, d;
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
    if (m > 12 && d <= 12) [m, d] = [d, m];
  } else {
    const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (!dmyMatch) return null;
    d = Number(dmyMatch[1]);
    m = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
    if (m > 12 && d <= 12) [m, d] = [d, m];
  }
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return {
    iso: `${y}-${mm}-${dd}`,
    year: y,
    month: m,
    monthKey: `${y}-${mm}`
  };
}

export function normalizeLocKey(str) {
  return String(str || '')
    .toUpperCase()
    .replace(/\b(KOMPLEKS\s+PERGUDANGAN|JP\s+PT\.?\s*BGRLI|JP\s+PT\.?\s*JPLB|BGR\s*LI|GUDANG|PT\.?|CV\.?|UD\.?|RICEMILL|TUBAN)\b/g, ' ')
    .replace(/[^A-Z0-9]/g, '');
}

const WAREHOUSE_KEYWORDS = [
  'KARANGKEMBANG', 'KARANG KEMBANG', 'WIRE', 'SUMENGKO', 'SUKOREJO',
  'KEDUNGPRING', 'BAURENO', 'SUGIHWARAS', 'TRUCUK', 'GEDONGOMBO',
  'SUKOWATI', 'BABAT', 'LAMONGREJO', 'KEMBANGBAHU', 'ANEKA TANI', 'SPP'
];

export function parseMakloonProfilForRebag(profilRows) {
  const entries = [];
  for (let r = 0; r < profilRows.length; r++) {
    const no = parseNum(profilRows[r]?.[0]);
    const name = String(profilRows[r]?.[1] || '').trim();
    const city = String(profilRows[r]?.[2] || '').trim();
    if (!no || !name) continue;
    const isGudang = no >= 48 || /^(KOMPLEKS\s+PERGUDANGAN|JP\s+PT\.|GUDANG|SPP\b)/i.test(name);
    entries.push({
      no,
      name,
      city,
      category: isGudang ? 'Gudang' : 'Mitra',
      subCategory: isGudang ? 'Gudang' : (no <= 41 ? 'Mitra Makloon' : 'Mitra Non-Makloon'),
      key: normalizeLocKey(name)
    });
  }
  return entries;
}

export function classifyRebagLocation(rawName, profilEntries = []) {
  const raw = String(rawName || '').trim();
  if (!raw) return { category: 'Lainnya', subCategory: 'Lainnya', mappedName: '', profileNo: null };
  const upper = raw.toUpperCase();
  const key = normalizeLocKey(raw);

  // 1. Exact match first so "UD BAROKAH DWI" doesn't match "CV. Barokah"
  for (const p of profilEntries) {
    if (p.key && key && p.key === key) {
      return {
        category: p.category,
        subCategory: p.subCategory,
        mappedName: p.name,
        profileNo: p.no
      };
    }
  }
  // 2. Substring match sorted longest-first
  const sorted = [...profilEntries].sort((a, b) => (b.key?.length || 0) - (a.key?.length || 0));
  for (const p of sorted) {
    if (p.key && key && p.key.length >= 5 && (key.includes(p.key) || p.key.includes(key))) {
      return {
        category: p.category,
        subCategory: p.subCategory,
        mappedName: p.name,
        profileNo: p.no
      };
    }
  }
  if (WAREHOUSE_KEYWORDS.some(k => upper.includes(k))) {
    return { category: 'Gudang', subCategory: 'Gudang', mappedName: raw, profileNo: null };
  }
  if (/^(CV|UD|PT)\b/i.test(upper) || upper.includes('HARVEST') || upper.includes('RICEMILL')) {
    return { category: 'Mitra', subCategory: 'Mitra', mappedName: raw, profileNo: null };
  }
  return { category: 'Gudang', subCategory: 'Gudang', mappedName: raw, profileNo: null };
}

export function parseRebagRows(rows, profilEntries = [], sourceType = 'raw') {
  if (!rows || !rows.length) return [];
  const header0 = rows[0].map(c => String(c || '').trim().toUpperCase());
  const isMasterRebag = header0.includes('JENIS REBAG') && header0.some(c => c.includes('SAK'));

  const records = [];
  if (isMasterRebag) {
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const no = String(row[0] || '').trim();
      if (no.toUpperCase() === 'TOTAL') break;
      const jenis = String(row[2] || '').trim().toUpperCase();
      if (jenis !== 'SPHP' && jenis !== 'BANPANG') continue;
      const kuantum = parseNum(row[11] || row[12]);
      if (kuantum <= 0) continue;
      const gudangRaw = String(row[3] || '').trim();
      const parsedDate = normalizeRebagDate(row[8]);
      const loc = classifyRebagLocation(gudangRaw, profilEntries);
      const sakDivisor = jenis === 'SPHP' ? 5 : 10;
      const totalSak = parseNum(row[13]) || (kuantum / sakDivisor);
      records.push({
        no: no || String(records.length + 1),
        noSdi: String(row[1] || '').trim(),
        jenis,
        locationRaw: gudangRaw,
        locationName: String(row[5] || '').trim() || loc.mappedName || gudangRaw,
        category: String(row[4] || '').trim() || loc.category,
        subCategory: loc.subCategory,
        notaDinas: String(row[6] || '').trim(),
        noMo: String(row[7] || '').trim(),
        tanggal: parsedDate?.iso || String(row[8] || '').trim(),
        monthKey: parsedDate?.monthKey || String(row[9] || '').trim(),
        year: parsedDate?.year || parseNum(row[10]) || null,
        month: parsedDate?.month || (String(row[9] || '').includes('-') ? Number(String(row[9]).split('-')[1]) : null),
        kuantum,
        totalSak,
        sakPerUnit: sakDivisor,
        tarif: parseNum(row[14]),
        biaya: parseNum(row[15])
      });
    }
    return records;
  }

  // Raw REKAP REBAGGING 2026 format
  let headerIdx = -1;
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const c0 = String(rows[r][0] || '').trim().toUpperCase();
    const c2 = String(rows[r][2] || '').trim().toUpperCase();
    const c3 = String(rows[r][3] || '').trim().toUpperCase();
    if (c0 === 'NO' && (c2.includes('JENIS') || c3.includes('GUDANG'))) {
      headerIdx = r;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 2;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const c0 = String(row[0] || '').trim();
    const c1 = String(row[1] || '').trim();
    const jenis = String(row[2] || '').trim().toUpperCase();
    const gudangRaw = String(row[3] || '').trim();
    const joined = `${c0} ${c1} ${jenis} ${gudangRaw}`.toUpperCase();
    if (
      c0.toUpperCase() === 'TOTAL' ||
      c1.toUpperCase() === 'TOTAL' ||
      jenis === 'TOTAL' ||
      joined.includes('ADM ERP') ||
      joined.includes('REKAP PENGAMBILAN')
    ) {
      break;
    }

    const kuantum = parseNum(row[7]);
    if (!c0 && kuantum <= 0) continue; // continuation sub-row
    if (jenis !== 'SPHP' && jenis !== 'BANPANG') continue;
    if (kuantum <= 0) continue;

    const sakDivisor = jenis === 'SPHP' ? 5 : 10;
    const totalSak = kuantum / sakDivisor;
    const parsedDate = normalizeRebagDate(row[6]);
    const loc = classifyRebagLocation(gudangRaw, profilEntries);

    records.push({
      no: c0 || String(records.length + 1),
      noSdi: c1,
      jenis,
      locationRaw: gudangRaw,
      locationName: loc.mappedName || gudangRaw,
      category: loc.category,
      subCategory: loc.subCategory,
      notaDinas: String(row[4] || '').trim(),
      noMo: String(row[5] || '').trim(),
      tanggal: parsedDate?.iso || '',
      monthKey: parsedDate?.monthKey || '',
      year: parsedDate?.year || null,
      month: parsedDate?.month || null,
      kuantum,
      totalSak,
      sakPerUnit: sakDivisor,
      tarif: parseNum(row[8]),
      biaya: parseNum(row[9])
    });
  }
  return records;
}

export function buildRebagSummary(records) {
  const years = new Set();
  const months = new Set();
  let totalKuantum = 0;
  let totalSak = 0;
  let totalBiaya = 0;
  const byType = {
    BANPANG: { kuantum: 0, sak: 0, biaya: 0, count: 0 },
    SPHP: { kuantum: 0, sak: 0, biaya: 0, count: 0 }
  };

  for (const r of records) {
    if (r.year) years.add(r.year);
    if (r.monthKey) months.add(r.monthKey);
    totalKuantum += r.kuantum;
    totalSak += r.totalSak;
    totalBiaya += r.biaya || 0;
    const t = byType[r.jenis];
    if (t) {
      t.kuantum += r.kuantum;
      t.sak += r.totalSak;
      t.biaya += r.biaya || 0;
      t.count += 1;
    }
  }

  return {
    availableYears: [...years].sort((a, b) => b - a),
    availableMonths: [...months].sort(),
    summary: {
      processCount: records.length,
      totalKuantum,
      totalSak,
      totalBiaya,
      banpang: byType.BANPANG,
      sphp: byType.SPHP
    }
  };
}

async function fetchSheetCsv(spreadsheetId, sheetName, fetchFn) {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Gagal mengambil sheet ${sheetName} (${res.status})`);
  return parseCsv(await res.text());
}

export async function extractAndTransformRebagLive(config, { fetchFn = fetch } = {}) {
  const masterSheetId = config.masterSheetId || '15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg';
  const rebagSheetId = config.rebagSheetId || '1yUJGLmI-TeDt6tyBdulDEoKYGO6GSjiiq7DUu0MmOhw';
  const rebagGid = config.rebagGid || '1335859050';

  const fetchRawRebag = async () => {
    let rawRows = null;
    try {
      const exportUrl = `https://docs.google.com/spreadsheets/d/${rebagSheetId}/export?format=csv&gid=${rebagGid}`;
      const res = await fetchFn(exportUrl);
      if (res.ok) rawRows = parseCsv(await res.text());
    } catch { /* fallback to gviz */ }
    if (!rawRows || rawRows.length < 30) {
      const gvizRows = await fetchSheetCsv(rebagSheetId, 'REKAP REBAGGING 2026', fetchFn).catch(() => []);
      if (gvizRows.length > (rawRows?.length || 0)) rawRows = gvizRows;
    }
    if (!rawRows || !rawRows.length) {
      throw new Error('Gagal mengambil sheet REKAP REBAGGING 2026');
    }
    return rawRows;
  };

  const [profilRows, rawRows] = await Promise.all([
    fetchSheetCsv(masterSheetId, 'RAW_MAKLOON_PROFIL', fetchFn).catch(() => []),
    fetchRawRebag()
  ]);

  const profilEntries = parseMakloonProfilForRebag(profilRows);
  const sourceLabel = 'REKAP REBAGGING 2026 (Direct)';
  const records = parseRebagRows(rawRows, profilEntries, 'raw');

  const agg = buildRebagSummary(records);
  return {
    fetchedAt: new Date().toISOString(),
    source: sourceLabel,
    masterSheetId,
    rebagSheetId,
    profilCount: profilEntries.length,
    ...agg,
    records
  };
}
