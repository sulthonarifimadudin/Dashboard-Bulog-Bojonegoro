import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig } from '../server/config.mjs';
import { Store } from '../server/store.mjs';
import { Pipeline } from '../server/etl/pipeline.mjs';
import { createApp } from '../server/http.mjs';

test('Auth melindungi endpoint API, mendukung login, portal 6 divisi, dan logout', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gkp-auth-'));
  const config = {
    ...loadConfig({ DATA_SOURCE: 'excel', AUTH_REQUIRED: 'true' }),
    databasePath: path.join(dir, 'test.sqlite'),
    port: 0
  };
  const store = new Store(config.databasePath);
  const pipeline = new Pipeline(config, store);
  await pipeline.run('test');
  const server = createApp(config, store, pipeline);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Belum login: /api/auth/me -> authenticated: false, /api/state -> 401
    const meBefore = await (await fetch(`${url}/api/auth/me`)).json();
    assert.equal(meBefore.authRequired, true);
    assert.equal(meBefore.authenticated, false);
    assert.equal((await fetch(`${url}/api/state`)).status, 401);
    assert.equal((await fetch(`${url}/api/portal`)).status, 401);

    // 2. Password salah -> 401
    const badLogin = await fetch(`${url}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' },
      body: JSON.stringify({ username: 'admin', password: 'wrong-password' })
    });
    assert.equal(badLogin.status, 401);

    // 3. Login benar -> 200 + cookie sesi
    const goodLogin = await fetch(`${url}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local' },
      body: JSON.stringify({ username: 'admin', password: 'bulog2026' })
    });
    assert.equal(goodLogin.status, 200);
    const loginBody = await goodLogin.json();
    assert.equal(loginBody.ok, true);
    assert.equal(loginBody.user.username, 'admin');

    const rawSetCookie = goodLogin.headers.get('set-cookie') || '';
    const cookie = rawSetCookie.split(';')[0];
    assert.ok(cookie.startsWith('gkp_session='));

    // 4. Akses terautentikasi ke /api/auth/me, /api/portal (6 divisi), dan /api/state
    const meAfter = await (await fetch(`${url}/api/auth/me`, { headers: { Cookie: cookie } })).json();
    assert.equal(meAfter.authenticated, true);
    assert.equal(meAfter.user.username, 'admin');

    const portalRes = await fetch(`${url}/api/portal`, { headers: { Cookie: cookie } });
    assert.equal(portalRes.status, 200);
    const portalData = await portalRes.json();
    assert.equal(portalData.portal.divisions.length, 6);
    assert.deepEqual(
      portalData.portal.divisions.map((d) => d.id),
      ['operasi', 'pengadaan', 'ppp', 'ppu', 'akuntansi', 'minku']
    );

    const stateRes = await fetch(`${url}/api/state`, { headers: { Cookie: cookie } });
    assert.equal(stateRes.status, 200);
    const stateData = await stateRes.json();
    assert.equal(stateData.dataset.partners.length, 41);

    // 5. Logout menghapus cookie
    const logoutRes = await fetch(`${url}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GKP-Request': 'local', Cookie: cookie },
      body: '{}'
    });
    assert.equal(logoutRes.status, 200);
    assert.ok((logoutRes.headers.get('set-cookie') || '').includes('Max-Age=0'));
  } finally {
    await new Promise((r) => server.close(r));
    try { store.db?.close?.(); } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
