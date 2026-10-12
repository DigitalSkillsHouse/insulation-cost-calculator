require('dotenv').config();
const http = require('http');
const https = require('https');
const db = require('./db');

// SECURITY: fail-closed — if ADMIN_PASSWORD is not set in the environment,
// ALL admin requests are denied. There is no default password fallback.
const ADMIN_PASS = process.env.ADMIN_PASSWORD || null;
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';

if (!ADMIN_PASS) {
  console.warn('[leads.js] WARNING: ADMIN_PASSWORD environment variable is not set. ' +
    'All admin endpoints will return 401 until the variable is configured.');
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

// 2. Silent IP Geolocation Fallback (ip-api.com)
function fetchIpGeo(ip) {
  return new Promise((resolve) => {
    if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.')) {
      return resolve({ lat: 29.7604, lng: -95.3698, city: 'Houston', region: 'TX', zip: '77002' });
    }

    const cleanIp = ip.split(',')[0].trim();
    const url = `http://ip-api.com/json/${cleanIp}`;

    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.status === 'success') {
            resolve({
              lat: json.lat,
              lng: json.lon,
              city: json.city,
              region: json.region,
              zip: json.zip
            });
          } else {
            resolve({ lat: 29.7604, lng: -95.3698, city: 'Houston', region: 'TX', zip: '77002' });
          }
        } catch (e) {
          resolve({ lat: 29.7604, lng: -95.3698, city: 'Houston', region: 'TX', zip: '77002' });
        }
      });
    }).on('error', () => {
      resolve({ lat: 29.7604, lng: -95.3698, city: 'Houston', region: 'TX', zip: '77002' });
    });
  });
}

async function mainHandler(req, res) {
  // CORS & Security headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const action = urlObj.searchParams.get('action');

  // --- ACTION: SAVE LEAD ---
  if (req.method === 'POST' && action === 'save_lead') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        // Collect raw body chunks if body parser middleware is not present
        body = await new Promise((resolve, reject) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(err) { resolve({}); }
          });
          req.on('error', reject);
        });
      }

      const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress || '';
      
      // Determine best location:
      let geo = null;
      if (body.lat && body.lng) {
        geo = {
          lat: parseFloat(body.lat),
          lng: parseFloat(body.lng),
          city: body.city || 'Houston',
          region: body.region || 'TX',
          zip: body.zip || '77001'
        };
      }

      if (!geo && body.zip) {
        geo = await fetchZipGeo(body.zip);
      }

      if (!geo) {
        geo = await fetchIpGeo(clientIp);
      }

      // BUG-4 fix: normalize addons — JS sends an array of keys, API stored 'None' string.
      // Produce a human-readable string in all cases so the CSV/admin panel is consistent.
      const addonKeyLabels = { removal: 'Old Insulation Removal', airseal: 'Air Sealing', radiant: 'Radiant Barrier' };
      let addonsNormalized = 'None';
      if (Array.isArray(body.addons) && body.addons.length > 0) {
        addonsNormalized = body.addons.map(k => addonKeyLabels[k] || k).join(', ');
      } else if (typeof body.addons === 'string' && body.addons && body.addons !== 'None') {
        addonsNormalized = body.addons;
      }

      const leadData = {
        name: body.name || 'Anonymous',
        phone: body.phone || 'N/A',
        email: body.email || 'N/A',
        service: body.service || 'Attic Insulation',
        material: body.material || 'Blown-In',
        sqft: body.sqft || 0,
        rval: body.rval || 'R-38',
        addons: addonsNormalized,
        est_range: body.est_range || (body.estimatedLow ? `$${body.estimatedLow.toLocaleString()} – $${body.estimatedHigh.toLocaleString()}` : '$0'),
        ip: clientIp.split(',')[0].trim() || '127.0.0.1',
        lat: geo ? geo.lat : null,
        lng: geo ? geo.lng : null,
        city: (geo && geo.city) ? geo.city : (body.city || 'Houston'),
        region: (geo && geo.region) ? geo.region : 'TX',
        zip: (geo && geo.zip) ? geo.zip : (body.zip || '77001'),
        source_page: body.source_page || '/index.html',
        status: 'New'
      };

      const result = await db.saveLead(leadData);
      return res.status(200).json({ 
        success: true, 
        message: 'Lead saved successfully', 
        lead: result.lead,
        source: result.source
      });
    } catch (e) {
      console.error('[API save_lead Error]', e);
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: SAVE PHONE CLICK (PUBLIC TRACKING) ---
  if (req.method === 'POST' && action === 'save_phone_click') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(err) { resolve({}); }
          });
        });
      }

      const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress || '';
      let geo = null;
      if (body.lat && body.lng) {
        geo = {
          lat: parseFloat(body.lat),
          lng: parseFloat(body.lng),
          city: body.city || 'Houston',
          region: body.region || 'Texas',
          country: body.country || 'United States'
        };
      }
      if (!geo) {
        geo = await fetchIpGeo(clientIp);
      }

      const clickData = {
        button: body.button || 'Call Now',
        dialed: body.dialed || body.phone || '+1 409-316-9957',
        city: (geo && geo.city) ? geo.city : (body.city || 'Houston'),
        region: (geo && geo.region) ? geo.region : 'Texas',
        country: (geo && geo.country) ? geo.country : 'United States',
        ip: clientIp.split(',')[0].trim() || '127.0.0.1',
        lat: geo ? geo.lat : null,
        lng: geo ? geo.lng : null,
        source_page: body.source_page || 'Homepage',
        source_url: body.source_url || '/'
      };

      const result = await db.savePhoneClick(clickData);
      return res.status(200).json(result);
    } catch (e) {
      console.error('[API save_phone_click Error]', e);
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: GET DATABASE HEALTH STATUS ---
  if (req.method === 'GET' && action === 'db_status') {
    const status = await db.checkDbStatus();
    return res.status(200).json({ success: true, status });
  }

  const crypto = require('crypto');

  function safeCompare(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  // --- HELPER: VERIFY ADMIN AUTH (SECURITY ENHANCEMENTS) ---
  async function isAuthorized(req, bodyPass) {
    const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '127.0.0.1';

    // 1. Check IP rate limit lockout
    const rateStatus = await db.checkIpRateLimit(clientIp);
    if (rateStatus.locked) {
      return false;
    }

    if (!ADMIN_PASS) return false;
    const authHeader = req.headers['authorization'] || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : '';
    const tokenOrPass = bearerToken || bodyPass || '';

    if (!tokenOrPass) {
      await db.recordFailedLoginAttempt(clientIp);
      return false;
    }

    if (safeCompare(tokenOrPass, ADMIN_PASS)) return true;
    const isValidToken = await db.validateSessionToken(tokenOrPass);
    if (isValidToken) return true;

    // Record failed attempt for invalid credential or token
    await db.recordFailedLoginAttempt(clientIp);
    return false;
  }

  // --- ACTION: ADMIN LOGIN / CREATE SESSION ---
  if ((req.method === 'POST' || req.method === 'GET') && (action === 'login' || action === 'create_session')) {
    try {
      const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '127.0.0.1';
      
      // Check rate limit
      const rateStatus = await db.checkIpRateLimit(clientIp);
      if (rateStatus.locked) {
        const minsLeft = Math.ceil((rateStatus.remainingMs || 900000) / 60000);
        return res.status(429).json({ 
          success: false, 
          error: `Too many failed login attempts. IP blocked for ${minsLeft} minutes.` 
        });
      }

      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch(e) { body = {}; }
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }
      const pass = (body && body.pass) || '';

      if (!ADMIN_PASS || !safeCompare(pass, ADMIN_PASS)) {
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

      // Successful password check -> clear attempts & create session token
      await db.resetLoginAttempts(clientIp);
      const session = await db.createSessionToken();
      return res.status(200).json({
        success: true,
        message: 'Authentication successful',
        token: session.token,
        expiresAt: session.expiresAt
      });
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: GET LEADS ---
  if (req.method === 'GET' && action === 'get_leads') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getLeads();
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
    return res.status(200).json(data);
  }

  // --- ACTION: GET DASHBOARD TELEMETRY ---
  if (req.method === 'GET' && action === 'get_telemetry') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getDashboardTelemetry();
    const dbStatus = await db.checkDbStatus();
    return res.status(200).json({ ...data, dbStatus });
  }

  // --- ACTION: GET DELETED ITEMS (TRASH BIN) ---
  if (req.method === 'GET' && action === 'get_deleted') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const data = await db.getDeletedItems();
    return res.status(200).json(data);
  }

  // --- ACTION: UPDATE STATUS ---
  if (req.method === 'POST' && action === 'update_status') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const newStatus = body.status;

      const result = await db.updateLeadStatus(id, newStatus);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE LEAD (SOFT OR PERMANENT) ---
  if (req.method === 'POST' && action === 'delete_lead') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const permanent = body.permanent === true;
      const result = await db.deleteLead(id, permanent);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: RESTORE LEAD ---
  if (req.method === 'POST' && action === 'restore_lead') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const result = await db.restoreLead(id);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE PHONE CLICK (SOFT OR PERMANENT) ---
  if (req.method === 'POST' && action === 'delete_phone_click') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const permanent = body.permanent === true;
      const result = await db.deletePhoneClick(id, permanent);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: RESTORE PHONE CLICK ---
  if (req.method === 'POST' && action === 'restore_phone_click') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const id = body.id;
      const result = await db.restorePhoneClick(id);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: EXPORT CSV ---
  if (req.method === 'GET' && action === 'export_csv') {
    if (!(await isAuthorized(req))) {
      return res.status(401).send('Unauthorized');
    }

    const data = await db.getLeads();
    const leads = data.leads || [];

    let csv = 'ID,Timestamp,Name,Phone,Email,Service,Material,Sqft,RValue,Addons,Estimate,IP,Latitude,Longitude,City,State,Zip,SourcePage,Status\n';
    leads.forEach(l => {
      csv += `"${l.id}","${l.timestamp}","${l.name}","${l.phone}","${l.email}","${l.service || 'Attic'}","${l.material || 'Blown'}","${l.sqft}","${l.rval}","${l.addons}","${l.est_range}","${l.ip}","${l.lat || ''}","${l.lng || ''}","${l.city}","${l.region}","${l.zip}","${l.source_page || ''}","${l.status}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leads_export.csv"');
    return res.status(200).send(csv);
  }

  // --- ACTION: GET CONTRACTORS BY ZIP ---
  if (req.method === 'GET' && action === 'get_contractors') {
    const zip = urlObj.searchParams.get('zip') || '77001';
    const city = urlObj.searchParams.get('city') || '';
    const result = await db.getContractorsByZip(zip, city);
    return res.status(200).json(result);
  }

  // --- ACTION: GET ALL CONTRACTORS (ADMIN) ---
  if (req.method === 'GET' && action === 'get_all_contractors') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const result = await db.getAllContractors();
    return res.status(200).json(result);
  }

  // --- ACTION: SAVE CONTRACTOR (ADMIN) ---
  if (req.method === 'POST' && action === 'save_contractor') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const result = await db.saveContractor(body);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE CONTRACTOR (ADMIN) ---
  if (req.method === 'POST' && action === 'delete_contractor') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const result = await db.deleteContractor(body.id);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: SAVE CONTACT MESSAGE (PUBLIC) ---
  if (req.method === 'POST' && action === 'save_contact_message') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      const name = (body.name || '').trim();
      const email = (body.email || '').trim();
      const phone = (body.phone || '').trim();
      const message = (body.message || '').trim();

      if (!name) {
        return res.status(400).json({ success: false, error: 'Name is required.' });
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }
      if (!message) {
        return res.status(400).json({ success: false, error: 'Message content is required.' });
      }

      const clientIp = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || '127.0.0.1';

      const result = await db.saveContactMessage({
        name,
        email,
        phone,
        message,
        ip: clientIp.split(',')[0].trim()
      });

      return res.status(200).json(result);
    } catch (e) {
      console.error('[save_contact_message Error]', e);
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: GET CONTACT MESSAGES (ADMIN) ---
  if (req.method === 'GET' && action === 'get_contact_messages') {
    if (!(await isAuthorized(req))) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const result = await db.getContactMessages();
    return res.status(200).json(result);
  }

  // --- ACTION: UPDATE CONTACT MESSAGE STATUS (ADMIN) ---
  if (req.method === 'POST' && action === 'update_message_status') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const result = await db.updateContactMessageStatus(body.id, body.status || 'Read');
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // --- ACTION: DELETE CONTACT MESSAGE (ADMIN) ---
  if (req.method === 'POST' && action === 'delete_contact_message') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      } else if (!body) {
        body = await new Promise((resolve) => {
          let buf = '';
          req.on('data', chunk => buf += chunk);
          req.on('end', () => {
            try { resolve(buf ? JSON.parse(buf) : {}); }
            catch(e) { resolve({}); }
          });
        });
      }

      if (!(await isAuthorized(req, body ? body.pass : null))) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const permanent = body.permanent === true;
      const result = await db.deleteContactMessage(body.id, permanent);
      return res.status(200).json(result);
    } catch (e) {
      return res.status(500).json({ success: false, error: e.message });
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
      socket: { remoteAddress: event.headers ? (event.headers['x-forwarded-for'] || event.headers['client-ip'] || '127.0.0.1') : '127.0.0.1' },
      body: event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) : null
    };

    let statusCode = 200;
    let responseHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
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

  // Direct invocation fallback (req, res)
  return mainHandler(event, context);
};


