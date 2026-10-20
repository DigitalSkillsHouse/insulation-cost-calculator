// Wall Insulation Cost Estimator Logic

const SUPABASE_URL = 'https://lvrtjmabwgjaqbgddtay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cnRqbWFid2dqYXFiZ2RkdGF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0OTc4MTYsImV4cCI6MjEwNDA3MzgxNn0.jXjF-ue_aJzsFgBvNnzXb4fd7rLTvgPekzojnKbLS60';

(function () {
  const state = {
    step: 0,
    sqft: null,
    framing: null,   // '2x4' | '2x6' | 'retrofit'
    material: null,  // 'fiberglass' | 'mineral_wool' | 'spray_open' | 'spray_closed' | 'blown_retrofit'
    zip: null,
    zone: null,
    city: null,
    baseLow: 0, baseHigh: 0,
    rval: null,
    addons: {},
    name: '', phone: '', email: ''
  };

  // ── Material data ──────────────────────────────────────────────────────────
  const MATERIALS = {
    fiberglass: {
      label: 'Fiberglass Batt',
      perSqftLow:  { '2x4': 1.00, '2x6': 1.20 },
      perSqftHigh: { '2x4': 1.60, '2x6': 1.85 },
      rval:        { '2x4': 'R-13', '2x6': 'R-21' },
      desc: 'Most affordable. Pre-cut batts fit standard 2×4 and 2×6 stud cavities. Easy DIY or fast contractor install.',
      icon: '🧱'
    },
    mineral_wool: {
      label: 'Mineral Wool (Rockwool)',
      perSqftLow:  { '2x4': 1.50, '2x6': 1.85 },
      perSqftHigh: { '2x4': 2.60, '2x6': 3.10 },
      rval:        { '2x4': 'R-15', '2x6': 'R-23' },
      desc: 'Fire resistant, soundproof, and moisture-resistant. Higher upfront cost but better performance than fiberglass.',
      icon: '🔥'
    },
    spray_open: {
      label: 'Open-Cell Spray Foam',
      perSqftLow:  { '2x4': 1.40, '2x6': 2.00 },
      perSqftHigh: { '2x4': 2.10, '2x6': 2.80 },
      rval:        { '2x4': 'R-13', '2x6': 'R-19' },
      desc: 'Expands to fill every gap and irregularity. Good air sealing. Lower R-value per inch than closed-cell.',
      icon: '💨'
    },
    spray_closed: {
      label: 'Closed-Cell Spray Foam',
      perSqftLow:  { '2x4': 3.50, '2x6': 5.00 },
      perSqftHigh: { '2x4': 5.50, '2x6': 7.50 },
      rval:        { '2x4': 'R-21', '2x6': 'R-39' },
      desc: 'Maximum R-value per inch. Acts as both insulation and vapor barrier. Best for extreme climates.',
      icon: '❄️'
    },
    blown_retrofit: {
      label: 'Blown-In Retrofit',
      perSqftLow:  { '2x4': 1.50, '2x6': 2.00 },
      perSqftHigh: { '2x4': 3.50, '2x6': 4.50 },
      rval:        { '2x4': 'R-13', '2x6': 'R-21' },
      desc: 'For existing finished walls. Holes drilled, cellulose blown in, patched. No drywall tear-out needed.',
      icon: '🏠'
    }
  };

  // ── ZIP → Climate zone ─────────────────────────────────────────────────────
  const zipToZone = (zip) => {
    const z = parseInt(zip, 10);
    if (z >= 99500 && z <= 99999) return { zone: 7, city: 'Alaska' };
    if (z >= 96700 && z <= 96999) return { zone: 1, city: 'Hawaii' };
    if ((z >= 32000 && z <= 34999) || (z >= 75000 && z <= 79999) || (z >= 77000 && z <= 77999)) {
      if (z >= 77000 && z <= 77999) return { zone: 2, city: 'Houston area' };
      return { zone: 2, city: 'Gulf Coast' };
    }
    if ((z >= 30000 && z <= 31999) || (z >= 27000 && z <= 28999)) return { zone: 3, city: '' };
    if ((z >= 20000 && z <= 26999) || (z >= 37000 && z <= 38999) || (z >= 40000 && z <= 42999)) return { zone: 4, city: '' };
    if ((z >= 43000 && z <= 49999) || (z >= 50000 && z <= 52999) || (z >= 60000 && z <= 62999)) return { zone: 5, city: '' };
    if ((z >= 53000 && z <= 54999) || (z >= 55000 && z <= 56999)) return { zone: 6, city: '' };
    if ((z >= 57000 && z <= 57999) || (z >= 58000 && z <= 58999) || (z >= 59000 && z <= 59999)) return { zone: 6, city: '' };
    if (z >= 80000 && z <= 81999) return { zone: 5, city: '' };
    if (z >= 82000 && z <= 83999) return { zone: 6, city: '' };
    if (z >= 84000 && z <= 84999) return { zone: 5, city: '' };
    if (z >= 85000 && z <= 86999) return { zone: 2, city: 'Arizona' };
    if (z >= 87000 && z <= 88999) return { zone: 3, city: 'New Mexico' };
    if (z >= 89000 && z <= 89999) return { zone: 3, city: 'Nevada' };
    if (z >= 90000 && z <= 91999) return { zone: 3, city: 'LA area' };
    if (z >= 92000 && z <= 96699) return { zone: 3, city: 'California' };
    if (z >= 97000 && z <= 97999) return { zone: 4, city: 'Oregon' };
    if (z >= 98000 && z <= 98599) return { zone: 4, city: 'Washington' };
    if (z >= 98600 && z <= 99499) return { zone: 5, city: 'Washington' };
    // Northeast
    if ((z >= 1000 && z <= 2999) || (z >= 3000 && z <= 3999)) return { zone: 6, city: '' };
    if (z >= 4000 && z <= 4999) return { zone: 6, city: 'Maine' };
    if (z >= 5000 && z <= 5999) return { zone: 6, city: 'Vermont' };
    if (z >= 6000 && z <= 6999) return { zone: 5, city: 'Connecticut' };
    if (z >= 7000 && z <= 8999) return { zone: 4, city: 'New Jersey' };
    if (z >= 10000 && z <= 14999) return { zone: 5, city: 'New York' };
    if (z >= 15000 && z <= 19999) return { zone: 5, city: 'Pennsylvania' };
    return { zone: 4, city: '' };
  };

  // ── Zone recommendation ────────────────────────────────────────────────────
  const ZONE_INFO = {
    1: { name: 'Zone 1 — Very Hot & Humid', rec: 'R-13', recLabel: 'DOE code minimum' },
    2: { name: 'Zone 2 — Hot & Humid',      rec: 'R-13', recLabel: 'DOE code minimum' },
    3: { name: 'Zone 3 — Warm',             rec: 'R-15', recLabel: 'DOE recommended' },
    4: { name: 'Zone 4 — Mixed',            rec: 'R-13 to R-20', recLabel: 'DOE recommended' },
    5: { name: 'Zone 5 — Cool',             rec: 'R-20 to R-21', recLabel: 'DOE recommended' },
    6: { name: 'Zone 6 — Cold',             rec: 'R-20 to R-21', recLabel: 'DOE required' },
    7: { name: 'Zone 7 — Very Cold',        rec: 'R-21+', recLabel: 'DOE required' },
    8: { name: 'Zone 8 — Subarctic',        rec: 'R-21+', recLabel: 'DOE required' }
  };

  // ── DOM helpers ────────────────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const show = (id) => { const el = $(id); if (el) el.hidden = false; };
  const hide = (id) => { const el = $(id); if (el) el.hidden = true; };
  const fmt = (n) => '$' + Math.round(n).toLocaleString();

  let maxStepReached = 0;

  function isStepAccessible(targetStep) {
    if (targetStep === 0) return true;
    if (targetStep === 1) return !!state.sqft;
    if (targetStep === 2) return !!(state.sqft && state.framing);
    if (targetStep === 3) return !!(state.sqft && state.framing && state.material);
    if (targetStep === 4) return !!(state.sqft && state.framing && state.material && state.zip);
    return false;
  }

  function setStep(n) {
    state.step = n;
    if (n > maxStepReached) maxStepReached = n;

    document.querySelectorAll('.step-panel').forEach((el, i) => {
      el.hidden = i !== n;
    });

    // Update sidebar steps active & done status
    document.querySelectorAll('.sidebar-step').forEach((el, i) => {
      el.classList.remove('active', 'done');
      if (i === n) {
        el.classList.add('active');
        el.style.cursor = 'pointer';
      } else if (i < n) {
        el.classList.add('done');
        el.style.cursor = 'pointer';
      } else if (i <= maxStepReached || isStepAccessible(i)) {
        el.style.cursor = 'pointer';
      } else {
        el.style.cursor = 'not-allowed';
      }
    });

    // Update progress bar
    const pct = Math.round((n / 4) * 100);
    const bar = $('progressBar');
    if (bar) { bar.style.width = pct + '%'; bar.setAttribute('aria-valuenow', pct); }
    const pLabel = $('progressLabel');
    const stepLabels = ['Area', 'Wall Type', 'Material', 'Location', 'Results'];
    if (pLabel) pLabel.textContent = 'Step ' + (n + 1) + ' of 5 — ' + (stepLabels[n] || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initSidebarClicks() {
    document.querySelectorAll('.sidebar-step').forEach((el, i) => {
      el.addEventListener('click', () => {
        setStep(i);
      });
    });
  }

  function calcCost() {
    const mat = MATERIALS[state.material];
    const framing = state.framing === 'retrofit' ? '2x4' : state.framing;
    const sqft = state.sqft;
    const low  = mat.perSqftLow[framing]  * sqft;
    const high = mat.perSqftHigh[framing] * sqft;
    state.baseLow  = low;
    state.baseHigh = high;
    return { low, high };
  }

  // ── Step 0: Area ────────────────────────────────────────────────────────────
  function initStep0() {
    const sqftInput    = $('sqftInput');
    const dimToggle    = $('dimToggle');
    const dimCalc      = $('dimCalc');
    const lengthInput  = $('wallLength');
    const heightInput  = $('wallHeight');
    const countInput   = $('wallCount');
    const calcDimBtn   = $('calcDimBtn');
    const nextBtn0     = $('nextBtn0');
    const sqftDisplay  = $('sqftDisplay');
    let usingDim = false;

    if (dimToggle) dimToggle.addEventListener('click', () => {
      usingDim = !usingDim;
      dimCalc.hidden = !usingDim;
      sqftInput.parentElement.hidden = usingDim;
      dimToggle.textContent = usingDim ? '← Enter total sq ft instead' : 'Or enter wall dimensions →';
    });

    if (calcDimBtn) calcDimBtn.addEventListener('click', () => {
      const l = parseFloat(lengthInput.value) || 0;
      const h = parseFloat(heightInput.value) || 8;
      const c = parseInt(countInput.value) || 1;
      const total = Math.round(l * h * c);
      if (total > 0) {
        sqftInput.value = total;
        sqftDisplay.textContent = total.toLocaleString() + ' sq ft';
        sqftDisplay.hidden = false;
      }
    });

    if (nextBtn0) nextBtn0.addEventListener('click', () => {
      const v = parseFloat(sqftInput.value);
      if (!v || v < 10) { showErr('sqftErr', 'Please enter at least 10 sq ft.'); return; }
      if (v > 50000) { showErr('sqftErr', 'That seems very large — double-check your entry.'); return; }
      clearErr('sqftErr');
      state.sqft = v;
      setStep(1);
    });
  }

  // ── Step 1: Framing ────────────────────────────────────────────────────────
  function initStep1() {
    document.querySelectorAll('[data-framing]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-framing]').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.framing = btn.dataset.framing;

        // Show/hide material options based on framing
        const retrofitNote = $('retrofitNote');
        const openCellCard = $('card-spray_open');
        const closedCellCard = $('card-spray_closed');
        const blownCard = $('card-blown_retrofit');
        if (state.framing === 'retrofit') {
          if (retrofitNote) retrofitNote.hidden = false;
          if (blownCard) blownCard.hidden = false;
          if (openCellCard) openCellCard.hidden = true;
          if (closedCellCard) closedCellCard.hidden = true;
        } else {
          if (retrofitNote) retrofitNote.hidden = true;
          if (blownCard) blownCard.hidden = true;
          if (openCellCard) openCellCard.hidden = false;
          if (closedCellCard) closedCellCard.hidden = false;
        }
        setStep(2);
      });
    });
  }

  // ── Step 2: Material ───────────────────────────────────────────────────────
  function initStep2() {
    document.querySelectorAll('[data-material]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-material]').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.material = btn.dataset.material;
        setStep(3);
      });
    });
    const backBtn1 = $('backBtn1');
    if (backBtn1) backBtn1.addEventListener('click', () => setStep(1));
  }

  // ── Step 3: ZIP / Climate Zone ─────────────────────────────────────────────
  function initStep3() {
    const zipInput = $('zipInput');
    const nextBtn3 = $('nextBtn3');
    const backBtn2 = $('backBtn2');

    if (backBtn2) backBtn2.addEventListener('click', () => setStep(2));

    if (nextBtn3) nextBtn3.addEventListener('click', () => {
      const zip = (zipInput.value || '').trim().replace(/\D/g, '').substring(0, 5);
      if (zip.length < 5) { showErr('zipErr', 'Enter a valid 5-digit ZIP code.'); return; }
      clearErr('zipErr');
      const result = zipToZone(zip);
      state.zip  = zip;
      state.zone = result.zone;
      state.city = result.city;
      buildResults();
      setStep(4);
    });
  }

  // ── Step 4: Results ────────────────────────────────────────────────────────
  function buildResults() {
    const { low, high } = calcCost();
    const mat      = MATERIALS[state.material];
    const framing  = state.framing === 'retrofit' ? '2x4' : state.framing;
    const zone     = ZONE_INFO[state.zone] || ZONE_INFO[4];
    const rval     = mat.rval[framing];

    // Headline numbers
    setText('resLow',   fmt(low));
    setText('resHigh',  fmt(high));
    setText('resSqft',  state.sqft.toLocaleString());
    setText('resMat',   mat.label);
    setText('resRval',  rval);
    setText('resZone',  zone.name);
    setText('resZoneRec', zone.rec + ' — ' + zone.recLabel);

    // Per sq ft
    setText('resPerSqLow',  '$' + mat.perSqftLow[framing].toFixed(2));
    setText('resPerSqHigh', '$' + mat.perSqftHigh[framing].toFixed(2));

    // Framing label
    const framingLabel = state.framing === 'retrofit' ? 'Existing wall (retrofit)' :
      state.framing === '2x4' ? '2×4 stud wall (3.5" cavity)' : '2×6 stud wall (5.5" cavity)';
    setText('resFraming', framingLabel);
    setText('resMat2', mat.label);
    setText('resFraming2', framingLabel);

    // R-value context
    const rNum = parseInt(rval.replace(/\D.*/, ''));
    const zoneRec = parseInt((zone.rec || '13').replace(/[^\d].*/,''));
    const rStatus = rNum >= zoneRec ? '✓ Meets DOE minimum for your climate zone' : '⚠ Below DOE minimum — consider upgrading material or framing';
    setText('resRvalStatus', rStatus);
    const rStatusEl = $('resRvalStatus');
    if (rStatusEl) rStatusEl.style.color = rNum >= zoneRec ? 'var(--accent)' : 'var(--warn)';

    // Back button
    const backBtn3 = $('backBtn3');
    if (backBtn3) backBtn3.addEventListener('click', () => setStep(3));
  }

  function setText(id, val) {
    const el = $(id); if (el) el.textContent = val;
  }

  function showErr(id, msg) {
    const el = $(id);
    if (el) { el.textContent = msg; el.hidden = false; }
  }
  function clearErr(id) {
    const el = $(id);
    if (el) { el.textContent = ''; el.hidden = true; }
  }

  // ── Lead form ──────────────────────────────────────────────────────────────
  function initLeadForm() {
    const form = $('leadFormEl');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name  = ($('leadName').value  || '').trim();
      const phone = ($('leadPhone').value || '').trim();
      const email = ($('leadEmail').value || '').trim();
      if (!name)  { showErr('leadErr', 'Please enter your name.'); return; }
      if (!phone) { showErr('leadErr', 'Please enter your phone number.'); return; }
      clearErr('leadErr');

      const submitBtn = form.querySelector('button[type=submit]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }

      const mat   = MATERIALS[state.material] || {};
      const framing = state.framing === 'retrofit' ? '2x4' : state.framing;

      try {
        await fetch(SUPABASE_URL + '/rest/v1/leads', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            name, phone, email,
            service: 'Wall Insulation',
            material: mat.label || state.material,
            sqft: state.sqft,
            rval: mat.rval ? mat.rval[framing] : '',
            est_range: '$' + Math.round(state.baseLow) + ' – $' + Math.round(state.baseHigh),
            zip: state.zip,
            source_page: 'wall-insulation-calculator',
            source_url: window.location.href
          })
        });
      } catch (_) {}

      hide('leadForm');
      show('leadSuccess');
    });
  }

  // ── Phone click tracking ───────────────────────────────────────────────────
  function trackPhoneClick(btn) {
    try {
      fetch(SUPABASE_URL + '/rest/v1/phone_clicks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          button: btn || 'Call Now',
          dialed: '+1 409-316-9957',
          source_page: 'wall-insulation-calculator',
          source_url: window.location.href
        })
      });
    } catch (_) {}
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    initStep0();
    initStep1();
    initStep2();
    initStep3();
    initLeadForm();
    initSidebarClicks();

    document.querySelectorAll('[data-track-phone]').forEach(el => {
      el.addEventListener('click', () => trackPhoneClick(el.dataset.trackPhone));
    });

    setStep(0);
  });
})();
