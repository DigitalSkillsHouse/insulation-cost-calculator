/**
 * Supabase Database Client & Fallback Layer
 * Insulation Cost Advisor
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// SECURITY FIX 2: Pull credentials strictly from process.env — NO hardcoded fallbacks
const SUPABASE_URL = process.env.SUPABASE_URL || null;
const SUPABASE_KEY = process.env.SUPABASE_KEY || null;

let supabase = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false }
  });
} else {
  console.warn('[db.js] WARNING: SUPABASE_URL or SUPABASE_KEY environment variables missing. Supabase database client disabled.');
}

// Fallback file paths
const DATA_DIR = path.join(__dirname, '..', 'data');
const LEADS_FILE = path.join(DATA_DIR, 'leads_store.json');
const PHONE_CLICKS_FILE = path.join(DATA_DIR, 'phone_clicks_store.json');
const CONTRACTORS_FILE = path.join(DATA_DIR, 'contractors_store.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadJsonFile(filePath) {
  try {
    ensureDataDir();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error(`[DB Fallback] Error reading ${filePath}:`, e);
  }
  return [];
}

function saveJsonFile(filePath, data) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error(`[DB Fallback] Error writing ${filePath}:`, e);
  }
}

// ── Check DB status ────────────────────────────────────────────────────────
async function checkDbStatus() {
  try {
    const { data, error } = await supabase.from('leads').select('id').limit(1);
    if (error) {
      return { connected: false, provider: 'supabase', tableExists: false, message: error.message };
    }
    return { connected: true, provider: 'supabase', tableExists: true, message: 'Supabase connected & ready' };
  } catch (e) {
    return { connected: false, provider: 'fallback', tableExists: false, message: e.message };
  }
}

// ── Form Leads Operations ──────────────────────────────────────────────────
async function saveLead(lead) {
  const row = {
    timestamp: lead.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
    name: lead.name || 'Anonymous',
    phone: lead.phone || 'N/A',
    email: lead.email || 'N/A',
    service: lead.service || 'Attic Insulation',
    material: lead.material || 'Blown-In',
    sqft: parseInt(lead.sqft) || 0,
    rval: lead.rval || 'R-38',
    addons: Array.isArray(lead.addons) ? lead.addons.join(', ') : (lead.addons || 'None'),
    est_range: lead.est_range || '$0',
    ip: lead.ip || '127.0.0.1',
    lat: lead.lat ? parseFloat(lead.lat) : null,
    lng: lead.lng ? parseFloat(lead.lng) : null,
    city: lead.city || 'Houston',
    region: lead.region || 'TX',
    zip: lead.zip || '77001',
    source_page: lead.source_page || 'Homepage',
    source_url: lead.source_url || '/',
    status: lead.status || 'New',
    deleted: false
  };

  // Try Supabase insert
  try {
    const { data, error } = await supabase.from('leads').insert([row]).select();
    if (!error && data && data.length > 0) {
      return { success: true, lead: data[0], source: 'supabase' };
    }
  } catch (err) {
    console.error('[Supabase Insert Error]', err);
  }

  // Fallback
  const fallbackLeads = loadJsonFile(LEADS_FILE);
  const fallbackLead = { id: lead.id || Date.now(), ...row };
  fallbackLeads.unshift(fallbackLead);
  saveJsonFile(LEADS_FILE, fallbackLeads);
  return { success: true, lead: fallbackLead, source: 'fallback' };
}

async function getLeads(includeDeleted = false) {
  let leadsList = [];
  let source = 'fallback';

  try {
    const { data, error } = await supabase.from('leads').select('*').order('timestamp', { ascending: false });
    if (!error && data) {
      leadsList = data;
      source = 'supabase';
    } else {
      leadsList = loadJsonFile(LEADS_FILE);
    }
  } catch (err) {
    leadsList = loadJsonFile(LEADS_FILE);
  }

  if (!includeDeleted) {
    leadsList = leadsList.filter(l => !l.deleted && l.status !== 'Deleted');
  }

  const todayStr = new Date().toISOString().substring(0, 10);
  const totalLeads = leadsList.length;
  const todayLeads = leadsList.filter(l => (l.timestamp || '').startsWith(todayStr)).length;
  const pendingLeads = leadsList.filter(l => l.status === 'New').length;

  return {
    success: true,
    source,
    stats: { totalLeads, todayLeads, pendingLeads },
    leads: leadsList
  };
}

async function updateLeadStatus(id, newStatus) {
  try {
    await supabase.from('leads').update({ status: newStatus }).eq('id', id);
  } catch (e) {}

  const list = loadJsonFile(LEADS_FILE);
  const item = list.find(l => String(l.id) === String(id));
  if (item) {
    item.status = newStatus;
    saveJsonFile(LEADS_FILE, list);
    return { success: true, lead: item };
  }
  return { success: true };
}

async function deleteLead(id, permanent = false) {
  if (permanent) {
    try { await supabase.from('leads').delete().eq('id', id); } catch(e) {}
    const list = loadJsonFile(LEADS_FILE).filter(l => String(l.id) !== String(id));
    saveJsonFile(LEADS_FILE, list);
    return { success: true, permanent: true };
  } else {
    // Soft Delete
    try { await supabase.from('leads').update({ deleted: true, status: 'Deleted' }).eq('id', id); } catch(e) {}
    const list = loadJsonFile(LEADS_FILE);
    const item = list.find(l => String(l.id) === String(id));
    if (item) {
      item.deleted = true;
      item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
      saveJsonFile(LEADS_FILE, list);
    }
    return { success: true, soft: true };
  }
}

async function restoreLead(id) {
  try { await supabase.from('leads').update({ deleted: false, status: 'Contacted' }).eq('id', id); } catch(e) {}
  const list = loadJsonFile(LEADS_FILE);
  const item = list.find(l => String(l.id) === String(id));
  if (item) {
    item.deleted = false;
    if (item.status === 'Deleted') item.status = 'Contacted';
    delete item.deleted_at;
    saveJsonFile(LEADS_FILE, list);
    return { success: true, lead: item };
  }
  return { success: true };
}

// ── Phone Clicks Operations ────────────────────────────────────────────────
async function savePhoneClick(click) {
  const row = {
    timestamp: click.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
    button: click.button || 'Call Now',
    dialed: click.dialed || '+1 409-316-9957',
    city: click.city || 'Houston',
    region: click.region || 'Texas',
    country: click.country || 'United States',
    ip: click.ip || '127.0.0.1',
    lat: click.lat ? parseFloat(click.lat) : null,
    lng: click.lng ? parseFloat(click.lng) : null,
    source_page: click.source_page || 'Homepage',
    source_url: click.source_url || '/',
    deleted: false
  };

  try {
    const { data, error } = await supabase.from('phone_clicks').insert([row]).select();
    if (!error && data && data.length > 0) {
      return { success: true, click: data[0], source: 'supabase' };
    }
  } catch (err) {}

  const fallbackClicks = loadJsonFile(PHONE_CLICKS_FILE);
  const fallbackClick = { id: click.id || 'pc_' + Date.now(), ...row };
  fallbackClicks.unshift(fallbackClick);
  saveJsonFile(PHONE_CLICKS_FILE, fallbackClicks);
  return { success: true, click: fallbackClick, source: 'fallback' };
}

async function getPhoneClicks(includeDeleted = false) {
  let clicks = [];
  let source = 'fallback';

  try {
    const { data, error } = await supabase.from('phone_clicks').select('*').order('timestamp', { ascending: false });
    if (!error && data) {
      clicks = data;
      source = 'supabase';
    } else {
      clicks = loadJsonFile(PHONE_CLICKS_FILE);
    }
  } catch (e) {
    clicks = loadJsonFile(PHONE_CLICKS_FILE);
  }

  if (!includeDeleted) {
    clicks = clicks.filter(c => !c.deleted);
  }

  const todayStr = new Date().toISOString().substring(0, 10);
  const totalClicks = clicks.length;
  const todayClicks = clicks.filter(c => (c.timestamp || '').startsWith(todayStr)).length;

  return {
    success: true,
    source,
    stats: { totalClicks, todayClicks },
    clicks
  };
}

async function deletePhoneClick(id, permanent = false) {
  if (permanent) {
    try { await supabase.from('phone_clicks').delete().eq('id', id); } catch(e) {}
    const list = loadJsonFile(PHONE_CLICKS_FILE).filter(c => String(c.id) !== String(id));
    saveJsonFile(PHONE_CLICKS_FILE, list);
    return { success: true, permanent: true };
  } else {
    // Soft Delete
    try { await supabase.from('phone_clicks').update({ deleted: true }).eq('id', id); } catch(e) {}
    const list = loadJsonFile(PHONE_CLICKS_FILE);
    const item = list.find(c => String(c.id) === String(id));
    if (item) {
      item.deleted = true;
      item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
      saveJsonFile(PHONE_CLICKS_FILE, list);
    }
    return { success: true, soft: true };
  }
}

async function restorePhoneClick(id) {
  try { await supabase.from('phone_clicks').update({ deleted: false }).eq('id', id); } catch(e) {}
  const list = loadJsonFile(PHONE_CLICKS_FILE);
  const item = list.find(c => String(c.id) === String(id));
  if (item) {
    item.deleted = false;
    delete item.deleted_at;
    saveJsonFile(PHONE_CLICKS_FILE, list);
    return { success: true, click: item };
  }
  return { success: true };
}

// ── Combined Deleted Items (Bin) ───────────────────────────────────────────
async function getDeletedItems() {
  const allLeads = loadJsonFile(LEADS_FILE);
  const allClicks = loadJsonFile(PHONE_CLICKS_FILE);

  const deletedLeads = allLeads.filter(l => l.deleted === true || l.status === 'Deleted').map(l => ({
    ...l,
    item_type: 'lead'
  }));

  const deletedClicks = allClicks.filter(c => c.deleted === true).map(c => ({
    ...c,
    item_type: 'phone_click'
  }));

  const combined = [...deletedLeads, ...deletedClicks].sort((a, b) => {
    return new Date(b.deleted_at || b.timestamp || 0) - new Date(a.deleted_at || a.timestamp || 0);
  });

  return {
    success: true,
    deletedItems: combined,
    totalDeleted: combined.length
  };
}

// ── Combined Dashboard Telemetry ───────────────────────────────────────────
async function getDashboardTelemetry() {
  const leadsData = await getLeads(false);
  const clicksData = await getPhoneClicks(false);

  const leads = leadsData.leads || [];
  const clicks = clicksData.clicks || [];

  const todayStr = new Date().toISOString().substring(0, 10);
  const todayLeads = leads.filter(l => (l.timestamp || '').startsWith(todayStr)).length;
  const todayClicks = clicks.filter(c => (c.timestamp || '').startsWith(todayStr)).length;
  const todayBoth = todayLeads + todayClicks;

  const totalActivity = leads.length + clicks.length;
  const pendingLeads = leads.filter(l => l.status === 'New').length;

  // Compute Page Breakdown for Forms
  const formPageCounts = {};
  leads.forEach(l => {
    const key = l.source_page || 'Homepage';
    formPageCounts[key] = (formPageCounts[key] || 0) + 1;
  });

  // Compute Page Breakdown for Phone Clicks
  const phonePageCounts = {};
  clicks.forEach(c => {
    const key = c.source_page || 'Homepage';
    phonePageCounts[key] = (phonePageCounts[key] || 0) + 1;
  });

  return {
    success: true,
    stats: {
      totalActivity,
      formLeads: leads.length,
      phoneClicks: clicks.length,
      pendingLeads,
      todayBoth,
      todayLeads,
      todayClicks
    },
    formPageCounts,
    phonePageCounts,
    leads,
    clicks
  };
}

// ── Contractors Operations ────────────────────────────────────────────────
function loadFallbackContractors() {
  return loadJsonFile(CONTRACTORS_FILE);
}

function saveFallbackContractors(contractors) {
  saveJsonFile(CONTRACTORS_FILE, contractors);
}

async function getContractorsByZip(zip, cityName) {
  const fallbackList = loadFallbackContractors();
  const matched = fallbackList.filter(c => 
    c.is_active !== false && 
    (c.zip_codes.includes(zip) || (cityName && c.city && c.city.toLowerCase() === cityName.toLowerCase()))
  );

  if (matched.length > 0) {
    return { success: true, source: 'fallback', contractors: matched };
  }

  if (cityName) {
    return {
      success: true,
      source: 'fallback',
      contractors: [
        {
          id: 101,
          name: `${cityName} Insulation Pros`,
          badge: '✓ Top Rated 2026',
          stars: 4.9,
          reviews: 142,
          desc: `Specializing in blown-in fiberglass, cellulose top-ups, and thorough attic air sealing for ${cityName} homeowners. Active in ZIP ${zip}.`,
          phone: '(409) 316-9957',
          city: cityName,
          zip_codes: zip
        }
      ]
    };
  }

  return { success: true, source: 'fallback', contractors: fallbackList.slice(0, 4) };
}

async function getAllContractors() {
  let contractorsList = [];
  let source = 'fallback';

  try {
    const { data, error } = await supabase.from('contractors').select('*').order('id', { ascending: true });
    if (!error && data && data.length > 0) {
      contractorsList = data;
      source = 'supabase';
    } else {
      contractorsList = loadFallbackContractors();
    }
  } catch (e) {
    contractorsList = loadFallbackContractors();
  }

  return { success: true, source, contractors: contractorsList };
}

async function saveContractor(contractor) {
  const fallbackList = loadFallbackContractors();
  const id = contractor.id || Date.now();
  const index = fallbackList.findIndex(c => String(c.id) === String(id));

  const item = {
    id: parseInt(id),
    name: contractor.name || 'Local Insulation Contractor',
    badge: contractor.badge || '✓ Verified Partner',
    stars: parseFloat(contractor.stars) || 4.8,
    reviews: parseInt(contractor.reviews) || 100,
    desc: contractor.desc || 'Attic insulation and air sealing specialist.',
    phone: contractor.phone || '(409) 316-9957',
    city: contractor.city || 'Houston',
    zip_codes: contractor.zip_codes || '77001',
    is_active: contractor.is_active !== false
  };

  if (index >= 0) {
    fallbackList[index] = item;
  } else {
    fallbackList.unshift(item);
  }

  if (supabase) {
    try {
      if (contractor.id) {
        await supabase.from('contractors').update(item).eq('id', contractor.id);
      } else {
        await supabase.from('contractors').insert([item]);
      }
    } catch(e) {}
  }

  saveFallbackContractors(fallbackList);
  return { success: true, contractor: item, source: 'fallback' };
}

async function deleteContractor(id) {
  if (supabase) {
    try { await supabase.from('contractors').delete().eq('id', id); } catch(e) {}
  }
  const fallbackList = loadFallbackContractors();
  const filtered = fallbackList.filter(c => String(c.id) !== String(id));
  saveFallbackContractors(filtered);
  return { success: true };
}

// ── Session Token & Rate Limit Helper Functions (Security Fix 3 & Fix 4) ──
const memorySessions = new Map();
const memoryRateLimits = new Map();

async function createSessionToken(ttlMs = 2 * 60 * 60 * 1000) {
  const crypto = require('crypto');
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  memorySessions.set(token, new Date(expiresAt).getTime());

  if (supabase) {
    try {
      await supabase.from('admin_sessions').insert([{ token, expires_at: expiresAt }]);
    } catch (e) {}
  }
  return { token, expiresAt };
}

async function validateSessionToken(token) {
  if (!token) return false;

  const now = Date.now();
  if (memorySessions.has(token)) {
    const expires = memorySessions.get(token);
    if (expires > now) return true;
    memorySessions.delete(token);
    return false;
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.from('admin_sessions')
        .select('expires_at')
        .eq('token', token)
        .single();
      if (!error && data && data.expires_at) {
        const expires = new Date(data.expires_at).getTime();
        if (expires > now) {
          memorySessions.set(token, expires);
          return true;
        }
      }
    } catch (e) {}
  }
  return false;
}

async function checkIpRateLimit(ip) {
  const cleanIp = ip ? ip.split(',')[0].trim() : '127.0.0.1';
  const now = Date.now();

  const record = memoryRateLimits.get(cleanIp);
  if (record && record.lockedUntil && record.lockedUntil > now) {
    return { locked: true, remainingMs: record.lockedUntil - now };
  }

  if (supabase) {
    try {
      const { data } = await supabase.from('login_attempts')
        .select('*')
        .eq('ip', cleanIp)
        .single();
      if (data && data.locked_until) {
        const lockTime = new Date(data.locked_until).getTime();
        if (lockTime > now) {
          memoryRateLimits.set(cleanIp, { count: data.attempt_count, lastAttempt: now, lockedUntil: lockTime });
          return { locked: true, remainingMs: lockTime - now };
        }
      }
    } catch (e) {}
  }

  return { locked: false };
}

async function recordFailedLoginAttempt(ip) {
  const cleanIp = ip ? ip.split(',')[0].trim() : '127.0.0.1';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 5;

  let record = memoryRateLimits.get(cleanIp) || { count: 0, lastAttempt: now, lockedUntil: null };

  if (now - record.lastAttempt > windowMs) {
    record.count = 0;
  }

  record.count += 1;
  record.lastAttempt = now;

  if (record.count >= maxAttempts) {
    record.lockedUntil = now + windowMs;
  }

  memoryRateLimits.set(cleanIp, record);

  if (supabase) {
    try {
      await supabase.from('login_attempts').upsert({
        ip: cleanIp,
        attempt_count: record.count,
        last_attempt: new Date(now).toISOString(),
        locked_until: record.lockedUntil ? new Date(record.lockedUntil).toISOString() : null
      });
    } catch (e) {}
  }

  return { locked: record.count >= maxAttempts, attemptsLeft: Math.max(0, maxAttempts - record.count) };
}

async function resetLoginAttempts(ip) {
  const cleanIp = ip ? ip.split(',')[0].trim() : '127.0.0.1';
  memoryRateLimits.delete(cleanIp);
  if (supabase) {
    try {
      await supabase.from('login_attempts').delete().eq('ip', cleanIp);
    } catch (e) {}
  }
}

module.exports = {
  checkDbStatus,
  saveLead,
  getLeads,
  updateLeadStatus,
  deleteLead,
  restoreLead,
  savePhoneClick,
  getPhoneClicks,
  deletePhoneClick,
  restorePhoneClick,
  getDeletedItems,
  getDashboardTelemetry,
  getContractorsByZip,
  getAllContractors,
  saveContractor,
  deleteContractor,
  createSessionToken,
  validateSessionToken,
  checkIpRateLimit,
  recordFailedLoginAttempt,
  resetLoginAttempts
};
