import { CONFIG, STORAGE_KEYS } from './config.js';
import { SERVICES, findMaterial, ADDONS } from './pricing.js';

/** POST JSON to the leads API with a timeout. Throws on network error / non-2xx. */
async function postJson(action, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${CONFIG.API_BASE}?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    let data = null;
    try { data = await res.json(); } catch (_) { /* non-JSON body */ }
    if (!res.ok || !data || data.success === false) {
      const err = new Error((data && data.error) || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function buildLeadPayload(form, selections, estimate) {
  const svc = SERVICES[selections.service];
  const mat = findMaterial(selections.service, selections.material);
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    email: form.email.trim(),
    service: svc ? svc.label : 'Insulation',
    material: mat ? mat.title : '',
    sqft: estimate.sqft,
    climate_zone: selections.zone ? `Zone ${selections.zone}` : '',
    rval: selections.rval ? `R-${selections.rval}` : '',
    addons: (selections.addons || []).filter(k => ADDONS[k]),
    est_range: `$${Math.round(estimate.low).toLocaleString('en-US')} – $${Math.round(estimate.high).toLocaleString('en-US')}`,
    estimatedLow: Math.round(estimate.low),
    estimatedHigh: Math.round(estimate.high),
    zip: selections.zip || '',
    source: 'chrome_extension',
    source_page: CONFIG.SOURCE_PAGE,
    source_url: `chrome-extension://${chrome.runtime.id}`
  };
}

async function readPending() {
  const o = await chrome.storage.local.get(STORAGE_KEYS.PENDING_LEADS);
  return Array.isArray(o[STORAGE_KEYS.PENDING_LEADS]) ? o[STORAGE_KEYS.PENDING_LEADS] : [];
}
async function writePending(list) {
  await chrome.storage.local.set({ [STORAGE_KEYS.PENDING_LEADS]: list.slice(-CONFIG.MAX_PENDING_LEADS) });
}

/**
 * Sends a lead. If the failure is transient (offline / timeout / 5xx), the lead
 * is queued and retried in the background so it is never silently lost.
 * @returns {{status:'sent'|'queued'}}
 * @throws on permanent (4xx) rejection
 */
export async function submitLead(payload) {
  try {
    await postJson('save_lead', payload);
    return { status: 'sent' };
  } catch (err) {
    const permanent = err.status && err.status >= 400 && err.status < 500 && err.status !== 429;
    if (permanent) throw err;
    const list = await readPending();
    list.push({ payload, queuedAt: Date.now() });
    await writePending(list);
    return { status: 'queued' };
  }
}

/** Retries queued leads. Called by the service worker alarm. */
export async function flushPendingLeads() {
  const list = await readPending();
  if (!list.length) return { sent: 0, remaining: 0 };
  const remaining = [];
  let sent = 0;
  for (const item of list) {
    try {
      await postJson('save_lead', item.payload);
      sent++;
    } catch (err) {
      const permanent = err.status && err.status >= 400 && err.status < 500 && err.status !== 429;
      if (!permanent) remaining.push(item); // permanent failures are dropped
    }
  }
  await writePending(remaining);
  return { sent, remaining: remaining.length };
}

/** Fire-and-forget analytics for the advisor call button. Never throws. */
export async function trackPhoneClick(buttonLabel) {
  try {
    await postJson('save_phone_click', {
      button: buttonLabel,
      dialed: CONFIG.PHONE_DISPLAY,
      source_page: CONFIG.SOURCE_PAGE,
      source_url: `chrome-extension://${chrome.runtime.id}`
    });
  } catch (_) { /* tracking must never block the user */ }
}
