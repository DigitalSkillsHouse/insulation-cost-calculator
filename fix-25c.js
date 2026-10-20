/**
 * fix-25c.js
 * Reverses the incorrect 25C expiration note added to all 50 states.
 * Section 25C (IRA) is active through December 31, 2032 — 30%, up to $1,200/year.
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'insulation cost calculator', 'data', 'states.json');
const states = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

const WRONG_NOTE = ' Note: The federal Section 25C Energy Efficient Home Improvement Credit expired December 31, 2025 and does not apply to insulation projects completed in 2026.';
const CORRECT_25C = ' The federal Section 25C Energy Efficient Home Improvement Credit covers 30% of qualifying insulation and air sealing costs, up to $1,200 per year, and is available through December 31, 2032.';

let fixed = 0;
for (const state of states) {
  if (state.rebates_text && state.rebates_text.includes(WRONG_NOTE.trim())) {
    state.rebates_text = state.rebates_text.replace(WRONG_NOTE, CORRECT_25C);
    fixed++;
  }
}

fs.writeFileSync(DATA_FILE, JSON.stringify(states, null, 2), 'utf8');
console.log(`Fixed 25C note in ${fixed} states.`);
