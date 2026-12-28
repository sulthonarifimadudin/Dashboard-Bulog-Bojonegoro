import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function readEnv(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}
export function loadConfig(overrides = {}) {
  const env = { ...readEnv(), ...process.env, ...overrides };
  const isCloud = env.VERCEL === '1' || env.VERCEL === 'true' || env.DEPLOY_ENV === 'cloud';
  const mode = env.DATA_SOURCE || (isCloud ? 'gsheets_live' : 'excel');
  if (!['excel', 'google_sheets', 'gsheets_live'].includes(mode)) throw new Error('DATA_SOURCE harus excel, google_sheets, atau gsheets_live.');
  const port = Number(env.PORT || 5173), interval = Number(env.SYNC_INTERVAL_SECONDS || 60);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT harus 1024–65535.');
  if (!Number.isInteger(interval) || interval < 5 || interval > 86400) throw new Error('SYNC_INTERVAL_SECONDS harus 5–86400.');
  const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, 'config', file), 'utf8'));
  const readOptional = (file, fallback) => {
    const p = path.join(ROOT, 'config', file);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  };
  const mapping = read('source-map.json'), partners = read('partners.json'), optional = read('optional-metrics.json').metrics;
  if (partners.length !== mapping.expectedPartnerCount || new Set(partners.map(p=>p.id)).size !== partners.length) throw new Error('Konfigurasi master mitra tidak valid.');
  for (const [key, m] of Object.entries(optional)) if (m.enabled) {
    if (!m.approved || !m.sheet || !m.range || !m.definition || !m.headerCell || !m.expectedHeader || m.unit !== 'kg' || !['wetty','makloon'].includes(m.book)) throw new Error(`Mapping ${key} belum lengkap/disahkan. Lihat config/optional-metrics.json.`);
    if (!Number.isInteger(m.startRow) || !Number.isInteger(m.endRow) || m.endRow < m.startRow || m.endRow-m.startRow > 5000 || !/^[A-Z]+$/.test(m.nameCol) || !/^[A-Z]+$/.test(m.valueCol)) throw new Error(`Batas baris/kolom ${key} tidak valid.`);
  }
  let users = read('users.json').users || [];
  if (env.USERS_JSON) {
    try { const parsed = JSON.parse(env.USERS_JSON); if (Array.isArray(parsed)) users = parsed; else if (Array.isArray(parsed?.users)) users = parsed.users; } catch { throw new Error('USERS_JSON bukan format JSON yang valid.'); }
  }
  return {
    root: ROOT, isCloud, mode, port, interval, mapping, partners, optional,
    masterSheetId: env.GOOGLE_SHEET_MASTER_ID || '15LouxvUVojPX_j7t1HHFRe6M16IOkKVo2FhHnnP_Ekg',
    rebagSheetId: env.GOOGLE_SHEET_REBAG_ID || '1yUJGLmI-TeDt6tyBdulDEoKYGO6GSjiiq7DUu0MmOhw',
    pengadaanMasterSheetId: env.GOOGLE_SHEET_PENGADAAN_MASTER_ID || '1gkO-xB_n_QQRyMBJN6Jtlfc6ggKn7fP5s5lb3kjZVY0',
    pppSphpSheetId: env.GOOGLE_SHEET_PPP_SPHP_ID || '',
    mapOptions:{tilesEnabled:env.MAP_TILES_ENABLED!=='false',tileUrl:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'},
    locationCache: readOptional('locations.json', { locations: [] }).locations || [], warehouseRegistry: read('warehouses.json'),
    detailChecks: env.ENABLE_DETAIL_CHECKS !== 'false',
    authRequired: env.AUTH_REQUIRED === 'true',
    autoSyncSeconds: Math.max(5, Number(env.AUTO_SYNC_SECONDS || 10)),
    authSecret: env.AUTH_SECRET || 'bulog-gkp-portal-local-secret-2026',
    devAccessKey: env.DEV_ACCESS_KEY || env.DEV_PIN || 'bulog-dev-2026',
    cronSecret: env.CRON_SECRET || '',
    syncSecret: env.SYNC_SECRET || env.CRON_SECRET || '',
    supabaseUrl: env.SUPABASE_URL || '',
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY || '',
    allowedHosts: (env.ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
    users,
    portal: read('portal.json'),
    files: { wetty: path.resolve(ROOT, env.EXCEL_WETTY_PATH || './data/source/wetty.xlsx'), makloon: path.resolve(ROOT, env.EXCEL_MAKLOON_PATH || './data/source/makloon.xlsx') },
    ids: { wetty: env.GOOGLE_SHEET_WETTY_ID || '', makloon: env.GOOGLE_SHEET_MAKLOON_ID || '' },
    credentialPath: path.resolve(ROOT, env.GOOGLE_APPLICATION_CREDENTIALS || './secrets/google-service-account.json'),
    databasePath: path.join(ROOT, 'data/runtime/monitor.sqlite'),
  };
}
export function sourceRequests(config) {
  const { primary, byproducts, hglComparator, detail } = config.mapping;
  const result = { wetty: [], makloon: [] };
  for (const s of [primary, byproducts, hglComparator, config.mapping.profiles].filter(Boolean)) result[s.book].push({ sheet: s.sheet, range: s.range });
  if (config.detailChecks) for (const partner of config.partners) if (partner.detailSheet) for (const range of detail.ranges) result[detail.book].push({ sheet: partner.detailSheet, range });
  for (const m of Object.values(config.optional)) if (m.enabled) result[m.book].push({ sheet: m.sheet, range: m.range });
  for (const k of Object.keys(result)) result[k] = result[k].filter((r,i,arr)=>arr.findIndex(a=>a.sheet===r.sheet&&a.range===r.range)===i);
  return result;
}
