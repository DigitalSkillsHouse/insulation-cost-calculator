/**
 * local-sections.js
 * Builds the location-specific body and FAQ data shared by the state and Texas city pages.
 *
 * Used by generate-texas-cities.js. Run directly to refresh the 50 state pages in place:
 *   node local-sections.js
 * Text and climate figures come from api/data/states.json and api/data/texas-cities.json.
 */
const fs = require('fs');
const path = require('path');

const BASE = {
  bfg:  [1.00, 1.90],
  bcel: [1.10, 2.00],
  fgb:  [0.50, 1.50],
  oc:   [1.80, 2.80],
  cc:   [2.80, 4.50],
};
const MATERIALS = [
  ['Blown Fiberglass', 'bfg'],
  ['Blown Cellulose', 'bcel'],
  ['Fiberglass Batt', 'fgb'],
  ['Open-Cell Spray Foam', 'oc'],
  ['Closed-Cell Spray Foam', 'cc'],
];

const esc = s => s.replace(/&(?![a-z]+;|#)/g, '&amp;').replace(/</g, '&lt;');
const num = n => n.toLocaleString('en-US');
const rate = (key, m) => BASE[key].map(v => Math.round(v * m * 100) / 100);
const perSqFt = (key, m) => rate(key, m).map(v => `$${v.toFixed(2)}`).join('–');
const total = (key, m, area) => rate(key, m).map(v => `$${num(Math.round(v * area / 10) * 10)}`).join('–');
const temp = t => `${t < 0 ? '−' : ''}${Math.abs(t)}°F`;

function compareText(m) {
  const pct = Math.round(Math.abs(m - 1) * 100);
  if (m >= 1.08) return `about ${pct}% above the national average`;
  if (m >= 1.04) return 'slightly above the national average';
  if (m >= 0.97) return 'at or near the national average';
  if (m >= 0.90) return 'slightly below the national average';
  return `about ${pct}% below the national average`;
}

// Conduction through 1,500 sq ft of ceiling over a normal winter, in million BTU.
function heatLoss(hdd, r) {
  return 24 * hdd * 1500 / r / 1e6;
}

function table(head, rows) {
  return `<div class="comparison-table-wrapper">
        <table class="cost-table"${head.length < 4 ? ' style="min-width:0"' : ''}>
          <thead>
            <tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>
          </thead>
          <tbody>
${rows.map(r => `            <tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('\n')}
          </tbody>
        </table>
      </div>`;
}

function costFaq(place, m) {
  return {
    q: `How much does insulation cost in ${place}?`,
    a: `Covering a 1,500 sq ft attic costs about ${total('bfg', m, 1500)} with blown fiberglass or ${total('bcel', m, 1500)} with blown cellulose in ${place}. Across all materials, installed prices run from $${rate('fgb', m)[0].toFixed(2)} to $${rate('cc', m)[1].toFixed(2)} per square foot.`,
  };
}

/** cities: [{ name, zone, attic_r, wall_r, climate }] */
function build({ place, data, cities, cta }) {
  const m = data.modifier;
  const faqs = [...data.faqs, costFaq(place, m)];
  const stations = [...new Set(cities.map(c => c.climate.station))];
  const hasSnow = cities.some(c => c.climate.snow_in !== null);

  // Cities that share a weather station share one climate row.
  const groups = [];
  cities.forEach(c => {
    const g = groups.find(x => x.climate.station_id === c.climate.station_id);
    if (g) g.names.push(c.name);
    else groups.push({ names: [c.name], climate: c.climate });
  });

  // Measures run down the side so the table still fits with several cities and on phones.
  const measures = [
    ['Heating degree days', k => num(k.hdd)],
    ['Cooling degree days', k => num(k.cdd)],
    ['Average January low', k => temp(k.winter_low)],
    ['Average high, hottest month', k => temp(k.summer_high)],
    ['Nights at or below 32°F', k => k.freeze_nights],
    ['Days at or above 90°F', k => k.hot_days],
    ...(hasSnow ? [['Snowfall (inches)', k => (k.snow_in === null ? 'n/a' : k.snow_in)]] : []),
  ];
  const climateTable = table(
    ['Per year', ...groups.map(g => g.names.join(', '))],
    measures.map(([label, get]) => [label, ...groups.map(g => get(g.climate))]),
  );
  const priceTable = table(
    ['Material', 'Per sq ft', '1,000 sq ft', '1,500 sq ft', '2,000 sq ft'],
    MATERIALS.map(([label, key]) => [
      `<strong>${label}</strong>`, perSqFt(key, m), ...[1000, 1500, 2000].map(a => total(key, m, a)),
    ]),
  );
  const targetTable = table(
    ['City', 'IECC zone', 'Attic', 'Walls', 'Loss at R-19', 'Loss at target'],
    cities.map(c => {
      const target = Number(c.attic_r.match(/\d+/)[0]);
      return [c.name, `Zone ${c.zone}`, c.attic_r, c.wall_r,
        heatLoss(c.climate.hdd, 19).toFixed(1), heatLoss(c.climate.hdd, target).toFixed(1)];
    }),
  );
  const codeNote = data.energy_code_note
    ? `\n      <div class="energy-note"><strong>State Energy Code Note</strong>${esc(data.energy_code_note)}</div>\n`
    : '';
  const faqHtml = faqs.map(f => `        <div class="accordion-item">
          <h3>${esc(f.q)}</h3>
          <p>${esc(f.a)}</p>
        </div>`).join('\n');

  const html = `<!-- Local Insight -->
      <h2>${esc(data.insight_title)}</h2>
      <p>${esc(data.climate_note)}</p>

      ${climateTable}
      <p class="data-source">Yearly averages, <a href="/methodology#local-climate-data">NOAA 1991–2020 Climate Normals</a>. ${stations.length > 1 ? 'Stations' : 'Station'}: ${stations.join('; ')}.</p>

      <!-- Local Considerations -->
      <h2>What to Watch For in ${place} Homes</h2>
      <p>${esc(data.local_considerations)}</p>

      <!-- Cost by Material Table -->
      <h2>${place} Insulation Cost by Material (2026)</h2>
      <p>Installed prices in ${place} run ${compareText(m)}. Totals are for the area being insulated.</p>

      ${priceTable}

      <!-- Climate Zone Table -->
      <h2>R-Value Targets and Attic Heat Loss in ${place}</h2>

      ${targetTable}
      <p class="data-source">Loss is winter heat passing through a 1,500 sq ft attic floor, in million BTU, by our <a href="/methodology#local-climate-data">calculation</a>. Air leaks and summer heat gain are extra.</p>
${codeNote}
      ${cta}

      <!-- Rebates & Incentives -->
      <h2>${place} Insulation Rebates &amp; Incentives (2026)</h2>
      <div class="rebates-block">
        <strong>Save on Your Project</strong>
        <p>${data.rebates_text}</p>
      </div>

      <!-- FAQ Section -->
      <h2>${place} Insulation Questions</h2>

      <div class="accordion-wrap">
${faqHtml}
      </div>
`;

  const faqJson = JSON.stringify(faqs.map(f => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })), null, 2).replace(/\n/g, '\n    ');

  return { html, faqJson };
}

module.exports = { build };

function between(page, start, end, replacement, slug) {
  const a = page.indexOf(start);
  const b = page.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`${slug}: markers not found (${start} … ${end})`);
  return page.slice(0, a) + replacement + page.slice(b);
}

if (require.main === module) {
  const WEB = path.join(__dirname, 'insulation cost calculator');
  const states = JSON.parse(fs.readFileSync(path.join(WEB, 'api', 'data', 'states.json'), 'utf8'));
  states.forEach(s => {
    const file = path.join(WEB, `insulation-cost-${s.slug}`, 'index.html');
    let page = fs.readFileSync(file, 'utf8');
    const cta = page.match(/<div class="cta-block">[\s\S]*?<\/div>\s*<\/div>/)[0];
    const { html, faqJson } = build({ place: s.name, data: s, cities: s.cities, cta });

    const start = page.includes('<!-- Local Insight -->') ? '<!-- Local Insight -->' : '<!-- Cost by Material Table -->';
    const end = page.includes('<!-- Texas City Pages -->') ? '<!-- Texas City Pages -->' : '<!-- Related Pages -->';
    page = between(page, start, end, `${html}\n      `, s.slug);

    const faqAt = page.indexOf('"@type": "FAQPage"');
    const listAt = page.indexOf('"mainEntity":', faqAt);
    page = page.slice(0, listAt)
      + between(page.slice(listAt), '"mainEntity":', '</script>', `"mainEntity": ${faqJson}\n  }\n  `, s.slug);
    if (!page.includes('.data-source {')) {
      page = page.replace('</style>', '  .data-source { font-size: 13px; color: var(--text-muted); margin-top: -8px; }\n  </style>');
    }
    fs.writeFileSync(file, page);
  });
  console.log(`Updated ${states.length} state pages.`);
}
