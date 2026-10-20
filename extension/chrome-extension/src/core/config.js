// Central configuration. Change values here only — nothing else hardcodes them.
export const CONFIG = Object.freeze({
  SITE_URL: 'https://insulationcostcalculator.com',
  API_BASE: 'https://insulationcostcalculator.com/api/leads',
  PHONE_DISPLAY: '(409) 316-9957',
  PHONE_DIGITS: '4093169957',
  // The admin panel's "Extension Leads" tab filters on this exact value.
  SOURCE_PAGE: 'Chrome Extension',
  // true  = estimate is shown after the contact form (same as the website)
  // false = users may skip the form and still see their estimate
  REQUIRE_LEAD: true,
  REQUEST_TIMEOUT_MS: 12000,
  MAX_PENDING_LEADS: 25,
  RETRY_ALARM: 'retry-pending-leads',
  RETRY_PERIOD_MIN: 15
});

export const STORAGE_KEYS = Object.freeze({
  PENDING_LEADS: 'pendingLeads',
  DRAFT: 'wizardDraft',
  PREFILL: 'prefill' // chrome.storage.session — set by context menu
});
