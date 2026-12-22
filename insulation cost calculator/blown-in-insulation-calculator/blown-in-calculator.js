// Standalone Blown-In Insulation Cost Estimator Logic

const SUPABASE_URL = 'https://lvrtjmabwgjaqbgddtay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cnRqbWFid2dqYXFiZ2RkdGF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0OTc4MTYsImV4cCI6MjEwNDA3MzgxNn0.jXjF-ue_aJzsFgBvNnzXb4fd7rLTvgPekzojnKbLS60';

(function(){
  const state = {
    step: 0,
    service: 'blown_in',      // Locked to Blown-In Insulation
    material: null,         // 'blown_fiberglass' | 'blown_cellulose'
    baseLow: 0, baseHigh: 0,
    sqft: null,
    current: null,          // 'none' | 'topup' | 'replace'
    access: null,           // 'easy' | 'tight'
    zone: null,             // IECC climate zone 1–8
    zip: null,
    rval: null, rMult: 1,
    addons: {},             // {removal:{low,high}, airseal:{...}, radiant:{...}}
    name: '', phone: '', email: '',
    hasAutoPromptedRemoval: false
  };


  // ---------- Climate Zone Data ----------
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

  // ---------- Supabase ZIP Lookup ----------
  let zipAbortController = null;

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
      const data = await res.json();
      if (Array.isArray(data) && data.length && data[0].zone) return data[0].zone;
    } catch (e) {
      if (e.name === 'AbortError') throw e;
    }
    return null;
  }

  // ---------- Zone color theme helper ----------
  const zoneTheme = {
    1: { cls: 'zone-hot',  barColor: '#ef4444' },
    2: { cls: 'zone-warm', barColor: '#D9622B' },
    3: { cls: 'zone-warm', barColor: '#f97316' },
    4: { cls: 'zone-mild', barColor: '#16a34a' },
    5: { cls: 'zone-cool', barColor: '#3A5A6B' },
    6: { cls: 'zone-cool', barColor: '#2563eb' },
    7: { cls: 'zone-cold', barColor: '#4338ca' },
    8: { cls: 'zone-cold', barColor: '#6d28d9' }
  };

  // ---------- Render R-value options for a zone ----------
  function renderRvalueOptions(zone) {
    const wrap = document.getElementById('rvalueOptions');
    const field = document.getElementById('rvalueField');
    if (!wrap || !field) return;
    const cfg = climateZoneData[zone];
    if (!cfg) return;

    const theme = zoneTheme[zone] || { cls: 'zone-warm', barColor: 'var(--accent)' };

    state.rval = null;
    state.rMult = 1;
    wrap.innerHTML = '';

    cfg.options.forEach((o) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.dataset.rval = o.rval;
      b.dataset.mult = o.mult;

      let badgeText = '';
      if (o.desc.includes('Below code')) {
        badgeText = 'Below code';
      } else if (o.desc.includes('code minimum') || o.desc.includes('Code minimum') || o.desc.includes('baseline')) {
        badgeText = 'Code minimum';
      } else if (o.desc.includes('ENERGY STAR') || o.desc.includes('Recommended')) {
        badgeText = '★ Recommended';
      } else if (o.desc.includes('Maximum') || o.desc.includes('Max')) {
        badgeText = 'Max efficiency';
      }

      const bars = o.bars.map(h =>
        `<div class="bar" style="height:${h}%;background:${theme.barColor};"></div>`
      ).join('');

      b.innerHTML = `
        <div class="rval-visual">${bars}</div>
        ${badgeText ? `<span class="rval-badge">${badgeText}</span>` : ''}
        <span class="opt-title">R-${o.rval}</span>
        <span class="opt-desc">${o.desc}</span>`;

      b.addEventListener('click', () => {
        wrap.querySelectorAll('.opt').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
        state.rval = o.rval;
        state.rMult = o.mult;
        checkStepValid();
      });
      wrap.appendChild(b);
    });

    field.style.display = 'block';
    checkStepValid();
  }

  // ---------- Step 2: ZIP Lookup & Zone Selection ----------
  const zipInput = document.getElementById('zipLookup');
  const zipDetectBtn = document.getElementById('zipDetectBtn');
  const zipBtnInner = document.getElementById('zipBtnInner');
  const zipStatusEl = document.getElementById('zipStatus');
  const zoneField = document.getElementById('zoneField');
  const zoneSelect = document.getElementById('climateZoneSelect');
  let zipDebounceTimer = null;
  let successResetTimer = null;

  const ICONS = {
    arrow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`,
    spinner: `<svg class="zip-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25"></circle><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-linecap="round"></path></svg>`,
    check: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>`
  };

  function setBtnState(status) {
    if (!zipDetectBtn || !zipBtnInner) return;
    clearTimeout(successResetTimer);
    if (status === 'loading') {
      zipDetectBtn.classList.remove('is-success');
      zipDetectBtn.classList.add('is-loading');
      zipBtnInner.innerHTML = ICONS.spinner;
    } else if (status === 'success') {
      zipDetectBtn.classList.remove('is-loading');
      zipDetectBtn.classList.add('is-success');
      zipBtnInner.innerHTML = ICONS.check;
      successResetTimer = setTimeout(() => {
        if (zipDetectBtn) {
          zipDetectBtn.classList.remove('is-success');
          zipBtnInner.innerHTML = ICONS.arrow;
        }
      }, 2500);
    } else {
      zipDetectBtn.classList.remove('is-loading', 'is-success');
      zipBtnInner.innerHTML = ICONS.arrow;
    }
  }

  function setZipStatus(type, msg) {
    if (!zipStatusEl) return;
    zipStatusEl.className = 'zip-status zip-status--' + type;
    zipStatusEl.textContent = msg;
  }

  function applyZone(zone) {
    state.zone = zone;
    if (zoneSelect) zoneSelect.value = zone;
    if (zoneField) zoneField.style.display = 'block';

    const cardEl = document.getElementById('zoneCard');
    if (cardEl) {
      const cfg = climateZoneData[zone];
      const theme = zoneTheme[zone] || { cls: 'zone-warm' };
      const codeMin = cfg ? cfg.code : '';
      cardEl.innerHTML = `
        <div class="zone-detected-card ${theme.cls}">
          <div class="zone-num-badge">${zone}</div>
          <div class="zone-card-info">
            <div class="zone-card-label">Climate zone detected</div>
            <div class="zone-card-name">${cfg ? cfg.name : 'Zone ' + zone}</div>
            <div class="zone-card-code">Code minimum: ${codeMin}</div>
          </div>
        </div>`;
    }

    renderRvalueOptions(zone);
    checkStepValid();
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
    setZipStatus('loading', '⏳ Detecting zone...');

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
        if (zipStatusEl) {
          zipStatusEl.className = 'zip-status zip-status--success';
          zipStatusEl.textContent = `✓ Zone ${zone} selected`;
        }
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

  // ---------- Step 0: Blown-In Material Selection ----------
  document.querySelectorAll('#materialOptions .opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#materialOptions .opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.material = btn.dataset.material;
      state.baseLow = parseFloat(btn.dataset.low);
      state.baseHigh = parseFloat(btn.dataset.high);
      checkStepValid();
      if (window.innerWidth <= 768 && nextBtn) {
        setTimeout(() => {
          nextBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
      }
    });
  });

  // ---------- Step 1: Project Details ----------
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

  // ---------- Step 2: Add-ons ----------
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
      valid = !!state.material;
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
    const r = calculate();
    const materialNames = { blown_fiberglass: 'Blown Fiberglass', blown_cellulose: 'Blown Cellulose' };

    const payload = {
      name: state.name || '',
      phone: state.phone || '',
      email: state.email || '',
      service: 'Blown-In Insulation',
      material: materialNames[state.material] || state.material || 'Blown-In Insulation',
      sqft: r.sqft,
      climate_zone: state.zone ? 'Zone ' + state.zone : '',
      rval: state.rval ? 'R-' + state.rval : '',
      addons: activeAddons,
      est_range: "$" + Math.round(r.low).toLocaleString() + " – $" + Math.round(r.high).toLocaleString(),
      estimatedLow: Math.round(r.low),
      estimatedHigh: Math.round(r.high),
      zip: state.zip || (zipInput ? zipInput.value.trim() : '') || '',
      source_page: '/blown-in-insulation-calculator',
      source_url: '/blown-in-insulation-calculator'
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
    const visualIndexMap = { 0: 0, 1: 1, 2: 2, 3: 3, '3-loading': 3, 4: 3, 5: 3, 6: 3 };
    const visualIdx = visualIndexMap[state.step] !== undefined ? visualIndexMap[state.step] : 0;

    const isResultsPhase = (state.step === 5 || state.step === 6);
    const topProgressCard = document.querySelector('.top-progress-card');
    if (topProgressCard) {
      topProgressCard.style.display = isResultsPhase ? 'none' : '';
    }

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
      if (state.step === 5 || state.step === 6) {
        topProgressText.textContent = 'Estimate Ready ✓';
      } else if (state.step === 4) {
        topProgressText.textContent = 'Almost done!';
      } else {
        topProgressText.textContent = `Step ${visualIdx + 1} of 4`;
      }
    }
  }

  labels.forEach((el, i) => {
    if (el) {
      el.addEventListener('click', () => {
        const targetStepMap = [0, 1, 2, 5];
        const targetStep = targetStepMap[i];
        goToStep(targetStep);
      });
    }
  });

  topCircles.forEach((el, i) => {
    if (el) {
      el.addEventListener('click', () => {
        const targetStepMap = [0, 1, 2, 5];
        const targetStep = targetStepMap[i];
        goToStep(targetStep);
      });
    }
  });

  let loadingTimer = null;
  let loadingInterval = null;

  function goToStep(n) {
    if (loadingTimer) clearTimeout(loadingTimer);
    if (loadingInterval) clearInterval(loadingInterval);

    if (n >= 4 && (!state.material || !state.sqft || !state.rval)) {
      if (!state.material) n = 0;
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
        "Analyzing project area & blowing density...",
        "Calculating bag coverage & material yields...",
        "Formulating target R-value efficiency...",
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
      if (navRow) navRow.style.display = 'none';

    } else if (n === 5) {
      renderResults();
      if (navRow) navRow.style.display = 'none';

    } else if (n === 4) {
      if (navRow) navRow.style.display = 'flex';
      if (nextBtn) {
        nextBtn.textContent = 'See my estimate';
        nextBtn.disabled = false;
      }
    } else {
      if (navRow) navRow.style.display = 'flex';
      if (nextBtn) {
        nextBtn.textContent = 'Continue';
      }
      checkStepValid();
    }
    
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
        const origText = nextBtn.textContent;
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
        goToStep(5);
      } else if (state.step === 4) {
        goToStep(3);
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

    if (!state.material || state.baseLow === 0) {
      console.warn('[Calculator] calculate() called before material was selected.');
      return { low: 0, high: 0, matLow: 0, matHigh: 0, addonLines: [], sqft, bagLow: 0, bagHigh: 0 };
    }
    const baseLow = state.baseLow;
    const baseHigh = state.baseHigh;

    let matLow = sqft * baseLow * rM * curM * accM;
    let matHigh = sqft * baseHigh * rM * curM * accM;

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

    const rvalNum = parseInt(state.rval, 10) || 38;
    // Coverage rates (sqft per bag) at R-38 per manufacturer data:
    // fiberglass: 20–25 sqft/bag; cellulose: 18–22 sqft/bag
    const bagFactorLow = state.material === 'blown_cellulose' ? 22 : 25;
    const bagFactorHigh = state.material === 'blown_cellulose' ? 18 : 20;
    const bagLow = Math.max(1, Math.ceil(sqft * rvalNum / (38 * bagFactorLow)));
    const bagHigh = Math.max(1, Math.ceil(sqft * rvalNum / (38 * bagFactorHigh)));

    return { low, high, matLow, matHigh, addonLines, sqft, bagLow, bagHigh };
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
      const materialNames = { blown_fiberglass: 'Blown Fiberglass', blown_cellulose: 'Blown Cellulose' };
      const matName = materialNames[state.material] || 'Blown-In Insulation';
      const rows = [
        ['Coverage area', r.sqft.toLocaleString() + ' sq ft'],
        [`${matName} material + labor`, `${fmt(r.matLow)} – ${fmt(r.matHigh)}`],
      ];
      r.addonLines.forEach(a => {
        rows.push([a.label, `${fmt(a.low)} – ${fmt(a.high)}`]);
      });
      rows.push(['Target R-value', 'R-' + state.rval]);
      rows.push(['Estimated bag count', `${r.bagLow} – ${r.bagHigh} bags`]);
      rows.forEach(([label, val]) => {
        const row = document.createElement('div');
        row.className = 'b-row';
        row.innerHTML = `<span class="b-label">${label}</span><span class="b-val">${val}</span>`;
        bd.appendChild(row);
      });
    }
  }

  // ---------- Contractor Finder ----------
  window.goToStep = goToStep;

  function showContractorsByZip(zip) {
    const unservedView = document.getElementById('unservedZipLeadCard');
    if (!unservedView) return;
    unservedView.style.display = 'block';

    const unservedZipSpan = document.getElementById('unservedZipSpan');
    if (unservedZipSpan) unservedZipSpan.textContent = zip;

    const unservedZipInput = document.getElementById('unservedZip');
    if (unservedZipInput) unservedZipInput.value = zip;

    const unservedName = document.getElementById('unservedName');
    const unservedPhone = document.getElementById('unservedPhone');
    const unservedEmail = document.getElementById('unservedEmail');
    if (unservedName && state.name) unservedName.value = state.name;
    if (unservedPhone && state.phone) unservedPhone.value = state.phone;
    if (unservedEmail && state.email) unservedEmail.value = state.email;

    const sqftText = document.getElementById('unservedSqftText');
    const serviceText = document.getElementById('unservedServiceText');
    if (sqftText) sqftText.textContent = (state.sqft || 0).toLocaleString() + ' sq ft';
    if (serviceText) serviceText.textContent = 'Blown-In Insulation';

    goToStep(6);
  }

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

  const unservedForm = document.getElementById('unservedLeadForm');
  if (unservedForm) {
    unservedForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameVal = document.getElementById('unservedName')?.value.trim();
      const phoneVal = document.getElementById('unservedPhone')?.value.trim();
      const emailVal = document.getElementById('unservedEmail')?.value.trim();
      const zipVal = document.getElementById('unservedZip')?.value.trim();

      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal || '');
      const emailErrEl = document.getElementById('err-unservedEmail');
      if (emailErrEl) emailErrEl.classList.toggle('show', !emailOk);

      if (!nameVal || !phoneVal || !emailOk) return;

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

      const payload = {
        name: nameVal,
        phone: phoneVal,
        email: emailVal,
        zip: zipVal || state.zip || '',
        service: 'Blown-In Insulation',
        sqft: state.sqft || 0,
        rval: state.rval ? 'R-' + state.rval : '',
        source_page: '/blown-in-insulation-calculator',
        source_url: '/blown-in-insulation-calculator',
        source: 'unserved_zip_lead'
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
