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
    '/blown-in-insulation-calculator/index.html'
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
    const phone = phoneNumber || '+1 409-316-9957';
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
  toast.innerHTML = '<span style="font-size: 18px; font-weight: 700; color: ' + (isSuccess ? '#34D399' : '#38BDF8') + ';">' + (isSuccess ? '✓' : 'ℹ') + '</span><span>' + msg + '</span>';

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


