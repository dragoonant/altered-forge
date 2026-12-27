#!/usr/bin/env node
/**
 * Prompt Linter for Altered Forge (Rule 23 + Rule 41 Diversity Gate).
 * Fails if any prompt contains banned Rule 23 / text-magnet words OR if any
 * 6-word clause repeats across more than 3 cards (preventing faction-backdrop cloning!).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PLAN_PATH = path.join(ROOT, 'art', 'audition', 'gemini', 'sheets-plan.json');
const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));

const BANNED_PATTERNS = [
  /\bchibi\b/i,
  /\bsuper-?deformed\b/i,
  /\bfunko\b/i,
  /\bbobblehead\b/i,
  /\bnendoroid\b/i,
  /\bvinyl\s+toy\b/i,
  /\btoy-?like\b/i,
  /\bcartoon\b/i,
  /\bplastic\b/i,
  /\bcute\b/i,
  /\bplush\b/i,
  /\btext\b/i,
  /\blettering\b/i,
  /\bwatermark\b/i,
  /\bsignature\b/i,
  /\blogo\b/i,
  /\bcaption\b/i,
  /\bposter\b/i,
  /\bbook\b/i,
  /\bscroll\b/i,
  /\bsignpost\b/i,
  /\bbanner\b/i,
];

const errors = [];
const ngramCounts = new Map();
const allCards = plan.sheets.flatMap((s) => s.cards);

for (const c of allCards) {
  for (const re of BANNED_PATTERNS) {
    if (re.test(c.subject)) {
      errors.push(`[Rule 23/Text] ${c.slug} matched ${re}: "${c.subject}"`);
    }
  }
  const words = c.subject
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const seenInCard = new Set();
  for (let i = 0; i <= words.length - 6; i++) {
    const gram = words.slice(i, i + 6).join(' ');
    if (seenInCard.has(gram)) continue;
    seenInCard.add(gram);
    ngramCounts.set(gram, (ngramCounts.get(gram) || 0) + 1);
  }
}

for (const [gram, count] of ngramCounts.entries()) {
  if (count > 3) {
    errors.push(`[Rule 41 Diversity] 6-word clause repeated across ${count} cards: "${gram}"`);
  }
}

if (errors.length > 0) {
  console.error(`lint-prompts: FAIL (${errors.length} issue(s)):\n${errors.slice(0, 25).join('\n')}`);
  process.exit(1);
}

console.log(`lint-prompts: OK (${allCards.length} unique Rule 41 prompts clean — 0 banned words, 0 repeated 6-word backdrops)`);
