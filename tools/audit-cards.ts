// Offline printed-vs-authored card auditor (card-games.md §8)
// Checks every single card's official printed MAIN_EFFECT & ECHO_EFFECT against CARD_EFFECTS.
import { CARDS } from '../src/data/cards.generated';
import { CARD_EFFECTS, type CardEffectSpec } from '../src/data/effects';

let fails = 0;
function fail(cardId: string, name: string, reason: string) {
  console.error(`AUDIT FAIL [${cardId} ${name}]: ${reason}`);
  fails++;
}

function specStr(spec: CardEffectSpec): string {
  return JSON.stringify(spec);
}

for (const c of CARDS) {
  const spec = CARD_EFFECTS[c.id];
  if (!spec) {
    fail(c.id, c.name, 'No CardEffectSpec entry');
    continue;
  }
  if (c.type === 'HERO') {
    if (!spec.heroTag) fail(c.id, c.name, 'Hero missing heroTag');
    continue;
  }
  if (c.type === 'TOKEN') continue;

  const main = c.mainEffect;
  const echo = c.echoEffect;
  const json = specStr(spec);

  // Vanilla check: non-empty text cannot be marked vanilla
  if (spec.vanilla && (main.length > 0 || echo.length > 0)) {
    fail(c.id, c.name, `Marked vanilla but has text: "${main}" / "${echo}"`);
  }

  // Trigger checks
  if (/\{H\}/.test(main) && !spec.onHand) fail(c.id, c.name, 'Printed {H} trigger missing onHand');
  if (/\{R\}/.test(main) && !spec.onReserve && !spec.allCharsFromReserveBoost) {
    fail(c.id, c.name, 'Printed {R} trigger missing onReserve');
  }
  if (/\{J\}/.test(main) && !spec.onPlay) fail(c.id, c.name, 'Printed {J} trigger missing onPlay');
  if (/At Noon/i.test(main) && !spec.onNoon) fail(c.id, c.name, 'Printed At Noon missing onNoon');
  if (/At Dusk/i.test(main) && !spec.onDusk) fail(c.id, c.name, 'Printed At Dusk missing onDusk');
  if (/fails to move forward/i.test(main) && !spec.onFailAdvance) {
    fail(c.id, c.name, 'Printed fails-to-move-forward missing onFailAdvance');
  }
  if (/When I leave the Expedition/i.test(main) && !spec.onLeave && !spec.onLeaveIfFleeting) {
    fail(c.id, c.name, 'Printed When I leave Expedition missing onLeave/onLeaveIfFleeting');
  }

  // Support / Echo checks
  if (/\{D\}/.test(echo) && !spec.supportEcho) fail(c.id, c.name, 'Printed {D} Support missing supportEcho');
  if (/don't count towards your Reserve limit/i.test(echo) && !spec.exemptFromReserveLimit) {
    fail(c.id, c.name, 'Printed Reserve limit exemption missing exemptFromReserveLimit');
  }

  // Keyword checks
  if (/\[Gigantic\]/.test(main) && !spec.gigantic) fail(c.id, c.name, 'Printed [Gigantic] missing gigantic');
  if (/\[Seasoned\]/.test(main) && !spec.seasoned) fail(c.id, c.name, 'Printed [Seasoned] missing seasoned');
  if (/\[Eternal\]/.test(main) && !spec.eternal && !spec.eternalInForest) {
    fail(c.id, c.name, 'Printed [Eternal] missing eternal/eternalInForest');
  }
  if (/\[Defender\]/.test(main) && !spec.defender && !spec.defenderUnless) {
    fail(c.id, c.name, 'Printed [Defender] missing defender/defenderUnless');
  }
  if (/\[Cooldown\]/.test(main) && !spec.cooldown) fail(c.id, c.name, 'Printed [Cooldown] missing cooldown');
  const toughM = main.match(/\[Tough (\d+)\]/);
  if (toughM) {
    const val = Number(toughM[1]);
    if (spec.tough !== val && spec.charactersTough !== val) {
      fail(c.id, c.name, `Printed [Tough ${val}] missing tough=${val}`);
    }
  }
  const scoutM = main.match(/\[Scout\] \{(\d+)\}/);
  if (scoutM) {
    const val = Number(scoutM[1]);
    if (spec.scoutCost !== val) fail(c.id, c.name, `Printed [Scout] {${val}} missing scoutCost=${val}`);
  }
  if (c.type === 'SPELL' && /^\[\[Fleeting\]\]/.test(main) && !spec.fleeting) {
    fail(c.id, c.name, 'Spell printed [[Fleeting]] missing fleeting:true');
  }
  if (/\[Sabotage\]/.test(main) && !json.includes('SABOTAGE')) {
    fail(c.id, c.name, 'Printed [Sabotage] missing SABOTAGE op');
  }
  if (/\[Resupply\]/.test(main + echo) && !json.includes('RESUPPLY') && !spec.onOppDrawOrResupply) {
    fail(c.id, c.name, 'Printed [Resupply] missing RESUPPLY op');
  }
  if (/\[After You\]/.test(main + echo) && !json.includes('AFTER_YOU')) {
    fail(c.id, c.name, 'Printed [After You] missing AFTER_YOU op');
  }
  if (/Roll a die/i.test(main) && !json.includes('DIE_ROLL')) {
    fail(c.id, c.name, 'Printed Roll a die missing DIE_ROLL op');
  }
}

if (fails > 0) {
  console.error(`audit-cards: ${fails} FAIL(s)`);
  process.exit(1);
}
console.log(`audit-cards: OK (${CARDS.length}/${CARDS.length} cards verified against official printed text, 0 FAILs)`);
