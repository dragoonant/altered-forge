import { CARDS, CARD_BY_ID } from '../src/data/cards.generated';
import { DECKS } from '../src/data/decks.generated';
import { CARD_EFFECTS } from '../src/data/effects';
import { DEFECTS } from '../src/data/defects';

let errors = 0;
function fail(msg: string) {
  console.error('FAIL:', msg);
  errors++;
}

// 1. Every card has an effect spec and no duplicate IDs
const seen = new Set<string>();
for (const c of CARDS) {
  if (seen.has(c.id)) fail(`Duplicate card id: ${c.id}`);
  seen.add(c.id);
  if (!CARD_EFFECTS[c.id]) fail(`Missing CARD_EFFECTS entry for ${c.id} (${c.name})`);
  if (c.handCost < 0 || c.reserveCost < 0) fail(`Negative cost on ${c.id}`);
  if (c.forest < 0 || c.mountain < 0 || c.water < 0) fail(`Negative stats on ${c.id}`);
}

// 2. No orphan effect specs
for (const id of Object.keys(CARD_EFFECTS)) {
  if (!CARD_BY_ID[id]) fail(`Orphan CARD_EFFECTS entry: ${id}`);
}

// 3. Validate all 18 decks against AF-R01..AF-R04 & DEFECTS
if (DECKS.length !== 18) fail(`Expected 18 decks, found ${DECKS.length}`);
const starters = DECKS.filter((d) => d.category === 'starter');
const metas = DECKS.filter((d) => d.category === 'meta');
if (starters.length !== 6) fail(`Expected 6 starter decks, found ${starters.length}`);
if (metas.length !== 12) fail(`Expected 12 meta decks, found ${metas.length}`);

for (const d of DECKS) {
  const hero = CARD_BY_ID[d.heroId];
  if (!hero) fail(`Deck ${d.id}: missing hero ${d.heroId}`);
  else if (hero.type !== 'HERO') fail(`Deck ${d.id}: ${d.heroId} is not HERO`);
  else if (hero.faction !== d.faction) fail(`Deck ${d.id}: hero faction ${hero.faction} != ${d.faction}`);
  if (DEFECTS[d.heroId]) fail(`Deck ${d.id}: hero ${d.heroId} is in DEFECTS`);

  let total = 0;
  let rares = 0;
  let uniques = 0;
  const byName = new Map<string, number>();

  for (const [cid, qty] of d.cards) {
    const c = CARD_BY_ID[cid];
    if (!c) {
      fail(`Deck ${d.id}: missing card ${cid}`);
      continue;
    }
    if (DEFECTS[cid]) fail(`Deck ${d.id}: card ${cid} is in DEFECTS (${DEFECTS[cid]})`);
    if (c.faction !== d.faction) fail(`Deck ${d.id}: card ${cid} faction ${c.faction} != ${d.faction}`);
    if (c.type === 'HERO' || c.type === 'TOKEN') fail(`Deck ${d.id}: illegal type ${c.type} for ${cid}`);
    total += qty;
    if (c.rarity === 'RARE') rares += qty;
    if (c.rarity === 'UNIQUE') uniques += qty;
    byName.set(c.name, (byName.get(c.name) || 0) + qty);
  }

  if (total !== 39) fail(`Deck ${d.id}: expected 39 non-hero cards, got ${total}`);
  if (rares > 15) fail(`Deck ${d.id}: ${rares} rares exceeds 15`);
  if (uniques > 3) fail(`Deck ${d.id}: ${uniques} uniques exceeds 3`);
  for (const [name, cnt] of byName.entries()) {
    if (cnt > 3) fail(`Deck ${d.id}: ${cnt} copies of "${name}" exceeds 3`);
  }
}

if (errors > 0) {
  console.error(`validate-data: ${errors} error(s)`);
  process.exit(1);
}
console.log(`validate-data: OK (${CARDS.length} cards, ${DECKS.length} decks [6 starter + 12 meta], ${Object.keys(DEFECTS).length} defects)`);
