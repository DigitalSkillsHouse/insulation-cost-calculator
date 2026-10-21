/**
 * patch-footer-remove-links.js
 * Removes Privacy Policy, Terms & Disclaimer, and Our Methodology
 * from the COMPANY footer column (they now live in the bottom bar).
 */

const fs = require('fs');
const path = require('path');

const WEB = path.join(__dirname, 'insulation cost calculator');

function collectHtml(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && !['assets', 'data', '.well-known'].includes(entry.name)) {
      collectHtml(full, results);
    } else if (entry.isFile() && entry.name.endsWith('.html') && entry.name !== 'admin.html') {
      results.push(full);
    }
  }
  return results;
}

const files = collectHtml(WEB);

// Three <li> blocks to remove — multi-line format (main pages)
const REMOVALS = [
  `          <li>
            <a href="/privacy">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>
              Privacy Policy
            </a>
          </li>`,
  `          <li>
            <a href="/terms">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>
              Terms &amp; Disclaimer
            </a>
          </li>`,
  `          <li>
            <a href="/methodology">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>
              Our Methodology
            </a>
          </li>`,
  // Single-line format (state pages + state-template)
  `          <li><a href="/privacy"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Privacy Policy</a></li>`,
  `          <li><a href="/terms"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Terms &amp; Disclaimer</a></li>`,
  `          <li><a href="/methodology"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"></polyline></svg>Our Methodology</a></li>`,
];

let updated = 0, skipped = 0;

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const block of REMOVALS) {
    if (src.includes(block)) {
      src = src.split(block).join('');
      changed = true;
    }
  }
  if (changed) {
    // Collapse 3+ consecutive blank lines into 1 (cleans up gaps from removed <li>s)
    src = src.replace(/(\n[ \t]*){3,}/g, '\n\n');
    fs.writeFileSync(file, src, 'utf8');
    updated++;
  } else {
    skipped++;
  }
}

console.log(`Updated: ${updated}  |  Skipped: ${skipped}`);
