import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadConfig } from '../server/config.mjs';
import { SupabaseStore } from '../server/supabaseStore.mjs';
import { Pipeline } from '../server/etl/pipeline.mjs';
import { createRequestHandler } from '../server/http.mjs';

function createMockSupabaseFetch() {
  const snapshots = [];
  let current = null;
  const runs = [];

  return async (url, options = {}) => {
    const u = new URL(url);
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;
    const table = u.pathname.split('/rest/v1/')[1];

    if (table === 'gkp_etl_runs') {
      if (method === 'POST') {
        const row = { id: runs.length + 1, ...body };
        runs.push(row);
        return new Response(JSON.stringify([row]), { status: 201 });
      }
      if (method === 'PATCH') {
        const idEq = Number((u.searchParams.get('id') || '').replace('eq.', ''));
        const row = runs.find(r => r.id === idEq);
        if (row) Object.assign(row, body);
        return new Response(null, { status: 204 });
      }
      if (method === 'GET') {
        return new Response(JSON.stringify([...runs].reverse()), { status: 200 });
      }
    }

    if (table === 'gkp_snapshots') {
      if (method === 'GET') {
        const hashEq = (u.searchParams.get('content_hash') || '').replace('eq.', '');
        const found = hashEq ? snapshots.filter(s => s.content_hash === hashEq) : snapshots;
        return new Response(JSON.stringify(found), { status: 200 });
      }
      if (method === 'POST') {
        let existing = snapshots.find(s => s.content_hash === body.content_hash);
        if (!existing) {
          existing = { id: snapshots.length + 1, ...body };
          snapshots.push(existing);
        }
        return new Response(JSON.stringify([existing]), { status: 201 });
      }
      if (method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
    }

    if (table === 'gkp_current_snapshot') {
      if (method === 'POST') {
        current = { ...body };
        return new Response(null, { status: 204 });
      }
      if (method === 'GET') {
        if (!current) return new Response(JSON.stringify([]), { status: 200 });
        const snap = snapshots.find(s => s.id === current.snapshot_id);
        return new Response(JSON.stringify([{
          snapshot_id: current.snapshot_id,
          last_success: current.last_success,
          gkp_snapshots: snap ? { content_hash: snap.content_hash, payload: snap.payload } : null
        }]), { status: 200 });
      }
    }

    return new Response(JSON.stringify({ error: `Unhandled mock: ${method} ${table}` }), { status: 404 });
  };
}

test('Cloud mode: SupabaseStore, Vercel cron/webhook sync, Secure cookie, hidden login hint, dan filter divisi', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = createMockSupabaseFetch();

  const config = loadConfig({
    DEPLOY_ENV: 'cloud',
    DATA_SOURCE: 'excel',
    AUTH_REQUIRED: 'true',
    AUTH_SECRET: 'test-cloud-secret-999',
    CRON_SECRET: 'cron-secret-abc',
    SYNC_SECRET: 'apps-script-secret-xyz',
    SUPABASE_URL: 'https://demo.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key'
  });

  const store = new SupabaseStore({ url: config.supabaseUrl, serviceRoleKey: config.supabaseServiceRoleKey });
  const pipeline = new Pipeline(config, store);
  const handler = createRequestHandler(config, store, pipeline);
  const server = http.createServer(handler);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const rawRequest = (reqPath, { method = 'GET', headers = {}, body = null } = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port, path: reqPath, method, headers: { Host: 'gkp-monitor.vercel.app', ...headers } },
        res => {
          const chunks = [];
          res.on('data', c => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
        }
      );
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });

  try {
    // 1. Host tidak dikenal ditolak 403
    const badHost = await rawRequest('/api/health', { headers: { Host: 'evil.example' } });
    assert.equal(badHost.status, 403);

    // 2. /api/auth/me di cloud menyembunyikan hint password bawaan
    const me = await rawRequest('/api/auth/me');
    assert.equal(me.status, 200);
    const meJson = JSON.parse(me.text);
    assert.equal(meJson.showHint, false);
    assert.equal(meJson.isCloud, true);

    // 3. /api/cron-sync menolak secret salah
    const badCron = await rawRequest('/api/cron-sync', { headers: { Authorization: 'Bearer wrong' } });
    assert.equal(badCron.status, 401);

    // 4. /api/cron-sync GET (Vercel Cron) berhasil publish ke SupabaseStore
    const goodCron = await rawRequest('/api/cron-sync', { headers: { Authorization: 'Bearer cron-secret-abc' } });
    assert.equal(goodCron.status, 200);
    const cronJson = JSON.parse(goodCron.text);
    assert.equal(cronJson.ok, true);
    assert.equal(cronJson.trigger, 'cron');
    assert.equal(cronJson.status, 'published');
    assert.equal(cronJson.partners, 41);

    // 5. /api/cron-sync POST (Google Apps Script webhook) dengan data sama -> unchanged (idempotent)
    const webhook = await rawRequest('/api/cron-sync', {
      method: 'POST',
      headers: { 'X-Sync-Secret': 'apps-script-secret-xyz', 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'google_apps_script' })
    });
    assert.equal(webhook.status, 200);
    const whJson = JSON.parse(webhook.text);
    assert.equal(whJson.ok, true);
    assert.equal(whJson.trigger, 'apps_script');
    assert.equal(whJson.status, 'unchanged');

    // 6. Login akun operasi -> mendapat cookie Secure & portal terfilter khusus Divisi Operasi
    const loginOp = await rawRequest('/api/auth/login', {
      method: 'POST',
      headers: {
        Origin: 'https://gkp-monitor.vercel.app',
        'Content-Type': 'application/json',
        'X-GKP-Request': 'local'
      },
      body: JSON.stringify({ username: 'operasi', password: 'operasi2026' })
    });
    assert.equal(loginOp.status, 200);
    const setCookie = String(loginOp.headers['set-cookie']?.[0] || '');
    assert.ok(setCookie.includes('Secure'), 'Cookie di cloud wajib memakai Secure');
    const cookie = setCookie.split(';')[0];

    const portalOp = await rawRequest('/api/portal', { headers: { Cookie: cookie } });
    assert.equal(portalOp.status, 200);
    const portalOpJson = JSON.parse(portalOp.text);
    assert.deepEqual(portalOpJson.portal.divisions.map(d => d.id), ['operasi']);

    // 7. Manual /api/sync di cloud berjalan sinkron dan mengembalikan 200
    const manualSync = await rawRequest('/api/sync', {
      method: 'POST',
      headers: {
        Origin: 'https://gkp-monitor.vercel.app',
        'Content-Type': 'application/json',
        'X-GKP-Request': 'local',
        Cookie: cookie
      },
      body: '{}'
    });
    assert.equal(manualSync.status, 200);
    assert.equal(JSON.parse(manualSync.text).ok, true);
  } finally {
    globalThis.fetch = origFetch;
    await new Promise(r => server.close(r));
  }
});
