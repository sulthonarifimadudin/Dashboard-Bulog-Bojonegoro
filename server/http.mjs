import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import { ROOT } from './config.mjs';
import { escapeCsv } from './etl/values.mjs';
import { extractGoogle } from './adapters/google.mjs';
import { extractAndTransformRebagLive } from './adapters/rebagLive.mjs';
import { extractReprosesData } from './adapters/reprosesLive.mjs';
import { extractPengadaanLive } from './adapters/pengadaanLive.mjs';
import { extractPppLive } from './adapters/pppLive.mjs';
import { transform } from './etl/transform.mjs';
import { verifyPassword, createSessionToken, getSession, setSessionCookie, clearSessionCookie, readJsonBody, createDevToken, isDeveloperSession, setDevCookie, clearDevCookie } from './auth.mjs';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function isAllowedCloudHost(host, allowedHosts = []) {
  const h = String(host || '').toLowerCase().trim();
  if (!h) return false;
  const bare = h.split(':')[0];
  if (bare === 'localhost' || bare === '127.0.0.1') return true;
  if (bare.endsWith('.vercel.app')) return true;
  if (allowedHosts.includes(h) || allowedHosts.includes(bare)) return true;
  return false;
}

function filterPortalForUser(portal, user) {
  if (!portal || !user || !Array.isArray(user.divisions) || user.divisions.includes('all')) return portal;
  const allowed = new Set(user.divisions);
  return { ...portal, divisions: (portal.divisions || []).filter(d => allowed.has(d.id)) };
}

export function createRequestHandler(config, store, pipeline, getPort = () => config.port) {
  let checking = false;
  let rebagCache = { at: 0, data: null };
  async function getRebagData(force = false) {
    if (!force && rebagCache.data && Date.now() - rebagCache.at < 15000) {
      return rebagCache.data;
    }
    const data = await extractAndTransformRebagLive(config);
    rebagCache = { at: Date.now(), data };
    return data;
  }
  let reprosesCache = { data: null, fetchedAt: 0 };
  const loadReproses = async (force = false) => {
    const ttl = Math.max(5, config.autoSyncSeconds || 10) * 1000;
    if (!force && reprosesCache.data && Date.now() - reprosesCache.fetchedAt < ttl) {
      return reprosesCache.data;
    }
    const fresh = await extractReprosesData(config);
    reprosesCache = { data: fresh, fetchedAt: Date.now() };
    return fresh;
  };
  let pengadaanCache = { data: null, fetchedAt: 0 };
  const loadPengadaan = async (force = false) => {
    const ttl = Math.max(5, config.autoSyncSeconds || 10) * 1000;
    if (!force && pengadaanCache.data && Date.now() - pengadaanCache.fetchedAt < ttl) {
      return pengadaanCache.data;
    }
    const fresh = await extractPengadaanLive(config);
    pengadaanCache = { data: fresh, fetchedAt: Date.now() };
    return fresh;
  };
  let pppCache = { data: null, fetchedAt: 0 };
  const loadPpp = async (force = false) => {
    const ttl = Math.max(5, config.autoSyncSeconds || 10) * 1000;
    if (!force && pppCache.data && Date.now() - pppCache.fetchedAt < ttl) {
      return pppCache.data;
    }
    const fresh = await extractPppLive(config);
    pppCache = { data: fresh, fetchedAt: Date.now() };
    return fresh;
  };

  return async (req, res) => {
    const port = getPort();
    const hostHeader = String(req.headers.host || '');
    const allowedLocalHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
    const isSecure = config.isCloud || req.headers['x-forwarded-proto'] === 'https';

    const headers = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
      'Cache-Control': 'no-store'
    };
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);

    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };

    if (config.isCloud) {
      if (!isAllowedCloudHost(hostHeader, config.allowedHosts)) {
        json(403, { error: 'Host tidak diizinkan.' });
        return;
      }
    } else if (!allowedLocalHosts.has(hostHeader)) {
      json(403, { error: 'Aplikasi hanya dapat diakses melalui localhost atau 127.0.0.1.' });
      return;
    }

    let url;
    try {
      url = new URL(req.url, `${isSecure ? 'https' : 'http'}://${hostHeader}`);
    } catch {
      json(400, { error: 'URL tidak valid.' });
      return;
    }

    // Webhook / Vercel Cron sync endpoint (authenticated via CRON_SECRET / SYNC_SECRET, bypasses browser CSRF header)
    if (url.pathname === '/api/cron-sync' && (req.method === 'GET' || req.method === 'POST')) {
      const configuredSecrets = [...new Set([config.cronSecret, config.syncSecret].filter(Boolean))];
      if (!configuredSecrets.length) {
        json(503, { error: 'CRON_SECRET atau SYNC_SECRET belum diatur pada Environment Variables.' });
        return;
      }
      const authHeader = String(req.headers.authorization || '');
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const headerSecret = String(req.headers['x-sync-secret'] || '').trim();
      const provided = bearer || headerSecret;
      if (!configuredSecrets.some(s => safeEqual(provided, s))) {
        json(401, { error: 'Secret sync tidak valid.' });
        return;
      }
      if (pipeline.busy) {
        json(409, { error: 'ETL sedang berjalan.' });
        return;
      }
      try {
        const trigger = req.method === 'GET' ? 'cron' : 'apps_script';
        rebagCache.at = 0;
        reprosesCache.fetchedAt = 0;
        pengadaanCache.fetchedAt = 0;
        pppCache.fetchedAt = 0;
        const result = await pipeline.run(trigger);
        json(200, { ok: true, trigger, ...result });
      } catch (e) {
        json(500, { ok: false, error: e.message });
      }
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      let safeOrigin = true;
      if (req.headers.origin) {
        try {
          const origin = new URL(req.headers.origin);
          if (config.isCloud) {
            safeOrigin = origin.host.toLowerCase() === hostHeader.toLowerCase();
          } else {
            safeOrigin = origin.protocol === 'http:' && allowedLocalHosts.has(origin.host);
          }
        } catch {
          safeOrigin = false;
        }
      }
      if (!safeOrigin || req.headers['x-gkp-request'] !== 'local' || !req.headers['content-type']?.startsWith('application/json')) {
        json(403, { error: 'Permintaan ditolak. Gunakan tombol di dashboard.' });
        return;
      }
    }

    try {
      if (url.pathname === '/api/health') {
        const lastSuccess = await store.lastSuccess();
        json(200, { ok: true, busy: pipeline.busy, hasData: Boolean(lastSuccess), mode: config.mode, cloud: config.isCloud });
        return;
      }
      if (url.pathname === '/api/auth/me' && req.method === 'GET') {
        const session = getSession(req, config);
        const authenticated = !config.authRequired || Boolean(session);
        const user = session || (!config.authRequired ? { username: 'local', name: 'Mode Lokal', role: 'Admin Portal', divisions: ['all'] } : null);
        json(200, {
          authRequired: config.authRequired,
          authenticated,
          user,
          isDeveloper: authenticated ? isDeveloperSession(user, config, req) : false,
          showHint: !config.isCloud,
          isCloud: config.isCloud
        });
        return;
      }
      if (url.pathname === '/api/auth/login' && req.method === 'POST') {
        const body = req.body && typeof req.body === 'object' ? req.body : await readJsonBody(req);
        const uname = String(body.username || '').trim().toLowerCase();
        const pwd = String(body.password || '');
        const found = (config.users || []).find(u => String(u.username || '').toLowerCase() === uname);
        if (!found || !verifyPassword(pwd, found.passwordHash)) {
          json(401, { error: 'Username atau kata sandi salah.' });
          return;
        }
        const token = createSessionToken(found, config.authSecret);
        setSessionCookie(res, token, isSecure);
        const userObj = { username: found.username, name: found.name, role: found.role, divisions: found.divisions };
        json(200, { ok: true, user: userObj, isDeveloper: isDeveloperSession(userObj, config, req) });
        return;
      }
      if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
        clearSessionCookie(res, isSecure);
        clearDevCookie(res, isSecure);
        json(200, { ok: true });
        return;
      }

      const session = getSession(req, config);
      if (url.pathname.startsWith('/api/') && config.authRequired && !session) {
        json(401, { error: 'Sesi berakhir atau belum login. Silakan login terlebih dahulu.' });
        return;
      }

      if (url.pathname === '/api/portal' && req.method === 'GET') {
        const activeUser = session || { divisions: ['all'] };
        let gkp = null;
        try { gkp = await store.getCurrent(); } catch { gkp = null; }
        const summary = {};
        if (gkp?.partners?.length) {
          const rate = gkp.totals?.milling_rate?.value;
          summary['gkp-monitor'] = rate !== null && rate !== undefined
            ? `${gkp.partners.length} mitra · ${Number(rate).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% olah`
            : `${gkp.partners.length} mitra tersinkron`;
        }
        if (rebagCache.data?.records?.length) {
          summary['rebag-monitor'] = `${rebagCache.data.records.length.toLocaleString('id-ID')} proses rebag`;
        }
        if (reprosesCache.data?.totals?.moCount) {
          summary['ops-reproses'] = `${reprosesCache.data.totals.moCount.toLocaleString('id-ID')} MO tercatat`;
        }
        json(200, {
          portal: filterPortalForUser(config.portal, activeUser),
          summary,
          isCloud: Boolean(config.isCloud)
        });
        return;
      }

      if (url.pathname === '/api/state' && req.method === 'GET') {
        let dataset = await store.getCurrent();
        const lastSuccess = await store.lastSuccess();
        const ageMs = lastSuccess ? Date.now() - Date.parse(lastSuccess) : Infinity;
        const needsAutoSync = config.isCloud && config.mode === 'gsheets_live' && (!dataset || ageMs >= (config.autoSyncSeconds || 10) * 1000);

        if (needsAutoSync && !pipeline.busy) {
          try {
            const resSync = await pipeline.run(dataset ? 'auto' : 'initial');
            if (resSync?.dataset) dataset = resSync.dataset;
            else dataset = await store.getCurrent();
          } catch (e) {
            console.error('[ETL auto]', e.message);
          }
        }
        const status = await pipeline.statusAsync();
        json(200, {
          dataset,
          runtime: status,
          connection: {
            credentialExists: fs.existsSync(config.credentialPath),
            wettyIdConfigured: Boolean(config.ids.wetty),
            makloonIdConfigured: Boolean(config.ids.makloon),
            detailChecks: config.detailChecks,
            isCloud: config.isCloud
          },
          sourceMap: config.mapping,
          mapOptions: config.mapOptions
        });
        return;
      }

      if (url.pathname === '/api/sync/status' && req.method === 'GET') {
        json(200, await pipeline.statusAsync());
        return;
      }

      if (url.pathname === '/api/sync' && req.method === 'POST') {
        if (pipeline.busy) {
          json(409, { error: 'ETL sedang berjalan.' });
          return;
        }
        if (config.isCloud) {
          try {
            const result = await pipeline.run('manual');
            json(200, { ok: true, accepted: true, ...result, message: 'Sinkronisasi selesai dan tersimpan.' });
          } catch (e) {
            json(500, { error: e.message });
          }
          return;
        }
        json(202, { accepted: true, message: 'Sinkronisasi dimulai. Lihat status sampai selesai.' });
        void pipeline.run('manual').catch(e => console.error('[ETL]', e.message));
        return;
      }

      if (url.pathname === '/api/dev/unlock' && req.method === 'POST') {
        const body = req.body && typeof req.body === 'object' ? req.body : await readJsonBody(req);
        const pin = String(body.pin || '');
        if (!safeEqual(pin, config.devAccessKey)) {
          json(401, { error: 'PIN Developer tidak valid.' });
          return;
        }
        setDevCookie(res, createDevToken(config.authSecret), isSecure);
        json(200, { ok: true, isDeveloper: true });
        return;
      }

      if (url.pathname === '/api/dev/audit' && req.method === 'GET') {
        if (!isDeveloperSession(session, config, req)) {
          json(403, { error: 'Akses ditolak. Halaman ini khusus Developer.' });
          return;
        }
        const refresh = url.searchParams.get('refresh') === '1';
        let gkpDataset = null;
        let gkpStatus = null;
        try { gkpDataset = await store.getCurrent(); } catch { gkpDataset = null; }
        try { gkpStatus = await pipeline.statusAsync(); } catch { gkpStatus = null; }

        let rebagAudit = { status: 'unavailable', error: null, data: rebagCache.data };
        try {
          const rData = await getRebagData(refresh);
          rebagAudit = {
            status: 'ok',
            error: null,
            updatedAt: rData?.updatedAt || new Date().toISOString(),
            sourceSheetId: config.rebagSheetId,
            masterSheetId: config.masterSheetId,
            totalRecords: rData?.records?.length || 0,
            banpangCount: (rData?.records || []).filter(r => r.jenis === 'BANPANG').length,
            sphpCount: (rData?.records || []).filter(r => r.jenis === 'SPHP').length,
            unmappedCount: (rData?.records || []).filter(r => !r.category || r.category === 'Lainnya').length,
            missingDateCount: (rData?.records || []).filter(r => !r.tanggal).length,
            profileCount: rData?.profileCount || 0
          };
        } catch (e) {
          rebagAudit = { status: 'error', error: e.message };
        }

        let reprosesAudit = { status: 'unavailable', error: null };
        try {
          const rpData = await loadReproses(refresh);
          reprosesAudit = {
            status: 'ok',
            error: null,
            updatedAt: rpData?.updatedAt || new Date().toISOString(),
            sourceMode: rpData?.sourceMode || '-',
            sourceLabel: rpData?.sourceLabel || '-',
            totals: rpData?.totals || {},
            issueCount: rpData?.issues?.length || 0,
            issues: (rpData?.issues || []).slice(0, 30)
          };
        } catch (e) {
          reprosesAudit = { status: 'error', error: e.message };
        }

        let pengadaanAudit = { status: 'unavailable', error: null };
        try {
          const pData = await loadPengadaan(refresh);
          const gkp = pData?.commodities?.['gabah-beras'] || {};
          const jpk = pData?.commodities?.jagung || {};
          const missingPoDates = [...(gkp.transactions || []), ...(jpk.transactions || [])].filter(t => !t.poDate && !t.inDate).length;
          pengadaanAudit = {
            status: pData?.mode === 'gsheets_live' && !pData?.fallbackReason ? 'ok' : 'warning',
            error: pData?.fallbackReason || null,
            mode: pData?.mode || '-',
            sheetId: pData?.sheetId || config.pengadaanMasterSheetId,
            sheetUpdatedLabel: pData?.sheetUpdatedLabel || null,
            updatedAt: pData?.updatedAt || new Date().toISOString(),
            periodDate: pData?.periodDate || null,
            sheetCount: pData?.sheetCount || 0,
            gkp: {
              regionsCount: (gkp.regions || []).length,
              vendorCount: gkp.summary?.vendorCount || 0,
              targetMitraCount: (gkp.targets || []).length,
              txCount: gkp.summary?.txCount || 0,
              targetKg: gkp.summary?.targetKg || 0,
              realizedKg: gkp.summary?.realizedKg || 0
            },
            jagung: {
              regionsCount: (jpk.regions || []).length,
              vendorCount: jpk.summary?.vendorCount || 0,
              txCount: jpk.summary?.txCount || 0,
              targetKg: jpk.summary?.targetKg || 0,
              realizedKg: jpk.summary?.realizedKg || 0
            },
            missingDateTxCount: missingPoDates
          };
        } catch (e) {
          pengadaanAudit = { status: 'error', error: e.message, sheetId: config.pengadaanMasterSheetId };
        }

        let pppAudit = { status: 'unavailable', error: null };
        try {
          const pppData = await loadPpp(refresh);
          pppAudit = {
            status: pppData?.fallbackReason ? 'warning' : 'ok',
            error: pppData?.fallbackReason || null,
            mode: pppData?.mode || 'excel',
            sheetId: pppData?.sheetId || null,
            updatedAt: pppData?.updatedAt || new Date().toISOString(),
            periodStart: pppData?.periodStart || null,
            periodEnd: pppData?.periodEnd || null,
            totalRows: pppData?.audit?.totalRows || 0,
            customerCount: pppData?.summary?.customerCount || 0,
            channelCount: pppData?.summary?.channelCount || 0,
            missingCoordCount: pppData?.audit?.missingCoordCount || 0,
            missingDateCount: pppData?.audit?.missingDateCount || 0
          };
        } catch (e) {
          pppAudit = { status: 'error', error: e.message };
        }

        const latestRun = gkpStatus?.latest || null;
        const etlHealthy = Boolean(gkpDataset) && latestRun?.status !== 'failed' && !gkpStatus?.stale;
        const dataQualityHealthy =
          Boolean(gkpDataset) &&
          (gkpDataset?.unresolved?.length || 0) === 0 &&
          rebagAudit.status === 'ok' &&
          (rebagAudit.unmappedCount || 0) === 0 &&
          reprosesAudit.status === 'ok' &&
          (reprosesAudit.issueCount || 0) === 0 &&
          pengadaanAudit.status === 'ok' &&
          (pengadaanAudit.gkp?.regionsCount || 0) === 3 &&
          (pengadaanAudit.jagung?.regionsCount || 0) === 3;
        const realtimeConnected =
          (config.mode === 'gsheets_live' || config.mode === 'google_sheets') &&
          rebagAudit.status === 'ok' &&
          reprosesAudit.status === 'ok' &&
          pengadaanAudit.status === 'ok' &&
          pengadaanAudit.mode === 'gsheets_live';

        json(200, {
          ok: true,
          checkedAt: new Date().toISOString(),
          isCloud: Boolean(config.isCloud),
          mode: config.mode,
          autoSyncSeconds: config.autoSyncSeconds,
          health: {
            etlHealthy,
            dataQualityHealthy,
            realtimeConnected,
            latestRunStatus: latestRun?.status || null,
            latestRunAt: latestRun?.finished_at || latestRun?.started_at || null,
            masterOperasiSheetId: config.masterSheetId,
            masterPengadaanSheetId: config.pengadaanMasterSheetId,
            rebagSheetId: config.rebagSheetId
          },
          divisions: {
            operasi: {
              name: 'Divisi Operasi',
              processes: {
                gkp: {
                  status: gkpDataset ? 'ok' : 'empty',
                  dataset: gkpDataset,
                  runtime: gkpStatus,
                  connection: {
                    credentialExists: fs.existsSync(config.credentialPath),
                    wettyIdConfigured: Boolean(config.ids.wetty),
                    makloonIdConfigured: Boolean(config.ids.makloon),
                    detailChecks: config.detailChecks,
                    isCloud: config.isCloud
                  }
                },
                rebag: rebagAudit,
                reproses: reprosesAudit
              }
            },
            pengadaan: {
              name: 'Divisi Pengadaan',
              processes: {
                pengadaan: pengadaanAudit
              }
            },
            ppp: {
              name: 'Divisi PPP',
              processes: {
                sphp: pppAudit
              }
            }
          }
        });
        return;
      }

      if (url.pathname === '/api/check-sheets' && req.method === 'POST') {
        if (!isDeveloperSession(session, config, req)) {
          json(403, { error: 'Akses ditolak. Uji koneksi hanya untuk Developer.' });
          return;
        }
        if (checking || pipeline.busy) {
          json(409, { error: 'Proses pembacaan lain sedang berjalan.' });
          return;
        }
        checking = true;
        try {
          const sources = await extractGoogle(config);
          const data = transform(sources, { ...config, mode: 'google_sheets' });
          json(200, { ok: true, partners: data.partners.length, sourceCount: data.sources.length, unmapped: data.unresolved.length, message: 'Koneksi dan struktur valid. Uji ini tidak mengganti database. Ubah DATA_SOURCE lalu restart untuk memakai data live.' });
        } catch (e) {
          json(422, { error: e.message });
        } finally {
          checking = false;
        }
        return;
      }

      if (url.pathname === '/api/dashboard' && req.method === 'GET') {
        const d = await store.getCurrent();
        json(d ? 200 : 503, d ? { totals: d.totals, coverage: d.coverage, sourceDates: d.sourceDates } : { error: 'Belum ada snapshot valid.' });
        return;
      }

      if (url.pathname === '/api/pengadaan' && req.method === 'GET') {
        try {
          const force = url.searchParams.get('refresh') === '1';
          const komoditi = url.searchParams.get('komoditi');
          const data = await loadPengadaan(force);
          if (komoditi && data.commodities[komoditi]) {
            json(200, {
              ok: true,
              mode: data.mode,
              sourceFile: data.sourceFile,
              sheetId: data.sheetId || null,
              sheetUpdatedLabel: data.sheetUpdatedLabel || null,
              fallbackReason: data.fallbackReason || null,
              updatedAt: data.updatedAt,
              periodDate: data.periodDate,
              sheetCount: data.sheetCount,
              data: data.commodities[komoditi]
            });
            return;
          }
          json(200, { ok: true, ...data });
        } catch (e) {
          json(500, { ok: false, error: 'Gagal membaca data Pengadaan: ' + e.message });
        }
        return;
      }

      if (url.pathname === '/api/pengadaan.csv' && req.method === 'GET') {
        const komoditi = url.searchParams.get('komoditi') === 'jagung' ? 'jagung' : 'gabah-beras';
        const kind = url.searchParams.get('type') === 'transactions' ? 'transactions' : 'vendors';
        const data = await loadPengadaan(false);
        const c = data.commodities[komoditi];
        if (kind === 'transactions') {
          const head = ['No', 'Mitra', 'Gudang/Wilayah', 'SKU', 'No PO', 'Tgl PO', 'Tgl Berlaku', 'Kuantum PO (kg)', 'Harga (Rp)', 'Total Nilai (Rp)', 'No LHPK', 'Tgl LHPK', 'Kuantum LHPK (kg)', 'TMS (kg)', 'No Inbound', 'Tgl Inbound', 'Kuantum IN (kg)', 'Sisa PO (kg)'];
          const rows = (c.transactions || []).map((t, i) => [i + 1, t.mitra, t.gudang, t.sku, t.poNo, t.poDate || '', t.dueDate || '', t.qtyKg, t.priceRp, t.totalRp, t.qcNo, t.qcDate || '', t.qcKg, t.tmsKg, t.inNo, t.inDate || '', t.inKg, t.sisaPoKg]);
          res.writeHead(200, { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="pengadaan-${komoditi}-po.csv"` });
          res.end('\ufeff' + [head, ...rows].map(r => r.map(escapeCsv).join(',')).join('\r\n'));
          return;
        }
        const head = ['No', 'Vendor / Mitra', 'Kategori', 'Wilayah', 'Desa', 'Kecamatan', 'Kemasan', 'S/D Kemarin (kg)', 'Hari Ini (kg)', 'Total S/D Hari Ini (kg)'];
        const rows = (c.vendors || []).map((v, i) => [i + 1, v.name, v.category, v.region, v.desa || '', v.kecamatan || '', v.kemasan || '', v.prevKg, v.todayKg, v.totalKg]);
        res.writeHead(200, { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="pengadaan-${komoditi}-vendor.csv"` });
        res.end('\ufeff' + [head, ...rows].map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        return;
      }

      if (url.pathname === '/api/ppp' && req.method === 'GET') {
        try {
          const force = url.searchParams.get('refresh') === '1';
          const data = await loadPpp(force);
          json(200, { ok: true, data });
        } catch (e) {
          json(500, { ok: false, error: 'Gagal membaca data Divisi PPP: ' + e.message });
        }
        return;
      }

      if (url.pathname === '/api/ppp.csv' && req.method === 'GET') {
        const type = url.searchParams.get('type') || 'customers';
        const data = await loadPpp(false);
        if (type === 'short_interval') {
          const head = ['No', 'ID Pembeli', 'Nama Pelanggan', 'Saluran', 'Kabupaten', 'Zona', 'Tanggal 1', 'Tanggal 2', 'Selisih Hari', 'No SO 1', 'Kuantum 1 (kg)', 'No SO 2', 'Kuantum 2 (kg)'];
          const rows = (data.risk?.shortIntervalTx || []).map((t, i) => [i + 1, t.customerId, t.customerName, t.channel, t.region, t.zona, t.prevDate, t.currDate, t.diffDays, t.prevSo, t.prevKg, t.currSo, t.currKg]);
          res.writeHead(200, { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ppp-sphp-resiko-jeda-pendek.csv"' });
          res.end('\ufeff' + [head, ...rows].map(r => r.map(escapeCsv).join(',')).join('\r\n'));
          return;
        }
        if (type === 'nearby') {
          const head = ['No', 'Jarak (m)', 'Zona Sama', 'ID Pelanggan A', 'Nama Pelanggan A', 'Saluran A', 'Alamat A', 'ID Pelanggan B', 'Nama Pelanggan B', 'Saluran B', 'Alamat B'];
          const rows = (data.risk?.nearbyPairs || []).map((p, i) => [i + 1, p.distMeters, p.sameZona ? 'Ya' : 'Tidak', p.a.id, p.a.name, p.a.channel, p.a.address, p.b.id, p.b.name, p.b.channel, p.b.address]);
          res.writeHead(200, { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ppp-sphp-resiko-lokasi-berdekatan.csv"' });
          res.end('\ufeff' + [head, ...rows].map(r => r.map(escapeCsv).join(',')).join('\r\n'));
          return;
        }
        const head = ['No', 'ID Pembeli', 'Nama Pelanggan', 'Saluran', 'Kabupaten', 'Zona / Pasar', 'Alamat', 'Jumlah Transaksi', 'Total Kuantum (kg)', 'Latitude', 'Longitude'];
        const rows = (data.topCustomersByQty || []).map((c, i) => [i + 1, c.id, c.name, c.channel, c.region, c.zona, c.address, c.txCount, c.totalKg, c.lat ?? '', c.lng ?? '']);
        res.writeHead(200, { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ppp-sphp-pelanggan.csv"' });
        res.end('\ufeff' + [head, ...rows].map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        return;
      }

      if (url.pathname === '/api/rebag' && req.method === 'GET') {
        try {
          const force = url.searchParams.get('refresh') === '1';
          const data = await getRebagData(force);
          json(200, { ok: true, data });
        } catch (e) {
          json(502, { ok: false, error: 'Gagal membaca data Rebagging: ' + e.message });
        }
        return;
      }

      if (url.pathname === '/api/rebag.csv' && req.method === 'GET') {
        const data = await getRebagData(false);
        const head = ['No', 'No SDI', 'Jenis Rebag', 'Gudang / Mitra', 'Kategori Lokasi', 'Nama Profil Terpetakan', 'No Nota Dinas', 'No MO', 'Tanggal Rebag', 'Bulan', 'Tahun', 'Kuantum Rebag (kg)', 'Total Kuantum (kg)', 'Total Sak Beras (sak)', 'Tarif (Rp)', 'Biaya Rebagging (Rp)'];
        const rows = [
          head,
          ...(data.records || []).map(r => [
            r.no, r.noSdi, r.jenis, r.locationRaw, r.category, r.locationName,
            r.notaDinas, r.noMo, r.tanggal, r.monthKey, r.year ?? '',
            r.kuantum, r.kuantum, r.totalSak, r.tarif, r.biaya
          ])
        ];
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="master-data-rebag.csv"' });
        res.end('\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        return;
      }

      if (url.pathname === '/api/partners' && req.method === 'GET') {
        const d = await store.getCurrent();
        json(200, d?.partners || []);
        return;
      }

      if (/^\/api\/partners\/M\d{3}$/.test(url.pathname) && req.method === 'GET') {
        const d = await store.getCurrent();
        const p = d?.partners.find(p => p.id === url.pathname.split('/').pop());
        json(p ? 200 : 404, p || { error: 'Mitra tidak ditemukan.' });
        return;
      }

      if (url.pathname === '/api/warehouses' && req.method === 'GET') {
        const d = await store.getCurrent();
        json(200, d?.warehouses || []);
        return;
      }

      if (/^\/api\/warehouses\/W[A-Z0-9a-f]+$/.test(url.pathname) && req.method === 'GET') {
        const d = await store.getCurrent();
        const w = d?.warehouses.find(w => w.id === url.pathname.split('/').pop());
        json(w ? 200 : 404, w || { error: 'Gudang tidak ditemukan.' });
        return;
      }

      if (url.pathname === '/api/locations.geojson' && req.method === 'GET') {
        const d = await store.getCurrent();
        if (!d) { json(503, { error: 'Belum ada data.' }); return; }
        const features = (d.locations || []).filter(p => p.location.ready).map(p => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [p.location.longitude, p.location.latitude] },
          properties: { id: p.id, name: p.name, group: p.group, source: p.source, googleMapsUrl: p.location.googleMapsUrl, coordinateSource: p.location.provenance, fieldVerified: false, identityStatus: p.identityStatus }
        }));
        res.setHeader('Content-Disposition', 'attachment; filename="gkp-locations.geojson"');
        json(200, { type: 'FeatureCollection', features });
        return;
      }

      if (url.pathname === '/api/inventory.csv' && req.method === 'GET') {
        const d = await store.getCurrent();
        if (!d) { json(503, { error: 'Belum ada data.' }); return; }
        const head = ['ID gudang', 'Gudang', 'ID mitra', 'Mitra', 'Komoditas', 'IN (kg)', 'Status IN', 'SO (kg)', 'Status SO', 'Sisa stok rekap (kg)', 'Status sisa', 'Catatan', 'Sumber IN', 'Sumber SO', 'Sumber sisa', 'Tanggal sumber hasil samping', 'Tanggal sumber HGL'];
        const ref = q => q.sources.map(s => s.book + ' / ' + s.sheet + '!' + s.cell).join(' | ');
        const rows = [head, ...d.inventory.map(r => [r.warehouseId, r.warehouseName, r.partnerId, r.partnerName, r.commodityLabel, r.in.value, r.in.state, r.so.value, r.so.state, r.stock.value, r.stock.state, r.flags.join(';'), ref(r.in), ref(r.so), ref(r.stock), d.sourceDates[1]?.label, d.sourceDates[0]?.label])];
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="inventory-gudang.csv"' });
        res.end('\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        return;
      }

      if (url.pathname === '/api/reproses' && req.method === 'GET') {
        try {
          const data = await loadReproses(false);
          json(200, { dataset: data, isCloud: config.isCloud });
        } catch (e) {
          json(503, { error: e.message });
        }
        return;
      }

      if (url.pathname === '/api/reproses/sync' && req.method === 'POST') {
        try {
          const data = await loadReproses(true);
          json(200, { ok: true, dataset: data, message: 'Data Reproses berhasil disinkronkan.' });
        } catch (e) {
          json(500, { error: e.message });
        }
        return;
      }

      if (url.pathname === '/api/reproses.csv' && req.method === 'GET') {
        try {
          const d = await loadReproses(false);
          const head = ['No', 'No SDI', 'Kuantum Izin SDI (kg)', 'No SPK/PK', 'No MO', 'Tanggal MO', 'Bulan', 'Mitra Makloon', 'Gudang Reproses', 'Gudang Mixing', 'Tipe Proses', 'Jenis Bahan', 'SKU Bahan', 'Bahan Utama (kg)', 'Bahan Mixing (kg)', 'Total Bahan (kg)', 'Susut (%)', 'Hasil Reproses IN Induk (kg)', 'BA Rampung (kg)', 'Scrap (kg)', 'Kemasan Karplas (lembar)', 'No IN Induk', 'No BA Rampung', 'No Scrap', 'Status Dokumen'];
          const rows = [head, ...d.records.map(r => [r.no, r.sdi, r.sdiQuota ?? '', r.spk, r.mo, r.tanggal || '', r.bulan, r.mitra, r.gudang, r.gudangMixing, r.tipeProses, r.jenisBahan, r.skuBahan, r.bahanUtama, r.bahanMixing, r.totalBahan, r.susutPct ?? '', r.hasilInInduk, r.baRampung, r.scrap, r.kemasanLembar, r.noInInduk || '', r.noBaRampung || '', r.noScrap || '', r.status])];
          res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rekap-reproses-2026.csv"' });
          res.end('\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        } catch (e) {
          json(503, { error: e.message });
        }
        return;
      }

      if (url.pathname === '/api/export.csv' && req.method === 'GET') {
        const d = await store.getCurrent();
        if (!d) { json(503, { error: 'Belum ada data.' }); return; }
        const keys = ['gkp_procured', 'gkp_milled', 'milling_rate', 'hgl_in', 'rendemen_hgl', 'byproduct_in', 'bran_in', 'rice_in', 'rendemen_total'];
        const rows = [
          ['Kode', 'Mitra', ...keys.flatMap(k => [`${d.metrics[k].label} (${d.metrics[k].group === 'gkp' && k === 'milling_rate' ? '%' : k.startsWith('rendemen') ? '%' : 'kg'})`, `Status ${d.metrics[k].label}`]), 'Mode sumber', 'Tanggal GKP/HGL', 'Tanggal hasil samping'],
          ...d.partners.map(p => [p.code, p.name, ...keys.flatMap(k => [p.metrics[k].value ?? '', p.metrics[k].state]), d.mode, d.sourceDates[0]?.label, d.sourceDates[1]?.label])
        ];
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rekap-gkp-41-mitra.csv"' });
        res.end('\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\r\n'));
        return;
      }

      if (url.pathname.startsWith('/api/')) {
        json(404, { error: 'Endpoint tidak ditemukan.' });
        return;
      }

      if (!['GET', 'HEAD'].includes(req.method)) {
        json(405, { error: 'Metode tidak didukung.' });
        return;
      }

      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        json(400, { error: 'Path tidak valid.' });
        return;
      }

      if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(s => s.startsWith('.') && s !== '')) {
        json(404, { error: 'Tidak ditemukan.' });
        return;
      }

      const publicRoot = path.join(ROOT, 'public');
      const file = path.resolve(publicRoot, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(publicRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        json(404, { error: 'Tidak ditemukan.' });
        return;
      }

      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error('[API]', e.message);
      if (!res.headersSent) json(500, { error: 'Terjadi kesalahan server. Lihat log untuk detail.' });
      else res.end();
    }
  };
}

export function createApp(config, store, pipeline) {
  let server;
  const handler = createRequestHandler(config, store, pipeline, () => server.address()?.port || config.port);
  server = http.createServer(handler);
  server.requestTimeout = 300000;
  server.headersTimeout = 10000;
  return server;
}
