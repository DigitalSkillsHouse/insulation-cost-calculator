import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateEstimate, parseSqft, sqftFromDimensions, MIN_PROJECT_COST } from '../src/core/pricing.js';
import { zoneForZip, getZoneOptions } from '../src/core/zones.js';
import { isValidEmail, isValidPhone, isValidName } from '../src/core/validators.js';

const base = { service: 'attic', material: 'fiberglass', sqft: 1500, condition: 'none', access: 'easy', rMult: 1, addons: [] };

test('basic range: sqft × material rate', () => {
  const e = calculateEstimate(base);
  assert.equal(e.low, 1500);
  assert.equal(e.high, 2850);
  assert.equal(e.typical, 2175);
});

test('multipliers: top-up, tight access, R-value', () => {
  const e = calculateEstimate({ ...base, condition: 'topup', access: 'tight', rMult: 1.22 });
  const f = 0.75 * 1.15 * 1.22;
  assert.ok(Math.abs(e.low - 1500 * 1.0 * f) < 1e-6);
  assert.ok(Math.abs(e.high - 1500 * 1.9 * f) < 1e-6);
});

test('add-ons are added per sq ft', () => {
  const e = calculateEstimate({ ...base, addons: ['airseal', 'bogus'] });
  assert.equal(e.addonLines.length, 1);
  assert.equal(e.low, 1500 + 1500 * 0.35);
  assert.equal(e.high, 2850 + 1500 * 0.65);
});

test('minimum project floor of $650 is applied, preserving the high end shift', () => {
  const e = calculateEstimate({ ...base, sqft: 100 }); // 100 / 190
  assert.equal(e.low, MIN_PROJECT_COST);
  assert.equal(e.high, 190 + (MIN_PROJECT_COST - 100));
});

test('invalid input throws', () => {
  assert.throws(() => calculateEstimate({ ...base, material: 'nope' }));
  assert.throws(() => calculateEstimate({ ...base, sqft: 5 }));
  assert.throws(() => calculateEstimate({ ...base, condition: 'x' }));
  assert.throws(() => calculateEstimate({ ...base, rMult: 0 }));
});

test('parseSqft and dimensions', () => {
  assert.equal(parseSqft('1,500'), 1500);
  assert.equal(parseSqft('abc'), null);
  assert.equal(parseSqft(99), null);
  assert.equal(parseSqft(100001), null);
  assert.equal(sqftFromDimensions('30', '40'), 1200);
  assert.equal(sqftFromDimensions('0', '40'), null);
});

test('ZIP -> zone', () => {
  assert.equal(zoneForZip('77002'), 2); // Houston (override)
  assert.equal(zoneForZip('33101'), 1); // Miami (override)
  assert.equal(zoneForZip('55401'), 6); // Minneapolis
  assert.equal(zoneForZip('99501'), 8); // Anchorage
  assert.equal(zoneForZip('1234'), null);
  assert.equal(zoneForZip('abcde'), null);
});

test('every zone offers three R-value options with positive multipliers', () => {
  for (let z = 1; z <= 8; z++) {
    const o = getZoneOptions(z);
    assert.equal(o.length, 3);
    o.forEach(x => assert.ok(x.mult > 0));
  }
});

test('validators', () => {
  assert.ok(isValidEmail('a@b.co'));
  assert.ok(!isValidEmail('a@b'));
  assert.ok(isValidPhone('(409) 316-9957'));
  assert.ok(!isValidPhone('12'));
  assert.ok(isValidName('Jo'));
  assert.ok(!isValidName(' J '));
});
