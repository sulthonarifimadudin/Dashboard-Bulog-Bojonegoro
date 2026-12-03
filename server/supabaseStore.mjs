/**
 * Zero-dependency Supabase PostgREST Store adapter.
 * Menggantikan SQLite lokal saat berjalan di Vercel / cloud.
 */
export class SupabaseStore {
  constructor({ url, serviceRoleKey }) {
    if (!url || !serviceRoleKey) {
      throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi untuk mode Supabase.');
    }
    this.baseUrl = url.replace(/\/+$/, '') + '/rest/v1';
    this.key = serviceRoleKey;
  }

  async req(pathWithQuery, { method = 'GET', body = null, prefer = null } = {}) {
    const headers = {
      apikey: this.key,
      Accept: 'application/json'
    };
    // New sb_secret_ keys are not JWTs (use apikey only); legacy service_role JWTs use both apikey & Bearer
    if (!this.key.startsWith('sb_')) headers.Authorization = `Bearer ${this.key}`;
    if (body !== null) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;

    const res = await fetch(`${this.baseUrl}/${pathWithQuery}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000)
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Supabase HTTP ${res.status}: ${txt.slice(0, 260)}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async beginRun(mode, trigger) {
    const rows = await this.req('gkp_etl_runs', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        started_at: new Date().toISOString(),
        mode,
        trigger_kind: trigger,
        status: 'running'
      }
    });
    return Number(rows?.[0]?.id || 0);
  }

  async publish(dataset, runId, duration) {
    const time = new Date().toISOString();
    const curRows = await this.req('gkp_current_snapshot?id=eq.1&select=snapshot_id,gkp_snapshots(content_hash)');
    const prevHash = curRows?.[0]?.gkp_snapshots?.content_hash || null;
    const unchanged = prevHash === dataset.contentHash;

    // 1. Upsert snapshot by content_hash (ignore duplicate if unchanged)
    let existing = await this.req(`gkp_snapshots?content_hash=eq.${encodeURIComponent(dataset.contentHash)}&select=id`);
    let snapshotId = existing?.[0]?.id;

    if (!snapshotId) {
      const inserted = await this.req('gkp_snapshots?on_conflict=content_hash', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates,return=representation',
        body: {
          content_hash: dataset.contentHash,
          created_at: time,
          payload: { ...dataset, publishedAt: time }
        }
      });
      snapshotId = inserted?.[0]?.id;
      if (!snapshotId) {
        existing = await this.req(`gkp_snapshots?content_hash=eq.${encodeURIComponent(dataset.contentHash)}&select=id`);
        snapshotId = existing?.[0]?.id;
      }
    }

    if (!snapshotId) throw new Error('Gagal mendapatkan ID snapshot Supabase.');

    // 2. Update pointer current_snapshot (id = 1)
    await this.req('gkp_current_snapshot?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: {
        id: 1,
        snapshot_id: snapshotId,
        last_success: time
      }
    });

    // 3. Update ETL run log
    const status = unchanged ? 'unchanged' : 'published';
    if (runId) {
      await this.req(`gkp_etl_runs?id=eq.${runId}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: {
          finished_at: time,
          status,
          message: unchanged
            ? 'Data tidak berubah; tidak membuat snapshot ganda.'
            : 'Snapshot tervalidasi dipublikasikan ke Supabase.',
          duration_ms: duration,
          partner_count: dataset.partners.length,
          issue_count: dataset.issues.length
        }
      });
    }

    // 4. Best-effort retention cleanup (keep latest 15 snapshots & 150 runs)
    void this.cleanup(snapshotId).catch(() => {});
    return status;
  }

  async cleanup(keepSnapshotId) {
    const snaps = await this.req('gkp_snapshots?select=id&order=id.desc&offset=15&limit=50');
    const oldSnapIds = (snaps || []).map(r => r.id).filter(id => id !== keepSnapshotId);
    if (oldSnapIds.length) {
      await this.req(`gkp_snapshots?id=in.(${oldSnapIds.join(',')})`, { method: 'DELETE', prefer: 'return=minimal' });
    }
    const oldRuns = await this.req('gkp_etl_runs?select=id&order=id.desc&offset=150&limit=100');
    const oldRunIds = (oldRuns || []).map(r => r.id);
    if (oldRunIds.length) {
      await this.req(`gkp_etl_runs?id=in.(${oldRunIds.join(',')})`, { method: 'DELETE', prefer: 'return=minimal' });
    }
  }

  async fail(runId, message, duration) {
    if (!runId) return;
    await this.req(`gkp_etl_runs?id=eq.${runId}`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: {
        finished_at: new Date().toISOString(),
        status: 'failed',
        message: String(message).slice(0, 1000),
        duration_ms: duration
      }
    }).catch(() => {});
  }

  async currentHash() {
    const rows = await this.req('gkp_current_snapshot?id=eq.1&select=gkp_snapshots(content_hash)');
    return rows?.[0]?.gkp_snapshots?.content_hash || null;
  }

  async touchLastSuccess() {
    const time = new Date().toISOString();
    await this.req('gkp_current_snapshot?id=eq.1', {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: { last_success: time }
    });
    return time;
  }

  async getCurrent() {
    const rows = await this.req('gkp_current_snapshot?id=eq.1&select=gkp_snapshots(payload)');
    return rows?.[0]?.gkp_snapshots?.payload || null;
  }

  async lastSuccess() {
    const rows = await this.req('gkp_current_snapshot?id=eq.1&select=last_success');
    return rows?.[0]?.last_success || null;
  }

  async runs() {
    const rows = await this.req('gkp_etl_runs?select=*&order=id.desc&limit=40');
    return Array.isArray(rows) ? rows : [];
  }

  async snapshotCount() {
    const rows = await this.req('gkp_snapshots?select=id');
    return Array.isArray(rows) ? rows.length : 0;
  }

  close() {
    // No persistent socket to close for REST adapter
  }
}

