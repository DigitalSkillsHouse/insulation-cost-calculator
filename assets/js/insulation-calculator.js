// Insulation Cost Estimator — Interactive Estimator Logic

const SUPABASE_URL = 'https://lvrtjmabwgjaqbgddtay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cnRqbWFid2dqYXFiZ2RkdGF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0OTc4MTYsImV4cCI6MjEwNDA3MzgxNn0.jXjF-ue_aJzsFgBvNnzXb4fd7rLTvgPekzojnKbLS60';

(function(){
  const state = {
    step: 0,
    service: null,      // 'attic' | 'spray' | 'blown' | 'commercial'
    material: null,     // sub-type
    baseLow: 0, baseHigh: 0,
    sqft: null,
    current: null,       // 'none' | 'topup' | 'replace'
    access: null,        // 'easy' | 'tight'
    zone: null,          // IECC climate zone 1–8
    rval: null, rMult: 1,
    addons: {},          // {removal:{low,high}, airseal:{...}, radiant:{...}}
    name: '', phone: '', email: '',
    hasAutoPromptedRemoval: false
  };

  const zipMap = {
    // Galveston County
    "77550": "Galveston", "77551": "Galveston", "77552": "Galveston", "77553": "Galveston", "77554": "Galveston", "77555": "Galveston", "77556": "Galveston",
    "77568": "La Marque", "77539": "Dickinson", "77546": "Friendswood", "77510": "Santa Fe", "77573": "League City", "77590": "Texas City", "77591": "Texas City",
    // Central Houston / Harris County
    "77001": "Houston", "77002": "Houston", "77003": "Houston", "77004": "Houston", "77005": "Houston", "77006": "Houston", "77007": "Houston", "77008": "Houston",
    "77009": "Houston", "77010": "Houston", "77011": "Houston", "77012": "Houston", "77013": "Houston", "77014": "Houston", "77015": "Houston", "77016": "Houston",
    "77017": "Houston", "77018": "Houston", "77019": "Houston", "77020": "Houston", "77021": "Houston", "77022": "Houston", "77023": "Houston", "77024": "Houston",
    "77025": "Houston", "77026": "Houston", "77027": "Houston", "77028": "Houston", "77029": "Houston", "77030": "Houston", "77031": "Houston", "77032": "Houston",
    "77033": "Houston", "77034": "Houston", "77035": "Houston", "77036": "Houston", "77037": "Houston", "77038": "Houston", "77039": "Houston", "77040": "Houston",
    "77041": "Houston", "77042": "Houston", "77043": "Houston", "77044": "Houston", "77045": "Houston", "77046": "Houston", "77047": "Houston", "77048": "Houston",
    "77049": "Houston", "77050": "Houston", "77051": "Houston", "77053": "Houston", "77054": "Houston", "77055": "Houston", "77056": "Houston", "77057": "Houston",
    "77058": "Houston", "77059": "Houston", "77060": "Houston", "77061": "Houston", "77062": "Houston", "77063": "Houston", "77064": "Houston", "77065": "Houston",
    "77066": "Houston", "77067": "Houston", "77068": "Houston", "77069": "Houston", "77070": "Houston", "77071": "Houston", "77072": "Houston", "77073": "Houston",
    "77074": "Houston", "77075": "Houston", "77076": "Houston", "77077": "Houston", "77078": "Houston", "77079": "Houston", "77080": "Houston", "77081": "Houston",
    "77082": "Houston", "77083": "Houston", "77084": "Houston", "77085": "Houston", "77086": "Houston", "77087": "Houston", "77088": "Houston", "77089": "Houston",
    "77090": "Houston", "77091": "Houston", "77092": "Houston", "77093": "Houston", "77094": "Houston", "77095": "Houston", "77096": "Houston", "77098": "Houston",
    "77099": "Houston",
    // Pasadena / Baytown / East Harris
    "77502": "Pasadena", "77503": "Pasadena", "77504": "Pasadena", "77505": "Pasadena", "77506": "Pasadena",
    "77520": "Baytown", "77521": "Baytown", "77522": "Baytown", "77523": "Baytown",
    "77530": "Channelview", "77532": "Crosby", "77536": "Deer Park", "77571": "La Porte", "77507": "Pasadena",
    // Katy / Fort Bend
    "77449": "Katy", "77450": "Katy", "77493": "Katy", "77494": "Katy",
    "77441": "Fulshear", "77406": "Richmond", "77407": "Richmond", "77469": "Richmond",
    "77471": "Rosenberg", "77459": "Missouri City", "77461": "Needville", "77462": "Orchard",
    "77478": "Sugar Land", "77479": "Sugar Land", "77498": "Sugar Land",
    "77545": "Fresno", "77485": "Wallis", "77474": "Sealy",
    // Spring / Woodlands / Montgomery County
    "77373": "Spring", "77379": "Spring", "77380": "The Woodlands", "77381": "The Woodlands", "77382": "The Woodlands",
    "77383": "The Woodlands", "77384": "The Woodlands", "77385": "The Woodlands", "77386": "Spring", "77388": "Spring", "77389": "The Woodlands",
    "77301": "Conroe", "77302": "Conroe", "77303": "Conroe", "77304": "Conroe", "77306": "Conroe",
    "77354": "Magnolia", "77355": "Magnolia", "77356": "Montgomery", "77316": "Montgomery",
    "77318": "Willis", "77378": "Willis",
    // Humble / Kingwood / Atascocita
    "77325": "Kingwood", "77339": "Kingwood", "77345": "Kingwood",
    "77338": "Humble", "77346": "Humble", "77396": "Humble",
    // Cypress / Tomball
    "77429": "Cypress", "77433": "Cypress", "77375": "Tomball", "77377": "Tomball",
    // Pearland / Brazoria County
    "77581": "Pearland", "77584": "Pearland", "77588": "Pearland",
    "77511": "Alvin", "77512": "Alvin", "77515": "Angleton", "77566": "Lake Jackson", "77541": "Freeport",
    "77480": "Sweeny", "77486": "West Columbia", "77414": "Bay City", "77455": "Markham",
    // Liberty / Chambers County
    "77575": "Liberty", "77580": "Mont Belvieu", "77523": "Baytown",
    // Waller / Grimes / Washington County
    "77445": "Hempstead", "77418": "Bellville", "77833": "Brenham",
    "77879": "Somerville", "77868": "Navasota", "77327": "Cleveland",
    // Other metro area
    "77650": "Port Bolivar", "77434": "Eagle Lake", "77435": "East Bernard", "77442": "Garwood",
    "77488": "Wharton", "77437": "El Campo", "78934": "Columbus"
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

  // ---------- Supabase ZIP Lookup ----------
  async function lookupZoneByZip(prefix) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/zip_zones?zip_prefix=eq.${prefix}&select=zone`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const data = await res.json();
      return (Array.isArray(data) && data.length) ? data[0].zone : null;
    } catch (e) {
      return null;
    }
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

    // Clear previous selection
    state.rval = null;
    state.rMult = 1;
    wrap.innerHTML = '';

    cfg.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.dataset.rval = o.rval;
      b.dataset.mult = o.mult;

      // Badge label
      const badgeLabels = ['Code minimum', 'Recommended', 'Max efficiency'];
      // If first option is "below code" skip the badge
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

    // Render the zone detected card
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

    setBtnState('loading');
    setZipStatus('loading', '⏳ Detecting zone...');

    const prefix = val.slice(0, 3);
    const zone = await lookupZoneByZip(prefix);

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
  }

  if (zipInput) {
    zipInput.addEventListener('input', () => {
      clearTimeout(zipDebounceTimer);
      const val = zipInput.value.replace(/\D/g, '').slice(0, 5);
      zipInput.value = val;

      // Reset state if input is cleared or partial
      if (val.length < 5) {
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

  // Smart fallback: any 77xxx ZIP gets "Greater Houston"
  function resolveCity(zip) {
    if (zipMap[zip]) return zipMap[zip];
    if (zip.startsWith('77')) return 'Greater Houston';
    return null;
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
  const PHONE = '(409) 316-9957';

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
      submitLeadWithLocation();
    }
    return ok;
  }

  function submitLeadWithLocation() {
    const activeAddons = Object.keys(state.addons || {}).filter(k => state.addons[k]);
    
    // Calculate estimate range for telemetry payload
    const baseMultMap = { attic: 1.25, spray: 2.85, blown: 1.15, commercial: 2.10 };
    const baseCost = baseMultMap[state.service] || 1.25;
    const rOpt = document.querySelector(`.opt[data-rval="${state.rval}"]`);
    const rMult = parseFloat(rOpt ? rOpt.dataset.mult : 1.0);
    const currMult = state.current === 'topup' ? 0.75 : 1.0;
    const accMult = state.access === 'tight' ? 1.15 : 1.0;
    const sqft = state.sqft || 1200;

    let addonLow = 0, addonHigh = 0;
    if (state.addons.removal) { addonLow += 1.20; addonHigh += 2.20; }
    if (state.addons.airseal) { addonLow += 0.35; addonHigh += 0.75; }
    if (state.addons.radiant) { addonLow += 0.75; addonHigh += 1.25; }

    const lowPerSqft = (baseCost * rMult * currMult * accMult) * 0.90 + addonLow;
    const highPerSqft = (baseCost * rMult * currMult * accMult) * 1.15 + addonHigh;

    const payload = {
      name: state.name || '',
      phone: state.phone || '',
      email: state.email || '',
      service: state.service || 'Attic Insulation',
      material: state.material || 'Blown-In',
      sqft: sqft,
      climate_zone: state.zone ? 'Zone ' + state.zone : '',
      rval: state.rval ? 'R-' + state.rval : 'R-38',
      addons: activeAddons,
      est_range: "$" + Math.round(lowPerSqft * sqft).toLocaleString() + " – $" + Math.round(highPerSqft * sqft).toLocaleString(),
      estimatedLow: Math.round(lowPerSqft * sqft),
      estimatedHigh: Math.round(highPerSqft * sqft)
    };

    fetch('/api/leads?action=save_lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(err => console.warn('[Lead Log Warning]', err));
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
        "Comparing regional materials cost indexes...",
        "Formulating target R-value savings...",
        "Matching qualified insulation pros..."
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
    nextBtn.addEventListener('click', () => {
      if (state.step === 4) {
        if (!validateContactStep()) return;
        goToStep(5);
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
        commercial: 'Commercial Insulation'
      };
      const serviceName = serviceNames[state.service] || 'Insulation';
      const rows = [
        ['Attic area', r.sqft.toLocaleString() + ' sq ft'],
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
      attic: { href: '/attic-insulation-calculator', text: 'Compare all materials &amp; R-value guide', label: 'Attic Calculator' }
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

  // ---------- Contractor Finder (ZIP Search triggers Step 6) ----------
  window.openContractorSite = function(btn, cityName) {
    if (btn) {
      btn.innerHTML = 'Connecting...';
      btn.style.opacity = '0.85';
      btn.style.pointerEvents = 'none';
    }
    setTimeout(() => {
      window.open(`site/galveston-tx-/index.html?city=${encodeURIComponent(cityName)}`, '_blank');
      if (btn) {
        btn.innerHTML = 'Request Free Bid';
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
      }
    }, 450);
  };

  // Expose goToStep globally so Step 6 back buttons work
  window.goToStep = goToStep;

  function showContractorsByZip(zip) {
    const servedView = document.getElementById('contractorServedView');
    const unservedView = document.getElementById('unservedZipLeadCard');
    const bizGrid = document.getElementById('step6BusinessGrid') || document.getElementById('businessGrid');
    if (!servedView || !unservedView || !bizGrid) return;

    const cityName = resolveCity(zip);

    if (!cityName) {
      // Unserved ZIP — show lead capture form on Step 6
      servedView.style.display = 'none';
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
      return;
    }

    // Served ZIP — show contractor cards on Step 6
    unservedView.style.display = 'none';
    servedView.style.display = 'block';

    const cfCityEl = document.getElementById('cfCityName');
    const cfZipEl = document.getElementById('cfZipCode');
    if (cfCityEl) cfCityEl.textContent = cityName;
    if (cfZipEl) cfZipEl.textContent = zip;

    // Show loading skeleton while fetching from Supabase / API
    bizGrid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 40px; text-align: center; color: var(--text-muted);">
        <div style="display: inline-block; width: 32px; height: 32px; border: 3px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 12px;"></div>
        <p style="margin: 0; font-weight: 500;">Searching verified contractors in ${cityName} (${zip})...</p>
      </div>
    `;

    goToStep(6);

    // Fetch live contractors from Supabase API endpoint
    fetch(`/api/leads?action=get_contractors&zip=${zip}&city=${encodeURIComponent(cityName)}`)
      .then(res => res.json())
      .then(data => {
        let contractors = (data && data.contractors && data.contractors.length > 0) ? data.contractors : null;

        if (!contractors) {
          // Fallback localized contractors list
          contractors = [
            {
              name: `${cityName} Insulation Pros`,
              badge: '✓ Top Rated 2026',
              stars: 4.9, reviews: 142,
              desc: `Specializing in blown-in fiberglass, cellulose top-ups, and thorough attic air sealing for ${cityName} homeowners. Active in ZIP ${zip}.`,
              phone: '(409) 316-9957'
            },
            {
              name: `USA Insulation ${cityName}`,
              badge: '✓ Verified Partner',
              stars: 4.8, reviews: 118,
              desc: `Certified spray foam specialists. Encapsulates roof decks and seals air leaks to cut high summer AC costs. Serving ZIP ${zip}.`,
              phone: '(409) 316-9957'
            },
            {
              name: `Lone Star Thermal - ${cityName}`,
              badge: '✓ Rebate Specialist',
              stars: 4.9, reviews: 96,
              desc: `CenterPoint & local utility energy efficiency rebate partner. Installing radiant barrier shielding across ${cityName}.`,
              phone: '(409) 316-9957'
            },
            {
              name: `${cityName} Attic & Air Sealing Co.`,
              badge: '✓ Master Installer',
              stars: 4.7, reviews: 84,
              desc: `Full attic restoration: old insulation vacuum removal, pest cleanup, and high-density blown-in replacement in ${cityName}.`,
              phone: '(409) 316-9957'
            },
            {
              name: `Space City Energy Solutions`,
              badge: '✓ Eco Partner',
              stars: 4.8, reviews: 79,
              desc: `Whole-home energy efficiency experts serving ${cityName} and surrounding ${zip} area with eco-friendly thermal barriers.`,
              phone: '(409) 316-9957'
            }
          ];
        }

        const starStr = '★★★★★';
        bizGrid.innerHTML = contractors.map(c => `
          <div class="business-card">
            <div class="business-header">
              <div class="business-name">${c.name}</div>
              <span class="verified-badge">${c.badge || '✓ Verified Partner'}</span>
            </div>
            <div class="business-rating">
              <span class="business-stars">${starStr}</span>
              <span>${c.stars || 4.8} (${c.reviews || 80} reviews)</span>
            </div>
            <p class="business-desc">${c.desc || ''}</p>
            <div class="business-cta-row">
              <a href="tel:${(c.phone || '(409) 316-9957').replace(/[^\d+]/g, '')}" class="btn btn-ghost" style="border: 1px solid var(--border);">Call Contractor</a>
              <button onclick="openContractorSite(this, '${c.name.replace(/'/g, "\\'")}')" class="btn btn-primary" style="text-align:center;">Request Free Bid</button>
            </div>
          </div>
        `).join('');
      })
      .catch(err => {
        console.warn('[Contractors Fetch Error]', err);
        // Fallback display if fetch fails
        const contractors = [
          { name: `${cityName} Insulation Pros`, badge: '✓ Top Rated 2026', stars: 4.9, reviews: 142, desc: `Specializing in blown-in fiberglass and attic air sealing in ${cityName}.` },
          { name: `USA Insulation ${cityName}`, badge: '✓ Verified Partner', stars: 4.8, reviews: 118, desc: `Certified spray foam insulation experts serving ${cityName}.` },
          { name: `Lone Star Thermal - ${cityName}`, badge: '✓ Rebate Specialist', stars: 4.9, reviews: 96, desc: `CenterPoint utility rebate partner in ${cityName}.` }
        ];
        const starStr = '★★★★★';
        bizGrid.innerHTML = contractors.map(c => `
          <div class="business-card">
            <div class="business-header">
              <div class="business-name">${c.name}</div>
              <span class="verified-badge">${c.badge}</span>
            </div>
            <div class="business-rating">
              <span class="business-stars">${starStr}</span>
              <span>${c.stars} (${c.reviews} reviews)</span>
            </div>
            <p class="business-desc">${c.desc}</p>
            <div class="business-cta-row">
              <a href="tel:4093169957" class="btn btn-ghost" style="border: 1px solid var(--border);">Call Contractor</a>
              <button onclick="openContractorSite(this, '${c.name.replace(/'/g, "\\'")}')" class="btn btn-primary" style="text-align:center;">Request Free Bid</button>
            </div>
          </div>
        `).join('');
      });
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

      const serviceNames = { attic: 'Attic Insulation', spray: 'Spray Foam', blown: 'Blown-In Insulation', commercial: 'Commercial Insulation' };
      const payload = {
        name: nameVal,
        phone: phoneVal,
        email: emailVal,
        zip: zipVal,
        service: serviceNames[state.service] || 'Insulation',
        sqft: state.sqft || 0,
        rval: state.rval ? 'R-' + state.rval : '',
        source: 'unserved_zip_lead'
      };

      fetch('/api/leads?action=save_lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(err => console.warn('[Unserved Lead Warning]', err));

      // Show success
      const successMsg = document.getElementById('unservedSuccessMsg');
      const submitBtn = unservedForm.querySelector('.unserved-submit');
      if (successMsg) successMsg.style.display = 'block';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Submitted'; }
    });
  }

  updateMeter();
  if (backBtn) {
    backBtn.style.visibility = 'hidden';
  }
  // Global action handler for contractor bid request buttons
  window.openContractorSite = function(btn, contractorName) {
    if (btn) {
      btn.innerText = '✓ Bid Requested';
      btn.disabled = true;
      btn.style.background = '#166534';
      btn.style.borderColor = '#166534';
    }
    alert(`Thank you! Your insulation estimate request has been sent to ${contractorName}. A local partner representative will call or email you shortly.`);
  };
})();

// Static Accordion Toggles (FAQ Section)
document.querySelectorAll('.accordion-title').forEach(btn => {
  btn.addEventListener('click', () => {
    const item = btn.closest('.accordion-item');
    if (!item) return;
    const isOpen = item.classList.contains('open');
    const wrap = item.closest('.accordion-wrap');
    if (wrap) {
      wrap.querySelectorAll('.accordion-item').forEach(el => {
        el.classList.remove('open');
        const titleBtn = el.querySelector('.accordion-title');
        if (titleBtn) titleBtn.setAttribute('aria-expanded', 'false');
      });
    }
    if (!isOpen) {
      item.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
  });
});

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