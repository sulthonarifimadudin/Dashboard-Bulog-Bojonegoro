import { loadConfig } from '../server/config.mjs';
import { SupabaseStore } from '../server/supabaseStore.mjs';
import { Pipeline } from '../server/etl/pipeline.mjs';
import { createRequestHandler } from '../server/http.mjs';

let cachedHandler = null;

function getHandler() {
  if (cachedHandler) return cachedHandler;
  const config = loadConfig({ DEPLOY_ENV: 'cloud' });
  const store = new SupabaseStore({
    url: config.supabaseUrl,
    serviceRoleKey: config.supabaseServiceRoleKey
  });
  const pipeline = new Pipeline(config, store);
  cachedHandler = createRequestHandler(config, store, pipeline);
  return cachedHandler;
}

export default async function handler(req, res) {
  try {
    // Restore original /api/<path> when routed via vercel.json rewrite
    const parsed = new URL(req.url, 'https://localhost');
    const rewrittenPath = parsed.searchParams.get('__path');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${rewrittenPath.replace(/^\/+/, '')}${qs ? '?' + qs : ''}`;
    }

    const appHandler = getHandler();
    await appHandler(req, res);
  } catch (err) {
    console.error('[Vercel API Init]', err?.message || err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        error: err?.message || 'Konfigurasi server Vercel/Supabase belum lengkap.'
      }));
    }
  }
}

