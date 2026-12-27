// Rule 21, Rule 8, Rule 24, Rule 29 Automated Look & Hygiene Gate
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const srcDir = path.join(ROOT, 'src');

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css)$/.test(e.name)) out.push(full);
  }
  return out;
}

const files = walk(srcDir);
let fails = 0;

function fail(file, msg) {
  console.error(`LOOK FAIL [${path.relative(ROOT, file)}]: ${msg}`);
  fails++;
}

// Sibling tokens forbidden under Rule 21 (must not look like Weiss Forge, Gundam Forge, Poke Forge, Lorecannae)
const FORBIDDEN_PATTERNS = [
  [/\bwf-[a-z]/, 'Weiss Forge .wf- class token found'],
  [/\bgf-[a-z]/, 'Gundam Forge .gf- class token found'],
  [/\bpf-[a-z]/, 'Poke Forge .pf- class token found'],
  [/Cormorant Garamond/i, 'Weiss Forge typeface found'],
  [/Chakra Petch/i, 'Gundam Forge typeface found'],
  [/image-rendering:\s*pixelated/i, 'Rule 29 pixel-look CSS found'],
  [/\btitle="/, 'Rule 8 native HTML title= tooltip found'],
  [/<title>/, 'Rule 8 SVG <title> tooltip found'],
];

for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const [rx, msg] of FORBIDDEN_PATTERNS) {
    if (rx.test(txt)) fail(f, msg);
  }
}

// Verify Rule 24 mobile no-select exists in styles.css
const css = fs.readFileSync(path.join(srcDir, 'client', 'styles.css'), 'utf8');
if (!css.includes('user-select: none') || !css.includes('-webkit-touch-callout: none')) {
  fail(path.join(srcDir, 'client', 'styles.css'), 'Missing Rule 24 mobile no-select CSS');
}

// Verify Rule 39: no CSS var(--...playmat...) relative URL trap
if (/var\(--.*playmat/i.test(css)) {
  fail(path.join(srcDir, 'client', 'styles.css'), 'Rule 39 violation: playmat must use <img>, not CSS var()');
}

if (fails > 0) {
  console.error(`check-look: ${fails} FAIL(s)`);
  process.exit(1);
}
console.log(`check-look: OK (${files.length} source files clean — Rule 8, 21, 24, 29, 39 verified)`);
