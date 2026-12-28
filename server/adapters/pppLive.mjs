import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseCsv } from './csv.mjs';
import { readXlsx } from './xlsx.mjs';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const REGIONS = ['Bojonegoro', 'Lamongan', 'Tuban'];

function parseNum(val) {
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
  return 'Lainnya';
}

function parseDateIso(val) {
  if (val === null || val === undefined || val === '') return '';
  const num = typeof val === 'number' ? val : (/^\d{5}(?:\.\d+)?$/.test(String(val).trim()) ? Number(val) : NaN);
  if (Number.isFinite(num) && num >= 30000 && num <= 70000) {
    const d = new Date(Math.round((num - 25569) * 86400 * 1000));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const mdy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})$/.exec(s);
  if (mdy) {
    let a = Number(mdy[1]);
    let b = Number(mdy[2]);
    const y = Number(mdy[3]);
    // Data Mentah SPHP memakai format M/D/YYYY (atau D/M/YYYY jika > 12)
    let month = a;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    }
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return '';
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractTargetsFromPivot(pivotRows) {
  const targets = { Bojonegoro: 0, Lamongan: 0, Tuban: 0 };
  for (let i = 0; i < pivotRows.length; i++) {
    const r = pivotRows[i] || [];
    const label = String(r[0] || '').trim().toLowerCase();
    if (label === 'target') {
      targets.Bojonegoro = parseNum(r[1]);
      targets.Lamongan = parseNum(r[2]);
      targets.Tuban = parseNum(r[3]);
      break;
    }
  }
  return targets;
}

export function buildPppDatasetFromRows(pivotRows = [], rawRows = [], meta = {}) {
  const targets = extractTargetsFromPivot(pivotRows);

  const regionStats = {
    Bojonegoro: { name: 'Bojonegoro', targetKg: targets.Bojonegoro, realizedKg: 0, txSet: new Set(), custSet: new Set() },
    Lamongan: { name: 'Lamongan', targetKg: targets.Lamongan, realizedKg: 0, txSet: new Set(), custSet: new Set() },
    Tuban: { name: 'Tuban', targetKg: targets.Tuban, realizedKg: 0, txSet: new Set(), custSet: new Set() }
  };

  const channelMap = new Map();
  const customerMap = new Map();
  const dailyMap = new Map();
  const monthlyArr = MONTH_LABELS.map((month, idx) => ({
    month,
    index: idx + 1,
    totalKg: 0,
    txCount: 0,
    regions: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
  }));

  const uniqueCustomers = new Set();
  const uniquePasar = new Set();
  const customersInPasar = new Set();
  const uniqueTx = new Set();

  let totalRealizedKg = 0;
  let totalValueRp = 0;
  let rowCount = 0;
  let returCount = 0;
  let missingCoordCount = 0;
  let missingDateCount = 0;
  let minDate = '';
  let maxDate = '';

  const startRow = String(rawRows[0]?.[0] || '').toLowerCase().includes('kanwil') ? 1 : 0;

  for (let i = startRow; i < rawRows.length; i++) {
    const r = rawRows[i] || [];
    const idRaw = String(r[3] ?? '').trim();
    const buyerNameRaw = String(r[4] ?? '').trim();
    const soNoRaw = String(r[10] ?? '').trim();
    const qtyKg = parseNum(r[15]);
    // Lewati baris kosong atau baris Grand Total di paling bawah (hanya punya kuantum total tanpa ID/Nama/SO)
    if (!idRaw && !buyerNameRaw && !soNoRaw) continue;

    rowCount++;
    const warehouse = String(r[2] ?? '').trim();
    const buyerId = idRaw || `NOID-${i}`;
    const buyerName = String(r[4] ?? '').trim() || `Pelanggan ${buyerId}`;
    const address = String(r[5] ?? '').trim();
    const region = normRegion(r[6]);
    const lat = Number(r[7]);
    const lng = Number(r[8]);
    const hasCoord = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    if (!hasCoord) missingCoordCount++;

    const channel = String(r[9] ?? '').trim() || 'Lainnya';
    const soNo = String(r[10] ?? '').trim() || `ROW-${i}`;
    const dateIso = parseDateIso(r[11]);
    if (!dateIso) missingDateCount++;
    const unitPrice = parseNum(r[14]);
    const valueRp = qtyKg * unitPrice;
    const returType = String(r[17] ?? '').trim();
    const zona = String(r[18] ?? '').trim() || 'Non Pasar';
    const isPasar = Boolean(zona && zona.toLowerCase() !== 'non pasar');

    if (returType) returCount++;
    totalRealizedKg += qtyKg;
    totalValueRp += valueRp;
    uniqueCustomers.add(buyerId);
    uniqueTx.add(soNo);
    if (isPasar) {
      uniquePasar.add(zona);
      customersInPasar.add(buyerId);
    }

    if (dateIso) {
      if (!minDate || dateIso < minDate) minDate = dateIso;
      if (!maxDate || dateIso > maxDate) maxDate = dateIso;
    }

    if (regionStats[region]) {
      regionStats[region].realizedKg += qtyKg;
      regionStats[region].txSet.add(soNo);
      regionStats[region].custSet.add(buyerId);
    }

    if (!channelMap.has(channel)) {
      channelMap.set(channel, {
        name: channel,
        realizedKg: 0,
        valueRp: 0,
        txSet: new Set(),
        custSet: new Set(),
        byRegion: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
      });
    }
    const ch = channelMap.get(channel);
    ch.realizedKg += qtyKg;
    ch.valueRp += valueRp;
    ch.txSet.add(soNo);
    ch.custSet.add(buyerId);
    if (ch.byRegion[region] !== undefined) ch.byRegion[region] += qtyKg;

    if (!customerMap.has(buyerId)) {
      customerMap.set(buyerId, {
        id: buyerId,
        name: buyerName,
        address,
        region,
        channel,
        zona,
        isPasar,
        warehouse,
        lat: hasCoord ? lat : null,
        lng: hasCoord ? lng : null,
        totalKg: 0,
        valueRp: 0,
        txSet: new Set(),
        txList: []
      });
    }
    const cust = customerMap.get(buyerId);
    cust.totalKg += qtyKg;
    cust.valueRp += valueRp;
    cust.txSet.add(soNo);
    if (!cust.lat && hasCoord) {
      cust.lat = lat;
      cust.lng = lng;
    }
    if (dateIso) {
      cust.txList.push({ soNo, date: dateIso, qtyKg, channel, region });
    }

    if (dateIso) {
      if (!dailyMap.has(dateIso)) {
        dailyMap.set(dateIso, {
          date: dateIso,
          totalKg: 0,
          txCount: 0,
          regions: { Bojonegoro: 0, Lamongan: 0, Tuban: 0 }
        });
      }
      const dObj = dailyMap.get(dateIso);
      dObj.totalKg += qtyKg;
      dObj.txCount += 1;
      if (dObj.regions[region] !== undefined) dObj.regions[region] += qtyKg;

      const mIdx = Number(dateIso.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        monthlyArr[mIdx].totalKg += qtyKg;
        monthlyArr[mIdx].txCount += 1;
        if (monthlyArr[mIdx].regions[region] !== undefined) monthlyArr[mIdx].regions[region] += qtyKg;
      }
    }
  }

  // Regions output
  const regions = REGIONS.map(name => {
    const st = regionStats[name];
    const remainingKg = st.targetKg - st.realizedKg;
    return {
      name,
      targetKg: st.targetKg,
      realizedKg: st.realizedKg,
      remainingKg,
      achievementPct: st.targetKg > 0 ? (st.realizedKg / st.targetKg) * 100 : 0,
      txCount: st.txSet.size,
      customerCount: st.custSet.size
    };
  });

  const totalTargetKg = regions.reduce((s, r) => s + r.targetKg, 0);
  const daily = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  const activeDays = daily.length || 1;
  const activeMonths = monthlyArr.filter(m => m.totalKg > 0).length || 1;
  const txCount = uniqueTx.size || rowCount;

  // Customers & Top performers
  const customers = [...customerMap.values()].map(c => ({
    id: c.id,
    name: c.name,
    address: c.address,
    region: c.region,
    channel: c.channel,
    zona: c.zona,
    isPasar: c.isPasar,
    warehouse: c.warehouse,
    lat: c.lat,
    lng: c.lng,
    totalKg: c.totalKg,
    valueRp: c.valueRp,
    txCount: c.txSet.size
  }));

  const channels = [...channelMap.values()]
    .map(c => ({
      name: c.name,
      realizedKg: c.realizedKg,
      pct: totalRealizedKg > 0 ? (c.realizedKg / totalRealizedKg) * 100 : 0,
      valueRp: c.valueRp,
      txCount: c.txSet.size,
      customerCount: c.custSet.size,
      byRegion: c.byRegion,
      top5: customers
        .filter(cu => cu.channel === c.name)
        .sort((a, b) => b.totalKg - a.totalKg)
        .slice(0, 5)
    }))
    .sort((a, b) => b.realizedKg - a.realizedKg);

  // Risk 1: Pelanggan dengan jeda antar transaksi < 2 hari
  const shortIntervalTx = [];
  const shortIntervalCustomerIds = new Set();
  for (const c of customerMap.values()) {
    if (c.txList.length < 2) continue;
    const sorted = [...c.txList].sort((a, b) => a.date.localeCompare(b.date));
    for (let j = 1; j < sorted.length; j++) {
      const prev = sorted[j - 1];
      const curr = sorted[j];
      const t1 = Date.parse(prev.date + 'T00:00:00Z');
      const t2 = Date.parse(curr.date + 'T00:00:00Z');
      const diffDays = Math.round((t2 - t1) / 86400000);
      if (diffDays >= 0 && diffDays < 2) {
        shortIntervalCustomerIds.add(c.id);
        shortIntervalTx.push({
          customerId: c.id,
          customerName: c.name,
          channel: c.channel,
          region: c.region,
          zona: c.zona,
          prevDate: prev.date,
          currDate: curr.date,
          diffDays,
          prevSo: prev.soNo,
          currSo: curr.soNo,
          prevKg: prev.qtyKg,
          currKg: curr.qtyKg
        });
      }
    }
  }
  shortIntervalTx.sort((a, b) => a.diffDays - b.diffDays || b.currKg - a.currKg || b.currDate.localeCompare(a.currDate));

  // Risk 2: Pelanggan dengan alamat/lokasi berdekatan (<= 250 m)
  const geoCustomers = customers.filter(c => c.lat !== null && c.lng !== null);
  const nearbyPairs = [];
  const nearbyCustomerIds = new Set();
  for (let i = 0; i < geoCustomers.length; i++) {
    const a = geoCustomers[i];
    for (let j = i + 1; j < geoCustomers.length; j++) {
      const b = geoCustomers[j];
      // Optimasi bounding box (~0.003 derajat ~ 330m)
      if (Math.abs(a.lat - b.lat) > 0.003 || Math.abs(a.lng - b.lng) > 0.003) continue;
      const dist = haversineMeters(a.lat, a.lng, b.lat, b.lng);
      if (dist <= 250) {
        nearbyCustomerIds.add(a.id);
        nearbyCustomerIds.add(b.id);
        nearbyPairs.push({
          distMeters: Math.round(dist),
          sameZona: a.isPasar && b.isPasar && a.zona.toLowerCase() === b.zona.toLowerCase(),
          a: { id: a.id, name: a.name, channel: a.channel, region: a.region, zona: a.zona, address: a.address, totalKg: a.totalKg },
          b: { id: b.id, name: b.name, channel: b.channel, region: b.region, zona: b.zona, address: b.address, totalKg: b.totalKg }
        });
      }
    }
  }
  nearbyPairs.sort((x, y) => x.distMeters - y.distMeters);

  const mapCustomers = geoCustomers.map(c => ({
    ...c,
    hasShortInterval: shortIntervalCustomerIds.has(c.id),
    hasNearby: nearbyCustomerIds.has(c.id)
  }));

  const contentHash = createHash('sha256')
    .update(`${minDate}:${maxDate}:${totalRealizedKg}:${rowCount}:${uniqueCustomers.size}`)
    .digest('hex')
    .slice(0, 16);

  return {
    mode: meta.mode || 'excel',
    sourceFile: meta.sourceFile || 'Data Dashboard SPHP Beras.xlsx',
    sheetId: meta.sheetId || null,
    updatedAt: new Date().toISOString(),
    periodStart: minDate || '2026-01-01',
    periodEnd: maxDate || '2026-12-28',
    contentHash,
    summary: {
      totalTargetKg,
      totalRealizedKg,
      remainingKg: totalTargetKg - totalRealizedKg,
      achievementPct: totalTargetKg > 0 ? (totalRealizedKg / totalTargetKg) * 100 : 0,
      totalValueRp,
      customerCount: uniqueCustomers.size,
      pasarCount: uniquePasar.size,
      customersInPasarCount: customersInPasar.size,
      channelCount: channels.length,
      txCount,
      rowCount,
      returCount,
      activeDays,
      activeMonths,
      avgTxPerDay: txCount / activeDays,
      avgKgPerDay: totalRealizedKg / activeDays,
      avgTxPerMonth: txCount / activeMonths,
      avgKgPerMonth: totalRealizedKg / activeMonths
    },
    regions,
    channels,
    monthly: monthlyArr,
    daily,
    topCustomersByQty: [...customers].sort((a, b) => b.totalKg - a.totalKg).slice(0, 30),
    topCustomersByTx: [...customers].sort((a, b) => b.txCount - a.txCount || b.totalKg - a.totalKg).slice(0, 30),
    risk: {
      shortIntervalCount: shortIntervalTx.length,
      shortIntervalCustomerCount: shortIntervalCustomerIds.size,
      shortIntervalTx,
      nearbyPairCount: nearbyPairs.length,
      nearbyCustomerCount: nearbyCustomerIds.size,
      nearbyPairs
    },
    mapCustomers,
    audit: {
      totalRows: rowCount,
      missingCoordCount,
      missingDateCount,
      returCount
    }
  };
}

export function extractPppLocal(config = {}) {
  const root = config.root || process.cwd();
  const filePath = path.resolve(root, 'Data Dashboard SPHP Beras.xlsx');
  if (!fs.existsSync(filePath)) {
    throw new Error('File Data Dashboard SPHP Beras.xlsx tidak ditemukan.');
  }
  const wb = readXlsx(filePath, [
    { sheet: 'Pivot', range: 'A1:E45' },
    { sheet: 'Data Mentah', range: 'A1:S6500' }
  ]);

  const toGrid = (sh, maxCol, maxRow) => {
    if (!sh || !sh.cells) return [];
    const cols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, maxCol).split('');
    const rows = [];
    for (let r = 1; r <= maxRow; r++) {
      const row = cols.map(col => sh.cells[col + r] ?? '');
      if (row.some(v => v !== '')) rows.push(row);
    }
    return rows;
  };

  const pivotRows = toGrid(wb.sheets['Pivot'], 5, 45);
  const rawRows = toGrid(wb.sheets['Data Mentah'], 19, 6500);
  return buildPppDatasetFromRows(pivotRows, rawRows, {
    mode: 'excel',
    sourceFile: 'Data Dashboard SPHP Beras.xlsx'
  });
}

export async function extractPppLive(config = {}) {
  const sheetId = String(config.pppSphpSheetId || '').trim();
  if (!sheetId) {
    return extractPppLocal(config);
  }
  const fetchCsv = async (sheetName) => {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&_ts=${Date.now()}`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (/^\s*<!doctype html/i.test(text)) {
      throw new Error(`Akses publik belum aktif untuk tab "${sheetName}".`);
    }
    return parseCsv(text);
  };

  try {
    const [pivotRows, rawRows] = await Promise.all([
      fetchCsv('Pivot'),
      fetchCsv('Data Mentah')
    ]);
    return buildPppDatasetFromRows(pivotRows, rawRows, {
      mode: 'gsheets_live',
      sourceFile: 'Google Sheets · Data Dashboard SPHP Beras',
      sheetId
    });
  } catch (err) {
    console.warn('[pppLive] Gagal membaca Google Sheets live, mencoba fallback Excel lokal:', err.message);
    const local = extractPppLocal(config);
    return { ...local, fallbackReason: err.message };
  }
}
