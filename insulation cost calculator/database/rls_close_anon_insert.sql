-- Phase 1: Close public anon INSERT on lead/telemetry tables.
-- Run in Supabase SQL Editor AFTER deploying client changes that already use /api/leads.
-- Service role (API) bypasses RLS and continues to write.

DROP POLICY IF EXISTS "Allow anonymous insert" ON public.leads;
DROP POLICY IF EXISTS "Allow anonymous insert contact_messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Allow anonymous insert phone_clicks" ON public.phone_clicks;

-- Verify: anon should no longer have INSERT.
-- SELECT * FROM pg_policies WHERE tablename IN ('leads','contact_messages','phone_clicks');
