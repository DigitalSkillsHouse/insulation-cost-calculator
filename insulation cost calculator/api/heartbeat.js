/**
 * Supabase Keep-Alive Heartbeat Function
 * Prevents Supabase project from automatically pausing due to inactivity.
 */
require('dotenv').config();
const https = require('https');
const { createClient } = require('@supabase/supabase-js');

// SECURITY FIX 2: Pull credentials strictly from process.env — NO hardcoded fallbacks
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

async function pingSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('[heartbeat.js] ERROR: SUPABASE_URL or SUPABASE_KEY environment variables missing.');
    return {
      success: false,
      heartbeat: 'OFFLINE',
      message: 'Database environment variables are not configured.',
      details: { timestamp: new Date().toISOString(), error: 'Missing SUPABASE_URL or SUPABASE_KEY' }
    };
  }
  const results = {
    timestamp: new Date().toISOString(),
    restApi: null,
    authApi: null,
    dbQuery: null
  };

  // 1. Ping Auth API
  try {
    const authStatus = await new Promise((resolve) => {
      https.get(`${SUPABASE_URL}/auth/v1/health`, {
        headers: { 'apikey': SUPABASE_KEY }
      }, (res) => {
        resolve({ status: res.statusCode, ok: res.statusCode === 200 });
      }).on('error', (err) => resolve({ ok: false, error: err.message }));
    });
    results.authApi = authStatus;
  } catch (e) {
    results.authApi = { ok: false, error: e.message };
  }

  // 2. Ping PostgREST API
  try {
    const restStatus = await new Promise((resolve) => {
      https.get(`${SUPABASE_URL}/rest/v1/`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`
        }
      }, (res) => {
        resolve({ status: res.statusCode, ok: res.statusCode < 500 });
      }).on('error', (err) => resolve({ ok: false, error: err.message }));
    });
    results.restApi = restStatus;
  } catch (e) {
    results.restApi = { ok: false, error: e.message };
  }

  // 3. Perform a lightweight database query via Supabase Client
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false }
    });
    const { data, error } = await supabase.from('leads').select('id', { count: 'exact', head: true });
    // FIX 4: Previously "!error || error.code !== 'PGRST301'" — this incorrectly reported ok:true
    // for RLS denial errors (code 42501), because they are simply not PGRST301 (JWT-expired).
    // Correct logic: ok only when there is genuinely NO error.
    const dbOk = !error;
    if (!dbOk) {
      console.error('[Heartbeat dbQuery ERROR] Code:', error.code, '| Message:', error.message);
    }
    results.dbQuery = {
      ok: dbOk,
      code: error ? error.code : '200',
      message: error ? error.message : 'Database touched successfully'
    };
  } catch (e) {
    console.error('[Heartbeat dbQuery EXCEPTION]', e.message || e);
    results.dbQuery = { ok: false, error: e.message };
  }

  const isAlive = results.dbQuery && results.dbQuery.ok;

  return {
    success: true,
    heartbeat: isAlive ? 'ALIVE' : 'DEGRADED',
    message: isAlive
      ? 'Supabase heartbeat sent successfully. Project activity registered.'
      : 'Supabase database query failed or degraded. Project activity not registered.',
    details: results
  };
}

async function mainHandler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Auth: Vercel Cron header ONLY when actually running on Vercel, else require CRON_SECRET.
  // Never trust a spoofable x-vercel-cron header on Netlify/local.
  const cronSecret = process.env.CRON_SECRET || null;
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const onVercel = process.env.VERCEL === '1';
  const isVercelCron = onVercel && !!(req.headers['x-vercel-cron'] || req.headers['X-Vercel-Cron']);
  const bearerOk = !!(cronSecret && authHeader === `Bearer ${cronSecret}`);
  if (!isVercelCron && !bearerOk) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  try {
    const report = await pingSupabase();
    console.log(`[Supabase Heartbeat] Heartbeat fired at ${report.details.timestamp} - Status: ${report.heartbeat}`);
    return res.status(200).json(report);
  } catch (err) {
    console.error('[Supabase Heartbeat Error]', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

// Dual export for Netlify Functions (event, context) + Node/Express (req, res)
module.exports = mainHandler;
module.exports.handler = async function(event, context) {
  if (event && (event.httpMethod || event.path)) {
    const req = {
      method: event.httpMethod || 'GET',
      headers: event.headers || {},
      url: event.path || '/api/heartbeat',
      body: event.body
    };

    let statusCode = 200;
    let responseHeaders = {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Content-Type': 'application/json'
    };
    let responseBody = '';

    const res = {
      setHeader(k, v) { responseHeaders[k] = v; },
      status(code) { statusCode = code; return res; },
      json(obj) {
        responseHeaders['Content-Type'] = 'application/json';
        responseBody = JSON.stringify(obj);
        return res;
      },
      send(data) {
        responseBody = data;
        return res;
      },
      end() { return res; }
    };

    await mainHandler(req, res);

    return {
      statusCode,
      headers: responseHeaders,
      body: responseBody
    };
  }

  return mainHandler(event, context);
};

module.exports.pingSupabase = pingSupabase;
