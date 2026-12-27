#!/usr/bin/env node
/**
 * Plans category-separated 4K 3x3 card illustration sheets (and FLUX.2 klein subjects) for Altered Forge.
 * Rule 41 compliant: EVERY unique card has its own hand-crafted setting, lighting, framing, and
 * multi-subject / narrative action scene imported from tools/art/subjects.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CARD_SUBJECTS } from './subjects.mjs';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'art', 'audition', 'gemini');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Read cards.generated.ts JSON payload
const cardsSrc = fs.readFileSync(path.join(ROOT, 'src', 'data', 'cards.generated.ts'), 'utf8');
const m = cardsSrc.match(/export const CARDS: CardDef\[\] = (\[[\s\S]*?\n\]);/);
if (!m) throw new Error('Could not parse CARDS from src/data/cards.generated.ts');
const CARDS = JSON.parse(m[1]);

function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Deduplicate by slug (Common + Rare printings share one crisp bespoke art piece)
const uniqueBySlug = new Map();
const missing = [];
for (const c of CARDS) {
  const slug = slugify(c.name);
  if (!uniqueBySlug.has(slug)) {
    const subject = CARD_SUBJECTS[slug];
    if (!subject) {
      missing.push(`${slug} (${c.name})`);
      continue;
    }
    uniqueBySlug.set(slug, {
      slug,
      name: c.name,
      faction: c.faction,
      type: c.type,
      subject,
      cardIds: [c.id],
    });
  } else {
    uniqueBySlug.get(slug).cardIds.push(c.id);
  }
}

if (missing.length > 0) {
  console.error(`Missing bespoke Rule 41 art subject(s) in tools/art/subjects.mjs:\n  - ${missing.join('\n  - ')}`);
  process.exit(1);
}

const allEntries = [...uniqueBySlug.values()];
const groups = {
  heroes: allEntries.filter((e) => e.type === 'HERO'),
  characters: allEntries.filter((e) => e.type === 'CHARACTER' || e.type === 'TOKEN'),
  spells: allEntries.filter((e) => e.type === 'SPELL'),
  permanents: allEntries.filter((e) => e.type === 'LANDMARK' || e.type === 'EXPEDITION_PERMANENT'),
};

const sheets = [];
let sheetNum = 1;
for (const [kind, list] of Object.entries(groups)) {
  for (let i = 0; i < list.length; i += 9) {
    const chunk = list.slice(i, i + 9);
    const id = `sheet-${String(sheetNum).padStart(2, '0')}-${kind}`;
    sheets.push({
      id,
      kind,
      aspect: '4:3',
      file: `art/audition/gemini/${id}.png`,
      cards: chunk,
    });
    sheetNum++;
  }
}

const plan = {
  generatedAt: new Date().toISOString(),
  totalUniqueArt: allEntries.length,
  totalCardIds: CARDS.length,
  totalSheets: sheets.length,
  sheets,
};

fs.writeFileSync(path.join(OUT_DIR, 'sheets-plan.json'), JSON.stringify(plan, null, 2), 'utf8');
console.log(
  `Planned ${plan.totalSheets} sheets covering ${plan.totalUniqueArt} bespoke Rule 41 art subjects (${plan.totalCardIds} card IDs).`
);
