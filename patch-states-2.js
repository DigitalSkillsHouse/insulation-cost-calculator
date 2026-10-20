/**
 * patch-states-2.js
 * Comprehensive fact-check corrections from 5-agent review of all 50 state pages.
 * Fixes: R-value mismatches, city zone errors, utility names, program names,
 *        rebate amounts, factual errors in local considerations.
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'insulation cost calculator', 'data', 'states.json');
const states = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

// Helper: update a city's zone within a state
function fixCityZone(state, cityName, newZone) {
  const city = state.cities.find(c => c.name === cityName);
  if (city) city.zone = newZone;
}

// ── R-VALUE FIXES ─────────────────────────────────────────────────────────
// Body text and FAQ use state.attic_r / state.wall_r; city table uses ZONE_R[].
// These fixes align states.json values with IECC 2021 ZONE_R table in generator.

for (const s of states) {
  switch (s.slug) {

    // Zone 3 wall = R-13 (not R-15)
    case 'nevada':
      s.wall_r = 'R-13';
      break;

    // Zone 4 wall = R-20 (not R-21)
    case 'oregon':
    case 'washington':
      s.wall_r = 'R-20';
      break;

    // Zone 4 = R-49 attic / R-20 wall (states had R-38 / R-15 — wrong)
    case 'oklahoma':
    case 'new-mexico':
    case 'tennessee':
      s.attic_r = 'R-49';
      s.wall_r  = 'R-20';
      break;

    // Zone 5 wall = R-21 (states had R-20)
    case 'ohio':
    case 'indiana':
      s.wall_r = 'R-21';
      break;
  }
}

// ── CITY ZONE FIXES ────────────────────────────────────────────────────────

// Oklahoma: Broken Arrow is in Tulsa County → Zone 4, not Zone 3
fixCityZone(states.find(s => s.slug === 'oklahoma'), 'Broken Arrow', 4);

// Massachusetts: Lowell is Zone 5, not Zone 6
fixCityZone(states.find(s => s.slug === 'massachusetts'), 'Lowell', 5);

// ── INDIANA primary_zone fix ───────────────────────────────────────────────
// Indianapolis (largest city) is Zone 4; labeling primary as Zone 5 misleads.
{
  const ind = states.find(s => s.slug === 'indiana');
  ind.primary_zone = 4;
  ind.wall_r = 'R-20'; // Zone 4 wall
}

// ── STATE-SPECIFIC PATCHES ────────────────────────────────────────────────

const patches = {

  // OHIO: Dominion Energy Ohio rebranded to Enbridge Gas Ohio (March 7, 2024)
  ohio: s => {
    s.rebates_text = s.rebates_text
      .replace('Dominion Energy Ohio customers have a parallel rebate program',
               'Enbridge Gas Ohio (formerly Dominion Energy Ohio, rebranded March 2024) customers have a parallel rebate program');
  },

  // MICHIGAN: Consumers Energy program name confusion + Lake St. Clair geography
  michigan: s => {
    s.rebates_text = s.rebates_text
      .replace('Consumers Energy customers have a parallel Home Energy Assistance rebate program of $100–$400.',
               'Consumers Energy customers can access the Consumers Energy Insulation and Windows program with rebates of $100–$400 — Home Energy Assistance is a separate federal low-income heating program and should not be confused with utility rebates.');
    s.local_considerations = s.local_considerations
      .replace('lake-effect moisture from Lake Erie and Lake Huron',
               'lake-effect moisture from Lake Erie and Lake St. Clair')
      .replace('Lake Erie and Lake Huron',
               'Lake Erie and Lake St. Clair');
  },

  // MINNESOTA: Duluth temperature claim — -18°F is not any standard January average
  minnesota: s => {
    s.local_considerations = (s.local_considerations || '')
      .replace('Duluth (Zone 7) averages -18°F in January',
               'Duluth (Zone 7) has a mean January temperature of approximately 11°F (average lows near 3°F), making it one of the coldest major cities in the lower 48');
  },

  // MISSOURI: Liberty Utilities acquisition year; Ameren PAYS clarification
  missouri: s => {
    s.rebates_text = s.rebates_text
      .replace('Liberty Utilities (formerly Empire District Electric, rebranded 2020)',
               'Liberty Utilities (formerly Empire District Electric, acquired January 2017; Empire branding was retained for several years post-acquisition)')
      .replace('Ameren Missouri customers can access the Ameren Missouri Pay As You Save (PAYS) program with rebates of approximately $0.20 per sq ft on qualifying ceiling/attic insulation.',
               'Ameren Missouri customers should contact Ameren Missouri directly to verify current insulation rebate programs — the Pay As You Save (PAYS) mechanism is an on-bill financing option, not a direct rebate, so program terms should be confirmed at amerenmissouri.com before scheduling work.');
  },

  // TENNESSEE: TVA EnergyRight amount — dropped to $300 effective October 1, 2026
  tennessee: s => {
    s.rebates_text = s.rebates_text
      .replace('TVA EnergyRight programs are available through your local power company, with rebates of $200–$400 on qualifying insulation',
               'TVA EnergyRight programs are available through your local power company, with insulation rebates of up to $300 (reduced from $500 effective October 1, 2026)');
  },

  // GEORGIA: Georgia Power HEIP amounts significantly understated
  georgia: s => {
    s.rebates_text = s.rebates_text
      .replace('Georgia Power customers can access the Georgia Power Home Energy Improvement Program (HEIP) with rebates of $200–$400 on qualifying insulation upgrades.',
               'Georgia Power customers can access the Georgia Power Home Energy Improvement Program (HEIP), which offers rebates up to $1,250 for a qualifying insulation bundle (attic insulation + air sealing + duct sealing), with an annual cap of $2,500 per customer. Individual insulation-only projects qualify for a lower rebate tier — verify current amounts and bundle requirements at georgiapower.com before scheduling.');
  },

  // NORTH CAROLINA: Duke program name; amounts may be up to $800
  'north-carolina': s => {
    s.rebates_text = s.rebates_text
      .replace('Duke Energy Carolinas customers can access the Duke Energy Home Energy Improvement program with rebates of $200–$500 on qualifying insulation, with a free Home Energy Check required before work begins.',
               'Duke Energy Carolinas customers can access the Duke Energy Smart $aver program (also referred to as Home Energy Improvement in older materials) with insulation rebates up to $800 — a free Home Energy Check is required before work begins. Verify the current program name and amounts at duke-energy.com/smart-saver.');
  },

  // SOUTH CAROLINA: Dominion EnergyWise amounts unverified for attic/wall
  'south-carolina': s => {
    s.rebates_text = s.rebates_text
      .replace('rebates of $100–$300 on qualifying insulation through the Dominion Energy EnergyWise program.',
               'rebates of up to $300 on qualifying duct insulation and sealing through the Dominion Energy EnergyWise program — attic and wall insulation rebate availability varies; verify current eligible measures at dominionenergy.com/sc before scheduling.');
  },

  // VIRGINIA: Soften unverified rebate amounts
  virginia: s => {
    s.rebates_text = s.rebates_text
      .replace('Dominion Energy Virginia customers can access the Dominion Energy Home Energy Check-Up program with insulation rebates of $150–$400.',
               'Dominion Energy Virginia customers can access the Dominion Energy Home Energy Check-Up program — rebate amounts vary by project and change periodically; verify current insulation rebate amounts at domsavings.com before scheduling.');
  },

  // NEW HAMPSHIRE: Wind speed record; Eversource rebate amounts
  'new-hampshire': s => {
    s.local_considerations = (s.local_considerations || '')
      .replace('Mount Washington (6,288 ft) has recorded the world\'s highest recorded surface wind speed (231 mph in 1934)',
               'Mount Washington (6,288 ft) has recorded the highest wind speed ever measured at a staffed weather station (231 mph in 1934) — the world record for any surface station was later surpassed by an automated station in Australia in 1996');
    s.rebates_text = (s.rebates_text || '')
      .replace('Eversource Home Energy Assessment rebate program, with insulation rebates of $100–$400',
               'NHSaves program (coordinating Eversource, Liberty Utilities, and Unitil customers) with insulation rebates of up to 50% of project cost or $4,000, whichever is lower — the $100–$400 range reflects only small partial-upgrade projects; a full attic insulation project commonly qualifies for significantly more');
  },

  // VERMONT: General-income rebate cap verification caveat
  vermont: s => {
    s.rebates_text = s.rebates_text
      .replace('general-income households receive 75% of project cost up to $2,000; low-and-moderate-income households receive 75% up to $7,000.',
               'low-and-moderate-income households receive 75% of project cost up to $7,000 (post-July 2026 structure). General-income household rebate tiers vary — contact Efficiency Vermont (888-921-5990 or efficiencyvermont.com/rebates) to confirm current eligibility before scheduling, as program terms may have changed since July 2026.');
  },

  // RHODE ISLAND: Rebate amounts significantly understated
  'rhode-island': s => {
    s.rebates_text = s.rebates_text
      .replace('administers the state\'s residential insulation rebate program with rebates of $200–$500 on qualifying insulation.',
               'administers the state\'s residential insulation rebate program. As of 2026, rebates are structured as approximately 75% of qualifying project cost (not a flat dollar amount), with caps around $2,000–$4,000 for standard customers and up to 100% for income-eligible households. Verify current rebate caps directly with Rhode Island Energy (800-322-3223 or rienergy.com/energyefficiency) before scheduling.');
  },

  // CONNECTICUT: Smart-E former rate was 0.99% not 0%; Energize CT amounts understated
  connecticut: s => {
    s.rebates_text = s.rebates_text
      .replace('access to the Smart-E loan program through the Connecticut Green Bank at 6.99–7.99% APR — a 0% promotional rate that previously existed expired March 31, 2026',
               'access to the Smart-E loan program through the Connecticut Green Bank — current APR varies by product; a 0.99% promotional rate on heat pump projects was previously available and has since changed. Check ctgreenbank.com/smarteloan for current rates before applying')
      .replace('you can receive rebates of $500–$1,500 on air sealing and insulation',
               'you can receive rebates of approximately 75% of project cost on air sealing and insulation (well above the flat-dollar ranges cited in older sources; a typical $4,000–$8,000 project can qualify for $3,000–$6,000)');
  },

  // NEW JERSEY: PSE&G 0% financing unverified
  'new-jersey': s => {
    s.rebates_text = (s.rebates_text || '')
      .replace('with 0% financing available',
               'with reduced-rate financing through the NJ Clean Energy Program (0% is not confirmed; verify current financing terms at pseg.com or njcleanenergy.com before applying)');
  },

  // ILLINOIS: IRA HOMES rebate availability uncertain in 2026
  illinois: s => {
    s.rebates_text = (s.rebates_text || '')
      .replace('Illinois also participates in the Inflation Reduction Act Home Upgrade Rebate program (IRA HOMES), with income-eligible households qualifying for rebates covering up to 50-80% of insulation costs.',
               'Illinois launched an IRA Home Efficiency Rebates (HOMES) program through DCEO, but federal funding availability was uncertain as of mid-2026 due to federal program freezes — verify current enrollment status at dceo.illinois.gov before counting on these rebates.');
  },

  // TEXAS: Winter Storm Uri temperature — -20°F was wind chill, not air temperature
  texas: s => {
    s.local_considerations = (s.local_considerations || '')
      .replace('-20°F temperatures', 'record-breaking temperatures as low as -2°F to -15°F (air temperature; wind chills reached -20°F in some areas)');
  },

  // COLORADO: RENU APR outdated; transfer date wrong; Xcel program name wrong
  colorado: s => {
    s.rebates_text = s.rebates_text
      .replace('financing starting at approximately 2.75% APR on insulation and air sealing improvements, with loan amounts up to $35,000.',
               'financing at approximately 6.99–8.74% APR depending on term (current as of 2024; the 2.75% rate cited in older sources is no longer available), with loan amounts up to $50,000.')
      .replace('transferred from the Colorado Energy Office in June 2026',
               'now administered by the Colorado Clean Energy Fund (transferred from the Colorado Energy Office around 2022)')
      .replace('Xcel Energy customers in Colorado can receive rebates of $200–$600 on qualifying insulation projects through the Home Energy Improvement program',
               'Xcel Energy customers in Colorado can receive rebates up to $500 on qualifying attic insulation through the Xcel Energy Home Performance with ENERGY STAR program (also listed in some materials as Insulation & Air Sealing Rebates)');
  },

  // ARIZONA: APS program name
  arizona: s => {
    s.rebates_text = s.rebates_text
      .replace('APS flat $250 rebate on qualifying insulation through its Home Performance Program',
               'APS flat $250 rebate on qualifying insulation through its Home Performance with ENERGY STAR program');
  },

  // OKLAHOMA: OGE rebate range understated; body/FAQ will auto-fix via attic_r/wall_r change
  oklahoma: s => {
    s.rebates_text = s.rebates_text
      .replace('OG&E\'s residential energy efficiency rebate program with insulation rebates of $75–$200',
               'OG&E\'s residential energy efficiency rebate program with insulation rebates up to $500 for eligible attic insulation projects (the $75–$200 range applies to smaller upgrades — verify current per-sq-ft rebate amounts at oge.com before scheduling)');
  },

  // HAWAII: Hawaii Energy is not the utility; rebrand date is wrong
  hawaii: s => {
    s.rebates_text = s.rebates_text
      .replace('Hawaii Energy, the statewide efficiency program for Hawaiian Electric customers (the utility rebranded from HECO in January 2020),',
               'Hawaii Energy, an independent statewide energy efficiency program administered by a third party (CLEAResult) under Hawaii Public Utilities Commission oversight — separate from the utility, which is Hawaiian Electric Company (HECO),');
  },

  // WASHINGTON: City Light URL wrong; body text wall R-value fixed via states.json above
  washington: s => {
    s.local_considerations = (s.local_considerations || '')
      .replace('powerlines.seattle.gov', 'seattle.gov/city-light');
    s.rebates_text = (s.rebates_text || '')
      .replace('powerlines.seattle.gov', 'seattle.gov/city-light');
  },

  // ALASKA: Clarify Zone 8 DOE minimum vs. practical recommendation
  alaska: s => {
    s.local_considerations = (s.local_considerations || '')
      .replace('making R-60 the practical minimum for attics and R-38 or more for walls above DOE minimums',
               'making R-60 the practical minimum for attics — the DOE code minimum for Zone 8 walls is R-21, but performance contractors in extreme climates like Fairbanks commonly recommend R-38 or more above that minimum for heating cost savings');
  },
};

// Apply state-specific patches
for (const s of states) {
  const patch = patches[s.slug];
  if (patch) patch(s);
}

fs.writeFileSync(DATA_FILE, JSON.stringify(states, null, 2), 'utf8');
console.log(`Patch complete. State-specific patches applied: ${Object.keys(patches).length}`);
console.log('R-value fixes applied to: nevada, oregon, washington, oklahoma, new-mexico, tennessee, ohio, indiana');
console.log('City zone fixes: Oklahoma/Broken Arrow Zone 3→4, Massachusetts/Lowell Zone 6→5');
console.log('Indiana primary_zone: 5→4');
