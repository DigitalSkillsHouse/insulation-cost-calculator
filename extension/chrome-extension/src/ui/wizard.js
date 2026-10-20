import { CONFIG, STORAGE_KEYS } from '../core/config.js';
import {
  SERVICES, CONDITIONS, ACCESS, ADDONS, MIN_SQFT, MAX_SQFT,
  parseSqft, sqftFromDimensions, calculateEstimate, formatMoney
} from '../core/pricing.js';
import { CLIMATE_ZONES, zoneForZip, isValidZip, getZoneOptions } from '../core/zones.js';
import { isValidName, isValidPhone, isValidEmail } from '../core/validators.js';
import { buildLeadPayload, submitLead, trackPhoneClick } from '../core/api.js';

const STEP = { SERVICE: 0, DETAILS: 1, ZONE: 2, ADVISOR: 3, CONTACT: 4, RESULT: 5 };
const VISUAL_STEP = [1, 2, 3, 4, 4, 4];
const THEME_KEY = 'insulation_calc_theme';

const fresh = () => ({
  step: STEP.SERVICE, service: null, material: null,
  sqft: '', length: '', width: '', condition: null, access: null,
  zip: '', zone: null, rval: null, rMult: null, addons: []
});

/** Tiny DOM builder — never uses innerHTML, so user input cannot inject markup. */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => {
    if (c == null || c === false) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_PATHS = {
  attic: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
  spray: ['M8 9h8v12H8z', 'M10 9V6h4v3', 'M17 4h2.5', 'M17 7.5h3.5', 'M11 14h2'],
  blown: ['M3 8h11a3 3 0 1 0-3-3', 'M3 12h16a3 3 0 1 1-3 3', 'M3 16h7'],
  commercial: ['M4 21V4h10v17', 'M14 9h6v12', 'M3 21h18', 'M8 8h2', 'M8 12h2', 'M8 16h2'],
  panel: ['M3 4h18v16H3z', 'M15 4v16'],
  sun: ['M12 3v1', 'M12 20v1', 'M4.22 4.22l.71.71', 'M18.36 18.36l.71.71', 'M1 12h1', 'M22 12h1', 'M4.22 19.78l.71-.71', 'M18.36 5.64l.71-.71', 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'],
  moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z']
};

/** Inline stroke SVG icon (built with createElementNS — no innerHTML). */
function svgIcon(name, size = 28) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  (ICON_PATHS[name] || []).forEach(d => {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
}

export function mountWizard(root, { mode }) {
  let s = fresh();
  let contact = { name: '', phone: '', email: '', consent: false };
  let result = null; // { estimate, delivery }
  let saveTimer = null;
  let currentTheme = 'light';

  // ---------- theme management ----------
  const applyTheme = (theme) => {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
    if (themeToggleBtn) {
      themeToggleBtn.replaceChildren(svgIcon(theme === 'dark' ? 'sun' : 'moon', 16));
      themeToggleBtn.setAttribute('title', `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`);
    }
  };

  const toggleTheme = () => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    chrome.storage.local.set({ [THEME_KEY]: nextTheme }).catch(() => {});
  };

  // ---------- persistence ----------
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      chrome.storage.local.set({ [STORAGE_KEYS.DRAFT]: s }).catch(() => {});
    }, 150);
  };
  const clearDraft = () => chrome.storage.local.remove(STORAGE_KEYS.DRAFT).catch(() => {});

  // ---------- derived ----------
  const sqftValue = () => parseSqft(s.sqft);

  function stepValid() {
    switch (s.step) {
      case STEP.SERVICE: return !!(s.service && s.material);
      case STEP.DETAILS: return !!(sqftValue() && s.condition && s.access);
      case STEP.ZONE: return !!(s.zone && s.rval);
      default: return true;
    }
  }

  // ---------- shell ----------
  const progressText = h('span', { class: 'progress-text', 'aria-live': 'polite' });
  const progressBar = h('div', { class: 'progress-fill' });
  const stage = h('main', { class: 'stage', id: 'stage', tabindex: '-1' });
  const backBtn = h('button', { class: 'btn btn-ghost', type: 'button', text: 'Back', onclick: () => go(prevStep()) });
  const nextBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: onNext });
  const nav = h('footer', { class: 'nav' }, backBtn, nextBtn);

  const themeToggleBtn = h('button', {
    class: 'icon-btn', type: 'button', title: 'Toggle dark mode', 'aria-label': 'Toggle theme',
    onclick: toggleTheme
  }, svgIcon('moon', 16));

  const sidePanelBtn = mode === 'popup'
    ? h('button', {
        class: 'icon-btn', type: 'button', title: 'Open in side panel', 'aria-label': 'Open in side panel',
        onclick: async () => {
          try {
            const win = await chrome.windows.getCurrent();
            await chrome.sidePanel.open({ windowId: win.id });
            window.close();
          } catch (_) { /* side panel unavailable */ }
        }
      }, svgIcon('panel', 16))
    : null;

  root.append(
    h('header', { class: 'header' },
      h('div', { class: 'brand' },
        h('img', { src: '../icons/icon32.png', alt: '', width: '24', height: '24' }),
        h('div', {}, h('h1', { text: 'Insulation Cost Calculator' }), h('span', { class: 'sub', text: '2026 estimates' }))),
      h('div', { class: 'header-actions' }, progressText, themeToggleBtn, sidePanelBtn)),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '4' }, progressBar),
    stage, nav
  );

  function prevStep() {
    if (s.step === STEP.CONTACT) return STEP.ADVISOR;
    return Math.max(0, s.step - 1);
  }

  function go(n, { focus = true } = {}) {
    s.step = n;
    persist();
    render();
    if (focus) stage.focus({ preventScroll: true });
    stage.scrollTop = 0;
  }

  function updateNav() {
    const last = s.step === STEP.RESULT;
    nav.hidden = last;
    backBtn.style.visibility = s.step === 0 ? 'hidden' : 'visible';
    nextBtn.disabled = !stepValid();
    nextBtn.textContent = s.step === STEP.ADVISOR ? 'Skip & show my estimate →'
      : s.step === STEP.CONTACT ? 'See my estimate' : 'Continue';
    const v = VISUAL_STEP[s.step];
    progressText.textContent = `Step ${v} of 4`;
    progressBar.style.width = `${(v / 4) * 100}%`;
    progressBar.parentElement.setAttribute('aria-valuenow', String(v));
  }

  async function onNext() {
    if (s.step === STEP.CONTACT) return submitContact();
    if (!stepValid()) return;
    if (s.step === STEP.DETAILS && s.condition === 'replace' && !s.addons.includes('removal') && !s._removalPrompted) {
      s.addons = [...s.addons, 'removal'];
      s._removalPrompted = true;
    }
    if (s.step === STEP.ADVISOR && !CONFIG.REQUIRE_LEAD) { return finish(null); }
    go(s.step + 1);
  }

  // ---------- reusable controls ----------
  function optionGroup(items, selectedId, onPick, { cols = 1 } = {}) {
    return h('div', { class: `opts cols-${cols}`, role: 'radiogroup' },
      items.map(({ id, title, desc, icon }) =>
        h('button', {
          type: 'button', class: `opt${selectedId === id ? ' selected' : ''}${icon ? ' has-icon' : ''}`,
          role: 'radio', 'aria-checked': String(selectedId === id),
          onclick: () => onPick(id)
        }, icon ? h('span', { class: 'opt-icon' }, svgIcon(icon)) : null,
          h('span', { class: 'opt-title', text: title }), desc ? h('span', { class: 'opt-desc', text: desc }) : null)));
  }
  const field = (label, control, extra) =>
    h('div', { class: 'field' }, h('label', { class: 'label', text: label }), control, extra);

  // ---------- steps ----------
  function viewService() {
    if (s.service && !s.material && SERVICES[s.service].materials.length === 1) {
      s.material = SERVICES[s.service].materials[0].id;
      persist();
    }
    const services = Object.entries(SERVICES).map(([id, v]) => ({ id, title: v.label, icon: id }));
    const wrap = h('div', {},
      h('h2', { text: 'Select insulation type' }),
      h('div', { class: 'glass-card' },
        optionGroup(services, s.service, id => {
          if (s.service !== id) { s.service = id; s.material = null; }
          persist(); render();
        }, { cols: 2 })));

    if (s.service) {
      const svc = SERVICES[s.service];
      wrap.append(
        h('div', { class: 'glass-card' },
          h('h3', { text: svc.prompt, style: 'margin-top:0;' }),
          optionGroup(svc.materials, s.material, id => { s.material = id; persist(); render(); })));
    }
    return wrap;
  }

  function viewDetails() {
    const calc = h('div', { class: 'calc-hint', 'aria-live': 'polite' });
    const refreshHint = () => {
      const v = parseSqft(s.sqft);
      calc.textContent = s.sqft === '' ? '' : v ? `${v.toLocaleString('en-US')} sq ft`
        : `Enter ${MIN_SQFT.toLocaleString()}–${MAX_SQFT.toLocaleString()} sq ft`;
      calc.classList.toggle('error', s.sqft !== '' && !v);
    };

    const sqftIn = h('input', {
      type: 'number', id: 'sqft', inputmode: 'numeric', min: String(MIN_SQFT), max: String(MAX_SQFT),
      placeholder: 'e.g. 1500', value: s.sqft, 'aria-describedby': 'sqft-hint',
      oninput: e => { s.sqft = e.target.value; lenIn.value = wid.value = ''; s.length = s.width = ''; refreshHint(); persist(); updateNav(); }
    });
    const lenIn = h('input', { type: 'number', min: '1', placeholder: 'Length (ft)', value: s.length, 'aria-label': 'Length in feet' });
    const wid = h('input', { type: 'number', min: '1', placeholder: 'Width (ft)', value: s.width, 'aria-label': 'Width in feet' });
    const fromDims = () => {
      s.length = lenIn.value; s.width = wid.value;
      const v = sqftFromDimensions(s.length, s.width);
      if (v) { s.sqft = String(v); sqftIn.value = s.sqft; }
      refreshHint(); persist(); updateNav();
    };
    lenIn.addEventListener('input', fromDims);
    wid.addEventListener('input', fromDims);
    calc.id = 'sqft-hint';
    refreshHint();

    return h('div', {},
      h('h2', { text: 'Attic size & condition' }),
      h('div', { class: 'glass-card' },
        field('Total square footage', sqftIn, calc),
        h('div', { class: 'field' }, h('span', { class: 'label muted', text: 'Don’t know it? Length × width' }),
          h('div', { class: 'row-2' }, lenIn, wid))),
      h('div', { class: 'glass-card' },
        h('h3', { text: 'Current insulation', style: 'margin-top:0;' }),
        optionGroup(Object.entries(CONDITIONS).map(([id, v]) => ({ id, title: v.label, desc: v.desc })),
          s.condition, id => { s.condition = id; persist(); render(); })),
      h('div', { class: 'glass-card' },
        h('h3', { text: 'Attic access', style: 'margin-top:0;' }),
        optionGroup(Object.entries(ACCESS).map(([id, v]) => ({ id, title: v.label, desc: v.desc })),
          s.access, id => { s.access = id; persist(); render(); }, { cols: 2 })));
  }

  function viewZone() {
    const zoneBox = h('div', { class: 'zone-box', 'aria-live': 'polite' });
    const rBox = h('div', {});
    const addonBox = h('div', {});

    const zoneSelect = h('select', {
      id: 'zone', 'aria-label': 'Climate zone',
      onchange: e => applyZone(parseInt(e.target.value, 10) || null, 'selected')
    }, h('option', { value: '', text: 'Select climate zone…' }),
      Object.entries(CLIMATE_ZONES).map(([z, d]) =>
        h('option', { value: z, text: d.name, selected: String(s.zone) === z })));

    function paintZone(msg, kind) {
      zoneBox.replaceChildren(msg ? h('div', { class: `notice ${kind}`, text: msg }) : '');
    }
    function paintR() {
      rBox.replaceChildren();
      if (!s.zone) return;
      const opts = getZoneOptions(s.zone).map(o => ({
        id: o.rval, title: `R-${o.rval}`, desc: o.desc
      }));
      rBox.append(
        h('div', { class: 'glass-card' },
          h('h3', { text: `Target R-value (code: ${CLIMATE_ZONES[s.zone].code})`, style: 'margin-top:0;' }),
          optionGroup(opts, s.rval, id => {
            const o = getZoneOptions(s.zone).find(x => x.rval === id);
            s.rval = id; s.rMult = o.mult; persist(); paintR(); updateNav();
          }, { cols: 3 })));
    }
    function applyZone(zone, how) {
      const changed = zone !== s.zone;
      s.zone = zone;
      if (changed || !getZoneOptions(zone).some(o => o.rval === s.rval)) {
        const o = getZoneOptions(zone)[0];
        s.rval = o ? o.rval : null; s.rMult = o ? o.mult : null;
      }
      zoneSelect.value = zone ? String(zone) : '';
      paintZone(zone ? `✓ ${CLIMATE_ZONES[zone].name} ${how}` : '', 'ok');
      paintR(); persist(); updateNav();
    }

    const zipIn = h('input', {
      type: 'text', id: 'zip', inputmode: 'numeric', maxlength: '5', placeholder: '5-digit ZIP', value: s.zip,
      autocomplete: 'postal-code',
      oninput: e => {
        const v = e.target.value.replace(/\D/g, '').slice(0, 5);
        e.target.value = v; s.zip = v;
        if (isValidZip(v)) {
          const z = zoneForZip(v);
          if (z) applyZone(z, 'detected');
          else { paintZone('ZIP not recognized — please pick your zone below.', 'warn'); persist(); }
        } else { persist(); }
      }
    });

    const addonItems = Object.entries(ADDONS).map(([key, a]) =>
      h('label', { class: `addon${s.addons.includes(key) ? ' checked' : ''}` },
        h('input', {
          type: 'checkbox', checked: s.addons.includes(key),
          onchange: e => {
            s.addons = e.target.checked ? [...new Set([...s.addons, key])] : s.addons.filter(k => k !== key);
            e.target.closest('.addon').classList.toggle('checked', e.target.checked); persist();
          }
        }),
        h('span', {}, h('span', { class: 'opt-title', text: a.label }), h('span', { class: 'opt-desc', text: a.desc }))));
    
    addonBox.append(
      h('div', { class: 'glass-card' },
        h('h3', { text: 'Optional add-ons', style: 'margin-top:0;' }),
        h('div', { class: 'addons' }, addonItems)));

    if (s.zone) { paintZone(`✓ ${CLIMATE_ZONES[s.zone].name} selected`, 'ok'); paintR(); }

    return h('div', {},
      h('h2', { text: 'Climate zone & R-value' }),
      h('div', { class: 'glass-card' },
        field('Your ZIP code', zipIn, zoneBox),
        field('Or choose zone manually', zoneSelect)),
      rBox, addonBox);
  }

  function viewAdvisor() {
    const advisors = [['Mike R.', 'M'], ['Sarah L.', 'S'], ['Jason K.', 'J']];
    return h('div', { class: 'center' },
      h('h2', { text: 'Speak with a qualified advisor' }),
      h('div', { class: 'glass-card' },
        h('p', { class: 'lead', text: 'Complex attic? Get free, no-pressure advice from a real person.' }),
        h('div', { class: 'advisors' }, advisors.map(([n, i]) =>
          h('div', { class: 'advisor' }, h('div', { class: 'avatar', text: i }),
            h('div', { class: 'advisor-name', text: n }),
            h('div', { class: 'online' }, h('span', { class: 'dot' }), 'Live online')))),
        h('a', {
          class: 'btn btn-accent btn-block', href: `tel:${CONFIG.PHONE_DIGITS}`,
          onclick: () => trackPhoneClick('Advisor Call Button')
        }, `Call ${CONFIG.PHONE_DISPLAY}`)));
  }

  function viewContact() {
    const errs = {};
    const mk = (id, label, type, key, validate, msg, extra = {}) => {
      const err = h('div', { class: 'error', id: `err-${id}`, role: 'alert', hidden: true, text: msg });
      errs[id] = { err, validate, key };
      const input = h('input', {
        id, type, value: contact[key], autocomplete: extra.autocomplete, inputmode: extra.inputmode,
        oninput: e => { contact[key] = e.target.value; err.hidden = true; }
      });
      return field(label, input, err);
    };
    const consent = h('label', { class: 'consent' },
      h('input', { type: 'checkbox', id: 'consent', checked: contact.consent, onchange: e => { contact.consent = e.target.checked; errConsent.hidden = true; } }),
      h('span', { text: `I agree to be contacted about my estimate. My details and estimate are sent to insulationcostcalculator.com.` }));
    const errConsent = h('div', { class: 'error', role: 'alert', hidden: true, text: 'Please accept to continue.' });
    const status = h('div', { id: 'submit-status', class: 'notice error', role: 'alert', hidden: true });

    stage._validate = () => {
      let ok = true;
      Object.values(errs).forEach(({ err, validate, key }) => {
        const good = validate(contact[key]); err.hidden = good; if (!good) ok = false;
      });
      if (!contact.consent) { errConsent.hidden = false; ok = false; }
      return ok;
    };
    stage._status = status;

    return h('div', {},
      h('h2', { text: 'Get your estimate by email' }),
      h('div', { class: 'glass-card' },
        h('p', { class: 'lead', text: 'We’ll send your detailed savings report — no spam, no obligation.' }),
        mk('leadName', 'Full name', 'text', 'name', isValidName, 'Enter your full name.', { autocomplete: 'name' }),
        mk('leadPhone', 'Phone number', 'tel', 'phone', isValidPhone, 'Enter a valid phone number.', { autocomplete: 'tel' }),
        mk('leadEmail', 'Email address', 'email', 'email', isValidEmail, 'Enter a valid email address.', { autocomplete: 'email' }),
        consent, errConsent, status,
        !CONFIG.REQUIRE_LEAD ? h('button', { class: 'link-btn', type: 'button', text: 'Skip — show estimate only', onclick: () => finish(null) }) : null));
  }

  async function submitContact() {
    if (!stage._validate()) return;
    nextBtn.disabled = true; nextBtn.textContent = 'Submitting…';
    stage._status.hidden = true;
    try {
      const estimate = calculateEstimate(toInput());
      const payload = buildLeadPayload(contact, s, estimate);
      const { status } = await submitLead(payload);
      finish(status);
    } catch (err) {
      stage._status.textContent = err.message && !/^HTTP|Failed to fetch/.test(err.message)
        ? err.message : 'Could not submit. Please try again.';
      stage._status.hidden = false;
      nextBtn.disabled = false; nextBtn.textContent = 'Try again — see my estimate';
    }
  }

  const toInput = () => ({
    service: s.service, material: s.material, sqft: s.sqft, condition: s.condition,
    access: s.access, rMult: s.rMult, addons: s.addons
  });

  function finish(delivery) {
    try { result = { estimate: calculateEstimate(toInput()), delivery }; }
    catch (e) { return go(STEP.SERVICE); }
    clearDraft();
    go(STEP.RESULT);
  }

  function viewResult() {
    const { estimate: e, delivery } = result;
    const rows = [
      ['Service', `${SERVICES[s.service].label}`],
      ['Area', `${e.sqft.toLocaleString('en-US')} sq ft`],
      ['Material + labor', `${formatMoney(e.matLow)} – ${formatMoney(e.matHigh)}`],
      ...e.addonLines.map(a => [a.label, `${formatMoney(a.low)} – ${formatMoney(a.high)}`]),
      ['Target R-value', `R-${s.rval} (Zone ${s.zone})`]
    ];
    return h('div', {},
      h('div', { class: 'hero' },
        h('span', { class: 'hero-label', text: 'Estimated project cost' }),
        h('div', { class: 'hero-range', text: `${formatMoney(e.low)} – ${formatMoney(e.high)}` }),
        h('span', { class: 'hero-typical', text: `Typical local price: ${formatMoney(e.typical)}` })),
      delivery === 'sent' ? h('div', { class: 'notice ok', text: '✓ Your details were sent. An advisor may reach out soon.' }) : null,
      delivery === 'queued' ? h('div', { class: 'notice warn', text: 'You’re offline — your details are saved and will be sent automatically once you’re back online.' }) : null,
      h('div', { class: 'breakdown' }, rows.map(([l, v]) =>
        h('div', { class: 'b-row' }, h('span', { class: 'b-label', text: l }), h('span', { class: 'b-val', text: v })))),
      h('p', { class: 'disclaimer', text: 'Estimates are approximate and vary by region, contractor and attic conditions. A minimum project charge of $650 applies.' }),
      h('div', { class: 'cta' },
        h('a', { class: 'btn btn-primary', href: `tel:${CONFIG.PHONE_DIGITS}`, onclick: () => trackPhoneClick('Results Call Button') }, `Call ${CONFIG.PHONE_DISPLAY}`),
        h('a', { class: 'btn btn-secondary', href: `${CONFIG.SITE_URL}/`, target: '_blank', rel: 'noopener noreferrer' }, 'Find local contractors'),
        h('button', { class: 'btn btn-ghost', type: 'button', text: 'Start over', onclick: restart })));
  }

  function restart() {
    s = fresh(); contact = { name: '', phone: '', email: '', consent: false }; result = null;
    clearDraft(); go(STEP.SERVICE);
  }

  // ---------- render ----------
  function render() {
    const views = [viewService, viewDetails, viewZone, viewAdvisor, viewContact, viewResult];
    stage.replaceChildren(views[s.step]());
    updateNav();
  }

  // ---------- prefill from context menu ----------
  function applyPrefill(p) {
    if (!p || Date.now() - (p.ts || 0) > 60000) return;
    if (p.zip && isValidZip(p.zip)) { s.zip = p.zip; const z = zoneForZip(p.zip); if (z) { s.zone = z; const o = getZoneOptions(z)[0]; s.rval = o.rval; s.rMult = o.mult; } }
    if (p.sqft && parseSqft(p.sqft)) s.sqft = String(parseSqft(p.sqft));
    chrome.storage.session.remove(STORAGE_KEYS.PREFILL).catch(() => {});
    persist(); render();
  }

  // ---------- init ----------
  (async function init() {
    try {
      const [{ [STORAGE_KEYS.DRAFT]: draft }, { [STORAGE_KEYS.PREFILL]: pre }, { [THEME_KEY]: savedTheme }] = await Promise.all([
        chrome.storage.local.get(STORAGE_KEYS.DRAFT),
        chrome.storage.session.get(STORAGE_KEYS.PREFILL),
        chrome.storage.local.get(THEME_KEY)
      ]);
      if (savedTheme) applyTheme(savedTheme);
      else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) applyTheme('dark');
      else applyTheme('light');

      if (draft && typeof draft === 'object' && draft.step < STEP.RESULT) s = { ...fresh(), ...draft };
      applyPrefill(pre);
    } catch (_) { /* first run or storage unavailable */ }
    render();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'session' && changes[STORAGE_KEYS.PREFILL]) applyPrefill(changes[STORAGE_KEYS.PREFILL].newValue);
    });
  })();
}
