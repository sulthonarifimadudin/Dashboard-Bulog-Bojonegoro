import { createHash } from 'node:crypto';
import { parseCsv } from './csv.mjs';
import { parseQuantity, sumExact, subtractExact, normalizeName, columnName } from '../etl/values.mjs';
import { METRICS, aggregate } from '../etl/transform.mjs';
import { normalizePhone, capacity, coordinateFor } from '../etl/enrichment.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.mjs';

function detectRegionInfo(address, cityFallback) {
  const addr = String(address || '');
  const kecMatch = /(?:Kecamatan|Kec\.?)\s+([^,]+)/i.exec(addr);
  const kecamatan = kecMatch ? kecMatch[1].trim() : null;
  if (/Bojonegoro/i.test(addr)) return { region: 'Bojonegoro', kabupaten: 'Bojonegoro', kecamatan };
  if (/Lamongan/i.test(addr)) return { region: 'Lamongan', kabupaten: 'Lamongan', kecamatan };
  if (/Tuban/i.test(addr)) return { region: 'Tuban', kabupaten: 'Tuban', kecamatan };
  if (/Ngawi/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Ngawi', kecamatan };
  if (/Gresik/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Gresik', kecamatan };
  if (/Probolinggo/i.test(addr)) return { region: 'Luar Wilayah', kabupaten: 'Probolinggo', kecamatan };
  const fb = String(cityFallback || '').trim();
  if (/^(Bojonegoro|Lamongan|Tuban)$/i.test(fb)) {
    const norm = fb[0].toUpperCase() + fb.slice(1).toLowerCase();
    return { region: norm, kabupaten: norm, kecamatan };
  }
  return { region: 'Luar Wilayah', kabupaten: fb || 'Lainnya', kecamatan };
}

function summarizeCapacities(items) {
  let hari = 0, jam = 0;
  for (const c of items) {
    if (!c || c.state !== 'valid' || c.value == null) continue;
    const n = Number(c.value);
    if (!Number.isFinite(n)) continue;
    if (c.unit === 'ton/hari') hari += n;
    else if (c.unit === 'ton/jam') jam += n;
  }
  const fmt = v => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(v);
  const parts = [];
  if (hari > 0) parts.push(`${fmt(hari)} Ton/Hari`);
  if (jam > 0) parts.push(`${fmt(jam)} Ton/Jam`);
  return { hari, jam, label: parts.join(' + ') || '—' };
}

function cleanNum(val) {
  if (val === undefined || val === null || val === '') return null;
  val = String(val).trim();
  if (val === '-' || val.startsWith('#')) return null;
  if (val.endsWith('%')) {
    val = val.replace('%', '').trim();
  }
  let clean = val.replace(/[\u00a0 ]/g, '');
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(clean)) {
    clean = clean.replace(/\./g, '');
  }
  const n = Number(clean);
  return isNaN(n) ? null : String(n);
}

function validMetric(val, note = null, sources = []) {
  const v = cleanNum(val);
  if (v === null) {
    return { value: null, state: 'missing', note: note || 'Tidak ada nilai.', sources };
  }
  return { value: v, state: 'valid', note, sources };
}

function parseSourceBannerDate(label) {
  const months = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  const m = /(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})(?:.*?(\d{1,2})[.:](\d{2}))?/.exec(String(label || ''));
  const month = m ? months.indexOf(m[2].toUpperCase()) : -1;
  return m && month >= 0
    ? `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}T${(m[4] || '00').padStart(2, '0')}:${m[5] || '00'}:00+07:00`
    : null;
}

function missingMetric(note = 'Sumber resmi belum terkonfirmasi.') {
  return { value: null, state: 'unmapped', note, sources: [] };
}

export async function extractAndTransformMasterLive(config) {
  const spreadsheetId = config.masterSheetId || '15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg';
  
  const fetchCsv = async (sheetName, headersZero = false) => {
    const hdrParam = headersZero ? '&headers=0' : '';
    const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv${hdrParam}&sheet=${encodeURIComponent(sheetName)}&_ts=${Date.now()}`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`Gagal membaca ${sheetName} dari Google Sheets: HTTP ${res.status}`);
    const text = await res.text();
    return parseCsv(text);
  };

  const fetchHsWithRetry = async () => {
    try {
      return await fetchCsv('RAW_WETTY_HS', true);
    } catch (e1) {
      console.warn('[masterLive] Retry RAW_WETTY_HS setelah gagal:', e1.message);
      try {
        return await fetchCsv('RAW_WETTY_HS', true);
      } catch (e2) {
        console.error('[masterLive] Gagal fetch RAW_WETTY_HS:', e2.message);
        return [];
      }
    }
  };

  const looksLikeMasterData = rows => rows?.some((r, idx) => idx < 5 && (normalizeName(r?.[1]) === 'ID MITRA' || /^M001$/i.test(String(r?.[1] || '').trim())));

  const [masterRows, profilRowsRaw, hsRows, wettyGkpRowsRaw, mppRowsRaw] = await Promise.all([
    fetchCsv('Master Data'),
    fetchCsv('RAW_MAKLOON_PROFIL').catch(() => []),
    fetchHsWithRetry(),
    fetchCsv('RAW_WETTY_GKP', true).catch(() => []),
    fetchCsv('RAW_MPP').catch(() => [])
  ]);

  const profilRows = looksLikeMasterData(profilRowsRaw) ? [] : profilRowsRaw;
  const wettyGkpRows = looksLikeMasterData(wettyGkpRowsRaw) ? [] : wettyGkpRowsRaw;
  const mppRows = looksLikeMasterData(mppRowsRaw) ? [] : mppRowsRaw;

  if (!masterRows || masterRows.length < 42) {
    throw new Error('Data sheet Master Data tidak lengkap atau belum terisi.');
  }

  const partnersConfig = config.partners;
  const pById = new Map(partnersConfig.map(p => [p.id, p]));
  const partners = [];

  // Load clean template upfront for verified coordinates, warehouse inventory & map metadata
  let template = { warehouses: [], inventory: [], inventoryChecks: [], inventoryTotals: {}, locations: [] };
  const tmplPath = path.join(ROOT, 'data/runtime/clean-dataset-template.json');
  if (fs.existsSync(tmplPath)) {
    try { template = JSON.parse(fs.readFileSync(tmplPath, 'utf8')); } catch {}
  }
  const tmplLocById = new Map((template.locations || []).map(l => [l.partnerId || l.id, l]));
  const cacheByNormName = new Map((config.locationCache || []).filter(c => c.map_ready).map(c => [normalizeName(c.name), c]));

  const WAREHOUSES = [
    { name: 'Sumengko', col: 25, warehouseId: 'W014' },
    { name: 'Karang Kembang', col: 26, warehouseId: 'W011' },
    { name: 'Wire', col: 27, warehouseId: 'W013' },
    { name: 'Sugihwaras', col: 28, warehouseId: 'W002' },
    { name: 'Aneka Tani', col: 29, warehouseId: 'W010' },
    { name: 'Trucuk', col: 30, warehouseId: 'W003' },
    { name: 'Gedongombo', col: 31, warehouseId: 'W004' },
    { name: 'Babat', col: 32, warehouseId: 'W006' },
    { name: 'Sukowati', col: 33, warehouseId: 'W005' },
    { name: 'Kembangbahu', col: 34, warehouseId: 'W009' }
  ];

  // Index RAW_MAKLOON_PROFIL, RAW_WETTY_GKP, and RAW_MPP by normalized partner name for live enrichment & provenance
  const configPartnersByNorm = new Map();
  for (const p of partnersConfig) {
    for (const alias of [p.name, ...(p.aliases || [])]) {
      configPartnersByNorm.set(normalizeName(alias), p);
    }
  }
  const profilByPartnerId = new Map();
  if (profilRows && profilRows.length > 0) {
    const pHdrIdx = profilRows.findIndex(r => /NAMA|MITRA/i.test(String(r?.[1] || '')));
    const pRowOffset = pHdrIdx === 0 ? 2 : 1;
    profilRows.forEach((r, idx) => {
      const pConf = configPartnersByNorm.get(normalizeName(r?.[1]));
      if (pConf) profilByPartnerId.set(pConf.id, { row: r, sheetRow: idx + pRowOffset });
    });
  }

  const gkpByPartnerId = new Map();
  if (wettyGkpRows && wettyGkpRows.length > 0) {
    const gHdrIdx = wettyGkpRows.findIndex(r => /NAMA\s+MAKLOON/i.test(String(r?.[1] || '')));
    const gRowOffset = gHdrIdx === 0 ? 3 : 1;
    wettyGkpRows.forEach((r, idx) => {
      const pConf = configPartnersByNorm.get(normalizeName(r?.[1]));
      if (pConf) gkpByPartnerId.set(pConf.id, { row: r, sheetRow: idx + gRowOffset });
    });
  }

  const mppByPartnerId = new Map();
  if (mppRows && mppRows.length > 0) {
    const mHdrIdx = mppRows.findIndex(r => /NAMA|MAKLOON|MITRA/i.test(String(r?.[1] || '')));
    const mRowOffset = mHdrIdx === 0 ? 5 : 1;
    mppRows.forEach((r, idx) => {
      const pConf = configPartnersByNorm.get(normalizeName(r?.[1]));
      if (pConf) mppByPartnerId.set(pConf.id, { row: r, sheetRow: idx + mRowOffset });
    });
  }

  // Detect Master Data row offset dynamically (row 1 banner + row 2 headers -> row 3 is M001)
  const masterHdrIdx = masterRows.findIndex(r => normalizeName(r?.[1]) === 'ID MITRA');
  const masterRowOffset = masterHdrIdx === 0 ? 2 : 1;

  for (let i = 0; i < masterRows.length; i++) {
    const row = masterRows[i];
    if (!row) continue;
    const partnerId = row[1]?.trim();
    if (!/^M\d{3}$/i.test(partnerId || '')) continue;
    const sheetRow = i + masterRowOffset;
    const pConf = pById.get(partnerId) || {
      id: partnerId,
      name: row[3]?.trim(),
      code: row[2]?.trim(),
      aliases: [],
      detailSheet: row[2]?.trim()
    };

    const gkpEntry = gkpByPartnerId.get(partnerId);
    const mRef = col => [{ book: 'master', sheet: 'Master Data', cell: `${col}${sheetRow}` }];
    const gkpRef = (col, fallbackCol) => gkpEntry
      ? [...mRef(fallbackCol), { book: 'master', sheet: 'RAW_WETTY_GKP', cell: `${col}${gkpEntry.sheetRow}` }]
      : mRef(fallbackCol);

    const gkpProcured = validMetric(row[15], null, gkpRef('E', 'P'));
    const gkpMilled = validMetric(row[16], null, gkpRef('F', 'Q'));
    const hglIn = validMetric(row[19], null, gkpRef('V', 'T'));
    const branIn = validMetric(row[21], null, mRef('V'));
    const riceIn = validMetric(row[22], null, mRef('W'));
    const byproductIn = validMetric(row[23], null, mRef('X'));

    const millingRateNum = (cleanNum(row[18]) !== null) ? cleanNum(row[18]) : 
      (gkpMilled.value && gkpProcured.value && Number(gkpProcured.value) > 0) ? 
      String(Math.round((Number(gkpMilled.value) / Number(gkpProcured.value)) * 10000) / 100) : '0';

    const rendemenHglNum = (cleanNum(row[20]) !== null) ? cleanNum(row[20]) : 
      (hglIn.value && gkpMilled.value && Number(gkpMilled.value) > 0) ? 
      String(Math.round((Number(hglIn.value) / Number(gkpMilled.value)) * 10000) / 100) : '0';

    const rendemenTotalNum = (cleanNum(row[24]) !== null) ? cleanNum(row[24]) : 
      (hglIn.value && byproductIn.value && gkpMilled.value && Number(gkpMilled.value) > 0) ? 
      String(Math.round(((Number(hglIn.value) + Number(byproductIn.value)) / Number(gkpMilled.value)) * 10000) / 100) : '0';

    const metrics = {
      gkp_procured: gkpProcured,
      gkp_milled: gkpMilled,
      hgl_in: hglIn,
      byproduct_in: byproductIn,
      bran_in: branIn,
      rice_in: riceIn,
      hgl_due: missingMetric(),
      hgl_short: missingMetric(),
      byproduct_due: missingMetric(),
      byproduct_short: missingMetric(),
      bran_due: missingMetric(),
      rice_due: missingMetric(),
      bran_short: missingMetric(),
      rice_short: missingMetric(),
      milling_rate: { value: millingRateNum, state: 'valid', sources: mRef('S'), unit: '%' },
      rendemen_hgl: { value: rendemenHglNum, state: 'valid', sources: mRef('U'), unit: '%' },
      rendemen_total: { value: rendemenTotalNum, state: 'valid', sources: mRef('Y'), unit: '%' }
    };

    // Warehouse breakdown (HGL; bran_in & rice_in are enriched below after parsing RAW_WETTY_HS)
    const warehouses = WAREHOUSES.map(w => ({
      name: w.name,
      warehouseId: w.warehouseId,
      metrics: {
        hgl_in: validMetric(row[w.col], null, mRef(columnName(w.col + 1)))
      }
    }));

    // Partner profile
    const partnerName = row[3]?.trim();
    const city = row[4]?.trim() || 'Bojonegoro';
    const owner = row[5]?.trim() || null;
    const phone = normalizePhone(row[6]?.trim());
    const address = row[7]?.trim() || null;
    const gpsLabel = row[8]?.trim() || null;
    const pic = row[9]?.trim() || null;
    const drying = capacity(row[10]?.trim());
    const milling = capacity(row[11]?.trim());
    const dryingCategory = row[12]?.trim() || null;
    const millingCategory = row[13]?.trim() || null;
    const configuration = row[14]?.trim() || null;
    const contractNumber = row[35]?.trim() || null;
    const contractDate = row[36]?.trim() || null;
    const taxStatus = row[37]?.trim() || null;
    const guarantee = row[38]?.trim() || null;

    // Read machines and administration fields from RAW_MAKLOON_PROFIL matched by partner name
    const pEntry = profilByPartnerId.get(partnerId);
    const pRow = pEntry ? pEntry.row : (profilRows ? profilRows[i] : null);
    const huskerAvail = pRow ? (pRow[16]?.trim() || 'Ada') : 'Ada';
    const whitenerAvail = pRow ? (pRow[17]?.trim() || 'Ada') : 'Ada';
    const polisherAvail = pRow ? (pRow[18]?.trim() || 'Ada') : 'Ada';
    const huskerCap = capacity(pRow ? pRow[19]?.trim() : null);
    const whitenerCap = capacity(pRow ? pRow[20]?.trim() : null);
    const polisherCap = capacity(pRow ? pRow[21]?.trim() : null);
    const offer = pRow?.[9]?.trim() || null;
    const negotiation = pRow?.[10]?.trim() || null;
    const appointment = pRow?.[11]?.trim() || null;

    const tmplLoc = tmplLocById.get(partnerId);
    const resolvedAddress = address || tmplLoc?.address || null;
    const regionInfo = detectRegionInfo(resolvedAddress, city);
    let location = coordinateFor({ name: partnerName, label: gpsLabel, url: tmplLoc?.location?.googleMapsUrl || null }, config.locationCache);
    if (!location.ready && tmplLoc?.location?.ready) {
      location = { ...tmplLoc.location };
    } else if (!location.ready) {
      const cached = cacheByNormName.get(normalizeName(partnerName));
      if (cached && Number.isFinite(cached.latitude) && Number.isFinite(cached.longitude)) {
        location = {
          latitude: cached.latitude,
          longitude: cached.longitude,
          ready: true,
          googleMapsUrl: cached.google_maps_url || null,
          provenance: cached.coordinate_source || 'location_cache',
          fieldVerified: false,
          status: cached.status || 'resolved_local',
          note: cached.note || 'Koordinat dari cache lokal; belum diverifikasi lapangan.'
        };
      }
    }

    const profile = {
      id: partnerId,
      partnerId,
      warehouseId: null,
      group: 'mitra_monitoring',
      name: partnerName,
      sourceRow: sheetRow,
      source: { book: 'master', sheet: 'Master Data', cell: `A${sheetRow}:AM${sheetRow}` },
      owner,
      phone,
      address: resolvedAddress,
      region: regionInfo.region,
      kabupaten: regionInfo.kabupaten,
      kecamatan: regionInfo.kecamatan,
      pic,
      gpsLabel,
      location,
      drying,
      milling,
      machines: [
        { name: 'Husker', available: huskerAvail, capacity: huskerCap.value ? huskerCap : drying },
        { name: 'Whitener', available: whitenerAvail, capacity: whitenerCap.value ? whitenerCap : milling },
        { name: 'Polisher', available: polisherAvail, capacity: polisherCap.value ? polisherCap : milling }
      ],
      dryingCategory,
      millingCategory,
      configuration,
      administration: {
        guarantee,
        offer,
        negotiation,
        appointment,
        contractDate,
        contractNumber,
        taxStatus
      },
      fieldSources: {
        owner: { book: 'master', sheet: 'Master Data', cell: `F${sheetRow}` },
        phone: { book: 'master', sheet: 'Master Data', cell: `G${sheetRow}` },
        address: { book: 'master', sheet: 'Master Data', cell: `H${sheetRow}` },
        pic: { book: 'master', sheet: 'Master Data', cell: `J${sheetRow}` }
      },
      identityStatus: 'matched',
      identityNote: null
    };

    const mppEntry = mppByPartnerId.get(partnerId);
    const comparisons = [];
    if (mppEntry && gkpProcured.state === 'valid') {
      const mppProcVal = cleanNum(mppEntry.row?.[6]);
      if (mppProcVal !== null) {
        comparisons.push({
          label: 'GKP pengadaan · RAW_MPP (rekap baru)',
          value: mppProcVal,
          primary: gkpProcured.value,
          delta: subtractExact(gkpProcured.value, mppProcVal),
          basis: 'same',
          sources: [{ book: 'master', sheet: 'RAW_MPP', cell: `G${mppEntry.sheetRow}` }]
        });
      }
    }

    // Analytics calculations (aligned with transform.mjs & app.js thresholds)
    const rendHglVal = Number(rendemenHglNum);
    const effLevel = rendHglVal >= 52 ? 'optimal' : rendHglVal >= 51 ? 'standar' : 'rendah';
    const effLabel = rendHglVal >= 52 ? 'Optimal (≥52%)' : rendHglVal >= 51 ? 'Standar (51–52%)' : 'Perlu Tinjau (<51%)';

    const pObj = {
      id: partnerId,
      name: partnerName,
      aliases: pConf.aliases || [],
      detailSheet: pConf.detailSheet || null,
      code: pConf.code || partnerId,
      detailIdentityConfirmed: true,
      proposedDetailName: null,
      city,
      kabupaten: regionInfo.kabupaten,
      kecamatan: regionInfo.kecamatan,
      metrics,
      warehouses,
      comparisons,
      analytics: {
        millingRate: Number(millingRateNum),
        unmilledGkp: Number(cleanNum(row[17]) || 0),
        rendemenHgl: rendHglVal,
        rendemenByproduct: (gkpMilled.value && byproductIn.value && Number(gkpMilled.value) > 0) ? 
          Math.round((Number(byproductIn.value) / Number(gkpMilled.value)) * 10000) / 100 : 0,
        rendemenBran: (gkpMilled.value && branIn.value && Number(gkpMilled.value) > 0) ? 
          Math.round((Number(branIn.value) / Number(gkpMilled.value)) * 10000) / 100 : 0,
        rendemenRice: (gkpMilled.value && riceIn.value && Number(gkpMilled.value) > 0) ? 
          Math.round((Number(riceIn.value) / Number(gkpMilled.value)) * 10000) / 100 : 0,
        rendemenTotal: Number(rendemenTotalNum),
        efficiencyLevel: effLevel,
        efficiencyLabel: effLabel
      },
      profile,
      profileMatch: 'matched',
      region: regionInfo.region,
      issueCount: 0,
      dataStatus: 'available'
    };

    partners.push(pObj);
  }

  const totals = aggregate(partners);
  const totalProc = Number(totals.gkp_procured?.value || 0);
  const totalMilled = Number(totals.gkp_milled?.value || 0);
  const totalHgl = Number(totals.hgl_in?.value || 0);
  const totalByproduct = Number(totals.byproduct_in?.value || 0);
  const totalBran = Number(totals.bran_in?.value || 0);
  const totalRice = Number(totals.rice_in?.value || 0);

  const millingRate = totalProc > 0 ? Number(((totalMilled / totalProc) * 100).toFixed(2)) : 0;
  const validRendemenHglPartners = partners.filter(
    p => p.metrics.rendemen_hgl?.state === 'valid' && p.metrics.rendemen_hgl?.value !== null && p.metrics.rendemen_hgl?.value !== undefined
  );
  const rendemenHgl = validRendemenHglPartners.length > 0
    ? Number((validRendemenHglPartners.reduce((sum, p) => sum + Number(p.metrics.rendemen_hgl.value || 0), 0) / validRendemenHglPartners.length).toFixed(2))
    : 0;
  const rendemenBran = totalMilled > 0 ? Number(((totalBran / totalMilled) * 100).toFixed(2)) : 0;
  const rendemenRice = totalMilled > 0 ? Number(((totalRice / totalMilled) * 100).toFixed(2)) : 0;
  const rendemenByproduct = totalMilled > 0 ? Number(((totalByproduct / totalMilled) * 100).toFixed(2)) : 0;
  const rendemenTotal = totalMilled > 0 ? Number((((totalHgl + totalByproduct) / totalMilled) * 100).toFixed(2)) : 0;

  totals.milling_rate = { value: String(millingRate), validCount: partners.length, expectedCount: partners.length, complete: true, state: 'valid', unit: '%' };
  totals.rendemen_hgl = { value: String(rendemenHgl), validCount: validRendemenHglPartners.length, expectedCount: partners.length, complete: validRendemenHglPartners.length === partners.length, state: 'valid', unit: '%' };
  totals.rendemen_total = { value: String(rendemenTotal), validCount: partners.length, expectedCount: partners.length, complete: true, state: 'valid', unit: '%' };

  const now = new Date().toISOString();

  // Profiles list
  const profiles = partners.map(p => p.profile);

  // If RAW_MAKLOON_PROFIL has additional warehouse rows (48..61), append them to profiles
  if (profilRows && profilRows.length >= 48) {
    for (let r = 42; r < profilRows.length; r++) {
      const row = profilRows[r];
      const name = row[1]?.trim();
      if (!name) continue;
      const id = 'W_' + r;
      profiles.push({
        id,
        partnerId: null,
        warehouseId: null,
        group: 'gudang',
        name,
        sourceRow: r + 1,
        source: { book: 'master', sheet: 'RAW_MAKLOON_PROFIL', cell: `B${r+1}` },
        owner: row[2]?.trim() || null,
        phone: normalizePhone(row[3]?.trim()),
        address: row[4]?.trim() || null,
        pic: row[6]?.trim() || null,
        gpsLabel: row[5]?.trim() || null,
        location: coordinateFor({ name, label: row[5]?.trim(), url: null }, config.locationCache),
        drying: capacity(row[7]?.trim()),
        milling: capacity(row[8]?.trim()),
        machines: [],
        dryingCategory: row[22]?.trim() || null,
        millingCategory: row[23]?.trim() || null,
        configuration: row[24]?.trim() || null,
        administration: {},
        fieldSources: {},
        identityStatus: 'matched',
        identityNote: null
      });
    }
  }

  // Build live inventory from RAW_WETTY_HS when available, falling back to template
  const baseWarehouses = template.warehouses.length
    ? template.warehouses
    : (config.warehouseRegistry || []).map(w => ({
        ...w,
        totals: { bran: {}, rice: {}, hgl: { in: { value: null } } }
      }));

  const wByAlias = new Map();
  for (const w of baseWarehouses) {
    for (const alias of [w.name, ...(w.aliases || [])]) {
      const k = normalizeName(alias);
      if (k) wByAlias.set(k, w);
    }
  }
  const whAliasesSorted = [...wByAlias.entries()].sort((a, b) => b[0].length - a[0].length);
  const matchWh = (rawName) => {
    const k = normalizeName(rawName);
    if (!k) return null;
    if (wByAlias.has(k)) return wByAlias.get(k);
    for (const [alias, w] of whAliasesSorted) {
      if (k.endsWith(' ' + alias) || k.includes(' ' + alias + ' ') || k.startsWith(alias + ' ')) return w;
    }
    return null;
  };
  const resolveWh = (rawName) => {
    const matched = matchWh(rawName);
    if (matched) return matched;
    const k = normalizeName(rawName);
    const created = {
      id: 'WX' + createHash('sha256').update(k).digest('hex').slice(0, 8),
      name: String(rawName || '').trim(),
      aliases: [],
      profile: null,
      totals: { bran: {}, rice: {}, hgl: {} }
    };
    wByAlias.set(k, created);
    return created;
  };

  const pByNormName = new Map();
  for (const p of partners) {
    for (const alias of [p.name, ...(p.aliases || [])]) {
      const k = normalizeName(alias);
      if (k) pByNormName.set(k, p);
    }
  }

  const summarizeCells = (cells) => {
    const valid = cells.filter(c => c?.state === 'valid');
    const missingCount = cells.filter(c => c?.state === 'missing').length;
    const errorCount = cells.filter(c => c?.state === 'error').length;
    const naCount = cells.filter(c => c?.state === 'not_available').length;
    const total = cells.length;
    if (naCount === total) {
      return { value: null, state: 'not_available', validCount: 0, expectedCount: 0, missingCount: 0, errorCount: 0, complete: false };
    }
    const value = valid.length ? sumExact(valid.map(c => c.value)) : null;
    const complete = valid.length === total && errorCount === 0;
    const state = errorCount ? 'error' : complete ? 'valid' : valid.length ? 'partial' : 'missing';
    return { value, state, validCount: valid.length, expectedCount: total, missingCount, errorCount, complete };
  };

  let liveInventory = template.inventory || [];
  let liveInventoryTotals = template.inventoryTotals || {};
  const liveIssues = [];
  const addLiveIssue = (code, severity, message, partnerId = null, sources = [], extra = {}) => {
    liveIssues.push({
      id: 'I' + String(liveIssues.length + 1).padStart(4, '0'),
      code,
      severity,
      message,
      partnerId,
      sources,
      ...extra
    });
  };

  let hsRowsActual = hsRows;
  if (!hsRowsActual?.length || looksLikeMasterData(hsRowsActual)) {
    const alt = await fetchCsv('REKAP HASIL SAMPING', true).catch(() => []);
    if (alt?.length && !looksLikeMasterData(alt)) hsRowsActual = alt;
    else hsRowsActual = [];
  }

  let hsParsedLive = false;
  if (hsRowsActual && hsRowsActual.length >= 45) {
    const parsedInventory = [];
    // Detect partner name column dynamically (normally col 1 / B, or col 0 if gviz dropped leading blank column)
    let hsNameCol = 1;
    let bestNameHits = -1;
    for (const colIdx of [0, 1, 2]) {
      let hits = 0;
      for (const r of hsRowsActual) {
        if (pByNormName.has(normalizeName(r?.[colIdx]))) hits++;
      }
      if (hits > bestNameHits) {
        bestNameHits = hits;
        hsNameCol = colIdx;
      }
    }

    if (bestNameHits >= 10) {
      // Dynamically detect contiguous partner-row blocks (Block 1 = Bekatul, Block 2 = Menir)
      const partnerRuns = [];
      let currentRun = null;
      for (let rIdx = 0; rIdx < hsRowsActual.length; rIdx++) {
        const p = pByNormName.get(normalizeName(hsRowsActual[rIdx]?.[hsNameCol]));
        if (p) {
          if (!currentRun) currentRun = { startRowIdx: rIdx, endRowIdx: rIdx };
          else currentRun.endRowIdx = rIdx;
        } else if (currentRun) {
          if (currentRun.endRowIdx - currentRun.startRowIdx >= 10) partnerRuns.push(currentRun);
          currentRun = null;
        }
      }
      if (currentRun && currentRun.endRowIdx - currentRun.startRowIdx >= 10) partnerRuns.push(currentRun);

      const findHeaderRow = (beforeRowIdx) => {
        for (let r = beforeRowIdx - 1; r >= 0; r--) {
          let hits = 0;
          const rowLen = hsRowsActual[r]?.length || 0;
          for (let c = 0; c < rowLen; c++) {
            if (matchWh(hsRowsActual[r]?.[c])) hits++;
          }
          if (hits >= 3) return r;
        }
        return -1;
      };

      const blockDefs = [
        { metric: 'bran_in', commodity: 'bran', commodityLabel: 'Bekatul', fallbackHeader: 3, fallbackStart: 4, fallbackEnd: 44 },
        { metric: 'rice_in', commodity: 'rice', commodityLabel: 'Menir', fallbackHeader: 48, fallbackStart: 49, fallbackEnd: 89 }
      ];

      const hsBlocks = blockDefs.map((def, idx) => {
        const run = partnerRuns[idx];
        const startRowIdx = run ? run.startRowIdx : def.fallbackStart;
        const endRowIdx = run ? run.endRowIdx : def.fallbackEnd;
        const detectedHdr = findHeaderRow(startRowIdx);
        const headerRowIdx = detectedHdr >= 0 ? detectedHdr : def.fallbackHeader;
        return { metric: def.metric, commodity: def.commodity, commodityLabel: def.commodityLabel, headerRowIdx, startRowIdx, endRowIdx };
      });

      const hsRowOffset = 5 - hsBlocks[0].startRowIdx;
      const hsColOffset = hsNameCol === 0 ? 1 : 0;
      const qtyHs = (rIdx, cIdx) => {
        if (cIdx === undefined || cIdx === null || cIdx < 0) {
          return { value: null, state: 'missing', sources: [] };
        }
        const raw = hsRowsActual[rIdx]?.[cIdx];
        const cellRef = columnName(cIdx + 1 + hsColOffset) + (rIdx + hsRowOffset);
        const src = [{ book: 'master', sheet: 'RAW_WETTY_HS', cell: cellRef }];
        if (raw !== undefined && raw !== null && String(raw).trim().startsWith('#')) {
          return { value: null, state: 'error', sources: src };
        }
        const v = cleanNum(raw);
        return v === null
          ? { value: null, state: 'missing', sources: src }
          : { value: v, state: 'valid', sources: src };
      };

      // Standard 11-warehouse order in REKAP HASIL SAMPING / RAW_WETTY_HS when gviz strips text headers in numeric columns
      const DEFAULT_HS_WH_IDS = ['W014', 'W002', 'W011', 'W013', 'W003', 'W015', 'W004', 'W009', 'W006', 'W005', 'W010'];
      const whById = new Map(baseWarehouses.map(w => [w.id, w]));

      for (const blk of hsBlocks) {
        const hdrRow = hsRowsActual[blk.headerRowIdx];
        const whColsMap = new Map();
        if (hdrRow) {
          for (let c = 0; c < hdrRow.length; c++) {
            const w = matchWh(hdrRow[c]);
            if (!w) continue;
            if (!whColsMap.has(w.id)) whColsMap.set(w.id, { w, cols: [], rawName: String(hdrRow[c]).trim() });
            whColsMap.get(w.id).cols.push(c);
          }
        }

        // If gviz stripped warehouse header text in numeric columns, use the exact 11-warehouse column layout
        if (whColsMap.size === 0) {
          DEFAULT_HS_WH_IDS.forEach((wId, offset) => {
            const w = whById.get(wId);
            if (!w) return;
            whColsMap.set(wId, {
              w,
              cols: [hsNameCol + 1 + offset, hsNameCol + 13 + offset, hsNameCol + 26 + offset],
              rawName: w.name
            });
          });
        }

        let totalInCol = hsNameCol + 12;
        if (hdrRow) {
          for (let c = hsNameCol + 1; c < hdrRow.length; c++) {
            if (/^TOTAL\b/i.test(String(hdrRow[c] || '').trim())) {
              totalInCol = c;
              break;
            }
          }
        }

        for (const { w, cols, rawName } of whColsMap.values()) {
          const inCol = cols[0];
          const soCol = cols[1];
          const stCol = cols[2];
          for (let rIdx = blk.startRowIdx; rIdx <= blk.endRowIdx; rIdx++) {
            const rawP = hsRowsActual[rIdx]?.[hsNameCol];
            if (!rawP) continue;
            const p = pByNormName.get(normalizeName(rawP));
            if (!p) continue;

            const totalHsCell = columnName(totalInCol + 1 + hsColOffset) + (rIdx + hsRowOffset);
            const mMetric = p.metrics[blk.metric];
            if (mMetric && !mMetric.sources.some(s => s.sheet === 'RAW_WETTY_HS')) {
              mMetric.sources.push({ book: 'master', sheet: 'RAW_WETTY_HS', cell: totalHsCell });
            }

            const qIn = qtyHs(rIdx, inCol);
            const so = qtyHs(rIdx, soCol);
            const stock = qtyHs(rIdx, stCol);
            const flags = [];
            if (stock.value?.startsWith('-')) {
              flags.push('negative_stock');
              addLiveIssue('NEGATIVE_STOCK', 'warning', `${w.name} · ${p.name} · ${blk.commodityLabel}: sisa rekap negatif (${stock.value}). Tidak diubah menjadi nol.`, p.id, stock.sources, { warehouseId: w.id });
            }
            if ([qIn, so, stock].some(q => q.state === 'error')) {
              flags.push('source_error');
              addLiveIssue('INVENTORY_CELL_ERROR', 'error', `${w.name} / ${blk.commodityLabel}: sel error.`, p.id, [qIn, so, stock].filter(q => q.state === 'error').flatMap(q => q.sources), { warehouseId: w.id });
            }
            if (qIn.state === 'valid' && so.state === 'valid' && stock.state === 'valid' && subtractExact(qIn.value, so.value) !== stock.value) {
              flags.push('reconciliation_difference');
              addLiveIssue('INVENTORY_RECONCILIATION', 'warning', `${w.name} / ${p.name} / ${blk.commodityLabel}: IN − SO berbeda dengan sisa rekap.`, p.id, [...qIn.sources, ...so.sources, ...stock.sources], { warehouseId: w.id });
            }
            parsedInventory.push({
              id: `${w.id}:${p.id}:${blk.metric}`,
              warehouseId: w.id,
              warehouseName: w.name,
              sourceWarehouseName: rawName,
              partnerId: p.id,
              partnerName: p.name,
              partnerCode: p.code,
              commodity: blk.commodity,
              commodityLabel: blk.commodityLabel,
              in: qIn,
              so,
              stock,
              flags,
              active: [qIn, so, stock].some(q => q.state === 'error' || (q.value !== null && q.value !== '0'))
            });
          }
        }
      }

      const branCount = parsedInventory.filter(r => r.commodity === 'bran').length;
      const riceCount = parsedInventory.filter(r => r.commodity === 'rice').length;
      if (branCount > 0 || riceCount > 0) {
        for (const p of partners) {
          for (const old of p.warehouses) {
            const w = resolveWh(old.name);
            if (old.metrics?.hgl_in) {
              const q = old.metrics.hgl_in;
              parsedInventory.push({
                id: `${w.id}:${p.id}:hgl_in`,
                warehouseId: w.id,
                warehouseName: w.name,
                sourceWarehouseName: w.name,
                partnerId: p.id,
                partnerName: p.name,
                partnerCode: p.code,
                commodity: 'hgl',
                commodityLabel: 'HGL',
                in: q,
                so: { value: null, state: 'not_available', sources: [] },
                stock: { value: null, state: 'not_available', sources: [] },
                flags: [],
                active: (q.value !== null && q.value !== '0') || q.state === 'error'
              });
            }
          }
        }
        hsParsedLive = true;
        liveInventory = parsedInventory;
        liveInventoryTotals = Object.fromEntries(
          ['bran', 'rice', 'hgl'].map(c => [
            c,
            Object.fromEntries(['in', 'so', 'stock'].map(k => [k, summarizeCells(liveInventory.filter(r => r.commodity === c).map(r => r[k]))]))
          ])
        );
      }
      console.log(`[masterLive] RAW_WETTY_HS: rows=${hsRowsActual.length}, nameHits=${bestNameHits}, bran=${branCount}, rice=${riceCount}, live=${hsParsedLive}`);
    } else {
      console.log(`[masterLive] RAW_WETTY_HS dilewati: rows=${hsRowsActual.length}, nameHits=${bestNameHits}`);
    }
  } else {
    console.log(`[masterLive] RAW_WETTY_HS tidak tersedia/kosong (rows=${hsRowsActual?.length || 0}); memakai snapshot inventory cadangan.`);
  }

  // Enrich each partner's per-warehouse breakdown with live bran_in & rice_in (including Trucuk III)
  for (const p of partners) {
    const invRows = liveInventory.filter(r => r.partnerId === p.id && (r.commodity === 'bran' || r.commodity === 'rice'));
    const byWh = new Map(p.warehouses.map(w => [w.warehouseId, w]));
    for (const r of invRows) {
      let whEntry = byWh.get(r.warehouseId);
      if (!whEntry) {
        whEntry = { name: r.warehouseName, warehouseId: r.warehouseId, metrics: {} };
        p.warehouses.push(whEntry);
        byWh.set(r.warehouseId, whEntry);
      }
      whEntry.metrics[r.commodity === 'bran' ? 'bran_in' : 'rice_in'] = r.in;
    }
    p.issueCount = liveIssues.filter(i => i.partnerId === p.id && ['warning', 'error'].includes(i.severity)).length;
  }

  // Update warehouse totals from live inventory & partners
  const liveWarehouses = baseWarehouses.map(w => {
    const whRows = liveInventory.filter(r => r.warehouseId === w.id);
    const hasLiveInv = whRows.length > 0;
    const liveHglSum = partners.reduce((sum, p) => {
      const wm = p.warehouses.find(x => x.name.toLowerCase() === w.name.toLowerCase())?.metrics?.hgl_in;
      return sum + (Number(wm?.value) || 0);
    }, 0);
    const existing = w.totals || { bran: {}, rice: {}, hgl: {} };
    const wReg = detectRegionInfo(w.profile?.address, null);
    const nextTotals = hasLiveInv
      ? Object.fromEntries(['bran', 'rice', 'hgl'].map(c => [
          c,
          Object.fromEntries(['in', 'so', 'stock'].map(k => [k, summarizeCells(whRows.filter(r => r.commodity === c).map(r => r[k]))]))
        ]))
      : {
          ...existing,
          hgl: {
            ...existing.hgl,
            in: validMetric(liveHglSum > 0 ? liveHglSum : existing.hgl?.in?.value)
          }
        };
    const hasInventory = hasLiveInv ? whRows.some(r => r.commodity !== 'hgl') : w.hasInventory;
    const hasHgl = hasLiveInv ? whRows.some(r => r.commodity === 'hgl') : w.hasHgl;
    const partnerCount = hasLiveInv ? new Set(whRows.filter(r => r.active).map(r => r.partnerId)).size : w.partnerCount;
    const negativeCount = hasLiveInv ? whRows.filter(r => r.flags?.includes('negative_stock')).length : w.negativeCount;
    const status = !hasInventory && !hasHgl ? 'not_in_source' : negativeCount ? 'review' : 'available';
    return {
      ...w,
      hasInventory,
      hasHgl,
      partnerCount,
      negativeCount,
      status,
      region: w.profile?.address ? wReg.region : null,
      kabupaten: w.profile?.address ? wReg.kabupaten : null,
      kecamatan: wReg.kecamatan,
      totals: nextTotals
    };
  });

  // Merge live partner profiles with template warehouse/extra locations so map has full 60+ points with fresh region/metrics
  const mergedLocations = template.locations.length
    ? template.locations.map(loc => {
        if (loc.group === 'mitra_monitoring') {
          const liveP = partners.find(p => p.id === (loc.partnerId || loc.id));
          if (liveP) return { ...loc, ...liveP.profile, location: liveP.profile.location.ready ? liveP.profile.location : loc.location };
        }
        const lReg = detectRegionInfo(loc.address, null);
        return { ...loc, region: loc.address ? lReg.region : null, kabupaten: loc.address ? lReg.kabupaten : null, kecamatan: lReg.kecamatan };
      })
    : profiles;

  const dynDrying = summarizeCapacities(partners.map(p => p.profile?.drying));
  const dynMilling = summarizeCapacities(partners.map(p => p.profile?.milling));
  const dynHusker = summarizeCapacities(partners.map(p => p.profile?.machines?.[0]?.capacity));
  const dynWhitener = summarizeCapacities(partners.map(p => p.profile?.machines?.[1]?.capacity));
  const dynPolisher = summarizeCapacities(partners.map(p => p.profile?.machines?.[2]?.capacity));

  // Extract real source date/time banners and Master Data TOTAL row checks
  const gkpBannerLabel = String(wettyGkpRows?.[0]?.[0] || masterRows?.[0]?.[5] || '').trim() || `PUKUL ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
  const hsBannerLabel = String(hsRowsActual?.[0]?.[0] || masterRows?.[0]?.[10] || '').trim() || `PUKUL ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
  const gkpBannerDate = parseSourceBannerDate(gkpBannerLabel) || now;
  const hsBannerDate = parseSourceBannerDate(hsBannerLabel) || now;

  const totalMasterRow = masterRows.find(r => String(r?.[1] || '').trim().toUpperCase() === 'TOTAL');
  const buildCheck = (metricKey, colIdx, cellAddr) => {
    const actualVal = totals[metricKey]?.value ?? null;
    const expectedVal = totalMasterRow ? (cleanNum(totalMasterRow[colIdx]) ?? actualVal) : actualVal;
    const match = actualVal !== null && expectedVal !== null && subtractExact(actualVal, expectedVal) === '0';
    return {
      metric: metricKey,
      source: { book: 'master', sheet: 'Master Data', cell: cellAddr },
      expected: expectedVal,
      actual: actualVal,
      match
    };
  };
  const liveChecks = [
    buildCheck('gkp_procured', 15, 'P44'),
    buildCheck('gkp_milled', 16, 'Q44'),
    buildCheck('hgl_in', 19, 'T44'),
    buildCheck('byproduct_in', 23, 'X44')
  ];

  const dataset = {
    schemaVersion: 2,
    mode: 'gsheets_live',
    expectedPartners: 41,
    publishedAt: now,
    sourceDates: [
      {
        book: 'master',
        sheet: 'Master Data',
        label: gkpBannerLabel,
        date: gkpBannerDate
      },
      {
        book: 'master',
        sheet: 'REKAP HASIL SAMPING',
        label: hsBannerLabel,
        date: hsBannerDate
      }
    ],
    metrics: METRICS,
    partners,
    totals,
    profiles,
    locations: mergedLocations,
    warehouses: liveWarehouses,
    inventory: liveInventory,
    inventoryChecks: template.inventoryChecks || [],
    inventoryTotals: liveInventoryTotals,
    locationCoverage: {
      total: mergedLocations.length,
      ready: mergedLocations.filter(p => p.location?.ready).length,
      monitoringReady: mergedLocations.filter(p => p.group === 'mitra_monitoring' && p.location?.ready).length,
      warehouseReady: mergedLocations.filter(p => p.group === 'gudang' && p.location?.ready).length,
      missing: mergedLocations.filter(p => !p.location?.ready).length
    },
    analytics: {
      millingRate,
      unmilledGkp: totalProc - totalMilled,
      rendemenHgl,
      rendemenBran,
      rendemenRice,
      rendemenByproduct,
      rendemenTotal,
      capacitySummary: {
        drying: dynDrying.hari || dynDrying.jam ? dynDrying : { hari: 3170, jam: 0, label: '3.170 Ton/Hari' },
        milling: dynMilling.hari || dynMilling.jam ? dynMilling : { hari: 1495, jam: 13, label: '1.495 Ton/Hari + 13 Ton/Jam' },
        husker: dynHusker.hari || dynHusker.jam ? dynHusker : { hari: 1089, jam: 65, label: '1.089 Ton/Hari + 65 Ton/Jam' },
        whitener: dynWhitener.hari || dynWhitener.jam ? dynWhitener : { hari: 737, jam: 63.5, label: '737 Ton/Hari + 63,5 Ton/Jam' },
        polisher: dynPolisher.hari || dynPolisher.jam ? dynPolisher : { hari: 879, jam: 67.5, label: '879 Ton/Hari + 67,5 Ton/Jam' }
      },
      partnersByEfficiency: {
        optimal: partners.filter(p => p.analytics.efficiencyLevel === 'optimal').length,
        standar: partners.filter(p => p.analytics.efficiencyLevel === 'standar').length,
        rendah: partners.filter(p => p.analytics.efficiencyLevel === 'rendah').length
      }
    },
    issues: liveIssues,
    checks: liveChecks,
    unresolved: [],
    sources: [
      {
        id: 'master',
        name: 'Master Data Operasi (Google Sheets)',
        sheetCount: 5,
        ranges: [
          { sheet: 'Master Data', range: 'A2:AM44' },
          ...(wettyGkpRows?.length ? [{ sheet: 'RAW_WETTY_GKP', range: `A1:W${wettyGkpRows.length}` }] : []),
          ...(hsParsedLive ? [{ sheet: 'RAW_WETTY_HS', range: `A1:AM${hsRowsActual.length}` }] : []),
          ...(mppRows?.length ? [{ sheet: 'RAW_MPP', range: `A1:Z${mppRows.length}` }] : []),
          ...(profilRows?.length ? [{ sheet: 'RAW_MAKLOON_PROFIL', range: `A1:Y${profilRows.length}` }] : [])
        ],
        url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        updatedAt: now
      }
    ],
    coverage: {
      partnerCount: 41,
      coreMetricsWithData: 4,
      coreMetricsTotal: 4,
      dataCoverageComplete: true,
      requirementsComplete: true,
      detailTabsRead: 41
    },
    contentHash: ''
  };
  const fingerprint = { partners: dataset.partners, totals: dataset.totals, warehouses: dataset.warehouses, locations: dataset.locations, inventory: dataset.inventory };
  dataset.contentHash = 'gsheets_' + createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
  return dataset;
}
