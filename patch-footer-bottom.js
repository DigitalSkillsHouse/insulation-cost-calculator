/**
 * patch-footer-bottom.js
 * Adds quick legal links to the footer bottom bar in every HTML page.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const WEB = path.join(__dirname, 'insulation cost calculator');

// Collect all HTML files to update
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

// Pattern used in main site pages (multi-line copyright)
const OLD_MULTI = `<div class="footer-bottom">
      <div>
        &copy; 2026 Insulation Cost Advisor. All rights reserved.
      </div>
      <button class="back-to-top"`;

const NEW_MULTI = `<div class="footer-bottom">
      <div>
        &copy; 2026 Insulation Cost Advisor. All rights reserved.
      </div>
      <nav class="footer-legal-links" aria-label="Legal links">
        <a href="/privacy">Privacy Policy</a>
        <span aria-hidden="true">·</span>
        <a href="/terms">Terms &amp; Disclaimer</a>
        <span aria-hidden="true">·</span>
        <a href="/methodology">Methodology</a>
      </nav>
      <button class="back-to-top"`;

// Pattern used in state-template + state pages (single-line copyright)
const OLD_SINGLE = `<div class="footer-bottom">
      <div>&copy; 2026 Insulation Cost Advisor. All rights reserved.</div>
      <button class="back-to-top"`;

const NEW_SINGLE = `<div class="footer-bottom">
      <div>&copy; 2026 Insulation Cost Advisor. All rights reserved.</div>
      <nav class="footer-legal-links" aria-label="Legal links">
        <a href="/privacy">Privacy Policy</a>
        <span aria-hidden="true">·</span>
        <a href="/terms">Terms &amp; Disclaimer</a>
        <span aria-hidden="true">·</span>
        <a href="/methodology">Methodology</a>
      </nav>
      <button class="back-to-top"`;

let updated = 0, skipped = 0;

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes(OLD_MULTI)) {
    fs.writeFileSync(file, src.replace(OLD_MULTI, NEW_MULTI), 'utf8');
    updated++;
  } else if (src.includes(OLD_SINGLE)) {
    fs.writeFileSync(file, src.replace(OLD_SINGLE, NEW_SINGLE), 'utf8');
    updated++;
  } else {
    skipped++;
  }
}

console.log(`Updated: ${updated} files  |  Skipped (pattern not found): ${skipped}`);
