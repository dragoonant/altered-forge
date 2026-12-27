#!/usr/bin/env node
/**
 * Plans category-separated 4K 3x3 Gemini Nano Banana 3 card illustration sheets for Altered Forge.
 * Groups unique card names (Common & Rare printings share one crisp bespoke art piece)
 * into Heroes, Characters, Spells, Permanents, and Tokens — zero Rule 23 words, zero text magnets.
 */
import fs from 'node:fs';
import path from 'node:path';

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

const FACTION_MOTIFS = {
  AX: 'warm brass clockwork foundry lighting, glowing amber energy coils, copper steam workshop atmosphere',
  BR: 'fiery crimson sunset cliffs, heroic adventurer leather and steel gear, swirling golden embers',
  LY: 'vibrant twilight carnival lanterns, flowing magenta and violet silk ribbons, whimsical musical sparkles',
  MU: 'lush emerald enchanted forest canopy, dappled golden sunbeams, blooming bioluminescent flora',
  OR: 'majestic cobalt and ivory sunlit citadel spires, crisp cerulean heraldic cloaks, soaring sky clouds',
  YZ: 'mystical twilight amethyst observatory, swirling teal ethereal wisps, arcane starlight mists',
  NE: 'iridescent teal and violet aurora tempest swirling across misty canyon clouds',
};

function sanitizeNameForPrompt(name) {
  // Remove punctuation or words that might invite lettering or drift
  return name
    .replace(/[!?,.'"]/g, '')
    .replace(/\bSign\b|\bBook\b|\bMap\b|\bBanner\b|\bScroll\b|\bNote\b|\bSeal\b/gi, 'relic')
    .trim();
}

function buildSubject(card) {
  const motif = FACTION_MOTIFS[card.faction] || FACTION_MOTIFS.NE;
  const cleanName = sanitizeNameForPrompt(card.name);
  const sub = card.subtypes.length > 0 ? card.subtypes.join(' ').toLowerCase() : card.type.toLowerCase();

  if (card.type === 'HERO') {
    return `Heroic dynamic portrait of two fantasy expedition partners (${cleanName}) standing side by side with their loyal spirit companion creature, ${motif}, expressive hand-painted European graphic novel illustration, vibrant colors, wordless`;
  }
  if (card.type === 'TOKEN') {
    return `Dynamic fantasy ${sub} creature (${cleanName}) springing into action across a sunlit wilderness trail, ${motif}, vivid European storybook illustration, wordless`;
  }
  if (card.type === 'CHARACTER') {
    return `Expressive fantasy ${sub} character (${cleanName}) on a dramatic expedition adventure, distinctive costume and pose, ${motif}, rich painted European bande dessinee illustration, wordless`;
  }
  if (card.type === 'SPELL') {
    return `Dramatic magical spellburst scene depicting ${cleanName}, swirling elemental arcane energy and glowing light arcs across a fantasy landscape, ${motif}, dynamic painted European graphic novel illustration, no lettering, wordless`;
  }
  return `Grand architectural fantasy landmark and expedition campsite representing ${cleanName}, towering scenic vista with atmospheric light shafts, ${motif}, richly painted European graphic novel environment art, wordless`;
}

// Deduplicate by slug (Common + Rare printings share one bespoke art file)
const uniqueBySlug = new Map();
for (const c of CARDS) {
  const slug = slugify(c.name);
  if (!uniqueBySlug.has(slug)) {
    uniqueBySlug.set(slug, {
      slug,
      name: c.name,
      faction: c.faction,
      type: c.type,
      subject: buildSubject(c),
      cardIds: [c.id],
    });
  } else {
    uniqueBySlug.get(slug).cardIds.push(c.id);
  }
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
console.log(`Planned ${plan.totalSheets} Gemini 4K 3x3 sheets covering ${plan.totalUniqueArt} unique art subjects (${plan.totalCardIds} card IDs).`);
