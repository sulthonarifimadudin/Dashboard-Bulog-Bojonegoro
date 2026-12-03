import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../server/config.mjs';
import { extractAndTransformMasterLive } from '../server/adapters/masterLive.mjs';

test('masterLive computes realisasi & rata-rata rendemen HGL, parses Trucuk III from RAW_WETTY_HS, and maps all 5 tabs & sources', async () => {
  const config = loadConfig({ DATA_SOURCE: 'gsheets_live' });
  const partners = config.partners;

  // Build Master Data CSV (merged banner+header at row 0, M001..M041 at rows 1..41, TOTAL at row 42)
  const masterHeader = Array(39).fill('');
  masterHeader[0] = 'NO';
  masterHeader[1] = 'ID MITRA';
  masterHeader[2] = 'KODE';
  masterHeader[3] = 'NAMA MITRA';
  masterHeader[15] = 'GKP PENGADAAN';
  masterHeader[16] = 'GKP OLAH';
  masterHeader[18] = 'REALISASI';
  masterHeader[19] = 'HGL MASUK';
  masterHeader[20] = 'RENDEMEN HGL';
  masterHeader[21] = 'BEKATUL';
  masterHeader[22] = 'MENIR';
  masterHeader[23] = 'HASIL SAMPING';
  masterHeader[24] = 'TOTAL RENDEMEN';

  let sumProc = 0, sumMilled = 0, sumHgl = 0, sumBran = 0, sumRice = 0, sumBy = 0;
  const masterDataRows = [masterHeader];
  partners.forEach((p, idx) => {
    const r = Array(39).fill('');
    const proc = 1000000 + idx * 10000;
    const milled = Math.round(proc * 0.9952);
    const hgl = Math.round(milled * (0.51 + (idx % 3) * 0.0079));
    const bran = 50000;
    const rice = 10000;
    const byp = bran + rice;
    const realisasi = ((milled / proc) * 100).toFixed(2).replace('.', ',') + '%';
    const rendHgl = ((hgl / milled) * 100).toFixed(2).replace('.', ',') + '%';
    const rendTot = (((hgl + byp) / milled) * 100).toFixed(2).replace('.', ',') + '%';
    sumProc += proc; sumMilled += milled; sumHgl += hgl; sumBran += bran; sumRice += rice; sumBy += byp;
    r[0] = String(idx + 1);
    r[1] = p.id;
    r[2] = p.code;
    r[3] = p.name;
    r[4] = 'Bojonegoro';
    r[15] = String(proc);
    r[16] = String(milled);
    r[17] = String(proc - milled);
    r[18] = realisasi;
    r[19] = String(hgl);
    r[20] = rendHgl;
    r[21] = String(bran);
    r[22] = String(rice);
    r[23] = String(byp);
    r[24] = rendTot;
    r[25] = String(hgl); // Sumengko
    masterDataRows.push(r);
  });
  const masterTotalRow = Array(39).fill('');
  masterTotalRow[1] = 'TOTAL';
  masterTotalRow[15] = String(sumProc);
  masterTotalRow[16] = String(sumMilled);
  masterTotalRow[19] = String(sumHgl);
  masterTotalRow[23] = String(sumBy);
  masterDataRows.push(masterTotalRow);

  // Build RAW_WETTY_HS with gviz-style merged header at row 0 containing "IN BEKATUL TRUCUK III"
  const whList = ['SUMENGKO', 'KARANG KEMBANG', 'WIRE', 'SUGIHWARAS', 'ANEKA TANI', 'TRUCUK III', 'TRUCUK', 'GEDONGOMBO', 'BABAT', 'SUKOWATI', 'KEMBANGBAHU'];
  const hsRows = [];
  const makeHsHeader = (prefix) => {
    const hdr = Array(39).fill('');
    hdr[1] = 'MITRA';
    whList.forEach((w, i) => {
      hdr[2 + i] = `${prefix} ${w}`;
      hdr[14 + i] = `SO ${w}`;
      hdr[27 + i] = `SISA ${w}`;
    });
    hdr[13] = 'TOTAL';
    return hdr;
  };
  hsRows.push(makeHsHeader('IN BEKATUL'));
  partners.forEach(p => {
    const row = Array(39).fill('');
    row[1] = p.name;
    if (p.name.includes('Dewi Sri')) {
      row[7] = '240.150'; // TRUCUK III IN
      row[19] = '124.093'; // TRUCUK III SO
      row[32] = '116.057'; // TRUCUK III SISA
    }
    row[13] = '50000';
    hsRows.push(row);
  });
  hsRows.push(['', 'TOTAL', ...Array(37).fill('')]);
  hsRows.push(makeHsHeader('IN MENIR'));
  partners.forEach(p => {
    const row = Array(39).fill('');
    row[1] = p.name;
    if (p.name.includes('Dewi Sri')) {
      row[7] = '25.000';
      row[19] = '10.000';
      row[32] = '15.000';
    }
    row[13] = '10000';
    hsRows.push(row);
  });

  // Build RAW_WETTY_GKP, RAW_MPP, RAW_MAKLOON_PROFIL
  const gkpRows = [['UPDATE TANGGAL 03 DESEMBER 2026 PUKUL 14.30'], ['', 'NAMA MAKLOON', '', '', 'PO GKP', 'OLAH', ...Array(16).fill(''), 'HGL']];
  partners.forEach(p => {
    const row = Array(23).fill('');
    row[1] = p.name;
    row[4] = '1000000';
    row[5] = '995200';
    row[21] = '510000';
    gkpRows.push(row);
  });
  const mppRows = [['', 'NAMA', '', '', '', '', 'GKP']];
  partners.forEach(p => {
    const row = Array(10).fill('');
    row[1] = p.name;
    row[6] = '1000000';
    mppRows.push(row);
  });
  const profilRows = [['', 'NAMA MITRA']];
  partners.forEach(p => {
    const row = Array(25).fill('');
    row[1] = p.name;
    row[16] = 'Ada';
    profilRows.push(row);
  });

  const toCsv = rows => rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const sheet = decodeURIComponent(new URL(url).searchParams.get('sheet') || '');
    const map = {
      'Master Data': masterDataRows,
      'RAW_WETTY_HS': hsRows,
      'RAW_WETTY_GKP': gkpRows,
      'RAW_MPP': mppRows,
      'RAW_MAKLOON_PROFIL': profilRows
    };
    return new Response(toCsv(map[sheet] || []), { status: 200 });
  };

  try {
    const dataset = await extractAndTransformMasterLive(config);

    // 1. Realisasi GKP olah = totalMilled / totalProc * 100 (~99.52, not ~4080)
    assert.ok(Number(dataset.totals.milling_rate.value) > 99 && Number(dataset.totals.milling_rate.value) < 100);
    // 2. Rendemen HGL = average of 41 partners (around 51.79%, not ~2123% and not including byproduct ~57%)
    const avgExpected = Number((dataset.partners.reduce((s, p) => s + Number(p.metrics.rendemen_hgl.value), 0) / 41).toFixed(2));
    assert.equal(Number(dataset.totals.rendemen_hgl.value), avgExpected);
    assert.equal(dataset.analytics.rendemenHgl, avgExpected);
    assert.ok(avgExpected > 50 && avgExpected < 54);

    // 3. Trucuk III live inventory parsed for CV 44 Dewi Sri
    const dewi = dataset.partners.find(p => p.name.includes('Dewi Sri'));
    assert.ok(dewi);
    const trucukBran = dataset.inventory.find(r => r.warehouseId === 'W015' && r.partnerId === dewi.id && r.commodity === 'bran');
    assert.ok(trucukBran);
    assert.equal(trucukBran.in.value, '240150');
    assert.equal(trucukBran.so.value, '124093');
    assert.equal(trucukBran.stock.value, '116057');

    // 4. Partner metrics have provenance sources (not "Belum dipetakan")
    for (const k of ['gkp_procured', 'gkp_milled', 'hgl_in', 'bran_in', 'rice_in', 'byproduct_in']) {
      assert.ok(dewi.metrics[k].sources.length > 0, `Expected sources for ${k}`);
    }

    // 5. Partner warehouses include Trucuk III bran_in & rice_in
    const dewiTrucuk = dewi.warehouses.find(w => w.warehouseId === 'W015');
    assert.ok(dewiTrucuk);
    assert.equal(dewiTrucuk.metrics.bran_in?.value, '240150');
    assert.equal(dewiTrucuk.metrics.rice_in?.value, '25000');

    // 6. All 5 tabs reported in dataset.sources[0].ranges
    assert.equal(new Set(dataset.sources[0].ranges.map(r => r.sheet)).size, 5);
  } finally {
    globalThis.fetch = origFetch;
  }
});
