-- ==============================================================================
-- Insulation Cost Advisor — Supabase Database Schema & Seed Data
-- Run this in your Supabase Dashboard: SQL Editor -> New Query -> Run
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. LEADS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leads (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  email VARCHAR(255),
  service VARCHAR(100),
  material VARCHAR(100),
  sqft INTEGER,
  rval VARCHAR(50),
  addons TEXT,
  est_range VARCHAR(100),
  ip VARCHAR(100),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  city VARCHAR(100),
  region VARCHAR(50),
  zip VARCHAR(20),
  status VARCHAR(50) DEFAULT 'New',
  -- FIX: columns added to match db.js row shape (were missing from initial schema)
  deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  source_page VARCHAR(255),
  source_url VARCHAR(500)
);

-- ── Migration: Add missing columns to EXISTING deployed table ────────────────
-- Run these ALTER statements in Supabase SQL Editor if the table already exists.
-- CREATE TABLE IF NOT EXISTS above is a no-op on existing tables.
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS deleted BOOLEAN DEFAULT false;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS source_page VARCHAR(255);
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS source_url VARCHAR(500);
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_leads_timestamp ON public.leads (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_leads_zip ON public.leads (zip);
CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads (status);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous insert" ON public.leads;
DROP POLICY IF EXISTS "Allow anonymous select" ON public.leads;
DROP POLICY IF EXISTS "Allow anonymous update" ON public.leads;
DROP POLICY IF EXISTS "Allow anonymous delete" ON public.leads;

-- SECURITY FIX 1b (Phase 1): Close anon INSERT. All lead writes go through /api/leads (service role).
-- Do NOT recreate an anon INSERT policy. Clients (web/extension/Flutter) must use the API.
DROP POLICY IF EXISTS "Allow anonymous insert" ON public.leads;

-- ------------------------------------------------------------------------------
-- 2. CONTRACTORS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contractors (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  name VARCHAR(255) NOT NULL,
  badge VARCHAR(100) DEFAULT '✓ Verified Partner',
  stars NUMERIC(2,1) DEFAULT 4.8,
  reviews INTEGER DEFAULT 100,
  "desc" TEXT,
  phone VARCHAR(50) DEFAULT '(877) 720-9104',
  city VARCHAR(100) NOT NULL,
  zip_codes TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_contractors_city ON public.contractors (city);
CREATE INDEX IF NOT EXISTS idx_contractors_active ON public.contractors (is_active);

ALTER TABLE public.contractors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous select contractors" ON public.contractors;
DROP POLICY IF EXISTS "Allow admin insert contractors" ON public.contractors;
DROP POLICY IF EXISTS "Allow admin update contractors" ON public.contractors;
DROP POLICY IF EXISTS "Allow admin delete contractors" ON public.contractors;

-- SECURITY FIX 1: Allow public read-only SELECT for contractors (public zip search).
-- INSERT, UPDATE, DELETE policies removed for anon; admin operations route through authenticated API.
CREATE POLICY "Allow anonymous select contractors" ON public.contractors FOR SELECT TO anon, authenticated USING (true);

-- ------------------------------------------------------------------------------
-- 3. ADMIN SESSIONS & RATE LIMIT TABLES (SECURITY FIX 3 & FIX 4)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token VARCHAR(128) PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow service role all admin_sessions" ON public.admin_sessions;
CREATE POLICY "Allow service role all admin_sessions" ON public.admin_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.login_attempts (
  ip VARCHAR(100) PRIMARY KEY,
  attempt_count INTEGER DEFAULT 1,
  last_attempt TIMESTAMPTZ DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow service role all login_attempts" ON public.login_attempts;
CREATE POLICY "Allow service role all login_attempts" ON public.login_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Durable public write rate limits (shared across serverless instances)
CREATE TABLE IF NOT EXISTS public.public_write_limits (
  bucket_key VARCHAR(200) PRIMARY KEY,
  attempt_count INTEGER DEFAULT 1,
  window_start TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.public_write_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow service role all public_write_limits" ON public.public_write_limits;
CREATE POLICY "Allow service role all public_write_limits" ON public.public_write_limits FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. SEED DUMMY CONTRACTORS DATA FOR HOUSTON & METRO CITIES
-- ------------------------------------------------------------------------------
-- Clear existing rows to prevent duplicate entries when re-running
TRUNCATE TABLE public.contractors RESTART IDENTITY;

INSERT INTO public.contractors (name, badge, stars, reviews, "desc", phone, city, zip_codes, is_active) VALUES
('Galveston Bay Insulation Co.', '✓ Verified Partner', 4.9, 142, 'Specializing in blown-in fiberglass, spray foam, and attic air sealing for Galveston Island and coastal homes. Built for gulf humidity.', '(877) 720-9104', 'Galveston', '77550, 77551, 77552, 77553, 77554, 77555, 77556', true),
('USA Insulation Galveston', '✓ Master Installer', 4.8, 118, 'Certified spray foam specialists. Encapsulates roof decks and seals coastal air leaks to reduce summer AC energy bills.', '(877) 720-9104', 'Galveston', '77550, 77551, 77554, 77539, 77568', true),
('Island Thermal Barriers', '✓ Rebate Specialist', 4.9, 96, 'CenterPoint energy rebate partner. Installing radiant barrier shielding and high-density blown insulation in Galveston County.', '(877) 720-9104', 'Galveston', '77550, 77551, 77573, 77510', true),
('Coastal Air Sealing & Insulation', '✓ Eco Partner', 4.7, 84, 'Full attic restoration: old insulation vacuum removal, sanitation, and high-performance cellulose blown-in replacement.', '(877) 720-9104', 'Galveston', '77550, 77552, 77590, 77591', true),
('Gulf Coast Energy Solutions', '✓ Top Rated 2026', 4.8, 79, 'Whole-home insulation experts serving Galveston and surrounding coastal areas with mold-resistant energy barriers.', '(877) 720-9104', 'Galveston', '77550, 77554, 77539', true),

('Houston Insulation Pros', '✓ Top Rated 2026', 4.9, 215, 'Premier attic insulation contractor in Central Houston. Blown fiberglass, air sealing, and radiant barrier installations.', '(877) 720-9104', 'Houston', '77001, 77002, 77003, 77004, 77005, 77006, 77007, 77008, 77009, 77019, 77024, 77056, 77057', true),
('USA Insulation Houston', '✓ Verified Partner', 4.8, 189, 'Closed-cell spray foam specialists for Houston attics, wall cavities, and commercial buildings. Maximum R-value efficiency.', '(877) 720-9104', 'Houston', '77002, 77005, 77007, 77008, 77018, 77027, 77042, 77077, 77079, 77098', true),
('Space City Thermal Solutions', '✓ Rebate Specialist', 4.9, 164, 'Helping Houston homeowners claim utility rebates up to $1,500 on blown-in cellulose and attic air sealing services.', '(877) 720-9104', 'Houston', '77003, 77004, 77006, 77008, 77009, 77011, 77023, 77025, 77030, 77096', true),
('Lone Star Attic & Air Sealing', '✓ Master Installer', 4.7, 112, 'Complete attic cleanup, old insulation removal, rodent decontamination, and R-49 premium fiberglass capping.', '(877) 720-9104', 'Houston', '77007, 77008, 77009, 77014, 77016, 77022, 77038, 77040, 77088, 77090', true),
('Bayou City Eco Insulation', '✓ Eco Partner', 4.8, 98, 'Environmentally friendly insulation options for Greater Houston homes. Chemical-free cellulose and recycled fiberglass.', '(877) 720-9104', 'Houston', '77005, 77019, 77024, 77027, 77030, 77056, 77079, 77096, 77098', true),

('Katy Thermal Masters', '✓ Top Rated 2026', 4.9, 178, 'Top-rated insulation contractors serving Katy, Cinco Ranch, and Fulshear. Blown-in fiberglass, spray foam & radiant barriers.', '(877) 720-9104', 'Katy', '77449, 77450, 77493, 77494, 77441, 77406', true),
('USA Insulation Katy', '✓ Verified Partner', 4.8, 134, 'Whole-home energy containment. Spray foam insulation for new builds, retrofits, and roof deck encapsulation in Katy.', '(877) 720-9104', 'Katy', '77449, 77450, 77493, 77494', true),

('Sugar Land Eco-Insulation', '✓ Top Rated 2026', 4.9, 156, 'Serving Sugar Land, Missouri City, and First Colony. High R-value attic top-ups, thermal camera audits, and air sealing.', '(877) 720-9104', 'Sugar Land', '77478, 77479, 77498, 77459, 77407, 77469', true),

('The Woodlands Air Sealers', '✓ Master Installer', 4.9, 192, 'Specialized attic insulation and duct sealing for homes in The Woodlands, Spring, and Conroe. Extreme summer energy savings.', '(877) 720-9104', 'The Woodlands', '77380, 77381, 77382, 77383, 77384, 77385, 77386, 77388, 77389, 77373, 77379', true),

('Pasadena & Baytown Thermal', '✓ Verified Partner', 4.8, 125, 'Reliable industrial and residential insulation services for Pasadena, Baytown, Deer Park, and La Porte.', '(877) 720-9104', 'Pasadena', '77502, 77503, 77504, 77505, 77506, 77507, 77520, 77521, 77522, 77523, 77536, 77571', true),

('Pearland Attic & Energy Pro', '✓ Rebate Specialist', 4.8, 110, 'Attic insulation, knee-wall sealing, and radiant foil barriers for Pearland, Alvin, and Friendswood homeowners.', '(877) 720-9104', 'Pearland', '77581, 77584, 77588, 77511, 77546', true),

('Cypress Thermal Solutions', '✓ Master Installer', 4.9, 147, 'Custom spray foam and blown-in cellulose insulation for Cypress, Fairfield, and Tomball residential properties.', '(877) 720-9104', 'Cypress', '77429, 77433, 77375, 77377, 77065, 77095', true);

-- ------------------------------------------------------------------------------
-- 4. CONTACT MESSAGES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  timestamp VARCHAR(50),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  message TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'New',
  deleted BOOLEAN DEFAULT false,
  deleted_at VARCHAR(50),
  ip VARCHAR(50)
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_email ON public.contact_messages (email);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON public.contact_messages (status);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous insert contact_messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Allow authenticated select contact_messages" ON public.contact_messages;

-- SECURITY FIX 1b (Phase 1): Close anon INSERT. Contact form writes go through /api/leads (service role).
DROP POLICY IF EXISTS "Allow anonymous insert contact_messages" ON public.contact_messages;

-- ------------------------------------------------------------------------------
-- 5. PHONE CLICKS & TELEMETRY TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.phone_clicks (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  timestamp VARCHAR(50),
  button VARCHAR(255) DEFAULT 'Call Now',
  dialed VARCHAR(50) DEFAULT '+1 877-720-9104',
  city VARCHAR(100),
  region VARCHAR(100),
  country VARCHAR(100),
  ip VARCHAR(100),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  source_page VARCHAR(255),
  source_url VARCHAR(500),
  deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ
);

-- ── Migration: Add missing columns to EXISTING deployed table ────────────────
-- Run these ALTER statements in Supabase SQL Editor if the table already exists.
-- CREATE TABLE IF NOT EXISTS above is a no-op on existing tables.
ALTER TABLE public.phone_clicks ADD COLUMN IF NOT EXISTS deleted BOOLEAN DEFAULT false;
ALTER TABLE public.phone_clicks ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_phone_clicks_created ON public.phone_clicks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_phone_clicks_dialed ON public.phone_clicks (dialed);

ALTER TABLE public.phone_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous insert phone_clicks" ON public.phone_clicks;
DROP POLICY IF EXISTS "Allow anonymous select phone_clicks" ON public.phone_clicks;

-- SECURITY FIX 1b (Phase 1): Close anon INSERT. Phone click writes go through /api/leads (service role).
DROP POLICY IF EXISTS "Allow anonymous insert phone_clicks" ON public.phone_clicks;

-- Verification Query
SELECT count(*) as total_contractors FROM public.contractors;


