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
const MESSAGES_FILE = path.join(DATA_DIR, 'messages_store.json');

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
  // Full row — used for local JSON fallback store (all columns including deleted/source_page/source_url)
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

  // Supabase insert row — full schema details and migration notes are in docs/supabase_migrations.md
  const supabaseRow = {
    timestamp: row.timestamp,
    name: row.name,
    phone: row.phone,
    email: row.email,
    service: row.service,
    material: row.material,
    sqft: row.sqft,
    rval: row.rval,
    addons: row.addons,
    est_range: row.est_range,
    ip: row.ip,
    lat: row.lat,
    lng: row.lng,
    city: row.city,
    region: row.region,
    zip: row.zip,
    source_page: row.source_page,
    source_url: row.source_url,
    status: row.status
  };

  // Try Supabase insert
  try {
    const { data, error } = await supabase.from('leads').insert([supabaseRow]).select();
    if (!error && data && data.length > 0) {
      // Merge Supabase response with the extra local-only fields so callers see a complete object
      return { success: true, lead: { ...row, id: data[0].id, ...data[0] }, source: 'supabase' };
    }
    // FIX 2: Loud logging — silent fallback masked RLS/permission errors previously
    if (error) {
      console.error('[Supabase Insert ERROR] Code:', error.code, '| Message:', error.message, '| Details:', error.details || '');
    } else {
      console.warn('[Supabase Insert WARNING] Insert returned no rows (data empty/null) — possible RLS SELECT block after insert.');
    }
  } catch (err) {
    console.error('[Supabase Insert EXCEPTION]', err.message || err);
  }

  // Fallback — only reached if Supabase insert+select failed
  console.warn('[DB Fallback] Writing lead to local JSON store. Check Supabase logs if this persists.');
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
  let deletedLeads = [];
  let deletedClicks = [];
  let source = 'fallback';

  if (supabase) {
    try {
      const [leadsRes, clicksRes] = await Promise.all([
        supabase.from('leads').select('*').or('deleted.eq.true,status.eq.Deleted'),
        supabase.from('phone_clicks').select('*').eq('deleted', true)
      ]);

      if (!leadsRes.error && leadsRes.data) {
        deletedLeads = leadsRes.data.map(l => ({ ...l, item_type: 'lead' }));
      }
      if (!clicksRes.error && clicksRes.data) {
        deletedClicks = clicksRes.data.map(c => ({ ...c, item_type: 'phone_click' }));
      }

      if (!leadsRes.error) {
        source = 'supabase';
      }
    } catch (e) {
      console.warn('[getDeletedItems] Supabase query failed, using fallback:', e.message);
    }
  }

  if (source === 'fallback') {
    const allLeads = loadJsonFile(LEADS_FILE);
    const allClicks = loadJsonFile(PHONE_CLICKS_FILE);

    deletedLeads = allLeads.filter(l => l.deleted === true || l.status === 'Deleted').map(l => ({
      ...l,
      item_type: 'lead'
    }));

    deletedClicks = allClicks.filter(c => c.deleted === true).map(c => ({
      ...c,
      item_type: 'phone_click'
    }));
  }

  const combined = [...deletedLeads, ...deletedClicks].sort((a, b) => {
    return new Date(b.deleted_at || b.timestamp || 0) - new Date(a.deleted_at || a.timestamp || 0);
  });

  return {
    success: true,
    source,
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
  let contractorsList = [];
  let source = 'fallback';

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('contractors')
        .select('*')
        .eq('is_active', true)
        .order('id', { ascending: true });

      if (!error && data) {
        contractorsList = data;
        source = 'supabase';
      }
    } catch (e) {
      console.warn('[getContractorsByZip] Supabase query failed, falling back:', e.message);
    }
  }

  if (source === 'fallback') {
    contractorsList = loadFallbackContractors().filter(c => c.is_active !== false);
  }

  const cleanZip = String(zip || '').trim();
  const cleanCity = String(cityName || '').trim().toLowerCase();

  const matched = contractorsList.filter(c => {
    if (c.is_active === false) return false;
    const hasZip = c.zip_codes && c.zip_codes.includes(cleanZip);
    const hasCity = cleanCity && c.city && c.city.toLowerCase() === cleanCity;
    return hasZip || hasCity;
  });

  if (matched.length > 0) {
    return { success: true, source, contractors: matched };
  }

  return { success: true, source, contractors: [] };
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

// ── Session Token & Rate Limit Helper Functions (Security Fix 2, 3 & Fix 4) ──
const memoryRateLimits = new Map();

async function createSessionToken(ttlMs = 2 * 60 * 60 * 1000) {
  const crypto = require('crypto');
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  if (supabase) {
    try {
      const { error } = await supabase.from('admin_sessions').insert([{ token, expires_at: expiresAt }]);
      if (error) {
        console.error('[createSessionToken ERROR]', error.message);
      }
    } catch (e) {
      console.error('[createSessionToken EXCEPTION]', e.message || e);
    }
  }
  return { token, expiresAt };
}

async function validateSessionToken(token) {
  if (!token) return false;

  if (supabase) {
    try {
      const { data, error } = await supabase.from('admin_sessions')
        .select('expires_at')
        .eq('token', token)
        .single();
      if (!error && data && data.expires_at) {
        const expires = new Date(data.expires_at).getTime();
        if (expires > Date.now()) {
          return true;
        }
      }
    } catch (e) {
      console.error('[validateSessionToken EXCEPTION]', e.message || e);
    }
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

// ── Contact Messages Operations ───────────────────────────────────────────
async function saveContactMessage(msg) {
  const row = {
    timestamp: msg.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
    name: (msg.name || 'Anonymous').trim(),
    email: (msg.email || '').trim(),
    phone: (msg.phone || '').trim(),
    message: (msg.message || '').trim(),
    status: 'New',
    deleted: false,
    ip: msg.ip || '127.0.0.1'
  };

  if (supabase) {
    try {
      const { data, error } = await supabase.from('contact_messages').insert([row]).select();
      if (!error && data && data.length > 0) {
        return { success: true, message: data[0], source: 'supabase' };
      }
    } catch (err) {
      console.warn('[saveContactMessage] Supabase insert failed, using fallback:', err.message);
    }
  }

  const fallbackList = loadJsonFile(MESSAGES_FILE);
  const fallbackMsg = { id: msg.id || Date.now(), ...row };
  fallbackList.unshift(fallbackMsg);
  saveJsonFile(MESSAGES_FILE, fallbackList);
  return { success: true, message: fallbackMsg, source: 'fallback' };
}

async function getContactMessages(includeDeleted = false) {
  let messagesList = [];
  let source = 'fallback';

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('contact_messages')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        messagesList = data;
        source = 'supabase';
      } else {
        messagesList = loadJsonFile(MESSAGES_FILE);
      }
    } catch (e) {
      messagesList = loadJsonFile(MESSAGES_FILE);
    }
  } else {
    messagesList = loadJsonFile(MESSAGES_FILE);
  }

  if (!includeDeleted) {
    messagesList = messagesList.filter(m => !m.deleted);
  }

  return {
    success: true,
    source,
    messages: messagesList,
    total: messagesList.length
  };
}

async function updateContactMessageStatus(id, newStatus) {
  if (supabase) {
    try {
      await supabase.from('contact_messages').update({ status: newStatus }).eq('id', id);
    } catch (e) {}
  }

  const list = loadJsonFile(MESSAGES_FILE);
  const item = list.find(m => String(m.id) === String(id));
  if (item) {
    item.status = newStatus;
    saveJsonFile(MESSAGES_FILE, list);
    return { success: true, message: item };
  }
  return { success: true };
}

async function deleteContactMessage(id, permanent = false) {
  if (permanent) {
    if (supabase) {
      try { await supabase.from('contact_messages').delete().eq('id', id); } catch (e) {}
    }
    const list = loadJsonFile(MESSAGES_FILE).filter(m => String(m.id) !== String(id));
    saveJsonFile(MESSAGES_FILE, list);
    return { success: true, permanent: true };
  } else {
    if (supabase) {
      try {
        await supabase.from('contact_messages').update({ deleted: true, deleted_at: new Date().toISOString().replace('T', ' ').substring(0, 19) }).eq('id', id);
      } catch (e) {}
    }
    const list = loadJsonFile(MESSAGES_FILE);
    const item = list.find(m => String(m.id) === String(id));
    if (item) {
      item.deleted = true;
      item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
      saveJsonFile(MESSAGES_FILE, list);
    }
    return { success: true, soft: true };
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
  saveContactMessage,
  getContactMessages,
  updateContactMessageStatus,
  deleteContactMessage,
  createSessionToken,
  validateSessionToken,
  checkIpRateLimit,
  recordFailedLoginAttempt,
  resetLoginAttempts
};
