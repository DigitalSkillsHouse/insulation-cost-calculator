// IECC climate zone data and an offline ZIP -> zone resolver.
// Zone data mirrors the website calculator. The ZIP lookup is an offline
// approximation (the website queries a database); users can always override.

export const CLIMATE_ZONES = Object.freeze({
  1: { name: 'Zone 1 — Very Hot', code: 'R-30', options: [
    { rval: '30', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '38', mult: 1.22, desc: 'ENERGY STAR recommended.' },
    { rval: '49', mult: 1.50, desc: 'Maximum efficiency.' }
  ]},
  2: { name: 'Zone 2 — Hot-Humid', code: 'R-38', options: [
    { rval: '38', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '49', mult: 1.22, desc: 'ENERGY STAR recommended.' },
    { rval: '60', mult: 1.45, desc: 'Maximum efficiency.' }
  ]},
  3: { name: 'Zone 3 — Warm', code: 'R-38', options: [
    { rval: '38', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '49', mult: 1.22, desc: 'ENERGY STAR recommended.' },
    { rval: '60', mult: 1.45, desc: 'Maximum efficiency.' }
  ]},
  4: { name: 'Zone 4 — Mixed', code: 'R-49', options: [
    { rval: '38', mult: 0.85, desc: 'Below code — upgrade recommended.' },
    { rval: '49', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '60', mult: 1.22, desc: 'ENERGY STAR recommended.' }
  ]},
  5: { name: 'Zone 5 — Cool', code: 'R-49', options: [
    { rval: '49', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '60', mult: 1.22, desc: 'ENERGY STAR recommended.' },
    { rval: '70', mult: 1.45, desc: 'Maximum efficiency.' }
  ]},
  6: { name: 'Zone 6 — Cold', code: 'R-60', options: [
    { rval: '49', mult: 0.85, desc: 'Below code — upgrade recommended.' },
    { rval: '60', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '70', mult: 1.22, desc: 'ENERGY STAR recommended.' }
  ]},
  7: { name: 'Zone 7 — Very Cold', code: 'R-60', options: [
    { rval: '60', mult: 1.00, desc: 'IECC code minimum.' },
    { rval: '70', mult: 1.22, desc: 'ENERGY STAR recommended.' },
    { rval: '80', mult: 1.45, desc: 'Maximum efficiency.' }
  ]},
  8: { name: 'Zone 8 — Subarctic', code: 'R-60+', options: [
    { rval: '60', mult: 1.00, desc: 'Code baseline.' },
    { rval: '70', mult: 1.22, desc: 'Recommended standard.' },
    { rval: '80', mult: 1.45, desc: 'Maximum efficiency.' }
  ]}
});

// Exact 3-digit prefix overrides (same data as the website's offline map).
const PREFIX_OVERRIDES = {
  330: 1, 331: 1, 785: 1,
  770: 2, 771: 2, 772: 2, 773: 2, 774: 2, 775: 2, 776: 2, 777: 2, 778: 2, 779: 2,
  332: 2, 333: 2, 334: 2, 335: 2, 336: 2, 337: 2, 338: 2, 339: 2, 341: 2, 342: 2,
  850: 2, 852: 2, 853: 2, 780: 2, 781: 2, 782: 2, 783: 2, 784: 2,
  750: 3, 751: 3, 752: 3, 753: 3, 760: 3, 761: 3, 762: 3, 300: 3, 301: 3, 302: 3, 303: 3,
  900: 3, 901: 3, 902: 3, 910: 3, 920: 3,
  970: 4, 971: 4, 980: 4, 981: 4, 370: 4, 371: 4, 372: 4, 210: 4, 211: 4, 212: 4,
  600: 5, 601: 5, 602: 5, 606: 5, 800: 5, 801: 5, 802: 5, 480: 5, 481: 5,
  554: 6, 551: 6, 840: 6, 841: 6,
  567: 7, 597: 7,
  995: 8, 997: 8
};

// Coarse regional fallback: [firstPrefix, lastPrefix, zone] (inclusive).
const PREFIX_RANGES = [
  [0, 27, 5], [28, 29, 5], [30, 49, 6], [50, 59, 6], [60, 69, 5],
  [70, 79, 5], [80, 89, 4], [100, 119, 4], [120, 149, 5], [150, 189, 5],
  [190, 199, 4], [200, 246, 4], [247, 268, 5], [270, 289, 4], [290, 299, 3],
  [300, 319, 3], [320, 329, 2], [330, 349, 2], [350, 369, 3], [370, 385, 4],
  [386, 397, 3], [398, 399, 3], [400, 427, 4], [430, 459, 5], [460, 479, 5],
  [480, 499, 5], [500, 528, 5], [530, 549, 6], [550, 567, 6], [570, 577, 6],
  [580, 588, 7], [590, 599, 6], [600, 619, 5], [620, 629, 4], [630, 658, 4],
  [660, 679, 4], [680, 693, 5], [700, 714, 2], [716, 729, 3], [730, 749, 3],
  [750, 769, 3], [770, 779, 2], [780, 785, 2], [786, 799, 3], [800, 816, 5],
  [820, 831, 6], [832, 838, 5], [840, 847, 5], [850, 857, 2], [859, 865, 5],
  [870, 884, 4], [889, 891, 3], [893, 898, 5], [900, 939, 3], [940, 958, 3],
  [959, 961, 4], [967, 968, 1], [970, 979, 4], [980, 994, 4], [995, 999, 7]
];

export function isValidZip(zip) {
  return /^\d{5}$/.test(String(zip || ''));
}

/** Returns an IECC zone (1–8) or null if the ZIP cannot be resolved. */
export function zoneForZip(zip) {
  if (!isValidZip(zip)) return null;
  const prefix = parseInt(zip.slice(0, 3), 10);
  if (PREFIX_OVERRIDES[prefix]) return PREFIX_OVERRIDES[prefix];
  for (const [lo, hi, zone] of PREFIX_RANGES) {
    if (prefix >= lo && prefix <= hi) return zone;
  }
  return null;
}

export function getZoneOptions(zone) {
  const z = CLIMATE_ZONES[zone];
  return z ? z.options : [];
}
