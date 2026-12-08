import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRebagDate,
  parseMakloonProfilForRebag,
  classifyRebagLocation,
  parseRebagRows,
  buildRebagSummary,
  extractAndTransformRebagLive
} from '../server/adapters/rebagLive.mjs';

test('normalizeRebagDate handles ISO, DMY, and swapped YYYY-DD-MM', () => {
  assert.deepEqual(normalizeRebagDate('2026-01-05'), { iso: '2026-01-05', year: 2026, month: 1, monthKey: '2026-01' });
  assert.deepEqual(normalizeRebagDate('14-01-2026'), { iso: '2026-01-14', year: 2026, month: 1, monthKey: '2026-01' });
  assert.deepEqual(normalizeRebagDate('03/02/2026'), { iso: '2026-02-03', year: 2026, month: 2, monthKey: '2026-02' });
  assert.deepEqual(normalizeRebagDate('2026-25-03'), { iso: '2026-03-25', year: 2026, month: 3, monthKey: '2026-03' });
});

test('classifyRebagLocation separates Gudang vs Mitra using RAW_MAKLOON_PROFIL', () => {
  const profil = parseMakloonProfilForRebag([
    ['No.', 'Nama Mitra', 'Kabupaten / Kota'],
    ['6', 'CV. Barokah', 'Kabupaten Tuban'],
    ['7', 'CV. Barokah Alam Sentosa', 'Kabupaten Bojonegoro'],
    ['8', 'UD. Barokah Dwi', 'Kabupaten Bojonegoro'],
    ['35', 'SPP Bojonegoro', 'Kabupaten Bojonegoro'],
    ['44', 'CV. Maju Bersama', 'Kabupaten Bojonegoro'],
    ['56', 'Kompleks Pergudangan JP PT. BGRLI (Gudang Kedungpring)', 'Kabupaten Lamongan'],
    ['59', 'Kompleks Pergudangan Karangkembang', 'Kabupaten Lamongan']
  ]);

  const g1 = classifyRebagLocation('KARANGKEMBANG', profil);
  assert.equal(g1.category, 'Gudang');
  assert.equal(g1.mappedName, 'Kompleks Pergudangan Karangkembang');

  const g2 = classifyRebagLocation('BGR LI KEDUNGPRING', profil);
  assert.equal(g2.category, 'Gudang');
  assert.equal(g2.mappedName, 'Kompleks Pergudangan JP PT. BGRLI (Gudang Kedungpring)');

  const m1 = classifyRebagLocation('CV MAJU BERSAMA RICEMILL', profil);
  assert.equal(m1.category, 'Mitra');
  assert.equal(m1.mappedName, 'CV. Maju Bersama');

  const m2 = classifyRebagLocation('CV BAROKAH (TUBAN)', profil);
  assert.equal(m2.category, 'Mitra');
  assert.equal(m2.mappedName, 'CV. Barokah');

  const m2b = classifyRebagLocation('UD BAROKAH DWI', profil);
  assert.equal(m2b.category, 'Mitra');
  assert.equal(m2b.mappedName, 'UD. Barokah Dwi');

  const m2c = classifyRebagLocation('UD BAROKAH ALAM SENTOSA', profil);
  assert.equal(m2c.category, 'Mitra');
  assert.equal(m2c.mappedName, 'CV. Barokah Alam Sentosa');

  const m3 = classifyRebagLocation('SPP BOJONEGORO', profil);
  assert.equal(m3.category, 'Gudang');
  assert.equal(m3.mappedName, 'SPP Bojonegoro');
});

test('parseRebagRows computes sak (/5 SPHP, /10 BANPANG), skips continuation rows, and stops at TOTAL', () => {
  const profil = parseMakloonProfilForRebag([
    ['35', 'SPP Bojonegoro', 'Bojonegoro'],
    ['59', 'Kompleks Pergudangan Karangkembang', 'Lamongan']
  ]);

  const rawRows = [
    ['REKAP REBAGGING 2026'],
    [''],
    ['NO', 'NO SDI', 'JENIS REBAGGING', 'GUDANG', 'NO NOTA DINAS', 'NO PESANAN PENGOLAHAN (MO)', 'TANGGAL PK/SPK REPROSES', 'KUANTUM PK/SPK ( Kg )', 'TARIF', 'BIAYA'],
    ['1', 'SDI-001', 'SPHP', 'KARANGKEMBANG', 'ND-01', 'MO-01', '2026-01-10', '50000', '100', '5000000'],
    ['', '', '', '', '', 'MO-01-SUB', '', '', '', ''],
    ['2', 'SDI-002', 'BANPANG', 'SPP BOJONEGORO', 'ND-02', 'MO-02', '15-02-2026', '25000', '100', '2500000'],
    ['TOTAL', '', '', '', '', '', '', '75000', '', '7500000'],
    ['ADM ERP', '', '', '', '', '', '', '999999', '', '']
  ];

  const records = parseRebagRows(rawRows, profil, 'raw');
  assert.equal(records.length, 2);

  assert.equal(records[0].jenis, 'SPHP');
  assert.equal(records[0].category, 'Gudang');
  assert.equal(records[0].kuantum, 50000);
  assert.equal(records[0].totalSak, 10000); // 50000 / 5
  assert.equal(records[0].monthKey, '2026-01');

  assert.equal(records[1].jenis, 'BANPANG');
  assert.equal(records[1].category, 'Gudang');
  assert.equal(records[1].kuantum, 25000);
  assert.equal(records[1].totalSak, 2500); // 25000 / 10
  assert.equal(records[1].monthKey, '2026-02');

  const agg = buildRebagSummary(records);
  assert.equal(agg.summary.totalKuantum, 75000);
  assert.equal(agg.summary.totalSak, 12500);
  assert.deepEqual(agg.availableYears, [2026]);
  assert.deepEqual(agg.availableMonths, ['2026-01', '2026-02']);
});

test('extractAndTransformRebagLive falls back to REKAP REBAGGING 2026 if Master Data Rebag is absent', async () => {
  const mockFetch = async (url) => {
    if (url.includes('RAW_MAKLOON_PROFIL')) {
      return {
        ok: true,
        text: async () => 'No.,Nama Mitra,Kabupaten\n59,Kompleks Pergudangan Karangkembang,Lamongan\n'
      };
    }
    if (url.includes('Master%20Data%20Rebag')) {
      // Simulate Google Sheets returning first sheet ("Master Data") when tab doesn't exist
      return {
        ok: true,
        text: async () => 'NO,NAMA MITRA,PO GKP\n1,M001,1000\n'
      };
    }
    if (url.includes('REKAP%20REBAGGING%202026')) {
      return {
        ok: true,
        text: async () => [
          'NO,NO SDI,JENIS REBAGGING,GUDANG,NO NOTA DINAS,NO MO,TANGGAL PK/SPK REPROSES,KUANTUM PK/SPK,TARIF,BIAYA',
          '1,SDI-1,BANPANG,KARANGKEMBANG,ND-1,MO-1,2026-03-01,10000,100,1000000'
        ].join('\n')
      };
    }
    return { ok: false, status: 404 };
  };

  const result = await extractAndTransformRebagLive({}, { fetchFn: mockFetch });
  assert.equal(result.source, 'REKAP REBAGGING 2026 (Direct)');
  assert.equal(result.records.length, 1);
  assert.equal(result.summary.totalKuantum, 10000);
  assert.equal(result.summary.totalSak, 1000);
  assert.equal(result.records[0].category, 'Gudang');
});
