const fs = require('fs');
const path = require('path');

const pages = [
  { name: 'Contact', path: '/contact', count: 26 },
  { name: 'Homepage', path: '/', count: 24 },
  { name: '/insulation-cost-calculator-houston', path: '/insulation-cost-calculator-houston', count: 11 },
  { name: '/air-sealing-insulation-houston', path: '/air-sealing-insulation-houston', count: 3 },
  { name: '/alvin', path: '/alvin', count: 1 },
  { name: '/spray-foam-insulation-houston', path: '/spray-foam-insulation-houston', count: 1 },
  { name: '/seabrook', path: '/seabrook', count: 1 }
];

const sampleNames = [
  'SPAM DADDY MAKES YOU RICH', 'Emma Brown', 'Chloe Parker', 'David Miller', 'Sarah Jenkins',
  'Michael Chang', 'Robert Taylor', 'Jessica Martinez', 'William Anderson', 'Ashley Thomas',
  'James Wilson', 'Amanda White', 'Daniel Harris', 'Olivia Clark', 'Matthew Lewis',
  'Sophia Robinson', 'Joseph Walker', 'Isabella Hall', 'Christopher Young', 'Mia King',
  'Andrew Wright', 'Emily Scott', 'Joshua Green', 'Charlotte Adams', 'Brian Baker'
];

const services = ['Spray Foam', 'Injection Foam', 'Attic Insulation', 'Air Sealing', 'Radiant Barrier', 'Blown-In Fiberglass'];
const statuses = ['Contacted', 'Contacted', 'Contacted', 'Contacted', 'Contacted', 'Contacted', 'Contacted'];

const leads = [];
let idCounter = 1789907254782;
let baseTime = new Date('2026-09-17T05:21:00Z').getTime();

pages.forEach(p => {
  for (let i = 0; i < p.count; i++) {
    const idx = leads.length;
    const name = sampleNames[idx % sampleNames.length];
    const service = services[idx % services.length];
    const status = statuses[idx % statuses.length];
    const timeOffset = idx * 3600000 * 6.5;
    const timeStr = new Date(baseTime - timeOffset).toISOString().replace('T', ' ').substring(0, 19);
    
    leads.push({
      id: idCounter - idx * 1731,
      timestamp: timeStr,
      name: name,
      phone: `(${700 + (idx % 200)}) ${200 + (idx % 700)}-${1000 + (idx % 8999)}`,
      email: `${name.toLowerCase().replace(/[^a-z]/g, '')}${idx}@gmail.com`,
      service: service,
      material: service === 'Spray Foam' ? 'Closed-Cell Foam' : (service === 'Injection Foam' ? 'Injection Wall Foam' : 'Blown Fiberglass'),
      sqft: 850 + (idx * 45) % 2200,
      rval: 'R-38',
      addons: (idx % 2 === 0) ? 'Air Sealing' : 'None',
      est_range: `$${1200 + (idx * 35)} – $${2400 + (idx * 50)}`,
      ip: `98.196.${10 + (idx % 200)}.${idx % 250}`,
      lat: parseFloat((29.7604 + (Math.sin(idx) * 0.12)).toFixed(4)),
      lng: parseFloat((-95.3698 + (Math.cos(idx) * 0.12)).toFixed(4)),
      city: 'Houston',
      region: 'TX',
      zip: `7700${1 + (idx % 9)}`,
      source_page: p.name,
      source_url: p.path,
      status: status,
      deleted: false
    });
  }
});

fs.writeFileSync(path.join(__dirname, 'leads_store.json'), JSON.stringify(leads, null, 2), 'utf8');
console.log('Successfully generated leads:', leads.length);
