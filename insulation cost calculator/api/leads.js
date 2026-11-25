require('dotenv').config();
const https = require('https');
const db = require('./db');

// SECURITY: fail-closed — if ADMIN_PASSWORD is not set in the environment,
// ALL admin requests are denied. There is no default password fallback.
const ADMIN_PASS = process.env.ADMIN_PASSWORD || null;
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!ADMIN_PASS) {
  console.warn('[leads.js] WARNING: ADMIN_PASSWORD environment variable is not set. ' +
    'All admin endpoints will return 401 until the variable is configured.');
}

function applyCors(req, res) {
  const origin = req.headers.origin || req.headers.Origin || '';
  const host = req.headers.host || '';
  let allowOrigin = null;

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (host && originHost === host) allowOrigin = origin;
    } catch (_) {}
    if (!allowOrigin && ALLOWED_ORIGINS.includes(origin)) allowOrigin = origin;
  }

  if (allowOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sanitizeText(val, maxLen = 255) {
  return String(val == null ? '' : val)
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeSourcePage(val) {
  const cleaned = sanitizeText(val, 255);
  if (!cleaned) return '/';
  // Keep path-like and short labels only; drop script-ish payloads
  return cleaned.replace(/[^\w\s\-./:,()&+#@]/gi, '').slice(0, 255) || '/';
}

// Client estimates are untrusted: clamp/rebuild a safe display string (no formula injection / absurd values)
function normalizeEstRange(body) {
  const MAX = 5000000;
  let low = Number(body && body.estimatedLow);
  let high = Number(body && body.estimatedHigh);

  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    const raw = String((body && body.est_range) || '').replace(/,/g, '');
    const m = raw.match(/\$?\s*(\d+(?:\.\d+)?)\s*[–\-]\s*\$?\s*(\d+(?:\.\d+)?)/);
    if (m) {
      low = Number(m[1]);
      high = Number(m[2]);
    } else {
      return '$0 (client)';
    }
  }

  low = Math.max(0, Math.min(MAX, Math.round(low)));
  high = Math.max(low, Math.min(MAX, Math.round(high)));
  return `$${low.toLocaleString('en-US')} – $${high.toLocaleString('en-US')} (client)`;
}

function normalizeSqft(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 100000);
}

function getClientIp(req) {
  const h = req.headers || {};
  // Prefer platform-owned identity headers (not client-spoofable first XFF hop)
  const trusted = [
    h['x-nf-client-connection-ip'], // Netlify
    h['x-vercel-forwarded-for'],    // Vercel
    h['cf-connecting-ip'],          // Cloudflare
    h['true-client-ip'],
    h['x-real-ip']
  ];
  for (const value of trusted) {
    const ip = String(value || '').split(',')[0].trim();
    if (ip) return ip;
  }

  // If only X-Forwarded-For exists, use the LAST hop (appended by the edge proxy)
  const xff = String(h['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (xff.length) return xff[xff.length - 1];

  return String(req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '') || '127.0.0.1';
}

// 1. High-Precision US ZIP Code Geocoding (Zippopotam API)
function fetchZipGeo(zip) {
  return new Promise((resolve) => {
    if (!zip || zip.length < 5) return resolve(null);
    const cleanZip = zip.trim().substring(0, 5);
    const url = `https://api.zippopotam.us/us/${cleanZip}`;

    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.places && json.places.length > 0) {
            const place = json.places[0];
            resolve({
              lat: parseFloat(place.latitude),
              lng: parseFloat(place.longitude),
              city: place['place name'],
              region: place['state abbreviation'],
              zip: cleanZip
            });
          } else {
            resolve(null);
          }
        } catch (e) {
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });
}

// 2. Silent IP Geolocation Fallback (HTTPS — ipapi.co)
function fetchIpGeo(ip) {
  const houston = { lat: 29.7604, lng: -95.3698, city: 'Houston', region: 'TX', zip: '77002', country: 'United States' };
  return new Promise((resolve) => {
    if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
      return resolve(houston);
    }

    const cleanIp = ip.split(',')[0].trim().replace(/^::ffff:/, '');
    const url = `https://ipapi.co/${encodeURIComponent(cleanIp)}/json/`;

    https.get(url, { headers: { 'User-Agent': 'insulation-cost-calculator/1.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json && !json.error && json.latitude != null && json.longitude != null) {
            resolve({
              lat: parseFloat(json.latitude),
              lng: parseFloat(json.longitude),
              city: json.city || 'Houston',
              region: json.region_code || json.region || 'TX',
              zip: json.postal || '77002',
              country: json.country_name || 'United States'
            });
          } else {
            resolve(houston);
          }
        } catch (e) {
          resolve(houston);
        }
      });
    }).on('error', () => resolve(houston));
  });
}

// Maximum request-body size: 100 KB is plenty for all JSON payloads,
// while strictly preventing unbounded memory consumption and DoS attacks.
const MAX_BODY_SIZE = 100 * 1024;

async function parseJsonBody(req, maxSize = MAX_BODY_SIZE) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }

  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxSize) {
      const err = new Error('Payload Too Large: Request body exceeds maximum allowed size (100KB)');
      err.status = 413;
      throw err;
    }
    if (!req.body.trim()) {
      return {};
    }
    try {
      return JSON.parse(req.body);
    } catch (e) {
      const err = new Error('Bad Request: Malformed JSON in request body');
      err.status = 400;
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let bytesReceived = 0;
    let buf = '';

    const contentLength = req.headers && req.headers['content-length']
      ? parseInt(req.headers['content-length'], 10)
      : null;

    if (contentLength && contentLength > maxSize) {
      settled = true;
      if (typeof req.destroy === 'function') req.destroy();
      const err = new Error('Payload Too Large: Request body exceeds maximum allowed size (100KB)');
      err.status = 413;
      return reject(err);
    }

    function onData(chunk) {
      if (settled) return;
      bytesReceived += chunk.length;
      if (bytesReceived > maxSize) {
        settled = true;
        cleanup();
        if (typeof req.destroy === 'function') req.destroy();
        else if (typeof req.pause === 'function') req.pause();
        const err = new Error('Payload Too Large: Request body exceeds maximum allowed size (100KB)');
        err.status = 413;
        return reject(err);
      }
      buf += chunk;
    }

    function onEnd() {
      if (settled) return;
      settled = true;
      cleanup();
      if (!buf.trim()) {
        return resolve({});
      }
      try {
        resolve(JSON.parse(buf));
      } catch (e) {
        const err = new Error('Bad Request: Malformed JSON in request body');
        err.status = 400;
        reject(err);
      }
    }

    function onError(err) {
      if (settled) return;
      settled = true;
      cleanup();
      err.status = 400;
      reject(err);
    }

    function cleanup() {
      if (typeof req.removeListener === 'function') {
        req.removeListener('data', onData);
        req.removeListener('end', onEnd);
        req.removeListener('error', onError);
      }
    }

    if (typeof req.on !== 'function') {
      return resolve({});
    }

    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
  });
}

async function mainHandler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const action = urlObj.searchParams.get('action');

  const crypto = require('crypto');

  function safeCompare(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  // --- HELPER: VERIFY ADMIN AUTH (session token only; never raw password) ---
  async function isAuthorized(req, bodyToken) {
    const clientIp = getClientIp(req);

    const rateStatus = await db.checkIpRateLimit(clientIp);
    if (rateStatus.locked) {
      return false;
    }

    if (!ADMIN_PASS) return false;
    const authHeader = req.headers['authorization'] || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : '';
    const token = bearerToken || bodyToken || '';

    if (!token) {
      await db.recordFailedLoginAttempt(clientIp);
      return false;
    }

    // Reject raw password used as a permanent API key
    if (safeCompare(token, ADMIN_PASS)) {
      await db.recordFailedLoginAttempt(clientIp);
      return false;
    }

    const isValidToken = await db.validateSessionToken(token);
    if (isValidToken) return true;

    await db.recordFailedLoginAttempt(clientIp);
    return false;
  }

  // --- ACTION: SAVE LEAD ---
  if (req.method === 'POST' && action === 'save_lead') {
    try {
      const clientIp = getClientIp(req);
      const writeLimit = await db.checkPublicWriteRateLimit(clientIp, 'save_lead');
      if (writeLimit.limited) {
        return res.status(429).json({ success: false, error: 'Too many submissions. Please try again later.' });
      }

      const body = await parseJsonBody(req);

      const rawName = sanitizeText(body.name || '', 120);
      const rawPhone = sanitizeText(body.phone || '', 40);
      const phoneDigits = rawPhone.replace(/\D/g, '');
      const placeholderNames = new Set(['', 'anonymous', 'n/a', 'na', 'none', 'test']);
      const placeholderPhones = new Set(['', 'n/a', 'na', 'none', '0000000000']);
      const nameOk = rawName.length >= 2 && !placeholderNames.has(rawName.toLowerCase());
      const phoneOk = phoneDigits.length >= 7 && !placeholderPhones.has(rawPhone.toLowerCase());

      if (!nameOk || !phoneOk) {
        return res.status(400).json({
          success: false,
          error: !nameOk
            ? 'A valid name is required.'
            : 'A valid phone number is required.'
        });
      }

      // Do not trust client-supplied lat/lng/city — derive from ZIP then IP
      let geo = null;
      if (body.zip) {
        geo = await fetchZipGeo(sanitizeText(body.zip, 20));
      }
      if (!geo) {
        geo = await fetchIpGeo(clientIp);
      }

      const addonKeyLabels = { removal: 'Old Insulation Removal', airseal: 'Air Sealing', radiant: 'Radiant Barrier' };
      let addonsNormalized = 'None';
      if (Array.isArray(body.addons) && body.addons.length > 0) {
        addonsNormalized = body.addons.map(k => addonKeyLabels[k] || sanitizeText(k, 40)).join(', ');
      } else if (typeof body.addons === 'string' && body.addons && body.addons !== 'None') {
        addonsNormalized = sanitizeText(body.addons, 200);
      }

      const leadData = {
        name: rawName,
        phone: rawPhone,
        email: sanitizeText(body.email || 'N/A', 120) || 'N/A',
        service: sanitizeText(body.service || 'Attic Insulation', 100),
        material: sanitizeText(body.material || 'Blown-In', 100),
        sqft: normalizeSqft(body.sqft),
        rval: sanitizeText(body.rval || 'R-38', 50),
        addons: addonsNormalized,
        est_range: sanitizeText(normalizeEstRange(body), 120),
        ip: clientIp,
        lat: geo ? geo.lat : null,
        lng: geo ? geo.lng : null,
        city: (geo && geo.city) ? sanitizeText(geo.city, 100) : sanitizeText(body.city || 'Houston', 100),
        region: (geo && geo.region) ? sanitizeText(geo.region, 50) : 'TX',
        zip: (geo && geo.zip) ? sanitizeText(geo.zip, 20) : sanitizeText(body.zip || '77001', 20),
        source_page: sanitizeSourcePage(body.source_page || '/index.html'),
        source_url: sanitizeSourcePage(body.source_url || '/'),
        status: 'New'
      };

      const result = await db.saveLead(leadData);
      if (!result.success) {
        return res.status(result.status || 503).json({ success: false, error: result.error || 'Save failed' });
      }
      return res.status(200).json({ success: true, message: 'Lead saved successfully' });
    } catch (e) {
      console.error('[API save_lead Error]', e);
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: SAVE PHONE CLICK (PUBLIC TRACKING) ---
  if (req.method === 'POST' && action === 'save_phone_click') {
    try {
      const clientIp = getClientIp(req);
      const writeLimit = await db.checkPublicWriteRateLimit(clientIp, 'save_phone_click');
      if (writeLimit.limited) {
        return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
      }

      const body = await parseJsonBody(req);
      // Do not trust client-supplied geo — derive from IP only
      const geo = await fetchIpGeo(clientIp);

      const clickData = {
        button: sanitizeText(body.button || 'Call Now', 120),
        dialed: sanitizeText(body.dialed || body.phone || '+1 877-720-9104', 40),
        city: sanitizeText((geo && geo.city) || 'Houston', 100),
        region: sanitizeText((geo && geo.region) || 'Texas', 100),
        country: sanitizeText((geo && geo.country) || 'United States', 100),
        ip: clientIp,
        lat: geo ? geo.lat : null,
        lng: geo ? geo.lng : null,
        source_page: sanitizeSourcePage(body.source_page || 'Homepage'),
        source_url: sanitizeSourcePage(body.source_url || '/')
      };

      const result = await db.savePhoneClick(clickData);
      if (!result.success) {
        return res.status(result.status || 503).json({ success: false, error: result.error || 'Save failed' });
      }
      return res.status(200).json({ success: true });
    } catch (e) {
      console.error('[API save_phone_click Error]', e);
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: ADMIN LOGIN / CREATE SESSION ---
  if (req.method === 'POST' && (action === 'login' || action === 'create_session')) {
    try {
      const clientIp = getClientIp(req);

      const rateStatus = await db.checkIpRateLimit(clientIp);
      if (rateStatus.locked) {
        const minsLeft = Math.ceil((rateStatus.remainingMs || 900000) / 60000);
        return res.status(429).json({
          success: false,
          error: `Too many failed login attempts. IP blocked for ${minsLeft} minutes.`
        });
      }

      const body = await parseJsonBody(req);
      const pass = (body && body.pass) || '';
      const user = ((body && (body.user || body.username)) || '').trim();

      const userOk = !!(ADMIN_USER && user && safeCompare(user, ADMIN_USER));
      const passOk = !!(ADMIN_PASS && pass && safeCompare(pass, ADMIN_PASS));
      if (!userOk || !passOk) {
        const failRecord = await db.recordFailedLoginAttempt(clientIp);
        if (failRecord.locked) {
          return res.status(429).json({
            success: false,
            error: 'Too many failed login attempts. IP locked for 15 minutes.'
          });
        }
        return res.status(401).json({
          success: false,
          error: `Invalid credentials. (${failRecord.attemptsLeft} attempts remaining before lockout)`
        });
      }

      await db.resetLoginAttempts(clientIp);
      const session = await db.createSessionToken();
      return res.status(200).json({
        success: true,
        message: 'Authentication successful',
        token: session.token,
        expiresAt: session.expiresAt
      });
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: GET DATABASE HEALTH STATUS (admin only) ---
  if (req.method === 'GET' && action === 'db_status') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const status = await db.checkDbStatus();
    return res.status(200).json({ success: true, status });
  }

  // --- ACTION: GET LEADS ---
  if (req.method === 'GET' && action === 'get_leads') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getLeads();
    if (!data.success) {
      return res.status(data.status || 500).json(data);
    }
    const dbStatus = await db.checkDbStatus();

    return res.status(200).json({
      success: true,
      source: data.source,
      dbStatus,
      stats: data.stats,
      leads: data.leads
    });
  }

  // --- ACTION: GET PHONE CLICKS ---
  if (req.method === 'GET' && action === 'get_phone_clicks') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getPhoneClicks();
    if (!data.success) {
      return res.status(data.status || 500).json(data);
    }
    return res.status(200).json(data);
  }

  // --- ACTION: GET DASHBOARD TELEMETRY ---
  if (req.method === 'GET' && action === 'get_telemetry') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getDashboardTelemetry();
    if (!data.success) {
      return res.status(data.status || 500).json(data);
    }
    const dbStatus = await db.checkDbStatus();
    return res.status(200).json({ ...data, dbStatus });
  }

  // --- ACTION: GET DELETED ITEMS (TRASH BIN) ---
  if (req.method === 'GET' && action === 'get_deleted') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getDeletedItems();
    if (!data.success) {
      return res.status(data.status || 500).json(data);
    }
    return res.status(200).json(data);
  }

  // --- ACTION: UPDATE STATUS ---
  if (req.method === 'POST' && action === 'update_status') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const allowedStatuses = new Set(['New', 'Contacted', 'Closed']);
      const newStatus = String(body.status || '').trim();
      if (!allowedStatuses.has(newStatus)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid status. Allowed values: New, Contacted, Closed.'
        });
      }

      const result = await db.updateLeadStatus(id, newStatus);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE LEAD (SOFT OR PERMANENT) ---
  if (req.method === 'POST' && action === 'delete_lead') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const permanent = body.permanent === true;
      const result = await db.deleteLead(id, permanent);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: RESTORE LEAD ---
  if (req.method === 'POST' && action === 'restore_lead') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const result = await db.restoreLead(id);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE PHONE CLICK (SOFT OR PERMANENT) ---
  if (req.method === 'POST' && action === 'delete_phone_click') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const permanent = body.permanent === true;
      const result = await db.deletePhoneClick(id, permanent);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: RESTORE PHONE CLICK ---
  if (req.method === 'POST' && action === 'restore_phone_click') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const result = await db.restorePhoneClick(id);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: EXPORT CSV ---
  if (req.method === 'GET' && action === 'export_csv') {
    if (!(await isAuthorized(req))) {
      return res.status(401).send('Unauthorized');
    }

    const data = await db.getLeads();
    const leads = data.leads || [];

    function sanitizeCsvField(val) {
      if (val === null || val === undefined) return '""';
      let str = String(val);

      // Defend against CSV formula injection: =, +, -, @, |, %
      // including when preceded by whitespace, tabs, or newlines
      const trimmed = str.trimStart();
      if (trimmed.length > 0) {
        const firstChar = trimmed[0];
        if (['=', '+', '-', '@', '|', '%'].includes(firstChar)) {
          // Allow pure valid numbers starting with - (such as negative geographic coordinates: -95.3698)
          if (!(firstChar === '-' && !isNaN(Number(trimmed)) && !trimmed.includes('0x'))) {
            str = "'" + str;
          }
        } else if (str.startsWith('\t') || str.startsWith('\r')) {
          str = "'" + str;
        }
      }

      // RFC 4180: escape internal double quotes by doubling them
      str = str.replace(/"/g, '""');

      return `"${str}"`;
    }

    const headers = ['ID','Timestamp','Name','Phone','Email','Service','Material','Sqft','RValue','Addons','Estimate','IP','Latitude','Longitude','City','State','Zip','SourcePage','Status'];
    let csv = headers.join(',') + '\n';

    leads.forEach(l => {
      const row = [
        l.id,
        l.timestamp,
        l.name,
        l.phone,
        l.email,
        l.service || 'Attic',
        l.material || 'Blown',
        l.sqft,
        l.rval,
        l.addons,
        l.est_range,
        l.ip,
        l.lat || '',
        l.lng || '',
        l.city,
        l.region,
        l.zip,
        l.source_page || '',
        l.status
      ];
      csv += row.map(sanitizeCsvField).join(',') + '\n';
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leads_export.csv"');
    return res.status(200).send(csv);
  }

  // --- ACTION: GET CONTRACTORS BY ZIP ---
  if (req.method === 'GET' && action === 'get_contractors') {
    const rawZip = urlObj.searchParams.get('zip') || '';
    const zip = String(rawZip).trim() || '77001';
    const city = sanitizeText(urlObj.searchParams.get('city') || '', 100);
    // Reject whitespace-only / empty after trim (defaults to 77001 above)
    if (!/^\d{5}(-\d{4})?$/.test(zip) && !city) {
      return res.status(200).json({ success: true, contractors: [] });
    }
    const result = await db.getContractorsByZip(zip, city);
    return res.status(200).json(result);
  }

  // --- ACTION: GET ALL CONTRACTORS (ADMIN) ---
  if (req.method === 'GET' && action === 'get_all_contractors') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const result = await db.getAllContractors();
    if (!result.success) {
      return res.status(result.status || 500).json(result);
    }
    return res.status(200).json(result);
  }

  // --- ACTION: SAVE CONTRACTOR (ADMIN) ---
  if (req.method === 'POST' && action === 'save_contractor') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const result = await db.saveContractor(body);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE CONTRACTOR (ADMIN) ---
  if (req.method === 'POST' && action === 'delete_contractor') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const result = await db.deleteContractor(body.id);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: SAVE CONTACT MESSAGE (PUBLIC) ---
  if (req.method === 'POST' && action === 'save_contact_message') {
    try {
      const clientIp = getClientIp(req);
      const writeLimit = await db.checkPublicWriteRateLimit(clientIp, 'save_contact_message');
      if (writeLimit.limited) {
        return res.status(429).json({ success: false, error: 'Too many submissions. Please try again later.' });
      }

      const body = await parseJsonBody(req);

      const name = sanitizeText(body.name || '', 120);
      const email = sanitizeText(body.email || '', 120);
      const phone = sanitizeText(body.phone || '', 40);
      const message = sanitizeText(body.message || '', 5000);

      if (!name) {
        return res.status(400).json({ success: false, error: 'Name is required.' });
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }
      if (!message) {
        return res.status(400).json({ success: false, error: 'Message content is required.' });
      }

      const result = await db.saveContactMessage({
        name,
        email,
        phone,
        message,
        ip: clientIp
      });
      if (!result.success) {
        return res.status(result.status || 503).json({ success: false, error: result.error || 'Save failed' });
      }
      return res.status(200).json({ success: true });
    } catch (e) {
      console.error('[save_contact_message Error]', e);
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: GET CONTACT MESSAGES (ADMIN) ---
  if (req.method === 'GET' && action === 'get_contact_messages') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const result = await db.getContactMessages();
    if (!result.success) {
      return res.status(result.status || 500).json(result);
    }
    return res.status(200).json(result);
  }

  // --- ACTION: UPDATE CONTACT MESSAGE STATUS (ADMIN) ---
  if (req.method === 'POST' && action === 'update_message_status') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const allowedMessageStatuses = new Set(['New', 'Read', 'Replied']);
      const messageStatus = String(body.status || 'Read').trim();
      if (!allowedMessageStatuses.has(messageStatus)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid status. Allowed values: New, Read, Replied.'
        });
      }

      const result = await db.updateContactMessageStatus(body.id, messageStatus);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE CONTACT MESSAGE (ADMIN) ---
  if (req.method === 'POST' && action === 'delete_contact_message') {
    try {
      const body = await parseJsonBody(req);

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const permanent = body.permanent === true;
      const result = await db.deleteContactMessage(body.id, permanent);
      if (!result.success) {
        return res.status(result.status || 500).json(result);
      }
      return res.status(200).json(result);
    } catch (e) {
      return res.status(e.status || 500).json({ success: false, error: e.message });
    }
  }

  return res.status(400).json({ success: false, error: 'Invalid action or method' });
}

// Dual export for Netlify Functions (event, context) + Node/Express (req, res)
module.exports = mainHandler;
module.exports.handler = async function(event, context) {
  // Netlify Function event signature check
  if (event && (event.httpMethod || event.path)) {
    const rawQuery = event.queryStringParameters 
      ? '?' + new URLSearchParams(event.queryStringParameters).toString() 
      : '';
    const req = {
      method: event.httpMethod || 'GET',
      headers: event.headers || {},
      url: (event.path || '/api/leads') + rawQuery,
      socket: {
        remoteAddress: event.headers
          ? (event.headers['x-nf-client-connection-ip'] || event.headers['x-real-ip'] || event.headers['client-ip'] || '127.0.0.1')
          : '127.0.0.1'
      },
      body: event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) : null
    };

    let statusCode = 200;
    let responseHeaders = {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };
    let responseBody = '';

    const res = {
      setHeader(k, v) { responseHeaders[k] = v; },
      getHeader(k) { return responseHeaders[k]; },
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

  // Direct invocation fallback (req, res)
  return mainHandler(event, context);
};


