import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Entry budget guard. The entry HTML must never preload heavy route-only
// vendors again, because field devices on low bandwidth download every
// preloaded chunk before first paint. Baseline on 11 Dec 2026 was 595 KB
// including motion vendor and barcode vendor on the landing page.
const BUDGET_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 360);
const FORBIDDEN_PRELOADS = ['motion-vendor', 'barcode-vendor'];

const html = readFileSync(join('dist', 'index.html'), 'utf8');
const entryFiles = [...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.js)"|(?:src|href)="\/assets\/([^"]+\.js)"/g)]
  .map(match => match[1] ?? match[2])
  .filter(Boolean);

const assetsDir = join('dist', 'assets');
const rows = entryFiles.map(name => {
  const path = join(assetsDir, name);
  const kb = statSync(path).size / 1024;
  return { name, kb };
});

const totalKb = rows.reduce((sum, row) => sum + row.kb, 0);
console.log('Entry JavaScript preloaded by dist/index.html');
for (const row of rows.sort((a, b) => b.kb - a.kb)) {
  console.log(`  ${row.kb.toFixed(1).padStart(8)} KB  ${row.name}`);
}
console.log(`  ${totalKb.toFixed(1).padStart(8)} KB  TOTAL (budget ${BUDGET_KB} KB)`);

let failed = false;
for (const forbidden of FORBIDDEN_PRELOADS) {
  if (rows.some(row => row.name.includes(forbidden))) {
    console.error(`FAIL entry preloads route only vendor ${forbidden}. Make its consumers lazy.`);
    failed = true;
  }
}
if (totalKb > BUDGET_KB) {
  console.error(`FAIL entry JavaScript ${totalKb.toFixed(1)} KB exceeds budget ${BUDGET_KB} KB.`);
  failed = true;
}
if (failed) process.exit(1);
console.log('PASS bundle budget');
