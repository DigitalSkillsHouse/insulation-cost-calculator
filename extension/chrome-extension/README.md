# Insulation Cost Calculator — Chrome Extension

Manifest V3, vanilla JS (ES modules), **no build step**.

## Install (development)
1. `chrome://extensions` → enable **Developer mode**
2. **Load unpacked** → select this `chrome-extension/` folder
3. Pin the icon. Shortcuts: `Alt+Shift+I` popup · `Alt+Shift+S` side panel
   (change at `chrome://extensions/shortcuts`). Right-click selected text (a ZIP or sq ft)
   → *Estimate insulation cost* to prefill the side panel.

## Structure
```
manifest.json
background/service-worker.js   context menus, side panel, retry alarm
popup/ sidepanel/              thin entry points → shared wizard
src/core/pricing.js            pure pricing engine (unit-tested)
src/core/zones.js              climate zones + offline ZIP→zone
src/core/api.js                lead API client + offline retry queue
src/core/config.js             ALL tunables (URL, phone, source tag, REQUIRE_LEAD)
src/ui/wizard.js, styles.css   shared UI (DOM built without innerHTML)
tests/core.test.js             `npm test`
tests/preview.html             dev harness with mocked chrome.* (`npx http-server .`)
```

## Commands
- `npm test` — run unit tests (Node 20+)
- `npm run package` — create `dist/insulation-calculator-extension.zip` for the Web Store

## Leads → admin panel
Leads POST to `/api/leads?action=save_lead` with `source_page: "Chrome Extension"`.
The admin panel's **Extension Leads** tab lists exactly those; **Form Leads** excludes them.
If the value in `config.js` changes, change `EXTENSION_SOURCE` in `admin.html` too.
Failed submissions (offline/5xx) are queued in `chrome.storage.local` and retried every 15 min.

## Before publishing
- Replace icons with 128×128 artwork (current ones are scaled from the 64px favicon).
- Host `PRIVACY.md` content at a public URL and enter it in the Web Store listing.
- Web Store "single purpose": *estimate insulation project costs*.
- Pricing is an estimate; ZIP→zone offline lookup is approximate (users can override the zone).
