---
status: issues_found
files_reviewed: 19
findings:
  critical: 3
  warning: 10
  info: 4
  total: 17
files_reviewed_list:
  - insulation cost calculator/vercel.json
  - insulation cost calculator/netlify.toml
  - insulation cost calculator/sitemap.xml
  - insulation cost calculator/index.html
  - insulation cost calculator/attic-insulation-calculator/index.html
  - insulation cost calculator/blown-in-insulation-calculator/index.html
  - insulation cost calculator/spray-foam-insulation-calculator/index.html
  - insulation cost calculator/wall-insulation-calculator/index.html
  - insulation cost calculator/blog/attic-insulation-cost/index.html
  - insulation cost calculator/blog/wall-insulation-cost/index.html
  - insulation cost calculator/blog/spray-foam-insulation-cost/index.html
  - insulation cost calculator/blog/index.html
  - insulation cost calculator/assets/js/insulation-calculator.js
  - insulation cost calculator/attic-insulation-calculator/attic-calculator.js
  - insulation cost calculator/blown-in-insulation-calculator/blown-in-calculator.js
  - insulation cost calculator/spray-foam-insulation-calculator/spray-foam-calculator.js
  - insulation cost calculator/wall-insulation-calculator/wall-calculator.js
  - insulation cost calculator/api/leads.js
  - insulation cost calculator/api/db.js
---

# Code Review Report — Insulation Cost Calculator

**Reviewed:** 2026-10-20T00:00:00Z
**Depth:** standard
**Files Reviewed:** 19
**Status:** issues_found

## Summary

Reviewed 19 source files spanning the deployment configuration, five calculator pages, three blog posts, a blog index, and the two API modules. The site is structurally sound and routing is largely correct for Vercel. Three critical security defects were found: a rate-limit bypass via IP spoofing, an unauthenticated information-disclosure endpoint, and a CSV injection vector in the lead export. Ten warnings cover a stored-XSS sink, a Supabase anon key hardcoded in five separate files, a broken estimate calculation that misreports costs in lead submissions, and several missing security hardening measures. Four informational items cover dead code and code duplication.

---

## Critical Issues

### CR-01: IP Spoofing Bypasses Brute-Force Rate Limiting

**File:** `insulation cost calculator/api/leads.js:118, 254`
**Issue:** The client IP used for rate-limit tracking is read as `req.headers['x-forwarded-for'].split(',')[0].trim()`. The `X-Forwarded-For` header is controlled by the sender; taking index `[0]` gives the first hop supplied by the client, not the actual originating IP. An attacker can rotate the spoofed value on every request (`X-Forwarded-For: 1.2.3.4`) and exhaust login attempts across an unlimited number of "IPs", completely bypassing the 5-attempt lockout in `recordFailedLoginAttempt`. The platform-trusted IP is always the *last* entry in the forwarded chain on Vercel.

**Fix:** Use the rightmost (last) entry from `X-Forwarded-For`, or prefer `x-real-ip` (set by Vercel and not spoofable by the sender):
```js
// Extract the real IP — prefer x-real-ip (trusted by Vercel), fall back to last
// forwarded entry, never trust the first (client-controlled).
function extractRealIp(req) {
  const realIp = req.headers['x-real-ip'];
  if (realIp) return realIp.trim();
  const fwd = req.headers['x-forwarded-for'] || '';
  const parts = fwd.split(',');
  return parts[parts.length - 1].trim() || req.socket?.remoteAddress || '127.0.0.1';
}
```
Apply this helper in every place `x-forwarded-for` is consumed (lines 118, 200, 254, 284, 661).

---

### CR-02: CSV Injection in Lead Export Endpoint

**File:** `insulation cost calculator/api/leads.js:548`
**Issue:** The CSV export at `GET /api/leads?action=export_csv` writes lead fields (`name`, `phone`, `email`, `addons`, `est_range`, `source_page`) directly into CSV rows without escaping. Any value beginning with `=`, `+`, `-`, or `@` is interpreted as a formula by Microsoft Excel and Google Sheets. A malicious lead submission (e.g. `name: "=HYPERLINK(\"http://evil.com\",\"click\")"`) will execute when the admin opens the exported file. Because `save_lead` accepts `name` with only a missing-value fallback and no sanitization, injecting such a value requires only a normal POST to the public endpoint.

**Fix:** Wrap every cell value that could start with a formula character:
```js
function csvEscape(val) {
  const s = String(val == null ? '' : val).replace(/"/g, '""');
  // Prefix dangerous starters to prevent formula injection
  return /^[=+\-@\t\r]/.test(s) ? `"'${s}"` : `"${s}"`;
}

// Replace every template-literal field:
csv += [l.id, l.timestamp, l.name, l.phone, l.email, /* ... */]
  .map(csvEscape).join(',') + '\n';
```

---

### CR-03: Unauthenticated `db_status` Endpoint Discloses Infrastructure Details

**File:** `insulation cost calculator/api/leads.js:237-239`
**Issue:** `GET /api/leads?action=db_status` returns database connectivity status, provider name, and raw Supabase error messages to any caller without authentication. This is publicly reachable via the browser and exposes whether the primary database is online, which storage backend is in use, and diagnostic error strings from the Supabase client on failure. Combined with the Supabase project URL being visible in client JS, this confirms the database backend and its health to attackers doing reconnaissance.

**Fix:** Add the same `isAuthorized` guard used by all other admin GET endpoints:
```js
if (req.method === 'GET' && action === 'db_status') {
  if (!(await isAuthorized(req))) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const status = await db.checkDbStatus();
  return res.status(200).json({ success: true, status });
}
```

---

## Warnings

### WR-01: Stored XSS — Contractor Data Rendered via `innerHTML` Without Sanitization

**File:** `insulation cost calculator/assets/js/insulation-calculator.js:1089-1105` and `insulation cost calculator/attic-insulation-calculator/attic-calculator.js:989-1005`
**Issue:** Contractor records fetched from `GET /api/leads?action=get_contractors` are inserted into the DOM using `bizGrid.innerHTML = contractors.map(c => \`...\`)`. The fields `c.name`, `c.badge`, and `c.desc` are inserted without HTML-encoding. Any contractor record in Supabase that contains `<script>` or event-handler attributes will execute in the visitor's browser. The `save_contractor` admin endpoint inserts arbitrary data into this table after authentication. If admin credentials are compromised, stored XSS that affects every visitor is trivially achievable.

**Fix:** Either use `textContent` assignments per element (preferred) or sanitize with DOMPurify before injection:
```js
// Safe approach — build cards via DOM API
contractors.forEach(c => {
  const card = document.createElement('div');
  card.className = 'business-card';
  const nameEl = document.createElement('div');
  nameEl.className = 'business-name';
  nameEl.textContent = c.name;         // textContent, NOT innerHTML
  card.appendChild(nameEl);
  // ... etc
  bizGrid.appendChild(card);
});
```

---

### WR-02: Hardcoded Supabase Anon Key in Five Client JS Files

**File:** `insulation cost calculator/assets/js/insulation-calculator.js:3-4`, `attic-calculator.js:3-4`, `blown-in-calculator.js:3-4`, `spray-foam-calculator.js:3-4`, `wall-calculator.js:3-4`
**Issue:** The Supabase project URL and anon JWT are hardcoded as plain-text constants at the top of every calculator script. While the anon key is intended for client-side use, the security model depends entirely on Supabase RLS policies being correctly configured. If RLS is misconfigured on any table (common during development), the anon key grants unrestricted read/write access. Additionally, any key rotation requires updating five separate files; an oversight would leave stale keys in deployed pages. The current key never expires until the year 2104 per its JWT payload (`exp: 2104073816`).

**Fix:** Centralise the key in a single module or pass it via a meta tag injected at build time:
```html
<!-- In each HTML page head, populated from environment at build/deploy -->
<meta name="supabase-url" content="__SUPABASE_URL__">
<meta name="supabase-key" content="__SUPABASE_ANON_KEY__">
```
```js
// In a shared init.js loaded before the calculator scripts
const SUPABASE_URL = document.querySelector('meta[name="supabase-url"]').content;
const SUPABASE_ANON_KEY = document.querySelector('meta[name="supabase-key"]').content;
```
Verify that all relevant Supabase tables have RLS enabled.

---

### WR-03: Homepage Calculator Submits a Different Estimate Than What Is Displayed

**File:** `insulation cost calculator/assets/js/insulation-calculator.js:610-636`
**Issue:** `submitLeadWithLocation()` in the homepage calculator computes `est_range` using a hardcoded `baseMultMap` (`{ attic: 1.25, spray: 2.85, blown: 1.15, wall: 1.65 }`) that does not match the per-material rates set in `materialOptions`. The `calculate()` function correctly uses `state.baseLow`/`state.baseHigh` (set when the user picks a specific material). For example, a user who picks closed-cell spray foam sees the result of `calculate()` using `baseLow=2.80, baseHigh=4.50`, but the lead stored in the database records the estimate from `baseMultMap['spray']=2.85`, a different formula with different range bounds. The stored `est_range` can misrepresent what the user was quoted by 30–50%.

The other four calculator JS files (`attic-calculator.js`, `blown-in-calculator.js`, `spray-foam-calculator.js`, `wall-calculator.js`) correctly call `calculate()` inside `submitLeadWithLocation()` and are not affected.

**Fix:** Replace the manual formula in the homepage `submitLeadWithLocation()` with a call to `calculate()`:
```js
async function submitLeadWithLocation() {
  const activeAddons = Object.keys(state.addons || {}).filter(k => state.addons[k]);
  const r = calculate();  // use the same formula shown to the user

  const payload = {
    // ...
    est_range: `$${Math.round(r.low).toLocaleString()} – $${Math.round(r.high).toLocaleString()}`,
    estimatedLow: Math.round(r.low),
    estimatedHigh: Math.round(r.high),
    // ...
  };
  // ...
}
```

---

### WR-04: `safeCompare` Short-Circuits on Length Mismatch, Leaking Password Length

**File:** `insulation cost calculator/api/leads.js:244-250`
**Issue:** The timing-safe comparison bails out early when `bufA.length !== bufB.length`, returning `false` measurably faster than when both buffers are the same length. An attacker who can measure network response time can iterate over token lengths to determine the exact character count of `ADMIN_PASSWORD`. Knowing the password length reduces the brute-force search space significantly and is a recognised weakness in constant-time comparison implementations.

**Fix:** Hash both inputs to equalise their lengths before comparing:
```js
const crypto = require('crypto');
function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  // HMAC-SHA256 both values so buffer length is always 32 bytes, preventing length leakage
  const secret = process.env.COMPARE_HMAC_SECRET || 'insulation-compare-key';
  const hashA = crypto.createHmac('sha256', secret).update(a).digest();
  const hashB = crypto.createHmac('sha256', secret).update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
```

---

### WR-05: CORS Wildcard Allows Any Origin to Call Authenticated Admin Endpoints

**File:** `insulation cost calculator/api/leads.js:88`
**Issue:** `Access-Control-Allow-Origin: *` is set unconditionally for all routes including `get_leads`, `export_csv`, `delete_lead`, and `login`. The wildcard means any website can make cross-origin requests to the API. While authentication is still required for protected routes, this bypasses the browser's same-origin policy as a defence layer. A malicious site visited by the admin could silently call the API using the admin's session token stored in `localStorage`.

**Fix:** Restrict CORS to your own origin:
```js
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://insulationcostcalculator.com';
res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
res.setHeader('Vary', 'Origin');
```

---

### WR-06: No Security Response Headers in Deployment Configuration

**File:** `insulation cost calculator/vercel.json` and `insulation cost calculator/netlify.toml`
**Issue:** Neither deployment config sets `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, or `Referrer-Policy` headers. The absence of `X-Frame-Options: DENY` means admin pages can be framed in a clickjacking attack. The absence of `Content-Security-Policy` eliminates a key mitigation layer against the stored-XSS vector in WR-01. `X-Content-Type-Options: nosniff` would prevent MIME-type sniffing on the JSON API responses.

**Fix:** Add a `headers` block to `vercel.json`:
```json
"headers": [
  {
    "source": "/(.*)",
    "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" }
    ]
  }
]
```

---

### WR-07: `checkDbStatus()` Crashes With TypeError When Supabase Client Is Null

**File:** `insulation cost calculator/api/db.js:61`
**Issue:** `checkDbStatus()` calls `supabase.from('leads').select('id').limit(1)` unconditionally. When both Supabase environment variables are absent, `supabase` is `null` (set on line 14). The `try/catch` catches the resulting `TypeError: Cannot read properties of null (reading 'from')`, and the catch block returns `e.message`, which reveals the internal variable name and access pattern. This error string is also exposed via the public `db_status` endpoint (see CR-03).

**Fix:** Guard with a null check:
```js
async function checkDbStatus() {
  if (!supabase) {
    return { connected: false, provider: 'fallback', tableExists: false, message: 'Supabase not configured' };
  }
  try {
    const { data, error } = await supabase.from('leads').select('id').limit(1);
    // ...
  }
}
```

---

### WR-08: `/methodology` Page Missing from `netlify.toml` Redirects

**File:** `insulation cost calculator/netlify.toml` and `insulation cost calculator/vercel.json`
**Issue:** The sitemap includes `https://insulationcostcalculator.com/methodology` and the page file exists at `methodology/index.html`. On Vercel, `cleanUrls: true` handles serving `/methodology/index.html` at the clean URL without a rewrite. However, `netlify.toml` has no redirect for `/methodology`, while every other page in the sitemap has an explicit redirect. On Netlify, `/methodology` (without trailing slash) may return 404 because there is no static file at that exact path and no redirect rule.

**Fix:** Add to `netlify.toml`:
```toml
[[redirects]]
  from = "/methodology"
  to = "/methodology/index.html"
  status = 200
  force = true

[[redirects]]
  from = "/methodology/"
  to = "/methodology/index.html"
  status = 200
  force = true
```
Also add the corresponding rewrite to `vercel.json` for consistency, even though `cleanUrls` covers it.

---

### WR-09: `lookupZoneByZip` in `attic-calculator.js` Does Not Check `res.ok` Before Parsing

**File:** `insulation cost calculator/attic-insulation-calculator/attic-calculator.js:131-133`
**Issue:** The attic calculator's Supabase ZIP lookup calls `res.json()` without first checking `res.ok`. If Supabase returns a 401 or 404 response, `res.json()` parses an error object (not an array), `Array.isArray(data)` returns false, and the function returns `null`. This triggers the offline prefix-map fallback silently. In contrast, the homepage `insulation-calculator.js` (line 216-218) correctly checks `if (res.ok)` before parsing. The inconsistency means Supabase auth/config errors are invisible in the attic calculator.

**Fix:**
```js
async function lookupZoneByZip(prefix, signal) {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/zip_zones?zip_prefix=eq.${prefix}&select=zone`,
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }, signal }
    );
    if (res.ok) {   // <-- add this check
      const data = await res.json();
      return (Array.isArray(data) && data.length > 0 && data[0].zone) ? data[0].zone : null;
    }
    return null;
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    return null;
  }
}
```
Apply the same fix to `blown-in-calculator.js` and `spray-foam-calculator.js` which have the same pattern.

---

### WR-10: `saveContractor` Always Returns `source: 'fallback'` Regardless of Database Used

**File:** `insulation cost calculator/api/db.js:532`
**Issue:** `saveContractor()` always returns `{ success: true, contractor: item, source: 'fallback' }` even when the Supabase upsert succeeded. The admin panel uses `source` to display which backend stored the record. Returning `'fallback'` when Supabase was actually used can mislead the admin into thinking data is not persisting to the cloud database.

**Fix:**
```js
let usedSource = 'fallback';
if (supabase) {
  try {
    if (contractor.id) {
      await supabase.from('contractors').update(item).eq('id', contractor.id);
    } else {
      await supabase.from('contractors').insert([item]);
    }
    usedSource = 'supabase';
  } catch(e) {}
}
saveFallbackContractors(fallbackList);
return { success: true, contractor: item, source: usedSource };
```

---

## Info

### IN-01: `ADMIN_USER` Variable Declared But Never Used

**File:** `insulation cost calculator/api/leads.js:9`
**Issue:** `const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';` is declared at module scope but is never referenced anywhere in the file. The authentication flow only checks passwords/tokens, not usernames.
**Fix:** Remove the declaration, or implement a username check in `isAuthorized()` if multi-user support is intended.

---

### IN-02: `origText` Unused Variable in Calculator Next-Button Handler

**File:** `insulation cost calculator/attic-insulation-calculator/attic-calculator.js:776`
**Issue:** `const origText = nextBtn.textContent;` is assigned but never read in the `nextBtn` click handler. The same pattern appears in `blown-in-calculator.js`, `spray-foam-calculator.js`, and `wall-calculator.js`. The original intent was likely to restore button text on failure, but the code explicitly sets `'Try Again — See my estimate'` instead of using `origText`.
**Fix:** Remove the unused declaration, or use it: `nextBtn.textContent = origText;` in the failure branch.

---

### IN-03: Empty `catch(e){}` Blocks Silently Swallow Supabase Errors in `db.js`

**File:** `insulation cost calculator/api/db.js:181-182, 196, 202, 215, 293, 299, 312`
**Issue:** Multiple update/delete/restore operations wrap the Supabase call in `try { ... } catch(e) {}` with no logging. If the Supabase operation fails (permissions error, network issue, schema mismatch), the failure is invisible. The fallback JSON file is still updated, creating a data divergence between Supabase and the file store that the admin cannot diagnose.
**Fix:** Add at minimum a `console.warn` to each empty catch:
```js
} catch(e) {
  console.warn('[DB] Supabase operation failed, JSON fallback updated:', e.message);
}
```

---

### IN-04: `zipMap` and Calculator Core Logic Duplicated Verbatim Across Five JS Files

**File:** All five calculator JS files, lines 23–74
**Issue:** The 150-line `zipMap` object and the `resolveCity`, `performZipLookup`, `lookupZoneByZip`, `showContractorsByZip`, and `openContractorSite` functions are copied verbatim into all five calculator files. A change to the ZIP→city mapping or contractor card template must be applied to five separate files. This has already led to the inconsistency in WR-09 (different `res.ok` handling).
**Fix:** Extract the shared code into a single `/assets/js/calculator-core.js` file and load it before each per-calculator script. The per-calculator IIFE would call functions from `window.CalculatorCore.*`.

---

_Reviewed: 2026-10-20T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
