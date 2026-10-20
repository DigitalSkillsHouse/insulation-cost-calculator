/**
 * generate-states.js
 * Generates 50 state insulation cost pages from states.json + state-template.html
 *
 * Usage: node generate-states.js
 * Output: insulation cost calculator/insulation-cost-{slug}/index.html (50 files)
 */

const fs = require('fs');
const path = require('path');

// Paths
const WEB_DIR = path.join(__dirname, 'insulation cost calculator');
const DATA_FILE = path.join(WEB_DIR, 'data', 'states.json');
const TEMPLATE_FILE = path.join(WEB_DIR, 'state-template.html');

// National baseline prices (installed, per sq ft)
const BASE = {
  bfg:  { low: 1.00, high: 1.90 }, // blown fiberglass
  bcel: { low: 1.10, high: 2.00 }, // blown cellulose
  fgb:  { low: 0.50, high: 1.50 }, // fiberglass batt
  oc:   { low: 1.80, high: 2.80 }, // open-cell spray foam
  cc:   { low: 2.80, high: 4.50 }, // closed-cell spray foam
};

// DOE R-value requirement by climate zone
const ZONE_R = {
  1: { attic: 'R-30', wall: 'R-13' },
  2: { attic: 'R-38', wall: 'R-13' },
  3: { attic: 'R-38', wall: 'R-13' },
  4: { attic: 'R-49', wall: 'R-20' },
  5: { attic: 'R-49', wall: 'R-21' },
  6: { attic: 'R-49 to R-60', wall: 'R-21' },
  7: { attic: 'R-60', wall: 'R-21' },
  8: { attic: 'R-60+', wall: 'R-21' },
};

function price(base, modifier) {
  return (Math.round(base * modifier * 100) / 100).toFixed(2);
}

function formatZones(zones) {
  if (zones.length === 1) return `Zone ${zones[0]}`;
  if (zones.length === 2) return `Zones ${zones[0]} and ${zones[1]}`;
  const last = zones[zones.length - 1];
  const rest = zones.slice(0, -1).join(', ');
  return `Zones ${rest}, and ${last}`;
}

function costCompareText(modifier) {
  const pct = Math.round(Math.abs(modifier - 1) * 100);
  if (modifier >= 1.40) return `about ${pct}% above the national average`;
  if (modifier >= 1.25) return `about ${pct}% above the national average`;
  if (modifier >= 1.10) return `moderately above the national average`;
  if (modifier >= 1.04) return `slightly above the national average`;
  if (modifier >= 0.96) return `at or near the national average`;
  if (modifier >= 0.87) return `slightly below the national average`;
  return `about ${pct}% below the national average`;
}

function climateContext(state, atticR, wallR, zones, climateType) {
  const zonesText = formatZones(zones);
  if (climateType === 'cooling') {
    return `${state.name}'s warm climate means insulation primarily reduces air conditioning costs — a well-insulated attic can cut cooling bills by 15–25%. Most of ${state.name} falls in ${zonesText}, where the DOE recommends ${atticR} for attics and ${wallR} for exterior walls.`;
  }
  if (climateType === 'heating') {
    return `${state.name}'s cold winters make attic insulation one of the highest-return home improvements available. Most of ${state.name} falls in ${zonesText}, where the DOE recommends ${atticR} for attics and ${wallR} for exterior walls — upgrading from R-19 to ${atticR} can cut heating costs by 20–30%.`;
  }
  return `${state.name}'s mixed climate requires insulation that performs in both summer heat and winter cold. The state spans ${zonesText}; R-value requirements vary by zone — most of the state (Zone ${state.primary_zone}) calls for ${atticR} attics and ${wallR} walls. See the city table below for your specific area.`;
}

function citiesRows(cities) {
  return cities.map(city => {
    const zoneData = ZONE_R[city.zone] || ZONE_R[4];
    return `          <tr>
            <td>${city.name}</td>
            <td>Zone ${city.zone}</td>
            <td>${zoneData.attic}</td>
            <td>${zoneData.wall}</td>
          </tr>`;
  }).join('\n');
}

function energyCodeBlock(note) {
  if (!note) return '';
  return `      <div class="energy-note"><strong>State Energy Code Note</strong>${note}</div>`;
}

function faqQ1(state, prices) {
  const compareText = costCompareText(state.modifier);
  return `Insulation in ${state.name} costs $${prices.fgb.low}–$${prices.cc.high} per square foot installed, depending on material. Blown fiberglass runs $${prices.bfg.low}–$${prices.bfg.high}/sq ft; closed-cell spray foam reaches $${prices.cc.low}–$${prices.cc.high}/sq ft. ${state.name} contractor labor is ${compareText}, which is the primary driver of the difference from national averages.`;
}

function faqQ2(state) {
  const zonesText = formatZones(state.zones);
  let cityNote = '';
  let closing = ' The city table above shows the climate zone for major cities in the state.';
  if (state.cities.length > 1) {
    const uniqueZones = [...new Set(state.cities.map(c => c.zone))];
    if (uniqueZones.length > 1) {
      const uniqueRValues = [...new Set(uniqueZones.map(z => `${(ZONE_R[z] || ZONE_R[4]).attic}-${(ZONE_R[z] || ZONE_R[4]).wall}`))];
      if (uniqueRValues.length > 1) {
        cityNote = ` Note that ${state.name} spans ${zonesText} — cities in different zones have different R-value minimums.`;
        closing = ' Check the city table above to find your specific zone and R-value requirement.';
      }
    }
  }
  return `Most of ${state.name} falls in IECC Climate Zone ${state.primary_zone}, where the DOE recommends ${state.attic_r} for attics and ${state.wall_r} for exterior walls.${cityNote}${closing}`;
}

function faqQ3(state) {
  const compareText = costCompareText(state.modifier);
  const pct = Math.round(Math.abs(state.modifier - 1) * 100);
  if (state.modifier >= 1.10) {
    return `${state.name} insulation costs run ${compareText}. Higher contractor wages and stronger demand in this market push installed prices above the U.S. average of $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
  }
  if (state.modifier <= 0.90) {
    return `${state.name} insulation costs are ${compareText}. Lower contractor wage rates in this market keep installed prices below the U.S. average of $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
  }
  return `${state.name} insulation costs track close to the national average. Contractor labor rates here are near the U.S. median, so expect prices in line with the national benchmarks: $1.00–$1.90/sq ft for blown fiberglass and $2.80–$4.50/sq ft for closed-cell spray foam.`;
}

function generatePage(state, template) {
  const m = state.modifier;
  const prices = {
    bfg:  { low: price(BASE.bfg.low, m),  high: price(BASE.bfg.high, m)  },
    bcel: { low: price(BASE.bcel.low, m), high: price(BASE.bcel.high, m) },
    fgb:  { low: price(BASE.fgb.low, m),  high: price(BASE.fgb.high, m)  },
    oc:   { low: price(BASE.oc.low, m),   high: price(BASE.oc.high, m)   },
    cc:   { low: price(BASE.cc.low, m),   high: price(BASE.cc.high, m)   },
  };

  const compareText = costCompareText(m);
  const climCtx = climateContext(state, state.attic_r, state.wall_r, state.zones, state.climate_type);

  let html = template
    .replace(/\{\{STATE_NAME\}\}/g, state.name)
    .replace(/\{\{STATE_SLUG\}\}/g, state.slug)
    .replace(/\{\{ATTIC_R\}\}/g, state.attic_r)
    .replace(/\{\{WALL_R\}\}/g, state.wall_r)
    .replace(/\{\{BFG_LOW\}\}/g, prices.bfg.low)
    .replace(/\{\{BFG_HIGH\}\}/g, prices.bfg.high)
    .replace(/\{\{BCEL_LOW\}\}/g, prices.bcel.low)
    .replace(/\{\{BCEL_HIGH\}\}/g, prices.bcel.high)
    .replace(/\{\{FGB_LOW\}\}/g, prices.fgb.low)
    .replace(/\{\{FGB_HIGH\}\}/g, prices.fgb.high)
    .replace(/\{\{OC_LOW\}\}/g, prices.oc.low)
    .replace(/\{\{OC_HIGH\}\}/g, prices.oc.high)
    .replace(/\{\{CC_LOW\}\}/g, prices.cc.low)
    .replace(/\{\{CC_HIGH\}\}/g, prices.cc.high)
    .replace(/\{\{COST_COMPARE_TEXT\}\}/g, compareText)
    .replace(/\{\{CLIMATE_CONTEXT\}\}/g, climCtx)
    .replace(/\{\{CITIES_ROWS\}\}/g, citiesRows(state.cities))
    .replace(/\{\{ENERGY_CODE_BLOCK\}\}/g, energyCodeBlock(state.energy_code_note))
    .replace(/\{\{REBATES_TEXT\}\}/g, state.rebates_text || '')
    .replace(/\{\{LOCAL_CONSIDERATIONS\}\}/g, state.local_considerations || '')
    .replace(/\{\{FAQ_Q1_A\}\}/g, faqQ1(state, prices))
    .replace(/\{\{FAQ_Q2_A\}\}/g, faqQ2(state))
    .replace(/\{\{FAQ_Q3_A\}\}/g, faqQ3(state));

  return html;
}

function main() {
  const states = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const template = fs.readFileSync(TEMPLATE_FILE, 'utf8');

  let sitemapEntries = [];
  let vercelRewrites = [];
  let netlifyRedirects = [];

  for (const state of states) {
    const dirName = `insulation-cost-${state.slug}`;
    const outDir = path.join(WEB_DIR, dirName);
    const outFile = path.join(outDir, 'index.html');

    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    const html = generatePage(state, template);
    fs.writeFileSync(outFile, html, 'utf8');
    console.log(`Generated: ${dirName}/index.html`);

    // Collect routing entries
    sitemapEntries.push(`  <url>\n    <loc>https://insulationcostcalculator.com/insulation-cost-${state.slug}</loc>\n    <lastmod>2026-10-20</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`);
    vercelRewrites.push(`    { "source": "/insulation-cost-${state.slug}", "destination": "/insulation-cost-${state.slug}/index.html" }`);
    netlifyRedirects.push(`[[redirects]]\n  from = "/insulation-cost-${state.slug}"\n  to = "/insulation-cost-${state.slug}/index.html"\n  status = 200`);
  }

  // Write routing helper files
  fs.writeFileSync(
    path.join(__dirname, 'generated-sitemap-entries.txt'),
    sitemapEntries.join('\n'),
    'utf8'
  );
  fs.writeFileSync(
    path.join(__dirname, 'generated-vercel-rewrites.txt'),
    vercelRewrites.join(',\n'),
    'utf8'
  );
  fs.writeFileSync(
    path.join(__dirname, 'generated-netlify-redirects.txt'),
    netlifyRedirects.join('\n\n'),
    'utf8'
  );

  console.log(`\nDone! Generated ${states.length} state pages.`);
  console.log(`Routing helper files written to project root.`);
}

main();
