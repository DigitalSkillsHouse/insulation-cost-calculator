// Insulation Cost Estimator — Interactive Estimator Logic

const SUPABASE_URL = 'https://lvrtjmabwgjaqbgddtay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cnRqbWFid2dqYXFiZ2RkdGF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0OTc4MTYsImV4cCI6MjEwNDA3MzgxNn0.jXjF-ue_aJzsFgBvNnzXb4fd7rLTvgPekzojnKbLS60';

(function(){
  // Strip any leftover LeadSmart embed — all calculator pages use the native lead form
  const lsIframe = document.getElementById('leadsmartIframe');
  if (lsIframe) {
    lsIframe.src = 'about:blank';
    lsIframe.remove();
  }
  const lsWrap = document.getElementById('leadsmartStep4Wrap');
  if (lsWrap) {
    lsWrap.style.display = 'none';
    lsWrap.remove();
  }

  const state = {
    step: 0,
    service: null,      // 'attic' | 'spray' | 'blown' | 'commercial'
    material: null,     // sub-type
    baseLow: 0, baseHigh: 0,
    sqft: null,
    current: null,       // 'none' | 'topup' | 'replace'
    access: null,        // 'easy' | 'tight'
    zone: null,          // IECC climate zone 1–8
    zip: null,
    rval: null, rMult: 1,
    addons: {},          // {removal:{low,high}, airseal:{...}, radiant:{...}}
    name: '', phone: '', email: '',
    hasAutoPromptedRemoval: false
  };


  // ---------- Climate Zone Data ----------
  // IECC zones 1–8 with R-value options and pricing multipliers.
  // mult is relative to each zone's code minimum (1.0 = code min).
  const climateZoneData = {
    1: { name: 'Zone 1 — Very Hot', code: 'R-30', options: [
      { rval: '30', mult: 1.00, desc: 'IECC code minimum.', bars: [30, 30, 30] },
      { rval: '38', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [40, 50, 60] },
      { rval: '49', mult: 1.50, desc: 'Maximum efficiency.', bars: [60, 78, 95] }
    ]},
    2: { name: 'Zone 2 — Hot-Humid', code: 'R-38', options: [
      { rval: '38', mult: 1.00, desc: 'IECC code minimum.', bars: [40, 40, 40] },
      { rval: '49', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [52, 60, 68] },
      { rval: '60', mult: 1.45, desc: 'Maximum efficiency.', bars: [75, 88, 100] }
    ]},
    3: { name: 'Zone 3 — Warm', code: 'R-38', options: [
      { rval: '38', mult: 1.00, desc: 'IECC code minimum.', bars: [40, 40, 40] },
      { rval: '49', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [52, 60, 68] },
      { rval: '60', mult: 1.45, desc: 'Maximum efficiency.', bars: [75, 88, 100] }
    ]},
    4: { name: 'Zone 4 — Mixed', code: 'R-49', options: [
      { rval: '38', mult: 0.85, desc: 'Below code — upgrade recommended.', bars: [30, 30, 30] },
      { rval: '49', mult: 1.00, desc: 'IECC code minimum.', bars: [48, 56, 64] },
      { rval: '60', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [65, 80, 95] }
    ]},
    5: { name: 'Zone 5 — Cool', code: 'R-49', options: [
      { rval: '49', mult: 1.00, desc: 'IECC code minimum.', bars: [48, 56, 64] },
      { rval: '60', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [65, 80, 95] },
      { rval: '70', mult: 1.45, desc: 'Maximum efficiency.', bars: [75, 88, 100] }
    ]},
    6: { name: 'Zone 6 — Cold', code: 'R-60', options: [
      { rval: '49', mult: 0.85, desc: 'Below code — upgrade recommended.', bars: [30, 30, 30] },
      { rval: '60', mult: 1.00, desc: 'IECC code minimum.', bars: [55, 65, 75] },
      { rval: '70', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [75, 88, 100] }
    ]},
    7: { name: 'Zone 7 — Very Cold', code: 'R-60', options: [
      { rval: '60', mult: 1.00, desc: 'IECC code minimum.', bars: [55, 65, 75] },
      { rval: '70', mult: 1.22, desc: 'ENERGY STAR recommended.', bars: [75, 88, 100] },
      { rval: '80', mult: 1.45, desc: 'Maximum efficiency.', bars: [85, 93, 100] }
    ]},
    8: { name: 'Zone 8 — Subarctic', code: 'R-60+', options: [
      { rval: '60', mult: 1.00, desc: 'Code baseline.', bars: [55, 65, 75] },
      { rval: '70', mult: 1.22, desc: 'Recommended standard.', bars: [75, 88, 100] },
      { rval: '80', mult: 1.45, desc: 'Maximum efficiency.', bars: [85, 93, 100] }
    ]}
  };

  // ---------- DOM Elements & Helpers ----------
  const zipInput = document.getElementById('zipLookup');
  const zipDetectBtn = document.getElementById('zipDetectBtn');
  const zoneField = document.getElementById('zoneField');
  const zoneSelect = document.getElementById('climateZoneSelect');
  let zipDebounceTimer = null;
  let zipAbortController = null;

  function setBtnState(stateName) {
    const zipBtnInner = document.getElementById('zipBtnInner');
    if (!zipBtnInner) return;
    if (stateName === 'loading') {
      zipBtnInner.innerHTML = '<div style="width:14px;height:14px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;"></div>';
    } else if (stateName === 'success') {
      zipBtnInner.innerHTML = '✓';
    } else if (stateName === 'error') {
      zipBtnInner.innerHTML = '!';
    } else {
      zipBtnInner.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
    }
  }

  function setZipStatus(type, msg) {
    const card = document.getElementById('zoneCard');
    if (!card) return;
    if (!msg) {
      card.innerHTML = '';
      return;
    }
    const isSuccess = type === 'success';
    card.innerHTML = `<div style="padding:10px 14px;border-radius:8px;font-size:13px;font-weight:600;margin-top:10px;background:${isSuccess?'rgba(16,185,129,0.1)':'rgba(239,68,68,0.1)'};color:${isSuccess?'#10b981':'#ef4444'};border:1px solid ${isSuccess?'rgba(16,185,129,0.3)':'rgba(239,68,68,0.3)'};">${msg}</div>`;
  }

  function applyZone(zone) {
    state.zone = zone;
    const zdata = climateZoneData[zone];
    if (!zdata) return;

    if (zoneField) zoneField.style.display = 'block';
    if (zoneSelect) zoneSelect.value = zone;

    const rfield = document.getElementById('rvalueField');
    const ropts = document.getElementById('rvalueOptions');
    if (rfield && ropts) {
      ropts.innerHTML = '';
      zdata.options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'opt';
        btn.dataset.rval = opt.rval;
        btn.dataset.mult = opt.mult;
        btn.innerHTML = `
          <span class="opt-title">R-${opt.rval}</span>
          <span class="opt-desc">${opt.desc}</span>
        `;
        btn.addEventListener('click', () => {
          ropts.querySelectorAll('.opt').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          state.rval = opt.rval;
          state.rMult = opt.mult;
          checkStepValid();
        });
        ropts.appendChild(btn);
      });
      rfield.style.display = 'block';
      // Auto-select code minimum by default
      const firstOpt = ropts.querySelector('.opt');
      if (firstOpt) firstOpt.click();
    }
    checkStepValid();
  }

  async function lookupZoneByZip(prefix, signal) {
    const known = window.icaZoneForZip(prefix);
    if (known) return known;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/zip_zones?zip_prefix=eq.${prefix}&select=zone`,
        {
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
          signal: signal
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0 && data[0].zone) {
          return data[0].zone;
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') throw e;
    }
    return null;
  }
  
  async function performZipLookup(rawVal) {
    const val = (rawVal || '').replace(/\D/g, '').slice(0, 5);
    if (val.length < 5) return;

    if (zipAbortController) {
      zipAbortController.abort();
    }
    zipAbortController = new AbortController();
    const signal = zipAbortController.signal;

    state.zip = val;
    setBtnState('loading');
    setZipStatus('loading', '⏳ Detecting climate zone...');

    const prefix = val.slice(0, 3);
    try {
      const zone = await lookupZoneByZip(prefix, signal);

      if (zone) {
        setBtnState('success');
        setZipStatus('success', `✓ Zone ${zone} detected`);
        applyZone(zone);
      } else {
        setBtnState('error');
        setZipStatus('error', '⚠️ Zone not found — select below');
        if (zoneField) zoneField.style.display = 'block';
        if (zoneSelect) zoneSelect.value = '';
        state.zone = null;
        const rfield = document.getElementById('rvalueField');
        if (rfield) rfield.style.display = 'none';
        checkStepValid();
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      setBtnState('error');
      setZipStatus('error', '⚠️ Lookup failed — select below');
    }
  }

  if (zipInput) {
    zipInput.addEventListener('input', () => {
      clearTimeout(zipDebounceTimer);
      const val = zipInput.value.replace(/\D/g, '').slice(0, 5);
      zipInput.value = val;

      // Reset state if input is cleared or partial
      if (val.length < 5) {
        state.zip = null;
        setBtnState('idle');
        setZipStatus('', '');
        if (zoneField) zoneField.style.display = 'none';
        if (zoneSelect) zoneSelect.value = '';
        const rfield = document.getElementById('rvalueField');
        if (rfield) rfield.style.display = 'none';
        const zcard = document.getElementById('zoneCard');
        if (zcard) zcard.innerHTML = '';
        state.zone = null;
        state.rval = null;
        checkStepValid();
        return;
      }

      // 5 digits entered — debounce lookup
      zipDebounceTimer = setTimeout(() => {
        performZipLookup(val);
      }, 350);
    });

    zipInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(zipDebounceTimer);
        performZipLookup(zipInput.value);
      }
    });
  }

  if (zipDetectBtn) {
    zipDetectBtn.addEventListener('click', (e) => {
      e.preventDefault();
      clearTimeout(zipDebounceTimer);
      if (zipInput && zipInput.value.trim().length >= 5) {
        performZipLookup(zipInput.value);
      } else if (zipInput) {
        zipInput.focus();
      }
    });
  }

  if (zoneSelect) {
    zoneSelect.addEventListener('change', () => {
      const zone = parseInt(zoneSelect.value, 10);
      if (zone) {
        applyZone(zone);
        setZipStatus('success', `✓ Zone ${zone} selected`);
      } else {
        state.zone = null;
        state.rval = null;
        const rfield = document.getElementById('rvalueField');
        if (rfield) rfield.style.display = 'none';
        const zcard = document.getElementById('zoneCard');
        if (zcard) zcard.innerHTML = '';
        checkStepValid();
      }
    });
  }

  const labels = [
    document.getElementById('lbl0'),
    document.getElementById('lbl1'),
    document.getElementById('lbl2'),
    document.getElementById('lbl4')
  ];
  const topCircles = [
    document.getElementById('top-circ-0'),
    document.getElementById('top-circ-1'),
    document.getElementById('top-circ-2'),
    document.getElementById('top-circ-3')
  ];
  const navRow = document.getElementById('navRow');
  const backBtn = document.getElementById('backBtn');
  const nextBtn = document.getElementById('nextBtn');
  const contactFormWrap = document.getElementById('contactFormWrap');
  const PHONE = '(877) 720-9104';

  const materialOptions = {
    attic: {
      label: 'Which residential attic material?',
      options: [
        {id:'fiberglass', title:'Blown Fiberglass', desc:'Budget-friendly blown fiber.', low:1.00, high:1.90},
        {id:'cellulose', title:'Blown Cellulose', desc:'Recycled dense paper fiber.', low:1.10, high:2.00},
        {id:'batt', title:'Fiberglass Batt', desc:'Standard framing insulation panels.', low:0.90, high:1.80}
      ]
    },
    spray: {
      label: 'Open-cell, closed-cell, or hybrid?',
      options: [
        {id:'open', title:'Open-Cell', desc:'Air seals and fills structures.', low:1.80, high:2.80},
        {id:'hybrid', title:'Hybrid (Flash & Batt)', desc:'Closed-cell seal + fiberglass fill.', low:2.20, high:3.20},
        {id:'closed', title:'Closed-Cell', desc:'High density and vapor block.', low:2.80, high:4.50}
      ]
    },
    blown: {
      label: 'Which blown-in material?',
      options: [
        {id:'fiberglass', title:'Blown Fiberglass', desc:'Budget-friendly blown fiber.', low:1.00, high:1.90},
        {id:'cellulose', title:'Blown Cellulose', desc:'Recycled dense paper fiber.', low:1.10, high:2.00}
      ]
    },
    wall: {
      label: 'Which wall insulation material?',
      options: [
        {id:'batt', title:'Fiberglass Batt', desc:'Standard framing insulation panels for studs.', low:1.00, high:1.90},
        {id:'blown_wall', title:'Blown-In Retrofit', desc:'Dense-pack cellulose or fiberglass in existing walls.', low:1.80, high:3.00},
        {id:'spray_wall', title:'Spray Foam', desc:'High performance air barrier for cavity walls.', low:2.20, high:5.50}
      ]
    },
    commercial: {
      label: 'Select commercial grade',
      options: [
        {id:'comm_standard', title:'Standard Commercial', desc:'Commercial-grade insulation material.', low:2.20, high:4.50}
      ]
    }
  };

  // ---------- Step 0: Service Selection ----------
  document.querySelectorAll('#serviceOptions .opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#serviceOptions .opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.service = btn.dataset.service;
      state.material = null;
      
      // Dynamic Step 1 Title & Label updates based on selected service
      const step1Title = document.querySelector('.step[data-step="1"] .step-title');
      const sideStep1Title = document.querySelector('#lbl1 .side-title');
      const currentInsLabel = document.querySelector('.step[data-step="1"] .field label');
      
      if (state.service === 'wall') {
        if (step1Title) step1Title.textContent = 'What is the size of your wall area?';
        if (sideStep1Title) sideStep1Title.textContent = 'Wall Size';
        if (currentInsLabel) currentInsLabel.textContent = 'Current wall insulation';
      } else if (state.service === 'spray' || state.service === 'commercial') {
        if (step1Title) step1Title.textContent = 'What is the size of your project area?';
        if (sideStep1Title) sideStep1Title.textContent = 'Project Size';
        if (currentInsLabel) currentInsLabel.textContent = 'Current insulation';
      } else {
        if (step1Title) step1Title.textContent = 'What is the size of your attic?';
        if (sideStep1Title) sideStep1Title.textContent = 'Attic Size';
        if (currentInsLabel) currentInsLabel.textContent = 'Current attic insulation';
      }

      renderMaterialSub();
      checkStepValid();
    });
  });

  function renderMaterialSub() {
    const sub = document.getElementById('materialSub');
    const wrap = document.getElementById('materialSubOptions');
    const label = document.getElementById('materialSubLabel');
    const cfg = materialOptions[state.service];
    if (!sub || !wrap || !label || !cfg) return;

    label.textContent = cfg.label;
    wrap.innerHTML = '';
    cfg.options.forEach(o => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = `<span class="opt-title">${o.title}</span><span class="opt-desc">${o.desc}</span>`;
      b.addEventListener('click', () => {
        wrap.querySelectorAll('.opt').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
        state.material = o.id;
        state.baseLow = o.low;
        state.baseHigh = o.high;
        checkStepValid();
        if (window.innerWidth <= 768 && nextBtn) {
          setTimeout(() => {
            nextBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 100);
        }
      });
      wrap.appendChild(b);
    });
    sub.style.display = 'block';
    if (window.innerWidth <= 768) {
      setTimeout(() => {
        sub.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
    // Auto-select if only one option exists
    if (cfg.options.length === 1) {
      wrap.querySelector('.opt').click();
    }
  }

  // ---------- Step 1: Attic Details ----------
  const sqftInput = document.getElementById('sqft');
  const calcLen = document.getElementById('calcLength');
  const calcWid = document.getElementById('calcWidth');
  const calcRes = document.getElementById('calcResult');

  if (sqftInput) {
    sqftInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!isNaN(val) && val > 0) {
        state.sqft = val;
        if (calcRes && (!calcLen || isNaN(parseFloat(calcLen.value)) || !calcWid || isNaN(parseFloat(calcWid.value)))) {
          calcRes.textContent = Math.round(val);
        }
      } else {
        state.sqft = null;
        if (calcRes && (!calcLen || isNaN(parseFloat(calcLen.value)))) {
          calcRes.textContent = "0";
        }
      }
      checkStepValid();
    });
  }

  if (calcLen && calcWid && calcRes && sqftInput) {
    const updateLwCalc = () => {
      let l = parseFloat(calcLen.value);
      let w = parseFloat(calcWid.value);
      if (!isNaN(l) && !isNaN(w) && l > 0 && w > 0) {
        let res = Math.round(l * w);
        calcRes.textContent = res;
        sqftInput.value = res;
        state.sqft = res;
      } else {
        calcRes.textContent = sqftInput.value || "0";
      }
      checkStepValid();
    };
    calcLen.addEventListener('input', updateLwCalc);
    calcWid.addEventListener('input', updateLwCalc);
  }

  document.querySelectorAll('#currentOptions .opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#currentOptions .opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.current = btn.dataset.current;
      checkStepValid();
    });
  });

  document.querySelectorAll('#accessOptions .opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#accessOptions .opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.access = btn.dataset.access;
      checkStepValid();
    });
  });

  // ---------- Step 2: R-Value & Add-ons ----------
  document.querySelectorAll('#rvalueOptions .opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#rvalueOptions .opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.rval = btn.dataset.rval;
      state.rMult = parseFloat(btn.dataset.mult);
      checkStepValid();
    });
  });

  document.querySelectorAll('.addon input[type=checkbox]').forEach(cb => {
    cb.addEventListener('change', () => {
      const label = cb.closest('.addon');
      const key = cb.dataset.addon;
      if (cb.checked) {
        if (label) label.classList.add('checked');
        state.addons[key] = { low: parseFloat(cb.dataset.low), high: parseFloat(cb.dataset.high) };
      } else {
        if (label) label.classList.remove('checked');
        delete state.addons[key];
      }
    });
  });

  // ---------- Step Wizard Validation & Navigation ----------
  function checkStepValid() {
    let valid = false;
    if (state.step === 0) {
      valid = !!(state.service && state.material);
    } else if (state.step === 1) {
      const hasSqft = !!(state.sqft || (sqftInput && parseFloat(sqftInput.value) > 0));
      valid = hasSqft && !!state.current && !!state.access;
      if (sqftInput && parseFloat(sqftInput.value) > 0) state.sqft = parseFloat(sqftInput.value);
    } else if (state.step === 2) {
      valid = !!(state.zone && state.rval);
    } else {
      valid = true;
    }
    if (nextBtn) {
      nextBtn.disabled = !valid;
    }
    return valid;
  }

  function validateContactStep() {
    const nameEl = document.getElementById('leadName');
    const phoneEl = document.getElementById('leadPhone');
    const emailEl = document.getElementById('leadEmail');
    let ok = true;

    function toggle(id, cond) {
      const err = document.getElementById('err-' + id);
      if (err) err.classList.toggle('show', !cond);
      if (!cond) ok = false;
    }

    if (nameEl) toggle('leadName', nameEl.value.trim().length >= 2);
    if (phoneEl) toggle('leadPhone', /^[\d()+\-\s]{7,}$/.test(phoneEl.value.trim()));
    if (emailEl) {
      const emailVal = emailEl.value.trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);
      toggle('leadEmail', emailOk);
    }

    if (ok) {
      state.name = nameEl ? nameEl.value.trim() : '';
      state.phone = phoneEl ? phoneEl.value.trim() : '';
      state.email = emailEl ? emailEl.value.trim() : '';
    }
    return ok;
  }

  async function submitLeadWithLocation() {
    const activeAddons = Object.keys(state.addons || {}).filter(k => state.addons[k]);
    // Use the same engine as the results screen — do not use a separate baseMultMap
    const r = calculate();
    const serviceNames = {
      attic: 'Attic Insulation',
      spray: 'Spray Foam',
      blown: 'Blown-In Insulation',
      wall: 'Wall Insulation',
      commercial: 'Commercial Insulation'
    };
    const materialTitle = (() => {
      const cfg = materialOptions[state.service];
      const match = cfg && cfg.options ? cfg.options.find((o) => o.id === state.material) : null;
      return (match && match.title) || state.material || 'Blown-In';
    })();

    const payload = {
      name: state.name || '',
      phone: state.phone || '',
      email: state.email || '',
      service: serviceNames[state.service] || 'Attic Insulation',
      material: materialTitle,
      sqft: r.sqft,
      climate_zone: state.zone ? 'Zone ' + state.zone : '',
      rval: state.rval ? 'R-' + state.rval : 'R-38',
      addons: activeAddons,
      est_range: fmt(r.low) + ' – ' + fmt(r.high),
      estimatedLow: Math.round(r.low),
      estimatedHigh: Math.round(r.high),
      zip: state.zip || (zipInput ? zipInput.value.trim() : '') || '',
      source_page: window.location.pathname || '/',
      source_url: window.location.href || '/'
    };

    let errEl = document.getElementById('step4ErrorMsg');
    if (!errEl) {
      const step4El = document.querySelector('.step[data-step="4"]');
      if (step4El) {
        errEl = document.createElement('div');
        errEl.id = 'step4ErrorMsg';
        errEl.className = 'step4-error';
        errEl.style.cssText = 'display:none; color:#ef4444; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:8px; padding:12px; font-size:13px; font-weight:600; text-align:center; margin-top:14px;';
        step4El.appendChild(errEl);
      }
    }

    try {
      const res = await fetch('/api/leads?action=save_lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.success) {
        throw new Error((data && data.error) || 'Submission failed');
      }
      if (errEl) errEl.style.display = 'none';
      return true;
    } catch (err) {
      console.warn('[Lead Submit Warning]', err);
      if (errEl) {
        errEl.textContent = 'Network or submission error. Please click "Try Again" to retry.';
        errEl.style.display = 'block';
      }
      return false;
    }
  }

  function updateMeter() {
    const visualIndexMap = [0, 1, 2, 2, 2, 3, 3];
    const visualIdx = visualIndexMap[state.step] !== undefined ? visualIndexMap[state.step] : 0;
    
    labels.forEach((el, i) => {
      if (el) {
        el.classList.remove('active', 'done');
        if (i < visualIdx) el.classList.add('done');
        if (i === visualIdx) el.classList.add('active');
      }
    });

    topCircles.forEach((el, i) => {
      if (el) {
        el.classList.remove('active', 'done');
        if (i < visualIdx) el.classList.add('done');
        if (i === visualIdx) el.classList.add('active');
      }
    });

    const topProgressText = document.getElementById('top-progress-text');
    if (topProgressText) {
      topProgressText.textContent = `Step ${visualIdx + 1} of 4`;
    }
  }

  labels.forEach((el, i) => {
    if (el) {
      el.addEventListener('click', () => {
        const targetStepMap = [0, 1, 2, 5];
        const targetStep = targetStepMap[i];
        if (el.classList.contains('done')) goToStep(targetStep);
      });
    }
  });

  topCircles.forEach((el, i) => {
    if (el) {
      el.addEventListener('click', () => {
        const targetStepMap = [0, 1, 2, 5];
        const targetStep = targetStepMap[i];
        if (el.classList.contains('done')) goToStep(targetStep);
      });
    }
  });

  let loadingTimer = null;
  let loadingInterval = null;

  function goToStep(n) {
    if (loadingTimer) clearTimeout(loadingTimer);
    if (loadingInterval) clearInterval(loadingInterval);

    if (n >= 4 && (!state.service || !state.material || !state.sqft || !state.rval)) {
      if (!state.service || !state.material) n = 0;
      else if (!state.sqft || !state.current || !state.access) n = 1;
      else if (!state.rval) n = 2;
    }

    document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
    const stepEl = document.querySelector(`.step[data-step="${n}"]`);
    if (stepEl) {
      stepEl.classList.add('active');
    }
    state.step = n;
    updateMeter();
    if (backBtn) {
      backBtn.disabled = (n === 0);
      backBtn.style.visibility = (n === 0) ? 'hidden' : 'visible';
    }

    const calcGrid = document.querySelector('.calculator-grid');
    if (calcGrid) {
      if (n === 3 || n === 6) {
        calcGrid.classList.add('advisor-full-view');
      } else {
        calcGrid.classList.remove('advisor-full-view');
      }
    }

    // Show/hide sidebar advisor card — only on Step 5 (estimate results)
    const sidebarAdvisorCard = document.getElementById('sidebarAdvisorCard');
    const calcSidebar = document.querySelector('.calc-sidebar');
    if (calcSidebar) {
      if (n === 5) {
        calcSidebar.classList.add('advisor-only');
      } else {
        calcSidebar.classList.remove('advisor-only');
      }
    }
    if (sidebarAdvisorCard) {
      sidebarAdvisorCard.style.display = (n === 5) ? 'block' : 'none';
    }

    if (n === '3-loading') {
      if (navRow) navRow.style.display = 'none';
      const statusText = document.getElementById('loadingStatusText');
      const messages = [
        "Analyzing attic size & specifications...",
        "Applying material and labor rates...",
        "Formulating target R-value savings...",
        "Preparing your estimate..."
      ];
      let idx = 0;
      if (statusText) statusText.textContent = messages[0];
      
      loadingInterval = setInterval(() => {
        idx++;
        if (idx < messages.length && statusText) {
          statusText.textContent = messages[idx];
        }
      }, 600);

      loadingTimer = setTimeout(() => {
        goToStep(4);
      }, 2500);

    } else if (n === 3) {
      if (navRow) navRow.style.display = 'flex';
      if (nextBtn) {
        nextBtn.textContent = 'Skip & show my estimate \u2192';
        nextBtn.disabled = false;
      }
    } else if (n === 6) {
      // Step 6: Full-width contractor directory — no nav row
      if (navRow) navRow.style.display = 'none';

    } else if (n === 5) {
      renderResults();
      if (navRow) navRow.style.display = 'none';

    } else if (n === 4) {
      if (contactFormWrap) contactFormWrap.style.display = 'block';
      if (nextBtn) {
        nextBtn.style.display = 'inline-flex';
        nextBtn.textContent = 'See my estimate';
        nextBtn.disabled = false;
      }
      if (navRow) navRow.style.display = 'flex';
    } else {
      if (nextBtn) nextBtn.style.display = 'inline-flex';
      if (navRow) navRow.style.display = 'flex';
      if (nextBtn) {
        nextBtn.textContent = 'Continue';
      }
      checkStepValid();
    }
    
    // Smart scroll alignment: only scroll if top of calculator is out of comfortable view range
    const calcEl = document.getElementById('estimator') || document.querySelector('.calculator-grid');
    if (calcEl) {
      const rect = calcEl.getBoundingClientRect();
      if (rect.top < 60 || rect.top > 250) {
        const targetY = window.pageYOffset + rect.top - 70;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      }
    }
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', async () => {
      if (state.step === 4) {
        if (!validateContactStep()) return;
        nextBtn.disabled = true;
        nextBtn.textContent = 'Submitting...';
        const ok = await submitLeadWithLocation();
        if (ok) {
          goToStep(5);
        } else {
          nextBtn.disabled = false;
          nextBtn.textContent = 'Try Again — See my estimate';
        }
        return;
      }

      if (state.step === 3) {
        goToStep('3-loading');
        return;
      }

      if (!checkStepValid()) {
        return;
      }

      if (state.step === 1 && state.current === 'replace' && !state.hasAutoPromptedRemoval) {
        state.hasAutoPromptedRemoval = true;
        const cb = document.querySelector('.addon input[data-addon="removal"]');
        if (cb && !cb.checked) {
          cb.checked = true;
          cb.dispatchEvent(new Event('change'));
        }
      }
      goToStep(state.step + 1);
    });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (state.step === 6) {
        goToStep(5); // Go back to estimate from contractor directory
      } else if (state.step === 4) {
        goToStep(3); // Go back to Advisor step from Contact Form
      } else if (state.step === 3) {
        goToStep(2);
      } else if (state.step > 0) {
        goToStep(state.step - 1);
      }
    });
  }

  // ---------- Calculation Engine ----------
  function currentMultiplier() {
    if (state.current === 'topup') return 0.75;
    return 1.0;
  }
  function accessMultiplier() {
    return state.access === 'tight' ? 1.15 : 1.0;
  }

  function calculate() {
    const sqft = state.sqft || (sqftInput ? parseFloat(sqftInput.value) : 0) || 0;
    const curM = currentMultiplier();
    const accM = accessMultiplier();
    const rM = state.rMult || 1;

    let matLow = sqft * state.baseLow * rM * curM * accM;
    let matHigh = sqft * state.baseHigh * rM * curM * accM;

    let addonLow = 0, addonHigh = 0;
    const addonLines = [];
    Object.keys(state.addons).forEach(key => {
      const a = state.addons[key];
      const low = sqft * a.low;
      const high = sqft * a.high;
      addonLow += low; addonHigh += high;
      const names = { removal: 'Old insulation removal', airseal: 'Air sealing', radiant: 'Radiant barrier' };
      addonLines.push({ label: names[key] || key, low, high });
    });

    let low = matLow + addonLow;
    let high = matHigh + addonHigh;

    const FLOOR = 650;
    if (low < FLOOR) { high = high + (FLOOR - low); low = FLOOR; }

    return { low, high, matLow, matHigh, addonLines, sqft };
  }

  function fmt(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function renderResults() {
    const r = calculate();
    const rangeEl = document.getElementById('resultRange');
    const typicalEl = document.getElementById('resultTypical');
    if (rangeEl) rangeEl.textContent = `${fmt(r.low)} – ${fmt(r.high)}`;
    if (typicalEl) typicalEl.textContent = fmt((r.low + r.high) / 2);

    const bd = document.getElementById('breakdown');
    if (bd) {
      bd.innerHTML = '';
      const serviceNames = {
        attic: 'Attic Insulation',
        spray: 'Spray Foam',
        blown: 'Blown-In Insulation',
        wall: 'Wall Insulation',
        commercial: 'Commercial Insulation'
      };
      const serviceName = serviceNames[state.service] || 'Insulation';
      const areaLabel = state.service === 'wall' ? 'Wall area' : 'Attic area';
      const rows = [
        [areaLabel, r.sqft.toLocaleString() + ' sq ft'],
        [`${serviceName} material + labor`, `${fmt(r.matLow)} – ${fmt(r.matHigh)}`],
      ];
      r.addonLines.forEach(a => {
        rows.push([a.label, `${fmt(a.low)} – ${fmt(a.high)}`]);
      });
      rows.push(['Target R-value', 'R-' + state.rval]);
      rows.forEach(([label, val]) => {
        const row = document.createElement('div');
        row.className = 'b-row';
        row.innerHTML = `<span class="b-label">${label}</span><span class="b-val">${val}</span>`;
        bd.appendChild(row);
      });
    }

    const dlMap = {
      blown: { href: '/blown-in-insulation-calculator', text: 'Get exact bag count &amp; zone specs', label: 'Blown-In Calculator' },
      spray: { href: '/spray-foam-insulation-calculator', text: 'See open vs closed-cell thickness by zone', label: 'Spray Foam Calculator' },
      attic: { href: '/attic-insulation-calculator', text: 'Compare all materials &amp; R-value guide', label: 'Attic Calculator' },
      wall: { href: '/wall-insulation-calculator', text: 'See full wall material breakdown &amp; framing specs', label: 'Wall Calculator' }
    };
    const dl = document.getElementById('resultDeeplink');
    if (dl) {
      const map = dlMap[state.service];
      if (map) {
        dl.innerHTML = `<span class="dl-text">${map.text}</span><a class="dl-link" href="${map.href}">${map.label} →</a>`;
        dl.style.display = 'flex';
      } else {
        dl.style.display = 'none';
      }
    }
  }

  // Expose goToStep globally so Step 6 back buttons work
  window.goToStep = goToStep;

  function showContractorsByZip(zip) {
    const unservedView = document.getElementById('unservedZipLeadCard');
    if (!unservedView) return;
    unservedView.style.display = 'block';

    const unservedZipSpan = document.getElementById('unservedZipSpan');
    if (unservedZipSpan) unservedZipSpan.textContent = zip;

    const unservedZipInput = document.getElementById('unservedZip');
    if (unservedZipInput) unservedZipInput.value = zip;

    // Prefill from state
    const unservedName = document.getElementById('unservedName');
    const unservedPhone = document.getElementById('unservedPhone');
    const unservedEmail = document.getElementById('unservedEmail');
    if (unservedName && state.name) unservedName.value = state.name;
    if (unservedPhone && state.phone) unservedPhone.value = state.phone;
    if (unservedEmail && state.email) unservedEmail.value = state.email;

    const sqftText = document.getElementById('unservedSqftText');
    const serviceText = document.getElementById('unservedServiceText');
    const serviceNames = { attic: 'Attic Insulation', spray: 'Spray Foam', blown: 'Blown-In Insulation', commercial: 'Commercial Insulation' };
    if (sqftText) sqftText.textContent = (state.sqft || 0).toLocaleString() + ' sq ft';
    if (serviceText) serviceText.textContent = serviceNames[state.service] || 'Insulation';

    goToStep(6);
  }

  // Wire up contractor ZIP search — triggers step 6 transition
  const cfSearchBtn = document.getElementById('contractorSearchBtn');
  const cfZipInput = document.getElementById('contractorZipInput');
  if (cfSearchBtn && cfZipInput) {
    cfSearchBtn.addEventListener('click', () => {
      const zip = cfZipInput.value.trim();
      if (zip.length === 5) showContractorsByZip(zip);
    });
    cfZipInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const zip = cfZipInput.value.trim();
        if (zip.length === 5) showContractorsByZip(zip);
      }
    });
  }

  // Unserved ZIP lead form submission
  const unservedForm = document.getElementById('unservedLeadForm');
  if (unservedForm) {
    unservedForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameVal = document.getElementById('unservedName')?.value.trim();
      const phoneVal = document.getElementById('unservedPhone')?.value.trim();
      const emailVal = document.getElementById('unservedEmail')?.value.trim();
      const zipVal = document.getElementById('unservedZip')?.value.trim();

      if (!nameVal || !phoneVal || !emailVal) return;

      const successMsg = document.getElementById('unservedSuccessMsg');
      let errorMsg = document.getElementById('unservedErrorMsg');
      if (!errorMsg && unservedForm) {
        errorMsg = document.createElement('div');
        errorMsg.id = 'unservedErrorMsg';
        errorMsg.className = 'unserved-error';
        errorMsg.style.cssText = 'display:none; color:#ef4444; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:8px; padding:12px; font-size:13px; font-weight:600; text-align:center; margin-top:12px;';
        if (successMsg) {
          successMsg.parentNode.insertBefore(errorMsg, successMsg.nextSibling);
        } else {
          unservedForm.appendChild(errorMsg);
        }
      }

      function showFormError(msg) {
        if (errorMsg) {
          errorMsg.textContent = msg;
          errorMsg.style.display = 'block';
        }
        if (successMsg) successMsg.style.display = 'none';
      }

      function hideFormError() {
        if (errorMsg) errorMsg.style.display = 'none';
      }

      const submitBtn = unservedForm.querySelector('.unserved-submit');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
      }
      hideFormError();
      if (successMsg) successMsg.style.display = 'none';

      const serviceNames = { attic: 'Attic Insulation', spray: 'Spray Foam', blown: 'Blown-In Insulation', commercial: 'Commercial Insulation' };
      const payload = {
        name: nameVal,
        phone: phoneVal,
        email: emailVal,
        zip: zipVal || state.zip || '',
        service: serviceNames[state.service] || 'Insulation',
        sqft: state.sqft || 0,
        rval: state.rval ? 'R-' + state.rval : '',
        source: 'unserved_zip_lead',
        source_page: '/',
        source_url: '/'
      };

      fetch('/api/leads?action=save_lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(data => {
        if (data && data.success) {
          if (successMsg) successMsg.style.display = 'block';
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = '✓ Submitted';
          }
          hideFormError();
        } else {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Try Again';
          }
          showFormError((data && data.error) || 'Something went wrong. Please try again.');
        }
      })
      .catch(err => {
        console.warn('[Unserved Lead Error]', err);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Try Again';
        }
        showFormError('Network error. Please check your connection and try again.');
      });
    });
  }

  updateMeter();
  if (backBtn) {
    backBtn.style.visibility = 'hidden';
  }
})();

// Static FAQ Cards (Accordion Removed)

// Filterable City Priority Table
document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const filter = tab.dataset.filter;
    document.querySelectorAll('.city-table tbody tr').forEach(row => {
      if (filter === 'all' || row.dataset.tier === filter) {
        row.style.display = '';
      } else {
        row.style.display = 'none';
      }
    });
  });
});

// Trigger initial high-priority filter tab on load
const defaultFilterTab = document.querySelector('.filter-tab[data-filter="high"]');
if (defaultFilterTab) {
  defaultFilterTab.click();
}