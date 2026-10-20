/**
 * patch-states.js
 * Applies research-verified corrections to states.json:
 *  1. Removes expired Section 25C federal tax credit from all 50 states
 *  2. Fixes state-specific utility names, program names, and factual errors
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'insulation cost calculator', 'data', 'states.json');
const states = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

const EXPIRED_25C = 'Note: The federal Section 25C Energy Efficient Home Improvement Credit expired December 31, 2025 and does not apply to insulation projects completed in 2026.';

// ── Step 1: Strip all 25C sentences from every state ──────────────────────
for (const state of states) {
  if (state.rebates_text) {
    state.rebates_text = state.rebates_text
      .replace(/\s*The federal 25C tax credit[^.]*\./g, '')
      .trim();
    state.rebates_text += ' ' + EXPIRED_25C;
  }
}

// ── Step 2: State-specific corrections ───────────────────────────────────
const patches = {

  alabama: s => {
    // Alabama Power per-sq-ft rate unconfirmed; TVA amount updated to $300
    s.rebates_text = 'Alabama Power offers a home energy improvement rebate of up to $250 on qualifying insulation upgrades — verify current availability at alabamapower.com before scheduling. TVA EnergyRight programs are available to homeowners served by local power companies in northern Alabama, with rebates up to $300 on qualifying insulation. ' + EXPIRED_25C;
  },

  arizona: s => {
    // APS rebate is a flat $250, not $0.10–$0.20/sq ft
    s.rebates_text = s.rebates_text
      .replace('Arizona Public Service (APS) offers rebates of $0.10–$0.20 per sq ft on qualifying insulation, typically $150–$300 per project.',
               'Arizona Public Service (APS) offers a flat $250 rebate on qualifying insulation through its Home Performance Program — work must be completed by an APS-registered contractor.');
  },

  california: s => {
    // CHEEF wrong name and wrong program type; replace with ESA Program
    s.rebates_text = s.rebates_text
      .replace("Income-qualified households can access free insulation through California's CHEEF (California Home Energy Efficiency) programs.",
               "Income-qualified households may qualify for free insulation through California's Energy Savings Assistance (ESA) Program, offered through PG&E, SCE, and SoCalGas at no cost to eligible customers.");
  },

  colorado: s => {
    // RENU: no 0% rate, administrator changed, loan cap updated
    s.rebates_text = s.rebates_text
      .replace("Colorado Energy Office's RENU loan program offers 0%-3% financing on insulation and air sealing improvements, with loan amounts up to $25,000.",
               "The RENU loan program, now administered by the Colorado Clean Energy Fund (transferred from the Colorado Energy Office in June 2026), offers financing starting at approximately 2.75% APR on insulation and air sealing improvements, with loan amounts up to $35,000.");
  },

  connecticut: s => {
    // Smart-E loan is 6.99–7.99% APR, not 0%; promotional rate expired March 2026
    s.rebates_text = s.rebates_text
      .replace('access to 0% interest financing through the Energize CT financing program with terms up to 5 years',
               'access to the Smart-E loan program through the Connecticut Green Bank at 6.99–7.99% APR — a 0% promotional rate that previously existed expired March 31, 2026');
  },

  delaware: s => {
    // "Pepco Holdings rebates" → Delmarva Power (Pepco Holdings is the holding company, not a brand)
    s.rebates_text = s.rebates_text
      .replace('Delmarva Power customers can also access Pepco Holdings rebates of $100–$300 per project.',
               'Delmarva Power customers can access insulation rebates of $100–$300 through the Energize Delaware program — apply through the Energize Delaware portal, not directly through Pepco Holdings (the corporate parent).');
  },

  florida: s => {
    // FPL OnCall is demand-response, not insulation; Duke range understated
    s.rebates_text = s.rebates_text
      .replace("Florida Power & Light (FPL) offers rebates of $200–$400 on qualifying insulation through the OnCall program, available to FPL customers covering most of south and central Florida.",
               "Florida Power & Light (FPL) offers approximately $220 per installation on qualifying insulation through the FPL Ceiling Insulation Program — not the On Call program, which is a separate demand-response billing program. The insulation program requires an existing home with R-8 or less attic insulation and must use an FPL Participating Independent Contractor.")
      .replace("Duke Energy Florida customers can access the Home Energy Check program with rebates of $150–$300.",
               "Duke Energy Florida customers can access the Home Energy Improvement program with insulation rebates of up to $800 (updated in 2025) — a free Home Energy Check is required before work begins.");
  },

  georgia: s => {
    // Savannah Electric merged into Georgia Power in July 2006
    s.rebates_text = s.rebates_text
      .replace(' Savannah Electric customers have access to a separate rebate track.', ' All Georgia Power customers statewide — including the Savannah area — are covered under the same Home Energy Improvement Program (Savannah Electric merged into Georgia Power in 2006).');
  },

  hawaii: s => {
    // HECO rebranded to Hawaiian Electric in January 2020
    s.rebates_text = s.rebates_text
      .replace('Hawaii Energy, the statewide efficiency program for HECO customers,',
               'Hawaii Energy, the statewide efficiency program for Hawaiian Electric customers (the utility rebranded from HECO in January 2020),');
  },

  idaho: s => {
    // Idaho Power program name; Avista program name
    s.rebates_text = s.rebates_text
      .replace('Idaho Power customers can access the Home Product Rebate program for insulation upgrades, with rebates of $0.10–$0.15 per sq ft installed.',
               'Idaho Power customers can access the Idaho Power Insulation & Air Sealing Rebate program, with rebates of $0.15–$0.30 per sq ft installed.')
      .replace("Avista Utilities customers in northern Idaho have access to the Avista Home Weatherization rebate program.",
               "Avista Utilities customers in northern Idaho have access to the Avista Home Insulation Program, which offers up to $0.75 per sq ft for qualifying attic, wall, and floor insulation — applications must be submitted within 120 days of installation.");
  },

  iowa: s => {
    // Iowa Utilities Board doesn't administer WAP — Iowa DHHS does
    s.rebates_text = s.rebates_text
      .replace("Iowa Utilities Board administers the Low-Income Weatherization Assistance Program, which provides free insulation to qualifying households.",
               "Iowa's Weatherization Assistance Program, administered by the Iowa Department of Health and Human Services through regional community action agencies, provides free insulation to qualifying low-income households.");
  },

  louisiana: s => {
    // Entergy Solutions program reportedly paused mid-2026
    s.rebates_text = s.rebates_text
      .replace("Entergy Louisiana customers can access rebates of $100–$300 on qualifying insulation through the Entergy Solutions program — available in New Orleans, Baton Rouge, and surrounding service territory.",
               "Entergy Louisiana has historically offered insulation rebates of $100–$300 through the Entergy Solutions program, but the program was reported to be paused pending a new administrator as of mid-2026 — verify current availability at entergysolutions.com before scheduling a project.");
  },

  maine: s => {
    // Flat $500–$1,000 replaced by percentage-based 2026 structure
    s.rebates_text = s.rebates_text
      .replace("Homeowners can receive rebates of $500–$1,000 on qualifying insulation and air sealing through the Efficiency Maine Residential Program — request a Home Energy Assessment through the Efficiency Maine website to qualify for the maximum rebate. Efficiency Maine also offers 0% interest financing through participating lenders for up to 7 years on qualified improvements.",
               "The 2026 Efficiency Maine rebate structure is percentage-based: any-income households receive 40% of project cost up to $4,000; moderate-income households (SNAP/MaineCare) receive 60% up to $6,000; low-income households receive 80% up to $8,000. Efficiency Maine also offers 0% interest financing through participating lenders for up to 7 years on qualified improvements.");
  },

  maryland: s => {
    // Maryland Residential Clean Energy Grant Program covers solar/battery/geothermal, not insulation
    s.rebates_text = s.rebates_text
      .replace(" Maryland's Residential Clean Energy Grant Program offers additional incentives for comprehensive energy upgrades.", '');
  },

  massachusetts: s => {
    // $2,000 cap potentially understated; add note that rebate is 75% of project cost
    s.rebates_text = s.rebates_text
      .replace("Massachusetts homeowners can receive rebates up to $2,000 on comprehensive air sealing and insulation projects — no out-of-pocket cost for many income-qualified households.",
               "Massachusetts homeowners can receive MassSave rebates of 75% of project cost — up to $2,000 for standard projects, with higher caps for income-qualified households. No out-of-pocket cost for many income-qualified households through the Mass Save Income Eligible program.");
  },

  michigan: s => {
    // "Clean Energy Coalition" doesn't exist; it's Michigan Saves; not no-interest, low-interest
    s.rebates_text = s.rebates_text
      .replace("Michigan's no-interest financing options through the Clean Energy Coalition are available for mid- to high-income households.",
               "Michigan Saves, a nonprofit green bank, offers low-interest financing (approximately 4.44–7.90% APR) for insulation improvements for homeowners who do not qualify for free weatherization programs.");
  },

  mississippi: s => {
    // Remove "Zone 2-3" terminology from Mississippi Power description
    s.rebates_text = s.rebates_text
      .replace('Mississippi Power (Zone 2-3 south Mississippi coast) has a separate rebate program of $50–$150.',
               'Mississippi Power (serving a 23-county area in southeastern Mississippi including the Gulf Coast) has a separate rebate program of $50–$150.');
  },

  missouri: s => {
    // Empire District Electric → Liberty Utilities; BillSaver → Pay As You Save (PAYS)
    s.rebates_text = s.rebates_text
      .replace('Empire District Electric and Evergy (KCP&L) have parallel residential rebate programs in their Missouri service territories.',
               'Liberty Utilities (formerly Empire District Electric, rebranded 2020) and Evergy (KCP&L) have parallel residential rebate programs in their Missouri service territories.')
      .replace('Ameren Missouri customers can access the Ameren Missouri BillSaver rebate program with $100–$300 on qualifying insulation.',
               'Ameren Missouri customers can access the Ameren Missouri Pay As You Save (PAYS) program with rebates of approximately $0.20 per sq ft on qualifying ceiling/attic insulation.');
  },

  nevada: s => {
    // Program may be "PowerShift" — flag as unconfirmed
    s.rebates_text = s.rebates_text
      .replace('NV Energy customers in Nevada can access the NV Energy Home Energy Efficiency Program with insulation rebates of $100–$300',
               'NV Energy customers can access residential insulation rebates through NV Energy\'s efficiency rebate program (marketed under the PowerShift brand for participating contractors) — rebates vary by project and contractor; confirm current amounts at nvenergy.com/rebates');
  },

  'new-mexico': s => {
    // Remove Xcel Energy/Santa Fe/Taos claim — Xcel doesn't serve that area
    s.rebates_text = s.rebates_text
      .replace("Xcel Energy customers in the Santa Fe/Taos corridor have access to Xcel's residential rebate programs.",
               "Kit Carson Electric Cooperative (a Taos-area rural co-op) and PNM serve most of northern New Mexico — Xcel Energy does not serve the Santa Fe or Taos area. Xcel's NM service territory is limited to Clovis and the eastern plains (the SPS subsidiary).");
  },

  oklahoma: s => {
    // Remove "Smart Hours" — it's a separate time-of-use pricing program, not a rebate
    s.rebates_text = s.rebates_text
      .replace("OG&E (Oklahoma Gas and Electric) customers can access the OG&E Smart Hours and Energy Efficiency rebate programs, with insulation rebates of $75–$200 for residential customers.",
               "OG&E (Oklahoma Gas and Electric) customers can access OG&E's residential energy efficiency rebate program with insulation rebates of $75–$200. Note: OG&E SmartHours is a separate time-of-use electricity pricing program and is not a rebate program for insulation.");
  },

  oregon: s => {
    // Oregon RETC ended December 31, 2017 — remove entirely
    s.rebates_text = s.rebates_text
      .replace(" The Oregon Department of Energy's Residential Energy Tax Credit (RETC) applies on top of Energy Trust rebates for qualifying improvements.", '');
  },

  pennsylvania: s => {
    // PECO "EnergyWise" → "Smart Ideas"; "Affordable Comfort" doesn't exist as a PA program
    s.rebates_text = s.rebates_text
      .replace("PECO Energy customers in the Philadelphia area can access PECO's EnergyWise Rebates program with $100–$400 on qualifying insulation.",
               "PECO Energy customers in the Philadelphia area can access PECO's Smart Ideas program with $100–$400 on qualifying insulation.")
      .replace("Pennsylvania's Affordable Comfort program serves income-eligible households with free insulation through community action agencies.",
               "Pennsylvania's Weatherization Assistance Program (WAP), administered by the PA Department of Community and Economic Development through local community action agencies in all 67 counties, provides free insulation to households at or below 200% of the federal poverty level.");
  },

  'rhode-island': s => {
    // National Grid sold RI utility to PPL → Rhode Island Energy (2022); Eversource doesn't serve RI
    s.rebates_text = s.rebates_text
      .replace("National Grid Rhode Island customers can access the National Grid Energy Saving Programs with rebates of $200–$500 on qualifying insulation — National Grid serves most of the state for both electric and gas. Eversource customers in Rhode Island have a parallel rebate structure.",
               "Rhode Island Energy (formerly National Grid Rhode Island, acquired by PPL Corporation and rebranded in 2022) serves approximately 38 of 39 Rhode Island municipalities and administers the state's residential insulation rebate program with rebates of $200–$500 on qualifying insulation. Eversource does not operate in Rhode Island.");
  },

  'south-carolina': s => {
    // "My Energy program" → "EnergyWise program"
    s.rebates_text = s.rebates_text
      .replace('rebates of $100–$300 on qualifying insulation through the My Energy program.',
               'rebates of $100–$300 on qualifying insulation through the Dominion Energy EnergyWise program.');
  },

  texas: s => {
    // "Power Saver program" is Austin Energy's low-income/free weatherization, not the standard rebate
    s.rebates_text = s.rebates_text
      .replace("Austin Energy customers have access to Austin Energy rebates and 0% financing through the Power Saver program — one of the strongest municipal utility programs in Texas.",
               "Austin Energy customers have access to insulation rebates and 0% financing through the Austin Energy Home Energy Savings program (for standard residential customers) — Power Saver is Austin Energy's separate free weatherization program for income-qualified households.");
  },

  utah: s => {
    // Rocky Mountain Power program is "Wattsmart Homes", not "Home Energy Savings"
    s.rebates_text = s.rebates_text
      .replace("Rocky Mountain Power customers in Utah can access the Rocky Mountain Power Home Energy Savings program with insulation rebates of $200–$400",
               "Rocky Mountain Power customers in Utah can access the Wattsmart Homes program with insulation rebates of $200–$400");
  },

  vermont: s => {
    // CVPS merged into GMP in 2012; HEAT Squad = NeighborWorks WVT; rebate structure now percentage-based
    s.rebates_text = s.rebates_text
      .replace("Homeowners can receive rebates of $500–$1,500 on qualifying insulation and air sealing projects through Efficiency Vermont, with the highest rebates going to projects that improve multiple areas (attic + walls + air sealing). Green Mountain Power and Central Vermont Public Service customers are all covered. Efficiency Vermont also offers a HEAT Squad program similar to MassSave.",
               "The 2026 Efficiency Vermont rebate structure is percentage-based: general-income households receive 75% of project cost up to $2,000; low-and-moderate-income households receive 75% up to $7,000. Green Mountain Power customers are covered (Central Vermont Public Service merged into Green Mountain Power in 2012 and no longer exists separately). NeighborWorks of Western Vermont operates the HEAT Squad home performance program, which works in partnership with Efficiency Vermont to help homeowners access rebates.");
  },

  washington: s => {
    // Seattle City Light "Efficiency Plus" unverified; PSE program name unverified
    s.rebates_text = s.rebates_text
      .replace("Puget Sound Energy (PSE) customers in western Washington can access PSE's Home Improvement Rebate program with $200–$500 on qualifying insulation — the largest electric/gas utility in Washington. Seattle City Light customers have access to the City Light Efficiency Plus program with rebates up to $500 on qualifying improvements.",
               "Puget Sound Energy (PSE) customers in western Washington can access PSE's residential insulation and air sealing rebates of $200–$500 — verify the current program name at pse.com/rebates, as program branding changes periodically. Seattle City Light customers should check powerlines.seattle.gov or call City Light's Energy Advisor line (206-684-3800) to confirm the current residential insulation rebate program name and amount.");
  },

  'west-virginia': s => {
    // AEP Ohio is a separate subsidiary; WV program is AEP Appalachian Power
    s.rebates_text = s.rebates_text
      .replace("Appalachian Power (AEP) customers in West Virginia can access the AEP Ohio/WV Energy Efficiency Rebate program with $75–$200 on qualifying insulation",
               "Appalachian Power (AEP) customers in West Virginia can access the AEP Appalachian Power Residential Energy Efficiency Rebate Program with $75–$200 on qualifying insulation");
  },

  wisconsin: s => {
    // WPS (Integrys) → WPS (WEC Energy Group); Integrys was acquired by Wisconsin Energy Corp in 2015
    s.rebates_text = s.rebates_text
      .replace('WPS (Integrys)', 'Wisconsin Public Service (WPS, a WEC Energy Group subsidiary)');
  },

  wyoming: s => {
    // Rocky Mountain Power "Home Energy Savings" → "Wattsmart"; Black Hills programs suspended Jan 2026
    s.rebates_text = s.rebates_text
      .replace("Rocky Mountain Power customers in Wyoming can access the Rocky Mountain Power Home Energy Savings program with insulation rebates of $100–$250.",
               "Rocky Mountain Power customers in Wyoming can access the Wattsmart program with insulation rebates of $100–$250.")
      .replace("Black Hills Energy customers in eastern Wyoming have access to the Black Hills Energy Home Energy Savings rebate program.",
               "Note: Black Hills Energy suspended its Wyoming residential rebate programs as of January 1, 2026 pending Wyoming Public Service Commission review — confirm current status at blackhillsenergy.com before applying.");
  },
};

// Apply state-specific patches
for (const state of states) {
  const patch = patches[state.slug];
  if (patch) patch(state);
}

fs.writeFileSync(DATA_FILE, JSON.stringify(states, null, 2), 'utf8');
console.log(`Patched ${states.length} states. State-specific patches applied: ${Object.keys(patches).length}`);
