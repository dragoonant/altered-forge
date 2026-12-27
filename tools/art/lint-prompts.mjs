#!/usr/bin/env node
/**
 * Prompt linter for Altered Forge (card-games.md §7 & Rule 23).
 * Refuses to proceed if any prompt contains banned words or text-magnet nouns.
 */
import fs from 'node:fs';
import path from 'node:path';

const planPath = path.resolve('art/audition/gemini/sheets-plan.json');
if (!fs.existsSync(planPath)) {
  console.error('Missing art/audition/gemini/sheets-plan.json — run plan-gemini-sheets.mjs first.');
  process.exit(1);
}

const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
// Text-magnet nouns and franchise words forbidden in image prompts
const BANNED_RX = [
  /\b(sign|banner|logo|emblem|magazine|poster|newspaper|title|watermark|caption|subtitle)\b/i,
  /\b(equinox|disney|pixar|ghibli|marvel|pokemon|bandai|wizards)\b/i,
  /\b(cute|kawaii|toy|cartoony|stubby|tiny legs|nendoroid)\b/i,
];

let fails = 0;
for (const sh of plan.sheets) {
  for (const c of sh.cards) {
    if (c.subject.length > 850) {
      console.error(`LINT FAIL [${c.slug}]: prompt too long (${c.subject.length} chars)`);
      fails++;
    }
    for (const rx of BANNED_RX) {
      const m = c.subject.match(rx);
      if (m) {
        console.error(`LINT FAIL [${c.slug}]: matched forbidden token "${m[0]}"`);
        fails++;
      }
    }
  }
}

if (fails > 0) {
  console.error(`lint-prompts: ${fails} FAIL(s)`);
  process.exit(1);
}
console.log(`lint-prompts: OK (${plan.totalUniqueArt} card prompts across ${plan.totalSheets} sheets clean)`);
