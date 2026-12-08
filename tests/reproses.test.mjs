import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { extractReprosesData } from '../server/adapters/reprosesLive.mjs';
import { createApp } from '../server/http.mjs';
import { loadConfig } from '../server/config.mjs';
import { reprosesPage } from '../public/views-reproses.js';

function requestJson(port, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method: options.method || 'GET', headers: options.headers || {} }, res => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

test('extractReprosesData parses local workbook accurately including Mixing 1:1 and SDI quotas', async () => {
  const data = await extractReprosesData({ mode: 'excel' });
  assert.equal(data.totals.moCount, 179);
  assert.equal(data.totals.moReguler, 152);
  assert.equal(data.totals.moMixing, 27);
  assert.equal(data.totals.bahanUtama, 11067927);
  assert.equal(data.totals.bahanMixing, 504640);
  assert.equal(data.totals.totalBahan, 11572567);
  assert.equal(data.totals.hasilInInduk, 10586330);
  assert.equal(data.totals.baRampung, 9565320);
  assert.equal(data.totals.scrap, 997967);
  assert.equal(data.totals.kemasanLembar, 1048078);
  assert.equal(data.bySdi.length, 6);
  assert.equal(data.byMitra.length, 5);
  assert.equal(data.byGudang.length, 5);
  assert.equal(data.bySpk.length, 13);
  assert.equal(data.batches.length, 11);
  assert.equal(data.pengambilan.length, 2);
  assert.equal(data.nilaiHasilSamping.totalRp, 176362000);

  // Verify SDI quota progress populated for known SDIs
  const sdi6569 = data.bySdi.find(s => s.key === 'SDI-6569/DO301/PG.02.06/31082026');
  assert.ok(sdi6569);
  assert.equal(sdi6569.quota, 2285000);
  assert.ok(sdi6569.quotaProgressPct > 90);

  // Verify real spreadsheet anomalies are surfaced transparently
  assert.ok(data.issues.some(i => i.mo === 'MO/6730/08/2026/13030'));
  assert.ok(data.issues.some(i => i.mo === 'MO/7047/09/2026/13030'));

  // Verify standalone UI shell renders independently from GKP sidebar with BULOG theme
  const htmlOverview = reprosesPage(data, { tab: 'overview', search: '', sdi: 'all', mitra: 'all', gudang: 'all', tipe: 'all', status: 'all', page: 1 }, 'kg', { user: { name: 'Admin' } });
  assert.ok(htmlOverview.includes('Dashboard Reproses'));
  assert.ok(htmlOverview.includes('MENU REPROSES'));
  assert.ok(htmlOverview.includes('Ringkasan &amp; Klasifikasi Reproses'));
  assert.ok(!htmlOverview.includes('Monitoring mitra Bulog'));

  const appJs = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.ok(!appJs.includes("navItem('reproses'"));
});

test('Reproses HTTP API endpoints and Portal slot #3 work properly', async () => {
  const config = {
    ...loadConfig({ DATA_SOURCE: 'excel', AUTH_REQUIRED: 'false' }),
    port: 0
  };
  const fakeStore = {
    getCurrentDataset: () => null,
    getLatestRun: () => null,
    getRuns: () => [],
    getLastSuccessfulSync: () => null
  };
  const fakePipeline = {
    isBusy: () => false,
    run: async () => ({ ok: true, status: 'unchanged' }),
    checkSheets: async () => ({ ok: true })
  };
  const server = createApp(config, fakeStore, fakePipeline);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    // 1. Portal slot #3 is Reproses Beras (active -> #/reproses)
    const portalRes = await requestJson(port, '/api/portal');
    assert.equal(portalRes.status, 200);
    const portalJson = JSON.parse(portalRes.body);
    const ops = portalJson.portal.divisions.find(d => d.id === 'operasi');
    assert.ok(ops);
    assert.equal(ops.processes[0].id, 'gkp-monitor');
    assert.equal(ops.processes[1].id, 'rebag-monitor');
    assert.equal(ops.processes[2].id, 'ops-reproses');
    assert.equal(ops.processes[2].status, 'active');
    assert.equal(ops.processes[2].route, '#/reproses');

    // 2. GET /api/reproses
    const reproRes = await requestJson(port, '/api/reproses');
    assert.equal(reproRes.status, 200);
    const reproJson = JSON.parse(reproRes.body);
    assert.equal(reproJson.dataset.totals.moCount, 179);

    // 3. POST /api/reproses/sync
    const syncRes = await requestJson(port, '/api/reproses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' },
      body: '{}'
    });
    assert.equal(syncRes.status, 200);
    const syncJson = JSON.parse(syncRes.body);
    assert.equal(syncJson.ok, true);
    assert.equal(syncJson.dataset.totals.moCount, 179);

    // 4. GET /api/reproses.csv
    const csvRes = await requestJson(port, '/api/reproses.csv');
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers['content-type'], /text\/csv/);
    assert.ok(csvRes.body.includes('No SDI'));
    assert.ok(csvRes.body.includes('MO/'));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
