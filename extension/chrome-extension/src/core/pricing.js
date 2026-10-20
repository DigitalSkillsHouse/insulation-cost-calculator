// Pure pricing engine — no DOM, no chrome.* APIs, fully unit-testable.
// Logic mirrors the website calculator (assets/js/insulation-calculator.js).

export const SERVICES = Object.freeze({
  attic: {
    label: 'Attic Insulation',
    prompt: 'Which residential attic material?',
    materials: [
      { id: 'fiberglass', title: 'Blown Fiberglass', desc: 'Budget-friendly blown fiber.', low: 1.00, high: 1.90 },
      { id: 'cellulose', title: 'Blown Cellulose', desc: 'Recycled dense paper fiber.', low: 1.10, high: 2.00 },
      { id: 'batt', title: 'Fiberglass Batt', desc: 'Standard framing insulation panels.', low: 0.90, high: 1.80 }
    ]
  },
  spray: {
    label: 'Spray Foam',
    prompt: 'Open-cell, closed-cell, or hybrid?',
    materials: [
      { id: 'open', title: 'Open-Cell', desc: 'Air seals and fills structures.', low: 1.80, high: 2.80 },
      { id: 'hybrid', title: 'Hybrid (Flash & Batt)', desc: 'Closed-cell seal + fiberglass fill.', low: 2.20, high: 3.20 },
      { id: 'closed', title: 'Closed-Cell', desc: 'High density and vapor block.', low: 2.80, high: 4.50 }
    ]
  },
  blown: {
    label: 'Blown-In Insulation',
    prompt: 'Which blown-in material?',
    materials: [
      { id: 'fiberglass', title: 'Blown Fiberglass', desc: 'Budget-friendly blown fiber.', low: 1.00, high: 1.90 },
      { id: 'cellulose', title: 'Blown Cellulose', desc: 'Recycled dense paper fiber.', low: 1.10, high: 2.00 }
    ]
  },
  commercial: {
    label: 'Commercial Insulation',
    prompt: 'Select commercial grade',
    materials: [
      { id: 'comm_standard', title: 'Standard Commercial', desc: 'Commercial-grade insulation material.', low: 2.20, high: 4.50 }
    ]
  }
});

export const CONDITIONS = Object.freeze({
  none: { label: 'None / Bare', desc: 'No existing insulation.', mult: 1.0 },
  topup: { label: 'Some — Top Up', desc: 'Existing is clean; add depth.', mult: 0.75 },
  replace: { label: 'Old — Replace', desc: 'Moldy, compacted or damaged.', mult: 1.0 }
});

export const ACCESS = Object.freeze({
  easy: { label: 'Easy to Walk', desc: 'Stairs, good clearance.', mult: 1.0 },
  tight: { label: 'Tight / Hard to Reach', desc: 'Low pitch or crawl access (+15%).', mult: 1.15 }
});

export const ADDONS = Object.freeze({
  removal: { label: 'Old insulation removal', desc: 'Vacuum extraction of old material.', low: 1.00, high: 1.75 },
  airseal: { label: 'Attic air sealing', desc: 'Seal top plates, lights, penetrations.', low: 0.35, high: 0.65 },
  radiant: { label: 'Radiant barrier', desc: 'Reflective foil under the rafters.', low: 0.55, high: 1.05 }
});

export const MIN_PROJECT_COST = 650;
export const MIN_SQFT = 100;
export const MAX_SQFT = 100000;

export function findMaterial(serviceId, materialId) {
  const svc = SERVICES[serviceId];
  return svc ? svc.materials.find(m => m.id === materialId) || null : null;
}

export function parseSqft(value) {
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''));
  if (!Number.isFinite(n) || n < MIN_SQFT || n > MAX_SQFT) return null;
  return Math.round(n);
}

export function sqftFromDimensions(length, width) {
  const l = parseFloat(length), w = parseFloat(width);
  if (!(l > 0) || !(w > 0)) return null;
  return Math.round(l * w);
}

/**
 * @param {object} input { service, material, sqft, condition, access, rMult, addons: string[] }
 * @returns {{low:number, high:number, typical:number, sqft:number, matLow:number, matHigh:number, addonLines:Array}}
 * @throws {Error} on invalid input
 */
export function calculateEstimate(input) {
  const mat = findMaterial(input.service, input.material);
  if (!mat) throw new Error('Invalid service or material.');
  const sqft = parseSqft(input.sqft);
  if (!sqft) throw new Error('Invalid square footage.');
  const cond = CONDITIONS[input.condition];
  const acc = ACCESS[input.access];
  if (!cond || !acc) throw new Error('Invalid condition or access.');
  const rMult = Number(input.rMult);
  if (!(rMult > 0)) throw new Error('Invalid R-value selection.');

  const factor = rMult * cond.mult * acc.mult;
  const matLow = sqft * mat.low * factor;
  const matHigh = sqft * mat.high * factor;

  let addonLow = 0, addonHigh = 0;
  const addonLines = [];
  (input.addons || []).forEach(key => {
    const a = ADDONS[key];
    if (!a) return;
    const low = sqft * a.low, high = sqft * a.high;
    addonLow += low;
    addonHigh += high;
    addonLines.push({ key, label: a.label, low, high });
  });

  let low = matLow + addonLow;
  let high = matHigh + addonHigh;
  if (low < MIN_PROJECT_COST) {
    high += MIN_PROJECT_COST - low;
    low = MIN_PROJECT_COST;
  }
  return { low, high, typical: (low + high) / 2, sqft, matLow, matHigh, addonLines };
}

export function formatMoney(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}
