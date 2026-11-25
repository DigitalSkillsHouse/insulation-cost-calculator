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

  const offlineZonePrefixMap = {
    "330": 1, "331": 1, "785": 1,
    "770": 2, "771": 2, "772": 2, "773": 2, "774": 2, "775": 2, "776": 2, "777": 2, "778": 2, "779": 2,
    "332": 2, "333": 2, "334": 2, "335": 2, "336": 2, "337": 2, "338": 2, "339": 2, "341": 2, "342": 2,
    "850": 2, "852": 2, "853": 2, "780": 2, "781": 2, "782": 2, "783": 2, "784": 2,
    "750": 3, "751": 3, "752": 3, "753": 3, "760": 3, "761": 3, "762": 3, "300": 3, "301": 3, "302": 3, "303": 3,
    "900": 3, "901": 3, "902": 3, "910": 3, "920": 3,
    "970": 4, "971": 4, "980": 4, "981": 4, "370": 4, "371": 4, "372": 4, "210": 4, "211": 4, "212": 4,
    "600": 5, "601": 5, "602": 5, "606": 5, "800": 5, "801": 5, "802": 5, "480": 5, "481": 5,
    "554": 6, "551": 6, "840": 6, "841": 6,
    "567": 7, "597": 7,
    "995": 8, "997": 8
  };

  async function lookupZoneByZip(prefix, signal) {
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
    if (offlineZonePrefixMap[prefix]) return offlineZonePrefixMap[prefix];
    if (prefix.startsWith('7')) return 2;
    return 2;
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

  function toTelHref(phone) {
    const raw = String(phone || '').trim();
    if (!raw) return 'tel:+18777209104';
    if (raw.startsWith('+')) {
      const cleaned = raw.replace(/[^\d+]/g, '');
      return cleaned.length >= 8 ? 'tel:' + cleaned : 'tel:+18777209104';
    }
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 7 ? 'tel:+1' + digits : 'tel:+18777209104';
  }

  function renderContractorCards(container, contractors) {
    if (!container) return;
    container.textContent = '';
    const frag = document.createDocumentFragment();
    (contractors || []).forEach((c) => {
      const name = String(c.name || 'Local Contractor');
      const badge = String(c.badge || '✓ Verified Partner');
      const desc = String(c.desc || '');
      const stars = Number(c.stars) || 4.8;
      const reviews = parseInt(c.reviews, 10) || 80;
      const tel = toTelHref(c.phone);

      const card = document.createElement('div');
      card.className = 'business-card';

      const header = document.createElement('div');
      header.className = 'business-header';
      const nameEl = document.createElement('div');
      nameEl.className = 'business-name';
      nameEl.textContent = name;
      const badgeEl = document.createElement('span');
      badgeEl.className = 'verified-badge';
      badgeEl.textContent = badge;
      header.appendChild(nameEl);
      header.appendChild(badgeEl);

      const rating = document.createElement('div');
      rating.className = 'business-rating';
      const starEl = document.createElement('span');
      starEl.className = 'business-stars';
      starEl.textContent = '★★★★★';
      const meta = document.createElement('span');
      meta.textContent = stars + ' (' + reviews + ' reviews)';
      rating.appendChild(starEl);
      rating.appendChild(meta);

      const descEl = document.createElement('p');
      descEl.className = 'business-desc';
      descEl.textContent = desc;

      const cta = document.createElement('div');
      cta.className = 'business-cta-row';

      const callLink = document.createElement('a');
      callLink.href = tel;
      callLink.className = 'btn btn-ghost';
      callLink.style.border = '1px solid var(--border)';
      callLink.textContent = 'Call Contractor';
      callLink.addEventListener('click', () => {
        if (typeof trackPhoneClick === 'function') {
          trackPhoneClick(tel.replace(/^tel:/, ''), window.location.pathname, 'Call Contractor (' + name + ')');
        }
      });

      const bidBtn = document.createElement('button');
      bidBtn.type = 'button';
      bidBtn.className = 'btn btn-primary';
      bidBtn.style.textAlign = 'center';
      bidBtn.textContent = 'Request Free Bid';
      bidBtn.addEventListener('click', () => {
        if (typeof window.openContractorSite === 'function') {
          window.openContractorSite(bidBtn, name);
        }
      });

      cta.appendChild(callLink);
      cta.appendChild(bidBtn);
      card.appendChild(header);
      card.appendChild(rating);
      card.appendChild(descEl);
      card.appendChild(cta);
      frag.appendChild(card);
    });
    container.appendChild(frag);
  }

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
    bizGrid.textContent = '';
    const loadingWrap = document.createElement('div');
    loadingWrap.style.cssText = 'grid-column: 1 / -1; padding: 40px; text-align: center; color: var(--text-muted);';
    const spinner = document.createElement('div');
    spinner.style.cssText = 'display: inline-block; width: 32px; height: 32px; border: 3px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 12px;';
    const loadingText = document.createElement('p');
    loadingText.style.cssText = 'margin: 0; font-weight: 500;';
    loadingText.textContent = 'Searching verified contractors in ' + cityName + ' (' + zip + ')...';
    loadingWrap.appendChild(spinner);
    loadingWrap.appendChild(loadingText);
    bizGrid.appendChild(loadingWrap);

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
              phone: '(877) 720-9104'
            },
            {
              name: `USA Insulation ${cityName}`,
              badge: '✓ Verified Partner',
              stars: 4.8, reviews: 118,
              desc: `Certified spray foam specialists. Encapsulates roof decks and seals air leaks to cut high summer AC costs. Serving ZIP ${zip}.`,
              phone: '(877) 720-9104'
            },
            {
              name: `Lone Star Thermal - ${cityName}`,
              badge: '✓ Rebate Specialist',
              stars: 4.9, reviews: 96,
              desc: `CenterPoint & local utility energy efficiency rebate partner. Installing radiant barrier shielding across ${cityName}.`,
              phone: '(877) 720-9104'
            },
            {
              name: `${cityName} Attic & Air Sealing Co.`,
              badge: '✓ Master Installer',
              stars: 4.7, reviews: 84,
              desc: `Full attic restoration: old insulation vacuum removal, pest cleanup, and high-density blown-in replacement in ${cityName}.`,
              phone: '(877) 720-9104'
            },
            {
              name: `Space City Energy Solutions`,
              badge: '✓ Eco Partner',
              stars: 4.8, reviews: 79,
              desc: `Whole-home energy efficiency experts serving ${cityName} and surrounding ${zip} area with eco-friendly thermal barriers.`,
              phone: '(877) 720-9104'
            }
          ];
        }

        renderContractorCards(bizGrid, contractors);
      })
      .catch(err => {
        console.warn('[Contractors Fetch Error]', err);
        // Fallback display if fetch fails
        const contractors = [
          { name: `${cityName} Insulation Pros`, badge: '✓ Top Rated 2026', stars: 4.9, reviews: 142, desc: `Specializing in blown-in fiberglass and attic air sealing in ${cityName}.` },
          { name: `USA Insulation ${cityName}`, badge: '✓ Verified Partner', stars: 4.8, reviews: 118, desc: `Certified spray foam insulation experts serving ${cityName}.` },
          { name: `Lone Star Thermal - ${cityName}`, badge: '✓ Rebate Specialist', stars: 4.9, reviews: 96, desc: `CenterPoint utility rebate partner in ${cityName}.` }
        ];
        renderContractorCards(bizGrid, contractors);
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
  // Global action handler for contractor bid request buttons
  window.openContractorSite = function(btn, contractorName) {
    if (btn) {
      btn.textContent = '✓ Bid Requested';
      btn.disabled = true;
      btn.style.background = '#166534';
      btn.style.borderColor = '#166534';
    }
    const name = String(contractorName || 'the contractor');
    if (typeof showToast === 'function') {
      showToast('Estimate request sent to ' + name + '. A representative will contact you shortly.', 'success');
    }

    // Save formal lead only when Step 4 already captured real contact details
    const hasContact = !!(state.name && state.name.length >= 2 && state.phone && String(state.phone).replace(/\D/g, '').length >= 7);
    if (hasContact) {
      const serviceNames = { attic: 'Attic Insulation', spray: 'Spray Foam', blown: 'Blown-In Insulation', wall: 'Wall Insulation', commercial: 'Commercial Insulation' };
      const leadPayload = {
        name: state.name,
        phone: state.phone,
        email: state.email || 'N/A',
        service: serviceNames[state.service] || 'Attic Insulation',
        material: state.material || 'Blown-In',
        sqft: state.sqft || 0,
        rval: state.rval ? 'R-' + state.rval : 'R-38',
        zip: state.zip || '',
        source_page: 'Bid Request: ' + name,
        source_url: window.location.href
      };

      fetch('/api/leads?action=save_lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadPayload)
      }).catch(err => console.warn('[Request Bid Lead Submit]', err));
    }

    // Record bid request telemetry
    fetch('/api/leads?action=save_phone_click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '+18777209104',
        dialed: '+18777209104',
        button: 'Request Free Bid: ' + name,
        source_page: window.location.pathname,
        source_url: window.location.href,
        timestamp: new Date().toISOString()
      })
    }).catch(err => console.warn('[Request Bid Tracking]', err));
  };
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