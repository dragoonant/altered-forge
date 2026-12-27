// Art manifest integrity checker (card-games.md §7)
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const manifestPath = path.join(ROOT, 'src', 'data', 'artManifest.ts');
const txt = fs.readFileSync(manifestPath, 'utf8');

const urlRx = /['"](\.\/art\/[^'"?]+)(?:\?v=[a-f0-9]+)?['"]/g;
let checked = 0;
let fails = 0;
let m;
while ((m = urlRx.exec(txt)) !== null) {
  const rel = m[1].replace(/^\.\//, '');
  const full = path.join(ROOT, 'public', rel);
  checked++;
  if (!fs.existsSync(full)) {
    console.error(`ART FAIL: Missing file ${rel}`);
    fails++;
    continue;
  }
  const st = fs.statSync(full);
  if (st.size === 0) {
    console.error(`ART FAIL: Zero-byte file ${rel}`);
    fails++;
  }
}

if (fails > 0) {
  console.error(`check-art: ${fails} FAIL(s)`);
  process.exit(1);
}
console.log(`check-art: OK (${checked} manifest asset(s) verified on disk)`);
