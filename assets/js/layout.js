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
    '/spray-foam-insulation-calculator/index.html'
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
});
