/**
 * Global Header & Navigation Script for Insulation Cost Advisor
 */
document.addEventListener("DOMContentLoaded", function () {
  const path = (window.location.pathname.replace(/\/$/, '') || '/').toLowerCase();

  // List of paths that fall under the Calculators dropdown section
  const calcPaths = [
    '/attic-insulation-calculator',
    '/attic-insulation-calculator/index.html',
    '/spray-foam-insulation-calculator',
    '/spray-foam-insulation-calculator/index.html',
    '/blown-in-insulation-calculator',
    '/blown-in-insulation-calculator/index.html',
    '/wall-insulation-calculator',
    '/wall-insulation-calculator/index.html'
  ];

  const isCalcPage = calcPaths.includes(path);
  const calcToggle = document.getElementById('calcDropdownToggle');
  const calcDropdown = document.getElementById('calcDropdown');

  // Highlight Calculators dropdown trigger only when on specific calculator sub-pages (NOT on homepage '/')
  if (calcToggle && isCalcPage) {
    calcToggle.classList.add('active');
  }

  // Highlight active links (both top-level and dropdown items)
  const navLinks = document.querySelectorAll('nav.main-nav a');
  navLinks.forEach(link => {
    const href = (link.getAttribute('href') || '').replace(/\/$/, '') || '/';
    const normHref = href.toLowerCase();
    
    // For top-level Home link, highlight only if path is / or /index.html
    if (normHref === '/' || normHref === '/index.html') {
      if (path === '/' || path === '/index.html') {
        link.classList.add('active');
      }
    } else if (normHref === path) {
      link.classList.add('active');
    }
  });

  // Dropdown Toggle & Hover Logic (Single parent container handling)
  if (calcToggle && calcDropdown) {
    let hoverTimeout = null;

    // Mouseenter on parent container opens menu
    calcDropdown.addEventListener('mouseenter', function () {
      clearTimeout(hoverTimeout);
      calcDropdown.classList.add('open');
      calcToggle.setAttribute('aria-expanded', 'true');
    });

    // Mouseleave on parent container closes menu after a slight buffer delay
    calcDropdown.addEventListener('mouseleave', function () {
      hoverTimeout = setTimeout(function () {
        calcDropdown.classList.remove('open');
        calcToggle.setAttribute('aria-expanded', 'false');
      }, 150);
    });

    // Click on toggle button opens/closes menu
    calcToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      const isOpen = calcDropdown.classList.contains('open');
      calcDropdown.classList.toggle('open');
      calcToggle.setAttribute('aria-expanded', !isOpen);
    });

    // Close when clicking outside of the parent container
    document.addEventListener('click', function (e) {
      if (!calcDropdown.contains(e.target)) {
        calcDropdown.classList.remove('open');
        calcToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Mobile Hamburger Menu Toggle Handler
  const navToggle = document.getElementById('navToggle');
  const mainNav = document.getElementById('mainNav');

  if (navToggle && mainNav) {
    navToggle.addEventListener('click', function () {
      mainNav.classList.toggle('open');
      mainNav.classList.toggle('show');
    });

    // Close mobile drawer when clicking any link
    mainNav.querySelectorAll('a').forEach(function(a){
      a.addEventListener('click', function(){ 
        mainNav.classList.remove('open'); 
        mainNav.classList.remove('show');
        if (calcDropdown) calcDropdown.classList.remove('open');
        if (calcToggle) calcToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Global delegated click handler for any tel: link
  document.addEventListener('click', function (e) {
    const telLink = e.target.closest('a[href^="tel:"]');
    if (telLink) {
      const rawHref = telLink.getAttribute('href') || '';
      const phone = rawHref.replace(/^tel:/i, '').trim();
      const label = (telLink.innerText || telLink.textContent || '').trim() || 'Call Link';
      trackPhoneClick(phone, window.location.pathname, label);
    }
  });
});

/**
 * Shared Phone Click Telemetry
 * Fires telemetry to /api/leads?action=save_phone_click without blocking mobile dialers.
 */
function trackPhoneClick(phoneNumber, sourcePage, buttonLabel) {
  try {
    const page = sourcePage || window.location.pathname || '/';
    const phone = phoneNumber || '+18777209104';
    const label = buttonLabel || 'Call Now';
    fetch('/api/leads?action=save_phone_click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        phone: phone,
        dialed: phone,
        button: label,
        source_page: page,
        source_url: window.location.href,
        timestamp: new Date().toISOString()
      })
    }).catch(function (err) {
      console.warn('[Phone Click Tracking]', err);
    });
  } catch (err) {
    console.warn('[Phone Click Tracking]', err);
  }
}

// Expose globally
if (typeof window !== 'undefined') {
  window.trackPhoneClick = trackPhoneClick;
}

/**
 * Cookie Consent Banner
 * Lightweight GDPR/CCPA notice. Stores consent in localStorage.
 * Shows once; dismissed permanently on accept or decline.
 */
(function initCookieConsent() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var STORAGE_KEY = 'ica_cookie_consent';

  function dismiss(choice) {
    try { localStorage.setItem(STORAGE_KEY, choice); } catch (e) {}
    if (window.icaUpdateConsent) window.icaUpdateConsent(choice);
    var banner = document.getElementById('icaCookieBanner');
    if (banner) {
      banner.style.transform = 'translateY(120%)';
      banner.style.opacity = '0';
      setTimeout(function() { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 400);
    }
  }

  function createBanner() {
    if (document.getElementById('icaCookieBanner')) return;
    var banner = document.createElement('div');
    banner.id = 'icaCookieBanner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie consent');
    banner.style.cssText = [
      'position:fixed',
      'bottom:16px',
      'left:50%',
      'transform:translateX(-50%) translateY(0)',
      'width:min(680px, calc(100vw - 32px))',
      'background:#1e293b',
      'color:#f1f5f9',
      'border:1px solid #334155',
      'border-radius:12px',
      'padding:16px 20px',
      'display:flex',
      'align-items:center',
      'gap:16px',
      'flex-wrap:wrap',
      'z-index:999999',
      'box-shadow:0 8px 32px rgba(0,0,0,0.4)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:13px',
      'line-height:1.5',
      'transition:transform 0.35s ease,opacity 0.35s ease'
    ].join(';');

    var text = document.createElement('p');
    text.style.cssText = 'margin:0;flex:1;min-width:200px;color:#cbd5e1;';
    text.innerHTML = 'We use cookies for analytics and, where ads are shown, advertising. See our <a href="/privacy" style="color:#38bdf8;text-decoration:underline;">Privacy Policy</a>.';

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;flex-shrink:0;';

    var acceptBtn = document.createElement('button');
    acceptBtn.textContent = 'Accept';
    acceptBtn.style.cssText = 'background:#0ea5e9;color:#fff;border:none;border-radius:6px;padding:7px 16px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;';
    acceptBtn.addEventListener('click', function() { dismiss('accepted'); });

    var declineBtn = document.createElement('button');
    declineBtn.textContent = 'Decline';
    declineBtn.style.cssText = 'background:transparent;color:#94a3b8;border:1px solid #475569;border-radius:6px;padding:7px 16px;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;';
    declineBtn.addEventListener('click', function() { dismiss('declined'); });

    btnRow.appendChild(acceptBtn);
    btnRow.appendChild(declineBtn);
    banner.appendChild(text);
    banner.appendChild(btnRow);
    document.body.appendChild(banner);
  }

  // Lets visitors change their choice later (linked from the Privacy Policy)
  window.icaOpenCookieSettings = createBanner;

  try {
    if (localStorage.getItem(STORAGE_KEY)) return;
  } catch (e) { /* private browsing — show banner anyway */ }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createBanner);
  } else {
    createBanner();
  }
}());

/**
 * Global Toast Notification
 */
function showToast(msg, type = 'success') {
  if (typeof document === 'undefined') return;
  let toast = document.getElementById('globalToastNotification');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'globalToastNotification';
    toast.style.cssText = 'position: fixed; bottom: 24px; right: 24px; z-index: 99999; max-width: 380px; padding: 14px 18px; border-radius: 8px; font-size: 14px; font-weight: 500; line-height: 1.4; display: flex; align-items: center; gap: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.25); transition: opacity 0.3s ease, transform 0.3s ease; opacity: 0; transform: translateY(12px); pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;';
    document.body.appendChild(toast);
  }

  const isSuccess = type === 'success';
  toast.style.background = isSuccess ? '#065F46' : '#1E293B';
  toast.style.color = '#FFFFFF';
  toast.style.border = isSuccess ? '1px solid #059669' : '1px solid #334155';
  toast.textContent = '';
  const icon = document.createElement('span');
  icon.style.cssText = 'font-size: 18px; font-weight: 700; color: ' + (isSuccess ? '#34D399' : '#38BDF8') + ';';
  icon.textContent = isSuccess ? '✓' : 'ℹ';
  const text = document.createElement('span');
  text.textContent = String(msg == null ? '' : msg);
  toast.appendChild(icon);
  toast.appendChild(text);

  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';
  toast.style.pointerEvents = 'auto';

  if (toast.timeoutId) clearTimeout(toast.timeoutId);
  toast.timeoutId = setTimeout(function () {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(12px)';
    toast.style.pointerEvents = 'none';
  }, 4500);
}

if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

/**
 * IECC climate zone by 3-digit ZIP prefix (index = prefix, 0 = unknown).
 * Majority zone per prefix, from the ZCTA metadata in the open-source eeweather package.
 */
(function () {
  var ZONES = '0000001111555555555555555555555566566656666666676666666066665555555555444455545544444454540000000000444444444544444444445555655666555666666655555556655555555565555555565655544555555555655564440445544444444444444440444444444444444444444444444444444445444444445554555545504444444433333333444433333333333333343433303222233322222222221101222222022020220233303333333333322333444440444433434433333333323330444444444444444444404444444400555555555555555555555445554550555555555544454444555555555655555555666755556666506566655000565555555066606606666666676676660660777666667777006666656600777776677066666666665555555555555555555540454555444404554444440055544044444444404440444445444444554455055555555555000000220222222033323033333333344433330033333433033333333333333322333332223320222222222222222222443333333355557555555675556000675666666677656555505506555500222203320550043500005405550544343440000033055505503033333330333333333333333333303333333303330333333333333433333500000111444444555544444440555555577877';
  window.icaZoneForZip = function (zip) {
    return parseInt(ZONES.charAt(parseInt(String(zip).slice(0, 3), 10)), 10) || null;
  };
}());
