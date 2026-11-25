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

// Fallback file paths (stored privately inside api/data/ to prevent public static exposure)
const DATA_DIR = fs.existsSync(path.join(__dirname, 'data'))
  ? path.join(__dirname, 'data')
  : (fs.existsSync(path.join(__dirname, '..', 'data')) ? path.join(__dirname, '..', 'data') : path.join(__dirname, 'data'));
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

function isProductionServerless() {
  if (process.env.VERCEL_ENV === 'production') return true;
  if (process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'development') return true;
  if (process.env.NETLIFY === 'true' && !process.env.NETLIFY_DEV) return true;
  if (process.env.NODE_ENV === 'production') return true;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.NETLIFY_DEV) return true;
  return false;
}

function saveJsonFile(filePath, data) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error(`[DB Fallback] Error writing ${filePath}:`, e);
    return false;
  }
}

// ── Check DB status ────────────────────────────────────────────────────────
async function checkDbStatus() {
  if (!supabase) {
    return { connected: false, provider: 'fallback', tableExists: false, message: 'Supabase client not configured (missing URL or KEY)' };
  }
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

  // 1. Try Supabase insert if client exists
  if (supabase) {
    try {
      const { data, error } = await supabase.from('leads').insert([supabaseRow]).select();
      if (!error) {
        // Successful insert! If RLS restricts SELECT, data may be empty, but row was inserted
        const returnedLead = (data && data.length > 0) ? data[0] : {};
        return {
          success: true,
          lead: { ...row, id: returnedLead.id || null, ...returnedLead },
          source: 'supabase'
        };
      }
      console.error('[Supabase Insert ERROR] Code:', error.code, '| Message:', error.message, '| Details:', error.details || '');
    } catch (err) {
      console.error('[Supabase Insert EXCEPTION]', err.message || err);
    }
  }

  // 2. In serverless production environments, local JSON is not durable storage
  if (isProductionServerless()) {
    return {
      success: false,
      error: 'Database service unavailable: failed to persist lead.',
      status: 503
    };
  }

  // 3. Local development fallback (only if write actually succeeds)
  console.warn('[DB Fallback] Writing lead to local JSON store.');
  const fallbackLeads = loadJsonFile(LEADS_FILE);
  const fallbackLead = { id: lead.id || Date.now(), ...row };
  fallbackLeads.unshift(fallbackLead);
  const saved = saveJsonFile(LEADS_FILE, fallbackLeads);
  if (!saved) {
    return {
      success: false,
      error: 'Failed to persist lead to local storage.',
      status: 500
    };
  }
  return { success: true, lead: fallbackLead, source: 'fallback' };
}

async function getLeads(includeDeleted = false) {
  let leadsList = [];
  let source = 'fallback';

  if (supabase) {
    try {
      const { data, error } = await supabase.from('leads').select('*').order('timestamp', { ascending: false });
      if (error) {
        console.error('[getLeads ERROR] Supabase query failed:', error.message);
        if (isProductionServerless()) {
          return {
            success: false,
            error: 'Database service unavailable: failed to retrieve leads.',
            status: 503
          };
        }
        leadsList = loadJsonFile(LEADS_FILE);
      } else {
        leadsList = data || [];
        source = 'supabase';
      }
    } catch (err) {
      console.error('[getLeads EXCEPTION]', err.message || err);
      if (isProductionServerless()) {
        return {
          success: false,
          error: 'Database service unavailable: failed to retrieve leads.',
          status: 503
        };
      }
      leadsList = loadJsonFile(LEADS_FILE);
    }
  } else {
    if (isProductionServerless()) {
      return {
        success: false,
        error: 'Database service unavailable: Supabase client not configured.',
        status: 503
      };
    }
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
  if (supabase) {
    try {
      const { data, error } = await supabase.from('leads').update({ status: newStatus }).eq('id', id).select();
      if (!error) {
        if (!data || data.length === 0) {
          return { success: false, error: 'Lead not found.', status: 404 };
        }
        return { success: true, lead: data[0], source: 'supabase' };
      }
      console.error('[Supabase updateLeadStatus ERROR]', error.message);
    } catch (e) {
      console.error('[Supabase updateLeadStatus EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to update lead status.', status: 503 };
  }

  const list = loadJsonFile(LEADS_FILE);
  const item = list.find(l => String(l.id) === String(id));
  if (item) {
    item.status = newStatus;
    const saved = saveJsonFile(LEADS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, lead: item, source: 'fallback' };
  }
  return { success: false, error: 'Lead not found.', status: 404 };
}

async function deleteLead(id, permanent = false) {
  if (supabase) {
    try {
      if (permanent) {
        const { data, error } = await supabase.from('leads').delete().eq('id', id).select();
        if (!error) {
          if (!data || data.length === 0) {
            return { success: false, error: 'Lead not found.', status: 404 };
          }
          return { success: true, permanent: true, source: 'supabase' };
        }
        console.error('[Supabase deleteLead permanent ERROR]', error.message);
      } else {
        const { data, error } = await supabase.from('leads').update({ deleted: true, status: 'Deleted', deleted_at: new Date().toISOString() }).eq('id', id).select();
        if (!error) {
          if (!data || data.length === 0) {
            return { success: false, error: 'Lead not found.', status: 404 };
          }
          return { success: true, soft: true, source: 'supabase' };
        }
        console.error('[Supabase deleteLead soft ERROR]', error.message);
      }
    } catch (e) {
      console.error('[Supabase deleteLead EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to delete lead.', status: 503 };
  }

  if (permanent) {
    const list = loadJsonFile(LEADS_FILE).filter(l => String(l.id) !== String(id));
    const saved = saveJsonFile(LEADS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, permanent: true, source: 'fallback' };
  } else {
    const list = loadJsonFile(LEADS_FILE);
    const item = list.find(l => String(l.id) === String(id));
    if (!item) {
      return { success: false, error: 'Lead not found.', status: 404 };
    }
    item.deleted = true;
    item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const saved = saveJsonFile(LEADS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, soft: true, source: 'fallback' };
  }
}

async function restoreLead(id) {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('leads').update({ deleted: false, status: 'Contacted', deleted_at: null }).eq('id', id).select();
      if (!error) {
        if (!data || data.length === 0) {
          return { success: false, error: 'Lead not found.', status: 404 };
        }
        return { success: true, lead: data[0], source: 'supabase' };
      }
      console.error('[Supabase restoreLead ERROR]', error.message);
    } catch (e) {
      console.error('[Supabase restoreLead EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to restore lead.', status: 503 };
  }

  const list = loadJsonFile(LEADS_FILE);
  const item = list.find(l => String(l.id) === String(id));
  if (item) {
    item.deleted = false;
    if (item.status === 'Deleted') item.status = 'Contacted';
    delete item.deleted_at;
    const saved = saveJsonFile(LEADS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, lead: item, source: 'fallback' };
  }
  return { success: false, error: 'Lead not found.', status: 404 };
}

// ── Phone Clicks Operations ────────────────────────────────────────────────
async function savePhoneClick(click) {
  const row = {
    timestamp: click.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
    button: click.button || 'Call Now',
    dialed: click.dialed || '+1 877-720-9104',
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

  if (supabase) {
    try {
      const { data, error } = await supabase.from('phone_clicks').insert([row]).select();
      if (!error) {
        const returnedClick = (data && data.length > 0) ? data[0] : row;
        return { success: true, click: returnedClick, source: 'supabase' };
      }
      console.error('[Supabase savePhoneClick ERROR] Code:', error.code, '| Message:', error.message);
    } catch (err) {
      console.error('[Supabase savePhoneClick EXCEPTION]', err.message || err);
    }
  }

  if (isProductionServerless()) {
    return {
      success: false,
      error: 'Database service unavailable: failed to record phone click.',
      status: 503
    };
  }

  const fallbackClicks = loadJsonFile(PHONE_CLICKS_FILE);
  const fallbackClick = { id: click.id || 'pc_' + Date.now(), ...row };
  fallbackClicks.unshift(fallbackClick);
  const saved = saveJsonFile(PHONE_CLICKS_FILE, fallbackClicks);
  if (!saved) {
    return {
      success: false,
      error: 'Failed to record phone click in fallback storage.',
      status: 500
    };
  }
  return { success: true, click: fallbackClick, source: 'fallback' };
}

async function getPhoneClicks(includeDeleted = false) {
  let clicks = [];
  let source = 'fallback';

  if (supabase) {
    try {
      const { data, error } = await supabase.from('phone_clicks').select('*').order('timestamp', { ascending: false });
      if (error) {
        console.error('[getPhoneClicks ERROR] Supabase query failed:', error.message);
        if (isProductionServerless()) {
          return {
            success: false,
            error: 'Database service unavailable: failed to retrieve phone clicks.',
            status: 503
          };
        }
        clicks = loadJsonFile(PHONE_CLICKS_FILE);
      } else {
        clicks = data || [];
        source = 'supabase';
      }
    } catch (e) {
      console.error('[getPhoneClicks EXCEPTION]', e.message || e);
      if (isProductionServerless()) {
        return {
          success: false,
          error: 'Database service unavailable: failed to retrieve phone clicks.',
          status: 503
        };
      }
      clicks = loadJsonFile(PHONE_CLICKS_FILE);
    }
  } else {
    if (isProductionServerless()) {
      return {
        success: false,
        error: 'Database service unavailable: Supabase client not configured.',
        status: 503
      };
    }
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
  if (supabase) {
    try {
      if (permanent) {
        const { error } = await supabase.from('phone_clicks').delete().eq('id', id);
        if (!error) return { success: true, permanent: true, source: 'supabase' };
        console.error('[Supabase deletePhoneClick permanent ERROR]', error.message);
      } else {
        const { data, error } = await supabase.from('phone_clicks').update({ deleted: true, deleted_at: new Date().toISOString() }).eq('id', id).select();
        if (!error) {
          if (!data || data.length === 0) {
            return { success: false, error: 'Phone click not found.', status: 404 };
          }
          return { success: true, soft: true, source: 'supabase' };
        }
        console.error('[Supabase deletePhoneClick soft ERROR]', error.message);
      }
    } catch (e) {
      console.error('[Supabase deletePhoneClick EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to delete phone click.', status: 503 };
  }

  if (permanent) {
    const list = loadJsonFile(PHONE_CLICKS_FILE).filter(c => String(c.id) !== String(id));
    const saved = saveJsonFile(PHONE_CLICKS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, permanent: true, source: 'fallback' };
  } else {
    const list = loadJsonFile(PHONE_CLICKS_FILE);
    const item = list.find(c => String(c.id) === String(id));
    if (item) {
      item.deleted = true;
      item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const saved = saveJsonFile(PHONE_CLICKS_FILE, list);
      if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    }
    return { success: true, soft: true, source: 'fallback' };
  }
}

async function restorePhoneClick(id) {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('phone_clicks').update({ deleted: false, deleted_at: null }).eq('id', id).select();
      if (!error) {
        if (!data || data.length === 0) {
          return { success: false, error: 'Phone click not found.', status: 404 };
        }
        return { success: true, click: data[0], source: 'supabase' };
      }
      console.error('[Supabase restorePhoneClick ERROR]', error.message);
    } catch (e) {
      console.error('[Supabase restorePhoneClick EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to restore phone click.', status: 503 };
  }

  const list = loadJsonFile(PHONE_CLICKS_FILE);
  const item = list.find(c => String(c.id) === String(id));
  if (item) {
    item.deleted = false;
    delete item.deleted_at;
    const saved = saveJsonFile(PHONE_CLICKS_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, click: item, source: 'fallback' };
  }
  return { success: false, error: 'Phone click not found.', status: 404 };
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

      if (leadsRes.error || clicksRes.error) {
        const errMsg = (leadsRes.error && leadsRes.error.message) || (clicksRes.error && clicksRes.error.message);
        console.error('[getDeletedItems ERROR] Supabase query failed:', errMsg);
        if (isProductionServerless()) {
          return {
            success: false,
            error: 'Database service unavailable: failed to retrieve deleted items.',
            status: 503
          };
        }
      } else {
        deletedLeads = (leadsRes.data || []).map(l => ({ ...l, item_type: 'lead' }));
        deletedClicks = (clicksRes.data || []).map(c => ({ ...c, item_type: 'phone_click' }));
        source = 'supabase';
      }
    } catch (e) {
      console.error('[getDeletedItems EXCEPTION]', e.message || e);
      if (isProductionServerless()) {
        return {
          success: false,
          error: 'Database service unavailable: failed to retrieve deleted items.',
          status: 503
        };
      }
    }
  } else {
    if (isProductionServerless()) {
      return {
        success: false,
        error: 'Database service unavailable: Supabase client not configured.',
        status: 503
      };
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
  const [leadsData, clicksData] = await Promise.all([
    getLeads(false),
    getPhoneClicks(false)
  ]);

  if (!leadsData.success) {
    return leadsData;
  }
  if (!clicksData.success) {
    return clicksData;
  }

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

  // Never match on empty ZIP: String.includes('') is true for every string.
  if (!cleanZip && !cleanCity) {
    return { success: true, source, contractors: [] };
  }

  const matched = contractorsList.filter(c => {
    if (c.is_active === false) return false;
    const zipTokens = String(c.zip_codes || '')
      .split(/[,\s]+/)
      .map((z) => z.trim())
      .filter(Boolean);
    const hasZip = !!(cleanZip && zipTokens.includes(cleanZip));
    const hasCity = !!(cleanCity && c.city && c.city.toLowerCase() === cleanCity);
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

  if (supabase) {
    try {
      const { data, error } = await supabase.from('contractors').select('*').order('id', { ascending: true });
      if (error) {
        console.error('[getAllContractors ERROR] Supabase query failed:', error.message);
        if (isProductionServerless()) {
          return {
            success: false,
            error: 'Database service unavailable: failed to retrieve contractors.',
            status: 503
          };
        }
        contractorsList = loadFallbackContractors();
      } else {
        contractorsList = data || [];
        source = 'supabase';
      }
    } catch (e) {
      console.error('[getAllContractors EXCEPTION]', e.message || e);
      if (isProductionServerless()) {
        return {
          success: false,
          error: 'Database service unavailable: failed to retrieve contractors.',
          status: 503
        };
      }
      contractorsList = loadFallbackContractors();
    }
  } else {
    if (isProductionServerless()) {
      return {
        success: false,
        error: 'Database service unavailable: Supabase client not configured.',
        status: 503
      };
    }
    contractorsList = loadFallbackContractors();
  }

  return { success: true, source, contractors: contractorsList };
}

function sanitizeContractorField(val, maxLen = 255) {
  return String(val == null ? '' : val)
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

async function saveContractor(contractor) {
  const id = contractor.id || Date.now();

  const item = {
    id: parseInt(id),
    name: sanitizeContractorField(contractor.name || 'Local Insulation Contractor', 120) || 'Local Insulation Contractor',
    badge: sanitizeContractorField(contractor.badge || '✓ Verified Partner', 100) || '✓ Verified Partner',
    stars: Math.min(5, Math.max(0, parseFloat(contractor.stars) || 4.8)),
    reviews: Math.max(0, parseInt(contractor.reviews, 10) || 100),
    desc: sanitizeContractorField(contractor.desc || 'Attic insulation and air sealing specialist.', 500) || 'Attic insulation and air sealing specialist.',
    phone: sanitizeContractorField(contractor.phone || '(877) 720-9104', 40) || '(877) 720-9104',
    city: sanitizeContractorField(contractor.city || 'Houston', 100) || 'Houston',
    zip_codes: sanitizeContractorField(contractor.zip_codes || '77001', 500) || '77001',
    is_active: contractor.is_active !== false
  };

  if (supabase) {
    try {
      if (contractor.id) {
        const { data, error } = await supabase.from('contractors').update(item).eq('id', contractor.id).select();
        if (!error) {
          if (!data || data.length === 0) {
            return { success: false, error: 'Contractor not found.', status: 404 };
          }
          return { success: true, contractor: data[0], source: 'supabase' };
        }
        console.error('[Supabase saveContractor update ERROR]', error.message);
      } else {
        const { data, error } = await supabase.from('contractors').insert([item]).select();
        if (!error) {
          const inserted = (data && data.length > 0) ? data[0] : item;
          return { success: true, contractor: inserted, source: 'supabase' };
        }
        console.error('[Supabase saveContractor insert ERROR]', error.message);
      }
    } catch(e) {
      console.error('[Supabase saveContractor EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to save contractor.', status: 503 };
  }

  const fallbackList = loadFallbackContractors();
  const index = fallbackList.findIndex(c => String(c.id) === String(id));
  if (index >= 0) {
    fallbackList[index] = item;
  } else {
    fallbackList.unshift(item);
  }

  const saved = saveFallbackContractors(fallbackList);
  if (!saved) return { success: false, error: 'Failed to save contractor to local storage.', status: 500 };
  return { success: true, contractor: item, source: 'fallback' };
}

async function deleteContractor(id) {
  if (supabase) {
    try {
      const { error } = await supabase.from('contractors').delete().eq('id', id);
      if (!error) return { success: true, source: 'supabase' };
      console.error('[Supabase deleteContractor ERROR]', error.message);
    } catch(e) {
      console.error('[Supabase deleteContractor EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to delete contractor.', status: 503 };
  }

  const fallbackList = loadFallbackContractors();
  const filtered = fallbackList.filter(c => String(c.id) !== String(id));
  const saved = saveFallbackContractors(filtered);
  if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
  return { success: true, source: 'fallback' };
}

// ── Session Token & Rate Limit Helper Functions (Security Fix 2, 3 & Fix 4) ──
const memoryRateLimits = new Map();
const memorySessions = new Map();
const publicWriteLimits = new Map();

async function createSessionToken(ttlMs = 2 * 60 * 60 * 1000) {
  const crypto = require('crypto');
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAtMs = Date.now() + ttlMs;
  const expiresAt = new Date(expiresAtMs).toISOString();

  memorySessions.set(token, expiresAtMs);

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

  const memExpiry = memorySessions.get(token);
  if (memExpiry) {
    if (memExpiry > Date.now()) return true;
    memorySessions.delete(token);
  }

  if (supabase) {
    try {
      const { data, error } = await supabase.from('admin_sessions')
        .select('expires_at')
        .eq('token', token)
        .single();
      if (!error && data && data.expires_at) {
        const expires = new Date(data.expires_at).getTime();
        if (expires > Date.now()) {
          memorySessions.set(token, expires);
          return true;
        }
      }
    } catch (e) {
      console.error('[validateSessionToken EXCEPTION]', e.message || e);
    }
  }
  return false;
}

async function checkPublicWriteRateLimit(ip, bucket = 'public', maxPerWindow = 30, windowMs = 15 * 60 * 1000) {
  const cleanIp = ip ? ip.split(',')[0].trim().replace(/^::ffff:/, '') : '127.0.0.1';
  const key = `${bucket}:${cleanIp}`.slice(0, 200);
  const now = Date.now();

  // Prefer durable Supabase counter (shared across serverless instances)
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('public_write_limits')
        .select('attempt_count, window_start')
        .eq('bucket_key', key)
        .maybeSingle();

      if (!error) {
        let count = 0;
        let windowStart = now;
        if (data && data.window_start) {
          const startMs = new Date(data.window_start).getTime();
          if (now - startMs <= windowMs) {
            count = parseInt(data.attempt_count, 10) || 0;
            windowStart = startMs;
          }
        }
        count += 1;
        await supabase.from('public_write_limits').upsert({
          bucket_key: key,
          attempt_count: count,
          window_start: new Date(windowStart).toISOString(),
          updated_at: new Date(now).toISOString()
        });
        publicWriteLimits.set(key, { count, windowStart });
        if (count > maxPerWindow) {
          return { limited: true, attemptsLeft: 0 };
        }
        return { limited: false, attemptsLeft: Math.max(0, maxPerWindow - count) };
      }
    } catch (e) {
      console.warn('[checkPublicWriteRateLimit] Supabase fallback to memory:', e.message || e);
    }
  }

  // Local/memory fallback (dev or if table missing)
  let record = publicWriteLimits.get(key) || { count: 0, windowStart: now };
  if (now - record.windowStart > windowMs) {
    record = { count: 0, windowStart: now };
  }
  record.count += 1;
  publicWriteLimits.set(key, record);
  if (record.count > maxPerWindow) {
    return { limited: true, attemptsLeft: 0 };
  }
  return { limited: false, attemptsLeft: Math.max(0, maxPerWindow - record.count) };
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
      if (!error) {
        const returnedMsg = (data && data.length > 0) ? data[0] : row;
        return { success: true, message: returnedMsg, source: 'supabase' };
      }
      console.error('[Supabase saveContactMessage ERROR] Code:', error.code, '| Message:', error.message);
    } catch (err) {
      console.error('[saveContactMessage] Supabase insert failed:', err.message || err);
    }
  }

  if (isProductionServerless()) {
    return {
      success: false,
      error: 'Database service unavailable: failed to save contact message.',
      status: 503
    };
  }

  const fallbackList = loadJsonFile(MESSAGES_FILE);
  const fallbackMsg = { id: msg.id || Date.now(), ...row };
  fallbackList.unshift(fallbackMsg);
  const saved = saveJsonFile(MESSAGES_FILE, fallbackList);
  if (!saved) {
    return {
      success: false,
      error: 'Failed to save contact message in fallback storage.',
      status: 500
    };
  }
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

      if (error) {
        console.error('[getContactMessages ERROR] Supabase query failed:', error.message);
        if (isProductionServerless()) {
          return {
            success: false,
            error: 'Database service unavailable: failed to retrieve contact messages.',
            status: 503
          };
        }
        messagesList = loadJsonFile(MESSAGES_FILE);
      } else {
        messagesList = data || [];
        source = 'supabase';
      }
    } catch (e) {
      console.error('[getContactMessages EXCEPTION]', e.message || e);
      if (isProductionServerless()) {
        return {
          success: false,
          error: 'Database service unavailable: failed to retrieve contact messages.',
          status: 503
        };
      }
      messagesList = loadJsonFile(MESSAGES_FILE);
    }
  } else {
    if (isProductionServerless()) {
      return {
        success: false,
        error: 'Database service unavailable: Supabase client not configured.',
        status: 503
      };
    }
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
      const { data, error } = await supabase.from('contact_messages').update({ status: newStatus }).eq('id', id).select();
      if (!error) {
        if (!data || data.length === 0) {
          return { success: false, error: 'Message not found.', status: 404 };
        }
        return { success: true, message: data[0], source: 'supabase' };
      }
      console.error('[Supabase updateContactMessageStatus ERROR]', error.message);
    } catch (e) {
      console.error('[Supabase updateContactMessageStatus EXCEPTION]', e.message || e);
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to update message status.', status: 503 };
  }

  const list = loadJsonFile(MESSAGES_FILE);
  const item = list.find(m => String(m.id) === String(id));
  if (item) {
    item.status = newStatus;
    const saved = saveJsonFile(MESSAGES_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, message: item, source: 'fallback' };
  }
  return { success: false, error: 'Message not found.', status: 404 };
}

async function deleteContactMessage(id, permanent = false) {
  if (permanent) {
    if (supabase) {
      try {
        const { error } = await supabase.from('contact_messages').delete().eq('id', id);
        if (!error) return { success: true, permanent: true, source: 'supabase' };
        console.error('[Supabase deleteContactMessage permanent ERROR]', error.message);
      } catch (e) {
        console.error('[Supabase deleteContactMessage EXCEPTION]', e.message || e);
      }
    }
  } else {
    if (supabase) {
      try {
        const { error } = await supabase.from('contact_messages').update({ deleted: true, deleted_at: new Date().toISOString().replace('T', ' ').substring(0, 19) }).eq('id', id);
        if (!error) return { success: true, soft: true, source: 'supabase' };
        console.error('[Supabase deleteContactMessage soft ERROR]', error.message);
      } catch (e) {
        console.error('[Supabase deleteContactMessage EXCEPTION]', e.message || e);
      }
    }
  }

  if (isProductionServerless()) {
    return { success: false, error: 'Database service unavailable: failed to delete contact message.', status: 503 };
  }

  if (permanent) {
    const list = loadJsonFile(MESSAGES_FILE).filter(m => String(m.id) !== String(id));
    const saved = saveJsonFile(MESSAGES_FILE, list);
    if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    return { success: true, permanent: true, source: 'fallback' };
  } else {
    const list = loadJsonFile(MESSAGES_FILE);
    const item = list.find(m => String(m.id) === String(id));
    if (item) {
      item.deleted = true;
      item.deleted_at = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const saved = saveJsonFile(MESSAGES_FILE, list);
      if (!saved) return { success: false, error: 'Failed to update local storage.', status: 500 };
    }
    return { success: true, soft: true, source: 'fallback' };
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
  resetLoginAttempts,
  checkPublicWriteRateLimit,
  isProductionServerless
};
