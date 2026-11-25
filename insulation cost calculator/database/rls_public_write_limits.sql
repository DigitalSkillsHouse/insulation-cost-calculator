-- Phase 3: Durable public write rate-limit table (run in Supabase SQL Editor)
CREATE TABLE IF NOT EXISTS public.public_write_limits (
  bucket_key VARCHAR(200) PRIMARY KEY,
  attempt_count INTEGER DEFAULT 1,
  window_start TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.public_write_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow service role all public_write_limits" ON public.public_write_limits;
CREATE POLICY "Allow service role all public_write_limits" ON public.public_write_limits FOR ALL TO service_role USING (true) WITH CHECK (true);
