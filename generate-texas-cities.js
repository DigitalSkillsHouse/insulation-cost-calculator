/**
 * generate-texas-cities.js
 * Generates Texas city insulation cost pages from texas-cities.json
 *
 * Usage: node generate-texas-cities.js
 * Output: insulation cost calculator/insulation-cost-texas/{slug}/index.html (20 files)
 * URLs:   /insulation-cost-texas/houston  etc. (cleanUrls handles routing automatically)
 */

const fs   = require('fs');
const path = require('path');

const WEB_DIR   = path.join(__dirname, 'insulation cost calculator');
const DATA_FILE = path.join(WEB_DIR, 'api', 'data', 'texas-cities.json');
const STATE_DIR = path.join(WEB_DIR, 'insulation-cost-texas');

// National baseline prices (installed, per sq ft) — same as generate-states.js
const BASE = {
  bfg:  { low: 1.00, high: 1.90 },
  bcel: { low: 1.10, high: 2.00 },
  fgb:  { low: 0.50, high: 1.50 },
  oc:   { low: 1.80, high: 2.80 },
  cc:   { low: 2.80, high: 4.50 },
};

const ZONE_R = {
  1: { attic: 'R-30',         wall: 'R-13' },
  2: { attic: 'R-38',         wall: 'R-13' },
  3: { attic: 'R-38',         wall: 'R-13' },
  4: { attic: 'R-49',         wall: 'R-20' },
  5: { attic: 'R-49',         wall: 'R-21' },
  6: { attic: 'R-49 to R-60', wall: 'R-21' },
};

function p(base, m) {
  return (Math.round(base * m * 100) / 100).toFixed(2);
}

function prices(m) {
  return {
    bfg:  { low: p(BASE.bfg.low,  m), high: p(BASE.bfg.high,  m) },
    bcel: { low: p(BASE.bcel.low, m), high: p(BASE.bcel.high, m) },
    fgb:  { low: p(BASE.fgb.low,  m), high: p(BASE.fgb.high,  m) },
    oc:   { low: p(BASE.oc.low,   m), high: p(BASE.oc.high,   m) },
    cc:   { low: p(BASE.cc.low,   m), high: p(BASE.cc.high,   m) },
  };
}

function costCompareText(m) {
  const pct = Math.round(Math.abs(m - 1) * 100);
  if (m >= 1.08) return `about ${pct}% above the national average`;
  if (m >= 1.04) return `slightly above the national average`;
  if (m >= 0.97) return `at or near the national average`;
  if (m >= 0.90) return `slightly below the national average`;
  return `about ${pct}% below the national average`;
}

function climateContext(city) {
  if (city.climate_type === 'cooling') {
    return `${city.name}'s Zone ${city.zone} climate means insulation primarily reduces air conditioning costs — a well-insulated attic can cut cooling bills by 15–25%. The DOE recommends ${city.attic_r} for attics and ${city.wall_r} for exterior walls in this zone.`;
  }
  if (city.climate_type === 'heating') {
    return `${city.name}'s Zone ${city.zone} climate means cold winters drive significant heating costs. The DOE recommends ${city.attic_r} for attics and ${city.wall_r} for exterior walls — a meaningful upgrade from the R-19 many older homes have.`;
  }
  return `${city.name}'s Zone ${city.zone} mixed climate requires insulation that handles both summer heat and winter cold. The DOE recommends ${city.attic_r} for attics and ${city.wall_r} for exterior walls in this zone.`;
}

function nearbyCitiesHtml(nearby, allCities) {
  const cityMap = {};
  allCities.forEach(c => { cityMap[c.slug] = c; });
  const links = nearby
    .filter(slug => cityMap[slug])
    .map(slug => {
      const c = cityMap[slug];
      return `<a href="/insulation-cost-texas/${c.slug}">${c.name}</a>`;
    });
  return links.join('<span aria-hidden="true"> · </span>');
}

function generatePage(city, pr, allCities) {
  const compareText  = costCompareText(city.modifier);
  const climCtx      = climateContext(city);
  const nearbyHtml   = nearbyCitiesHtml(city.nearby_cities, allCities);

  const title        = `Insulation Cost in ${city.name}, TX (2026): Prices by Material`;
  const metaDesc     = `Insulation costs in ${city.name}, Texas range from $${pr.fgb.low}–$${pr.cc.high} per sq ft installed. See ${city.name}-specific prices by material, Zone ${city.zone} R-value requirements, and local rebate programs.`;
  const h1           = `Insulation Cost in ${city.name}, TX: 2026 Price Guide`;
  const subtitle     = `City-specific prices by material, IECC Climate Zone ${city.zone} R-value requirements, and local rebate programs for ${city.name} homeowners.`;

  const faqQ1a = `Insulation in ${city.name} costs $${pr.fgb.low}–$${pr.cc.high} per square foot installed, depending on material. Blown fiberglass runs $${pr.bfg.low}–$${pr.bfg.high}/sq ft; closed-cell spray foam reaches $${pr.cc.low}–$${pr.cc.high}/sq ft. ${city.name} contractor labor is ${compareText}.`;
  const faqQ2a = `${city.name} falls in IECC Climate Zone ${city.zone}, where the DOE recommends ${city.attic_r} for attics and ${city.wall_r} for exterior walls.`;
  const faqQ3a = (() => {
    if (city.modifier >= 1.05) return `${city.name} insulation costs run ${compareText}. Higher contractor wages and stronger demand in this market push installed prices above the national average of $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
    if (city.modifier <= 0.93) return `${city.name} insulation costs are ${compareText}. Lower contractor wage rates in this market keep installed prices below the national average of $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
    return `${city.name} insulation costs track close to the national average. Contractor labor rates here are near the U.S. median, so expect prices in line with national benchmarks: $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
  })();

  // Material table note
  const materialTableNote = city.modifier >= 1.04
    ? `The table below shows installed cost ranges adjusted for ${city.name} contractor pricing, which runs ${compareText}. Labor makes up 40–60% of the installed price depending on material.`
    : city.modifier <= 0.93
    ? `The table below shows installed cost ranges adjusted for ${city.name} contractor pricing, which runs ${compareText}. Labor makes up 40–60% of the installed price — lower local wage rates bring the full installed range down.`
    : `The table below shows installed cost ranges for ${city.name}, where contractor pricing tracks near the national average. Labor makes up 40–60% of the installed price.`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-S9PR0V0GSL"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-S9PR0V0GSL');
  </script>

  <meta name="google-site-verification" content="5J9Hf6UAXJfd-K5_trjZI22Bj0cdoX3yuXxl6zTCmfI">
  <meta name="google-site-verification" content="0hgLFjQ1y7xUc1HjS5R-FP2a2TDoieuHO_IFNiefWO4" />
  <meta name="p:domain_verify" content="072b7b532f7ba9aea23f1e0619ae115b"/>
  <meta name="pricetrack-verify" content="pt-verify=2e41e3ebb6f34328784abbdffb618dc4" />
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/images/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="64x64" href="/assets/images/favicon.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/images/apple-touch-icon.png">
  <link rel="canonical" href="https://insulationcostcalculator.com/insulation-cost-texas/${city.slug}">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml">

  <title>${title}</title>
  <meta name="description" content="${metaDesc}">

  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${metaDesc}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="https://insulationcostcalculator.com/insulation-cost-texas/${city.slug}">
  <meta property="og:image" content="https://insulationcostcalculator.com/assets/images/logo_horizontal.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="https://insulationcostcalculator.com/assets/images/logo_horizontal.png">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${metaDesc}">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/style.css">

  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://insulationcostcalculator.com/" },
      { "@type": "ListItem", "position": 2, "name": "Texas Insulation Cost", "item": "https://insulationcostcalculator.com/insulation-cost-texas" },
      { "@type": "ListItem", "position": 3, "name": "${city.name} Insulation Cost", "item": "https://insulationcostcalculator.com/insulation-cost-texas/${city.slug}" }
    ]
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": "${h1}",
    "description": "${metaDesc}",
    "image": "https://insulationcostcalculator.com/assets/images/logo_horizontal.png",
    "url": "https://insulationcostcalculator.com/insulation-cost-texas/${city.slug}",
    "datePublished": "2026-10-29",
    "dateModified": "2026-10-29",
    "publisher": {
      "@type": "Organization",
      "@id": "https://insulationcostcalculator.com/#organization",
      "name": "Insulation Cost Advisor",
      "url": "https://insulationcostcalculator.com/",
      "logo": {
        "@type": "ImageObject",
        "url": "https://insulationcostcalculator.com/assets/images/logo_horizontal.png"
      }
    },
    "author": {
      "@type": "Organization",
      "name": "Insulation Cost Advisor Editorial Team",
      "url": "https://insulationcostcalculator.com/about"
    }
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "How much does insulation cost in ${city.name}?",
        "acceptedAnswer": { "@type": "Answer", "text": "${faqQ1a}" }
      },
      {
        "@type": "Question",
        "name": "What R-value do I need in ${city.name}?",
        "acceptedAnswer": { "@type": "Answer", "text": "${faqQ2a}" }
      },
      {
        "@type": "Question",
        "name": "Is ${city.name} above or below average for insulation costs?",
        "acceptedAnswer": { "@type": "Answer", "text": "${faqQ3a}" }
      }
    ]
  }
  </script>

  <style>
    .site-footer a:hover { color: var(--accent); }

    .blog-wrap {
      max-width: 820px;
      margin: 0 auto;
      padding: 40px 20px 80px;
    }

    .blog-breadcrumb {
      font-size: 13px;
      color: var(--text-faint);
      margin-bottom: 28px;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .blog-breadcrumb a { color: var(--text-faint); text-decoration: none; }
    .blog-breadcrumb a:hover { color: var(--accent); }
    .blog-breadcrumb svg { width: 12px; height: 12px; flex-shrink: 0; }

    .article-header { margin-bottom: 32px; }
    .article-header h1 {
      font-family: 'Space Grotesk', sans-serif;
      font-size: clamp(1.7rem, 4vw, 2.4rem);
      font-weight: 800;
      line-height: 1.18;
      color: var(--text);
      margin: 0 0 12px;
      text-wrap: balance;
    }
    .article-subtitle { font-size: 16px; color: var(--text-muted); line-height: 1.6; margin: 0 0 14px; }
    .article-meta { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-faint); flex-wrap: wrap; }

    .quick-answer {
      background: var(--accent-soft);
      border-left: 4px solid var(--accent);
      border-radius: 0 var(--radius) var(--radius) 0;
      padding: 20px 24px;
      margin: 0 0 36px;
    }
    .quick-answer strong { display: block; font-size: 12px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--accent); margin-bottom: 8px; }
    .quick-answer p { margin: 0; font-size: 15px; line-height: 1.6; }

    .article-body h2 { font-family: 'Space Grotesk', sans-serif; font-size: 1.35rem; font-weight: 700; color: var(--text); margin: 48px 0 14px; padding-top: 8px; border-top: 2px solid var(--border-subtle); }
    .article-body h3 { font-size: 1.05rem; font-weight: 700; color: var(--text); margin: 28px 0 10px; }
    .article-body p { line-height: 1.75; margin: 0 0 16px; }
    .article-body ul, .article-body ol { padding-left: 22px; margin: 0 0 16px; }
    .article-body li { line-height: 1.7; margin-bottom: 6px; }
    .article-body a { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
    .article-body a:hover { color: var(--accent-hover); }

    .comparison-table-wrapper { overflow-x: auto; margin: 16px 0 24px; border-radius: var(--radius); border: 1px solid var(--border); box-shadow: 0 1px 4px rgba(0,0,0,.04); }
    .cost-table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 420px; }
    .cost-table th { background: #1e3a47; color: #fff; font-weight: 700; font-size: 11.5px; letter-spacing: .06em; text-transform: uppercase; padding: 12px 16px; text-align: left; white-space: nowrap; }
    .cost-table th:first-child { border-radius: var(--radius) 0 0 0; }
    .cost-table th:last-child  { border-radius: 0 var(--radius) 0 0; }
    .cost-table td { padding: 12px 16px; border-bottom: 1px solid var(--border-subtle); vertical-align: top; line-height: 1.55; color: var(--text); }
    .cost-table tbody tr:nth-child(even) td { background: #f7f9f7; }
    .cost-table tbody tr:last-child td { border-bottom: none; }
    .cost-table tbody tr:hover td { background: var(--accent-soft); }
    .cost-table strong { color: var(--text); }

    .cta-block { background: linear-gradient(135deg, var(--accent-cool, #2d7dd2) 0%, #1e3a47 100%); border-radius: 12px; padding: 32px 28px; margin: 48px 0; color: #fff; }
    .cta-block p { color: rgba(255,255,255,0.88); margin: 0 0 18px; font-size: 15px; line-height: 1.6; }
    .cta-block p strong { color: #fff; font-size: 1.05rem; display: block; margin-bottom: 6px; }
    .cta-buttons { display: flex; gap: 10px; flex-wrap: wrap; }
    .cta-btn-primary { display: inline-block; background: var(--accent); color: #fff !important; font-weight: 700; font-size: 14px; padding: 11px 22px; border-radius: var(--radius); text-decoration: none !important; transition: background .15s; }
    .cta-btn-primary:hover { background: var(--accent-hover); }
    .cta-btn-secondary { display: inline-block; background: rgba(255,255,255,0.15); color: #fff !important; font-weight: 600; font-size: 14px; padding: 11px 22px; border-radius: var(--radius); text-decoration: none !important; transition: background .15s; border: 1px solid rgba(255,255,255,0.3); }
    .cta-btn-secondary:hover { background: rgba(255,255,255,0.25); }

    .accordion-wrap { display: flex; flex-direction: column; gap: 16px; margin-top: 16px; }
    .accordion-item { border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; background: var(--surface); box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
    .accordion-item h3 { margin: 0 0 8px; font-size: 16px; font-weight: 700; color: var(--text); }
    .accordion-item p { margin: 0; font-size: 14.5px; line-height: 1.7; color: var(--text-muted); }

    .rebates-block { background: var(--accent-green-soft, #edfaf3); border-left: 4px solid var(--accent-green, #1f9d55); border-radius: 0 var(--radius) var(--radius) 0; padding: 20px 24px; margin: 0 0 28px; }
    .rebates-block strong { display: block; font-size: 12px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--accent-green, #1f9d55); margin-bottom: 8px; }
    .rebates-block p { margin: 0 0 8px; font-size: 15px; line-height: 1.7; }
    .rebates-block p:last-child { margin-bottom: 0; }

    .related-section { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 24px 24px 20px; margin-top: 52px; }
    .related-section h3 { font-family: 'Space Grotesk', sans-serif; font-size: 1.05rem; font-weight: 700; color: var(--text); margin: 0 0 14px; }
    .related-section ul { margin: 0; padding-left: 18px; }
    .related-section li { font-size: 14px; line-height: 1.6; margin-bottom: 8px; color: var(--text-muted); }
    .related-section a { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
    .related-section a:hover { color: var(--accent-hover); }

    /* Nearby cities row */
    .nearby-cities { background: var(--surface-2, #f8fafc); border: 1px solid var(--border-subtle); border-radius: var(--radius); padding: 18px 22px; margin: 48px 0 0; }
    .nearby-cities .nc-label { font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--text-faint); margin-bottom: 10px; }
    .nearby-cities .nc-links { font-size: 14.5px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .nearby-cities .nc-links a { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
    .nearby-cities .nc-links a:hover { color: var(--accent-hover); }
    .nearby-cities .nc-links span { color: var(--text-faint); }

    /* ── Texas Calculator: Wide Layout ── */
    .texas-calc-container { max-width: 1040px; margin: 0 auto; padding: 0 20px; width: 100%; box-sizing: border-box; }
    #estimator.hero-section { padding: 8px 0 32px; width: 100%; background: transparent; }
    #estimator .hero-compact { text-align: center; max-width: 860px; margin: 0 auto 24px; }
    #estimator .hero-compact-title { font-size: clamp(24px, 3.5vw, 32px); font-weight: 700; color: var(--text); margin: 0 0 10px; padding-top: 0; border-top: none; font-family: 'Space Grotesk', sans-serif; line-height: 1.25; }
    #estimator .hero-compact-sub { font-size: 15px; color: var(--text-muted); max-width: 760px; margin: 0 auto; line-height: 1.6; font-weight: 500; }
    #estimator .calculator-grid { display: grid; grid-template-columns: 260px 1fr; gap: 24px; max-width: 1040px; margin: 0 auto; align-items: flex-start; width: 100%; box-sizing: border-box; }
    #estimator .calculator-col { min-width: 0; width: 100%; }
    #estimator .card { width: 100%; box-sizing: border-box; }
    #estimator #serviceOptions { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
    #estimator #serviceOptions .opt { padding: 16px; min-height: 86px; display: flex; flex-direction: column; justify-content: flex-start; text-align: left; width: 100%; box-sizing: border-box; }
    #estimator #serviceOptions .opt-title { font-size: 15px; font-weight: 700; margin-top: 4px; margin-bottom: 4px; }
    #estimator #serviceOptions .opt-desc { font-size: 13px; line-height: 1.45; color: var(--text-muted); }
    #estimator #currentOptions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    #estimator #accessOptions { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    #estimator .num-input input, #estimator .sub-calc-inputs input, #estimator .zip-input-row input, #estimator .contact-field input { max-width: 100%; box-sizing: border-box; }
    #estimator .contact-form-wrap { width: 100%; box-sizing: border-box; }
    #estimator .contact-field { margin-bottom: 16px; }
    #estimator .contact-field input { width: 100%; padding: 12px 14px; font-size: 15px; }
    @media (max-width: 820px) {
      #estimator .calculator-grid { grid-template-columns: 1fr; gap: 16px; }
      #estimator .calc-sidebar { display: none !important; }
      .texas-calc-container { padding: 0 16px; }
    }
    @media (max-width: 640px) {
      #estimator #currentOptions { grid-template-columns: 1fr; gap: 10px; }
      #estimator #serviceOptions { grid-template-columns: 1fr; gap: 10px; }
      #estimator #accessOptions { grid-template-columns: 1fr; gap: 10px; }
      #estimator .card { padding: 20px 16px; }
      .cta-block { padding: 24px 18px; }
      .cta-buttons { flex-direction: column; }
    }
  </style>
</head>
<body>

<header class="site-header">
  <div class="inner">
    <a href="/" class="brand" title="Insulation Calculator">
      <img src="/assets/images/logo_horizontal.png" alt="Insulation Cost Advisor Logo" width="228" height="56" style="height: 56px; width: auto; object-fit: contain;" />
    </a>
    <nav class="main-nav" id="mainNav">
      <a href="/">Home</a>
      <div class="nav-dropdown" id="calcDropdown">
        <button type="button" class="nav-dropdown-toggle" id="calcDropdownToggle" aria-expanded="false" aria-haspopup="true">
          <span>Calculators</span>
          <svg class="dropdown-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        <ul class="nav-dropdown-menu" id="calcDropdownMenu">
          <li><a href="/attic-insulation-calculator">Attic Insulation Calculator</a></li>
          <li><a href="/wall-insulation-calculator">Wall Insulation Calculator</a></li>
          <li><a href="/spray-foam-insulation-calculator">Spray Foam Insulation Calculator</a></li>
          <li><a href="/blown-in-insulation-calculator">Blown-In Insulation Calculator</a></li>
        </ul>
      </div>
      <a href="/blog">Blog</a>
      <a href="/about">About Us</a>
      <a href="/contact">Contact Us</a>
      <a href="/privacy">Privacy Policy</a>
    </nav>
    <div class="header-cta" style="margin-left: 12px;">
      <a href="tel:+18777209104" class="header-phone" aria-label="Call (877) 720-9104">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        <span>(877) 720-9104</span>
      </a>
      <button class="nav-toggle" id="navToggle" aria-label="Toggle menu">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
      </button>
    </div>
  </div>
</header>

<main>
  <div class="blog-wrap">
    <nav class="blog-breadcrumb" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>
      <a href="/insulation-cost-texas">Texas Insulation Cost</a>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>
      <span>${city.name}</span>
    </nav>

    <header class="article-header">
      <h1>${h1}</h1>
      <p class="article-subtitle">${subtitle}</p>
      <div class="article-meta">
        <span>By Insulation Cost Advisor Editorial Team</span>
        <span>·</span>
        <span>Updated October 2026</span>
      </div>
    </header>

    <div class="quick-answer" style="margin-bottom: 24px;">
      <strong>Quick Answer</strong>
      <p>Insulation in ${city.name} costs <strong>$${pr.fgb.low}–$${pr.cc.high} per square foot installed</strong>, depending on material. Blown fiberglass runs $${pr.bfg.low}–$${pr.bfg.high}/sq ft; closed-cell spray foam reaches $${pr.cc.low}–$${pr.cc.high}/sq ft. ${climCtx}</p>
    </div>
  </div>

  <!-- Calculator Section -->
  <section class="hero-section" id="estimator" data-calculator-mode="texas">
    <div class="texas-calc-container">
      <div class="hero-compact">
        <h2 class="hero-compact-title">${city.name} Insulation Cost Calculator</h2>
        <p class="hero-compact-sub">Get an instant ${city.name} insulation estimate — cost range, material quantity, and Zone ${city.zone} R-value targets — based on your square footage and project specs. Covers attic, spray foam, blown-in, and commercial insulation.</p>
      </div>

      <div class="calculator-grid">
        <div class="calc-sidebar">
          <div class="sidebar-step active" id="lbl0">
            <div class="side-circ">1</div>
            <div class="side-text"><div class="side-title">Type</div><div class="side-sub">Material choice</div></div>
            <div class="side-pointer"></div>
          </div>
          <div class="sidebar-step" id="lbl1">
            <div class="side-circ">2</div>
            <div class="side-text"><div class="side-title">Attic Size</div><div class="side-sub">Square footage</div></div>
            <div class="side-pointer"></div>
          </div>
          <div class="sidebar-step" id="lbl2">
            <div class="side-circ">3</div>
            <div class="side-text"><div class="side-title">Goals</div><div class="side-sub">Target &amp; Add-ons</div></div>
            <div class="side-pointer"></div>
          </div>
          <div class="sidebar-step" id="lbl4">
            <div class="side-circ">4</div>
            <div class="side-text"><div class="side-title">Estimate</div><div class="side-sub">Instant results</div></div>
            <div class="side-pointer"></div>
          </div>
          <div class="sidebar-advisor-card" id="sidebarAdvisorCard" style="display: none;">
            <div class="sidebar-advisor-inner">
              <div class="sidebar-advisor-avatars">
                <div style="width: 48px; height: 48px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #1d4ed8); display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.15);">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.35C17.25 22.15 21 17.25 21 12V7l-9-5z" fill="rgba(255,255,255,0.2)" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </div>
              </div>
              <div class="sidebar-advisor-headline">Need Help Understanding Your Estimate?</div>
              <p class="sidebar-advisor-sub">Our team can walk you through your options and help you save — completely free.</p>
              <a href="tel:+18777209104" onclick="trackPhoneClick('+18777209104', window.location.pathname, 'Sidebar Advisor CTA')" class="sidebar-advisor-cta">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                Talk to an Advisor - It's Free
              </a>
            </div>
          </div>
        </div>

        <div class="calculator-col">
          <div class="top-progress-card" style="background: #ffffff; border: 1px solid var(--border); border-radius: 6px; padding: 12px 18px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;">
            <div class="top-progress-text" id="top-progress-text" style="font-size: 13px; font-weight: 700; color: var(--accent-cool); font-family: 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: 0.01em;">Step 1 of 4</div>
            <div class="top-progress-wrapper" style="flex: 1; max-width: 300px;">
              <div class="top-progress" style="display: flex; align-items: center; justify-content: space-between; position: relative;">
                <div style="position: absolute; top: 50%; left: 14px; right: 14px; height: 2px; background: #e5e7eb; z-index: 0; transform: translateY(-50%);"></div>
                <div class="top-circle active" id="top-circ-0">1</div>
                <div class="top-circle" id="top-circ-1">2</div>
                <div class="top-circle" id="top-circ-2">3</div>
                <div class="top-circle" id="top-circ-3">4</div>
              </div>
            </div>
          </div>

          <div class="card">
            <!-- STEP 0 -->
            <div class="step active" data-step="0">
              <span class="step-title">What kind of insulation are you considering?</span>
              <p class="step-sub">We'll help explain the trade-offs on your results page.</p>
              <div class="option-grid" id="serviceOptions">
                <button class="opt" data-service="attic">
                  <svg class="opt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l9-9 9 9M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6"/></svg>
                  <span class="opt-title">Attic Insulation</span>
                  <span class="opt-desc">Blown-in or framing panels for residential attics.</span>
                </button>
                <button class="opt" data-service="spray">
                  <svg class="opt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c0 6-6 8-6 14a6 6 0 0 0 12 0c0-6-6-8-6-14z"/></svg>
                  <span class="opt-title">Spray Foam</span>
                  <span class="opt-desc">High performance open or closed cell air barrier.</span>
                </button>
                <button class="opt" data-service="blown">
                  <svg class="opt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h12a3 3 0 1 0 0-6 4 4 0 0 0-7 1"/><path d="M4 16h16a3 3 0 1 1 0 6H8"/></svg>
                  <span class="opt-title">Blown-In Insulation</span>
                  <span class="opt-desc">Machine-blown fiberglass or cellulose for attic floors.</span>
                </button>
                <button class="opt" data-service="commercial">
                  <svg class="opt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="10" width="20" height="12" rx="2"/><path d="M6 10V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M10 14h4v4h-4z"/></svg>
                  <span class="opt-title">Commercial Insulation</span>
                  <span class="opt-desc">Insulation for industrial attics and metal decks.</span>
                </button>
              </div>
              <div id="materialSub" style="margin-top:16px;display:none;">
                <div class="field" style="margin-bottom:0;">
                  <label id="materialSubLabel">Which type?</label>
                  <div class="option-grid two" id="materialSubOptions"></div>
                </div>
              </div>
            </div>

            <!-- STEP 1 -->
            <div class="step" data-step="1">
              <span class="step-title">What is the size of your attic?</span>
              <p class="step-sub">Enter the total square footage of the area you want insulated.</p>
              <div class="attic-illustration">
                <svg viewBox="0 0 400 250" fill="none" stroke="#9ca3af" stroke-width="1.5" style="width: 100%; max-width: 320px; display: block; margin: 0 auto 20px;">
                  <path d="M200 20L40 120v80l160 30 160-30v-80L200 20z" stroke="#6b7280"/>
                  <path d="M200 20v210" stroke="#d1d5db"/>
                  <path d="M40 120l160 30 160-30" stroke="#d1d5db"/>
                  <path d="M70 102v92M100 84v100M130 65v108M170 40v124M230 40v124M270 65v108M300 84v100M330 102v92" stroke="#e5e7eb"/>
                </svg>
              </div>
              <div class="field attic-size-calc-area">
                <div class="num-input sqft-main-input">
                  <input type="number" id="sqft" placeholder="e.g. 1500" min="100" max="10000" inputmode="numeric">
                  <span class="suffix">sq ft</span>
                </div>
                <div class="sub-calc-row">
                  <div class="sub-calc-text">Not sure? Measure the length and width.</div>
                  <div class="sub-calc-inputs">
                    <div class="sub-input-group"><label>Length (ft)</label><input type="number" id="calcLength" placeholder="50"></div>
                    <span class="times">×</span>
                    <div class="sub-input-group"><label>Width (ft)</label><input type="number" id="calcWidth" placeholder="30"></div>
                    <div class="sub-calc-result">= <span id="calcResult">0</span> <span style="font-size:13px; font-weight:600;">sq ft</span></div>
                  </div>
                  <div class="sub-calc-tip">
                    <span style="color:#f59e0b;"><svg style="display:inline-block;vertical-align:-2px;margin-right:4px;" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>Tip:</span> Measure the area you plan to insulate for the most accurate estimate.
                  </div>
                </div>
              </div>
              <div class="field">
                <label>Current attic insulation</label>
                <div class="option-grid" id="currentOptions">
                  <button class="opt" data-current="none"><span class="opt-title">None / Bare</span><span class="opt-desc">No insulation or floor visible.</span></button>
                  <button class="opt" data-current="topup"><span class="opt-title">Some — Top Up</span><span class="opt-desc">Needs additional depth.</span></button>
                  <button class="opt" data-current="replace"><span class="opt-title">Old — Replace</span><span class="opt-desc">Dirty, compressed, or wet.</span></button>
                </div>
              </div>
              <div class="field" style="margin-bottom:0;">
                <label>Attic access</label>
                <div class="option-grid two" id="accessOptions">
                  <button class="opt" data-access="easy"><span class="opt-title">Easy to walk</span><span class="opt-desc">Standard stairs or hatches.</span></button>
                  <button class="opt" data-access="tight"><span class="opt-title">Tight / hard to reach</span><span class="opt-desc">Low roof pitch or knee walls.</span></button>
                </div>
              </div>
            </div>

            <!-- STEP 2 -->
            <div class="step" data-step="2">
              <span class="step-title">Set your target and add-ons</span>
              <p class="step-sub">Enter your ZIP code — we'll detect your IECC climate zone and show the right R-value targets.</p>
              <div class="field">
                <label for="zipLookup">Your ZIP code</label>
                <div class="zip-lookup-row">
                  <div class="zip-input-row">
                    <input type="text" id="zipLookup" maxlength="5" placeholder="e.g. 77001" inputmode="numeric" autocomplete="postal-code">
                    <button type="button" id="zipDetectBtn" class="zip-detect-btn" aria-label="Detect climate zone">
                      <span id="zipBtnInner" class="zip-btn-inner">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
              <div id="zoneCard"></div>
              <div id="zoneField" class="field" style="display: none; margin-top: 14px;">
                <label for="climateZoneSelect">Not your zone? Select from list:</label>
                <select id="climateZoneSelect" class="zone-select">
                  <option value="">— Select your zone —</option>
                  <option value="1">Zone 1 — Very Hot (Hawaii, Puerto Rico)</option>
                  <option value="2">Zone 2 — Hot-Humid (Houston, Miami, Phoenix)</option>
                  <option value="3">Zone 3 — Warm (Atlanta, Dallas, Los Angeles)</option>
                  <option value="4">Zone 4 — Mixed (Seattle, Nashville, Baltimore)</option>
                  <option value="5">Zone 5 — Cool (Chicago, Detroit, Denver)</option>
                  <option value="6">Zone 6 — Cold (Minneapolis, Salt Lake City)</option>
                  <option value="7">Zone 7 — Very Cold (Fairbanks, International Falls)</option>
                  <option value="8">Zone 8 — Subarctic (Northern Alaska)</option>
                </select>
              </div>
              <div class="field" id="rvalueField" style="display:none;">
                <label>Insulation target</label>
                <div class="option-grid" id="rvalueOptions"></div>
              </div>
              <div class="field" style="margin-bottom:0;">
                <label>Add-ons (optional)</label>
                <div class="addon-list">
                  <label class="addon" id="addon-removal">
                    <input type="checkbox" data-addon="removal" data-low="1.20" data-high="2.20">
                    <div><div class="addon-title">Old insulation removal</div><div class="addon-desc">Safe extraction of moldy, dirty, or compressed material.</div></div>
                    <div class="addon-cost">+$1.20–2.20/sqft</div>
                  </label>
                  <label class="addon" id="addon-airseal">
                    <input type="checkbox" data-addon="airseal" data-low="0.35" data-high="0.75">
                    <div><div class="addon-title">Air sealing</div><div class="addon-desc">Seals bypasses and gaps prior to insulation blow.</div></div>
                    <div class="addon-cost">+$0.35–0.75/sqft</div>
                  </label>
                  <label class="addon" id="addon-radiant">
                    <input type="checkbox" data-addon="radiant" data-low="0.75" data-high="1.25">
                    <div><div class="addon-title">Radiant barrier</div><div class="addon-desc">Reflective backing sheets to repel attic solar heat.</div></div>
                    <div class="addon-cost">+$0.75–1.25/sqft</div>
                  </label>
                </div>
              </div>
            </div>

            <!-- STEP 3: Advisor -->
            <div class="step" data-step="3">
              <span class="step-title">Speak with Our Qualified &amp; Knowledgeable Advisors</span>
              <p class="step-sub">Connect directly with certified ${city.name} insulation experts for free guidance, or skip to view your estimate.</p>
              <div style="text-align: center; margin: 28px 0 20px;">
                <div style="display: flex; justify-content: center; margin-bottom: 20px;">
                  <div style="width: 72px; height: 72px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #1d4ed8); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 16px rgba(37,99,235,0.3);">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.35C17.25 22.15 21 17.25 21 12V7l-9-5z" fill="rgba(255,255,255,0.2)" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </div>
                </div>
                <div style="text-align: center; font-size: 13px; color: var(--text-muted); font-weight: 500; margin-bottom: 28px;">InsulationCostCalculator.com</div>
                <div style="max-width: 320px; margin: 0 auto;">
                  <a href="tel:+18777209104" onclick="trackPhoneClick('+18777209104', window.location.pathname, 'Advisor Call Button')" class="advisor-call-btn" style="display: inline-flex; align-items: center; justify-content: center; gap: 10px; background: var(--accent); color: #fff; font-size: 15px; font-weight: 600; border: none; border-radius: 6px; padding: 12px 24px; text-decoration: none; width: 100%;">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                    Call (877) 720-9104
                  </a>
                  <div class="advisor-call-hours">
                    <div>Monday through Friday: 7am - 10pm EST</div>
                    <div>Saturday: 8am - 10pm EST</div>
                    <div>Sunday: 7am - 9pm EST</div>
                  </div>
                </div>
              </div>
            </div>

            <!-- STEP 3-LOADING -->
            <div class="step" data-step="3-loading">
              <div class="loader-container">
                <div class="loader-visual">
                  <div class="loader-pulse"></div>
                  <div class="loader-ring"></div>
                  <svg class="loader-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
                </div>
                <span class="step-title" style="font-size: 19px;">Formulating Your Savings Report...</span>
                <div class="loading-bar-container"><div class="loading-bar-fill"></div></div>
                <div class="loading-status-text" id="loadingStatusText">Analyzing local contractor databases...</div>
              </div>
            </div>

            <!-- STEP 4: Contact -->
            <div class="step" data-step="4">
              <div class="contact-form-wrap" id="contactFormWrap">
                <span class="step-title" style="font-size:18px; margin-bottom:4px;">Fill in the form to get your estimate in your email</span>
                <p class="step-sub" style="color: var(--text-muted); margin-bottom: 20px; font-size: 13.5px;">We'll send your detailed savings report — no spam, no obligation.</p>
                <div class="contact-field">
                  <label for="leadName">Full name</label>
                  <input type="text" id="leadName" placeholder="Jane Smith">
                  <div class="field-error" id="err-leadName">Enter your name.</div>
                </div>
                <div class="contact-field">
                  <label for="leadPhone">Phone number</label>
                  <input type="tel" id="leadPhone" placeholder="(281) 555-0100">
                  <div class="field-error" id="err-leadPhone">Enter a valid phone number.</div>
                </div>
                <div class="contact-field">
                  <label for="leadEmail">Email address</label>
                  <input type="email" id="leadEmail" placeholder="you@email.com">
                  <div class="field-error" id="err-leadEmail">Enter a valid email address.</div>
                </div>
              </div>
            </div>

            <!-- STEP 5: Results -->
            <div class="step" data-step="5">
              <div class="result-section-1">
                <div class="result-hero">
                  <div class="result-eyebrow">Estimated project cost</div>
                  <div class="result-range" id="resultRange">$0 – $0</div>
                  <div class="result-typical">Typical local price: <strong id="resultTypical">$0</strong></div>
                </div>
                <div class="breakdown" id="breakdown"></div>
                <div id="resultDeeplink" class="result-deeplink" style="display:none"></div>
              </div>
              <div class="result-divider">
                <span class="divider-line"></span>
                <span class="divider-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ea580c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                </span>
                <span class="divider-line"></span>
              </div>
              <div class="contractor-finder">
                <div class="cf-header">
                  <span class="step-title">Find Verified Contractors Near You</span>
                  <p class="cf-sub">Enter your ZIP code to see insulation pros serving ${city.name}</p>
                </div>
                <div class="cf-search-row">
                  <div class="cf-input-wrap">
                    <svg class="cf-input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    <input type="text" id="contractorZipInput" placeholder="e.g. 77001" maxlength="5" autocomplete="postal-code">
                  </div>
                  <button class="cf-search-btn" id="contractorSearchBtn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  </button>
                </div>
              </div>
            </div>

            <!-- STEP 6: Contractors -->
            <div class="step" data-step="6">
              <div id="contractorServedView" style="display: none;">
                <div class="cf-step-header">
                  <button type="button" class="cf-back-btn" onclick="goToStep(5)">&#8592; Back to Estimate</button>
                  <span class="cf-live-badge">&#10003; Live Contractor Database</span>
                </div>
                <span class="cf-results-title step-title">Verified Insulation Contractors Serving <span id="cfCityName">your area</span> (<span id="cfZipCode"></span>)</span>
                <p class="cf-results-sub">Connect directly with certified local installers or request instant bids for your insulation project.</p>
                <div class="business-grid" id="step6BusinessGrid"></div>
              </div>
              <div id="unservedZipLeadCard" style="display: none;">
                <div class="unserved-card">
                  <div class="cf-step-header">
                    <button type="button" class="cf-back-btn" onclick="goToStep(5)">&#8592; Back to Estimate</button>
                    <span class="cf-custom-badge">Custom Direct Matching</span>
                  </div>
                  <span class="unserved-headline step-title">Please Fill Out Your Details Below - Our Verified Contractors in Your Area Will Contact You Directly</span>
                  <p class="unserved-sub">We don't have instant online listings for ZIP <strong id="unservedZipSpan"></strong> yet, but our local partner network will review your estimate details and send you free custom bids.</p>
                  <form id="unservedLeadForm" class="unserved-form">
                    <div class="unserved-form-row">
                      <div class="unserved-field">
                        <label for="unservedName">Full Name *</label>
                        <input type="text" id="unservedName" required placeholder="John Smith">
                      </div>
                      <div class="unserved-field">
                        <label for="unservedPhone">Phone Number *</label>
                        <input type="tel" id="unservedPhone" required placeholder="(281) 555-0100">
                      </div>
                    </div>
                    <div class="unserved-form-row">
                      <div class="unserved-field">
                        <label for="unservedEmail">Email Address *</label>
                        <input type="email" id="unservedEmail" required placeholder="you@email.com">
                      </div>
                      <div class="unserved-field">
                        <label for="unservedZip">ZIP Code *</label>
                        <input type="text" id="unservedZip" required maxlength="5" readonly>
                      </div>
                    </div>
                    <div class="unserved-summary">
                      <div>Attic Area: <strong id="unservedSqftText">0 sq ft</strong></div>
                      <div>Service: <strong id="unservedServiceText">Attic Insulation</strong></div>
                    </div>
                    <button type="submit" class="btn btn-primary unserved-submit">Request Free Custom Contractor Quotes &rarr;</button>
                    <div id="unservedSuccessMsg" class="unserved-success" style="display: none;">&#10003; Thank you! Your request has been submitted. Verified contractors serving your area will reach out to you shortly.</div>
                  </form>
                </div>
              </div>
            </div>
          </div>

          <div class="nav-row" id="navRow" style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
            <button class="btn btn-ghost" id="backBtn" disabled style="border:none;">Back</button>
            <button class="btn btn-primary" id="nextBtn" disabled>Next Step &rarr;</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Article Body -->
  <div class="blog-wrap" style="padding-top: 16px;">
    <div class="article-body">

      <h2>${city.name} Insulation Cost by Material (2026)</h2>
      <p>${materialTableNote}</p>

      <div class="comparison-table-wrapper">
        <table class="cost-table">
          <thead>
            <tr>
              <th>Material</th>
              <th>${city.name} Cost (per sq ft)</th>
              <th>Best For</th>
              <th>R-Value per Inch</th>
            </tr>
          </thead>
          <tbody>
            <tr><td><strong>Blown Fiberglass</strong></td><td>$${pr.bfg.low}–$${pr.bfg.high}</td><td>Attic floors</td><td>R-2.2 to R-2.7</td></tr>
            <tr><td><strong>Blown Cellulose</strong></td><td>$${pr.bcel.low}–$${pr.bcel.high}</td><td>Attic floors, retrofit walls</td><td>R-3.2 to R-3.7</td></tr>
            <tr><td><strong>Fiberglass Batt</strong></td><td>$${pr.fgb.low}–$${pr.fgb.high}</td><td>Open wall cavities, attics</td><td>R-3.1 to R-3.4</td></tr>
            <tr><td><strong>Open-Cell Spray Foam</strong></td><td>$${pr.oc.low}–$${pr.oc.high}</td><td>Walls, crawl spaces</td><td>R-3.5 to R-3.7</td></tr>
            <tr><td><strong>Closed-Cell Spray Foam</strong></td><td>$${pr.cc.low}–$${pr.cc.high}</td><td>Rim joists, tight spaces, roof deck</td><td>R-6.0 to R-6.5</td></tr>
          </tbody>
        </table>
      </div>

      <h2>IECC Climate Zone ${city.zone} — ${city.name} R-Value Requirements</h2>
      <p>${climCtx}</p>

      <div class="comparison-table-wrapper">
        <table class="cost-table">
          <thead>
            <tr><th>Location</th><th>IECC Climate Zone</th><th>Attic R-Value</th><th>Wall R-Value</th></tr>
          </thead>
          <tbody>
            <tr><td>${city.name}, TX</td><td>Zone ${city.zone}</td><td>${city.attic_r}</td><td>${city.wall_r}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="cta-block">
        <p><strong>Get an instant estimate for your ${city.name} project.</strong>Enter your ZIP code and square footage to see material quantities, Zone ${city.zone} R-value targets, and total installed cost.</p>
        <div class="cta-buttons">
          <a href="#estimator" class="cta-btn-primary">Calculate My Cost &uarr;</a>
          <a href="/attic-insulation-calculator" class="cta-btn-secondary">Attic Calculator</a>
          <a href="/blown-in-insulation-calculator" class="cta-btn-secondary">Blown-In Calculator</a>
          <a href="/spray-foam-insulation-calculator" class="cta-btn-secondary">Spray Foam Calculator</a>
        </div>
      </div>

      <h2>What Drives Insulation Costs in ${city.name}?</h2>
      <p>Labor is the biggest variable between ${city.name} and national pricing. Material costs — bags of blown fiberglass, cellulose, spray foam kits — are set by manufacturers and don't vary much. Contractor wages, local demand cycles, and distance from distribution centers drive the difference.</p>
      <p>Three things move the quote up or down the most in ${city.name}:</p>
      <ul>
        <li><strong>Attic access conditions:</strong> A pull-down stair vs. a small hatch can double labor time on a blown-in job.</li>
        <li><strong>Old insulation removal:</strong> Removal adds $1.00–$2.00/sq ft to any attic project. Skip it if the existing insulation is clean and dry.</li>
        <li><strong>Target R-value:</strong> Going from R-19 to ${city.attic_r} adds depth — more bags, more time, higher total cost. The energy savings typically justify it within 4–8 years in ${city.name}'s climate.</li>
      </ul>

      <h2>${city.name} Insulation Rebates &amp; Incentives (2026)</h2>
      <div class="rebates-block">
        <strong>Save on Your Project</strong>
        <p>${city.rebates_text}</p>
      </div>

      <h2>Insulation in ${city.name}: Local Considerations</h2>
      <p>${city.local_considerations}</p>

      <h2>Frequently Asked Questions — Insulation in ${city.name}, TX</h2>
      <div class="accordion-wrap">
        <div class="accordion-item">
          <h3>How much does insulation cost in ${city.name}?</h3>
          <p>${faqQ1a}</p>
        </div>
        <div class="accordion-item">
          <h3>What R-value do I need in ${city.name}?</h3>
          <p>${faqQ2a}</p>
        </div>
        <div class="accordion-item">
          <h3>Is ${city.name} above or below average for insulation costs?</h3>
          <p>${faqQ3a}</p>
        </div>
        <div class="accordion-item">
          <h3>What's the cheapest insulation option in ${city.name}?</h3>
          <p>Fiberglass batt is the least expensive material at $${pr.fgb.low}–$${pr.fgb.high}/sq ft installed in ${city.name}, best for open wall cavities and accessible attic floors. Blown fiberglass ($${pr.bfg.low}–$${pr.bfg.high}/sq ft) is nearly as affordable and covers irregular spaces better.</p>
        </div>
      </div>

      <div class="nearby-cities">
        <div class="nc-label">Other Texas Cities</div>
        <div class="nc-links">
          ${nearbyHtml}
          <span aria-hidden="true"> · </span>
          <a href="/insulation-cost-texas">All Texas Cities &rarr;</a>
        </div>
      </div>

      <div class="related-section">
        <h3>Related Guides &amp; Calculators</h3>
        <ul>
          <li><a href="/insulation-cost-texas">Texas Insulation Cost Guide</a> — state-wide prices, rebates, and all major cities</li>
          <li><a href="/blog/attic-insulation-cost">Attic Insulation Cost Guide</a> — national averages by material and attic size</li>
          <li><a href="/blog/blown-in-insulation-cost">Blown-In Insulation Cost Guide</a> — bag count, R-value, and contractor vs. DIY</li>
          <li><a href="/attic-insulation-calculator">Attic Insulation Calculator</a> — get your exact bag count and cost estimate</li>
        </ul>
      </div>

    </div>
  </div>
</main>

<footer class="site-footer">
  <div class="site-footer-inner">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/" aria-label="Insulation Cost Advisor Home">
          <img src="/assets/images/logo_horizontal.png" alt="Insulation Cost Advisor Logo" class="footer-logo" width="228" height="56" loading="lazy" />
        </a>
        <p class="footer-tagline">Instant, location-aware insulation cost estimates for homeowners &amp; contractors. Calculate material quantities, climate zone R-values, and project budgets in seconds.</p>
        <div class="footer-social">
          <a href="https://www.youtube.com/@insulationcostadvisor" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.8 15.5V8.5l6.2 3.5-6.2 3.5z"/></svg></a>
          <a href="https://www.reddit.com/user/InsulationCostAdvisr/" target="_blank" rel="noopener noreferrer" aria-label="Reddit"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/></svg></a>
          <a href="https://www.instagram.com/insulationcostadvisor/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg></a>
          <a href="https://www.facebook.com/profile.php?id=61594522985766" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></a>
        </div>
      </div>
      <div>
        <h4 class="footer-col-title">Calculators</h4>
        <ul class="footer-links">
          <li><a href="/attic-insulation-calculator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Attic Calculator</a></li>
          <li><a href="/wall-insulation-calculator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Wall Calculator</a></li>
          <li><a href="/blown-in-insulation-calculator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Blown-In Calculator</a></li>
          <li><a href="/spray-foam-insulation-calculator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Spray Foam Calculator</a></li>
        </ul>
      </div>
      <div>
        <h4 class="footer-col-title">Guides &amp; Costs</h4>
        <ul class="footer-links">
          <li><a href="/blog/attic-insulation-cost"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Attic Cost Guide</a></li>
          <li><a href="/blog/blown-in-insulation-cost"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Blown-In Cost Guide</a></li>
          <li><a href="/blog/wall-insulation-cost"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Wall Cost Guide</a></li>
          <li><a href="/#faq"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>R-Value &amp; FAQ</a></li>
        </ul>
      </div>
      <div>
        <h4 class="footer-col-title">Company</h4>
        <ul class="footer-links">
          <li><a href="/about"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>About Us</a></li>
          <li><a href="/contact"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Contact Us</a></li>
          <li><a href="tel:+18777209104"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>(877) 720-9104</a>
            <div class="footer-call-hours">
              <div>Monday through Friday: 7am - 10pm EST</div>
              <div>Saturday: 8am - 10pm EST</div>
              <div>Sunday: 7am - 9pm EST</div>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <div>&copy; 2026 Insulation Cost Advisor. All rights reserved.</div>
      <nav class="footer-legal-links" aria-label="Legal links">
        <a href="/privacy">Privacy Policy</a>
        <span aria-hidden="true">·</span>
        <a href="/terms">Terms &amp; Disclaimer</a>
        <span aria-hidden="true">·</span>
        <a href="/methodology">Methodology</a>
      </nav>
      <button class="back-to-top" onclick="window.scrollTo({top: 0, behavior: 'smooth'});" aria-label="Back to top" title="Back to top">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>
      </button>
    </div>
  </div>
</footer>

<script src="/assets/js/layout.js" defer></script>
<script src="/assets/js/insulation-calculator.js" defer></script>
</body>
</html>`;
}

function main() {
  const cities = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

  let sitemapEntries = [];
  let count = 0;

  for (const city of cities) {
    const pr     = prices(city.modifier);
    const outDir = path.join(STATE_DIR, city.slug);
    const outFile = path.join(outDir, 'index.html');

    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    const html = generatePage(city, pr, cities);
    fs.writeFileSync(outFile, html, 'utf8');
    console.log(`Generated: insulation-cost-texas/${city.slug}/index.html`);
    count++;

    sitemapEntries.push(
      `  <url>\n    <loc>https://insulationcostcalculator.com/insulation-cost-texas/${city.slug}</loc>\n    <lastmod>2026-10-29</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.65</priority>\n  </url>`
    );
  }

  // Write sitemap entries helper
  const sitemapOut = path.join(__dirname, 'generated-texas-city-sitemap-entries.txt');
  fs.writeFileSync(sitemapOut, sitemapEntries.join('\n'), 'utf8');

  console.log(`\nDone! Generated ${count} Texas city pages.`);
  console.log(`Sitemap entries written to: ${sitemapOut}`);
}

main();
