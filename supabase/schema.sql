-- Skema PostgreSQL Supabase untuk GKP Monitor (BULOG KC Bojonegoro)
-- Jalankan sekali di Supabase -> SQL Editor -> New Query -> Run

CREATE TABLE IF NOT EXISTS public.gkp_snapshots (
  id BIGSERIAL PRIMARY KEY,
  content_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.gkp_current_snapshot (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  snapshot_id BIGINT NOT NULL REFERENCES public.gkp_snapshots(id) ON DELETE RESTRICT,
  last_success TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gkp_etl_runs (
  id BIGSERIAL PRIMARY KEY,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  mode TEXT NOT NULL,
  trigger_kind TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT,
  duration_ms INTEGER,
  partner_count INTEGER,
  issue_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_gkp_etl_runs_id_desc ON public.gkp_etl_runs (id DESC);
CREATE INDEX IF NOT EXISTS idx_gkp_snapshots_id_desc ON public.gkp_snapshots (id DESC);

-- Aktifkan RLS agar tabel tidak bisa diakses langsung dari anon/publishable key publik.
-- Backend Vercel memakai SUPABASE_SERVICE_ROLE_KEY (role service_role) yang bypass RLS.
ALTER TABLE public.gkp_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gkp_current_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gkp_etl_runs ENABLE ROW LEVEL SECURITY;

-- Pastikan role service_role memiliki izin penuh ke tabel & sequence (wajib pada Supabase terbaru)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.gkp_snapshots, public.gkp_current_snapshot, public.gkp_etl_runs TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

