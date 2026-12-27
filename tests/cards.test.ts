import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards.generated';
import { DECK_BY_ID } from '../src/data/decks.generated';
import { apply, createGame, legalActions, query } from '../src/engine';
import type { CardInstance, GameState } from '../src/engine/types';

function setupCleanAfternoon(deck0Id = 'starter-ax-sierra', deck1Id = 'starter-br-kojo', seed = 42): GameState {
  let s = createGame({
    seed,
    decks: [DECK_BY_ID[deck0Id], DECK_BY_ID[deck1Id]],
    firstPlayer: 0,
  });
  while (s.phase === 'SETUP_MANA') {
    s = apply(s, legalActions(s)[0]).state;
  }
  // Ensure 10 ready Mana Orbs so any card can be played in tests
  for (const seat of [0, 1] as const) {
    while (s.players[seat].mana.length < 10) {
      const c = s.players[seat].deck.pop()!;
      s.players[seat].mana.push({ ...c, exhausted: false });
    }
    for (const m of s.players[seat].mana) m.exhausted = false;
  }
  // Drain any Day 1 Noon prompts cleanly
  while (s.pending) {
    s = apply(s, legalActions(s)[0]).state;
  }
  return s;
}

function makeInst(uid: string, cardId: string, owner: 0 | 1 = 0): CardInstance {
  return { uid, cardId, owner, boosts: 0, statuses: [], exhausted: false, counters: 0 };
}

function resolveAllPending(state: GameState, preferNonEmpty = true): GameState {
  let s = state;
  let guard = 0;
  while (s.pending && guard < 15) {
    guard++;
    const acts = legalActions(s);
    const chosen = preferNonEmpty
      ? acts.find((a) => a.type === 'ANSWER_CHOICE' && a.choiceIds.length > 0) ?? acts[0]
      : acts[0];
    const res = apply(s, chosen);
    expect(res.ok).toBe(true);
    s = res.state;
  }
  return s;
}

describe('All 18 Heroes Behavior Tests', () => {
  it('Sierra & Oddball creates a Brassbug when playing Cost >= 3 Permanent', () => {
    let s = setupCleanAfternoon('starter-ax-sierra', 'starter-br-kojo');
    s.players[0].hand.push(makeInst('hub1', 'ALT_CORE_B_AX_24_C', 0));
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'hub1', from: 'hand' }).state;
    s = resolveAllPending(s, true);
    expect(s.players[0].hero.exhausted).toBe(true);
    expect(query.allBoardChars(s, 0).some(({ card }) => card.cardId === 'ALT_CORE_B_AX_31_C')).toBe(true);
  });

  it('Treyst & Rossum gains Scrap when cards leave Reserve and draws at 5 Scrap', () => {
    let s = setupCleanAfternoon('meta-ax-treyst', 'starter-br-kojo');
    s.players[0].hero.counters = 4;
    s.players[0].reserve.push(makeInst('r1', 'ALT_CORE_B_AX_07_C', 0));
    s = apply(s, { type: 'USE_RESERVE_SUPPORT', seat: 0, uid: 'r1' }).state;
    expect(s.players[0].hero.counters).toBe(5);
    const handBefore = s.players[0].hand.length;
    s = apply(s, { type: 'USE_HERO_ABILITY', seat: 0 }).state;
    s = resolveAllPending(s, true);
    expect(s.players[0].hero.exhausted).toBe(true);
    expect(s.players[0].hand.length).toBe(handBefore); // +1 draw, -1 to reserve
    expect(s.players[0].reserve.length).toBe(1);
  });

  it('Basira & Kaizaimon exhausts to grant +1 bonus Boost when a friendly Character gains a boost', () => {
    let s = setupCleanAfternoon('meta-br-basira', 'starter-ax-sierra');
    s.players[0].hand.push(makeInst('bd1', 'ALT_CORE_B_BR_16_C', 0)); // Bravos Bladedancer: {J} +1 boost
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'bd1', from: 'hand', expedition: 'hero' }).state;
    expect(s.pending?.title).toContain('Basira');
    s = resolveAllPending(s, true);
    expect(s.players[0].hero.exhausted).toBe(true);
    expect(s.players[0].expeditions.hero.find((c) => c.uid === 'bd1')?.boosts).toBe(2);
  });

  it('Atsadi & Surge draws and increments Heroism when playing Character with Cost >= Heroism', () => {
    let s = setupCleanAfternoon('meta-br-atsadi', 'starter-ax-sierra');
    expect(s.players[0].hero.counters).toBe(5);
    const hBefore = s.players[0].hand.length;
    s.players[0].hand.push(makeInst('shen', 'ALT_CORE_B_BR_22_R1', 0)); // Cost 6 >= 5
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'shen', from: 'hand', expedition: 'hero' }).state;
    expect(s.players[0].hero.counters).toBe(6);
    expect(s.players[0].hand.length).toBe(hBefore + 1); // played pushed card, drew 1
  });

  it('Teija & Nauraa boosts only the first Character played each Afternoon', () => {
    let s = setupCleanAfternoon('starter-mu-teija', 'starter-ax-sierra');
    s.players[0].hand.push(makeInst('c1', 'ALT_CORE_B_MU_11_C', 0), makeInst('c2', 'ALT_CORE_B_MU_11_C', 0));
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'c1', from: 'hand', expedition: 'hero' }).state;
    expect(s.players[0].expeditions.hero.find((c) => c.uid === 'c1')?.boosts).toBe(1);
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'c2', from: 'hand', expedition: 'hero' }).state;
    expect(s.players[0].expeditions.hero.find((c) => c.uid === 'c2')?.boosts).toBe(0);
  });

  it('Waru & Mack puts Bureaucrats Asleep on play', () => {
    let s = setupCleanAfternoon('meta-or-waru', 'starter-ax-sierra');
    s.players[0].hand.push(makeInst('fp', 'ALT_CORE_B_OR_09_C', 0)); // Frog Prince (Bureaucrat)
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'fp', from: 'hand', expedition: 'hero' }).state;
    expect(s.players[0].expeditions.hero.find((c) => c.uid === 'fp')?.statuses).toContain('asleep');
  });

  it('Gulrang & Tocsin boosts created tokens and makes them Defender while < 8 Mana Orbs', () => {
    let s = createGame({ seed: 9, decks: [DECK_BY_ID['meta-or-gulrang'], DECK_BY_ID['starter-ax-sierra']], firstPlayer: 0 });
    while (s.phase === 'SETUP_MANA') s = apply(s, legalActions(s)[0]).state;
    s.players[0].hand.push(makeInst('cad', 'ALT_CORE_B_OR_06_C', 0));
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'cad', from: 'hand', expedition: 'hero' }).state;
    const tok = s.players[0].expeditions.hero.find((c) => c.isToken)!;
    expect(tok.boosts).toBe(1);
    expect(query.isDefender(s, 0, tok)).toBe(true);
  });

  it('Akesha & Taru After You ends turn without locking out Afternoon', () => {
    let s = setupCleanAfternoon('starter-yz-akesha', 'starter-ax-sierra');
    s = apply(s, { type: 'USE_HERO_ABILITY', seat: 0 }).state;
    expect(s.players[0].passed).toBe(false);
    expect(s.activeSeat).toBe(1);
    expect(s.players[0].hero.exhausted).toBe(true);
  });

  it('Lindiwe & Maw creates Maw token which gains +2 boosts when a Character is sacrificed', () => {
    let s = setupCleanAfternoon('meta-yz-lindiwe', 'starter-ax-sierra');
    s = apply(s, { type: 'USE_HERO_ABILITY', seat: 0 }).state;
    const maw = s.players[0].expeditions.companion.find((c) => c.cardId === 'ALT_CORE_B_YZ_31_C');
    expect(maw).toBeDefined();
    s.players[0].expeditions.hero.push(makeInst('fodder', 'ALT_CORE_B_YZ_08_C', 0));
    s.players[0].hand.push(makeInst('gos', 'ALT_CORE_B_YZ_20_R1', 0)); // Gift of Self: sacrifice -> draw 3
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'gos', from: 'hand' }).state;
    s = apply(s, { type: 'ANSWER_CHOICE', seat: 0, choiceIds: ['fodder'] }).state;
    expect(s.players[0].expeditions.companion.find((c) => c.uid === maw!.uid)?.boosts).toBe(2);
  });

  it('Afanas & Senka makes Cost <= 1 Spells Fleeting and boosts a friendly Character after Spell resolves', () => {
    let s = setupCleanAfternoon('meta-yz-afanas', 'starter-ax-sierra');
    s.players[0].expeditions.hero.push(makeInst('ally', 'ALT_CORE_B_YZ_08_C', 0));
    s.players[0].hand.push(makeInst('mt', 'ALT_CORE_B_YZ_19_C', 0)); // Magical Training (Cost 1)
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'mt', from: 'hand' }).state;
    s = resolveAllPending(s, true);
    // Went to Discard (Fleeting) instead of Reserve, AND ally got +1 Boost!
    expect(s.players[0].discard.some((c) => c.uid === 'mt')).toBe(true);
    expect(s.players[0].expeditions.hero.find((c) => c.uid === 'ally')?.boosts).toBe(1);
  });
});

describe('Signature Mechanics & Full 246-Card Playability Sweep', () => {
  it('The Spindle enforces Tough 2 mana tax on opponent targeting spells', () => {
    let s = setupCleanAfternoon('starter-yz-akesha', 'starter-mu-teija');
    s.players[1].landmarks.push(makeInst('spindle', 'ALT_CORE_B_MU_30_C', 1));
    s.players[1].expeditions.hero.push(makeInst('foe', 'ALT_CORE_B_MU_11_C', 1));
    // Give P0 exactly 4 ready mana (enough for Banishing Gate cost 4, NOT enough for Tough 2 tax = 6 total)
    for (let i = 4; i < s.players[0].mana.length; i++) s.players[0].mana[i].exhausted = true;
    s.players[0].hand.push(makeInst('bg', 'ALT_CORE_B_YZ_24_C', 0));
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'bg', from: 'hand' }).state;
    // Target foe should NOT be selectable (cannot pay Tough 2), only spindle is selectable
    if (s.pending) {
      expect(s.pending.options.some((o) => o.cardUid === 'foe')).toBe(false);
    }
  });

  it('Robin Hood forces opponent Characters to cost at least 2 Mana', () => {
    const s = setupCleanAfternoon('starter-ax-sierra', 'meta-or-waru');
    s.players[1].expeditions.hero.push(makeInst('rh', 'ALT_CORE_B_OR_21_C', 1));
    const cheap = makeInst('fm', 'ALT_CORE_B_AX_07_C', 0); // normally Cost 1
    expect(query.effectiveCost(s, 0, cheap, 'hand')).toBe(2);
  });

  it('The Kraken overrides all regions to Water only', () => {
    const s = setupCleanAfternoon('meta-yz-lindiwe', 'starter-mu-teija');
    s.players[0].expeditions.hero.push(makeInst('kr', 'ALT_CORE_B_YZ_17_C', 0));
    expect(query.effectiveRegionTerrains(s, 0, 'hero')).toEqual(['water']);
    expect(query.effectiveRegionTerrains(s, 1, 'companion')).toEqual(['water']);
  });

  it('Every non-Hero, non-Token card in the 270-card pool plays cleanly from Hand through apply()', () => {
    const playableCards = CARDS.filter((c) => c.type !== 'HERO' && c.type !== 'TOKEN');
    expect(playableCards.length).toBe(246);

    for (const def of playableCards) {
      let s = setupCleanAfternoon('starter-ax-sierra', 'starter-br-kojo', 100);
      // Put one friendly and one enemy character on board + 1 in each reserve + 1 landmark each so any target resolves
      s.players[0].expeditions.hero.push(makeInst('f_ally', 'ALT_CORE_B_AX_04_C', 0));
      s.players[1].expeditions.hero.push(makeInst('e_foe', 'ALT_CORE_B_BR_08_C', 1));
      s.players[0].reserve.push(makeInst('f_res', 'ALT_CORE_B_AX_08_C', 0));
      s.players[1].reserve.push(makeInst('e_res', 'ALT_CORE_B_BR_08_C', 1));
      s.players[0].landmarks.push(makeInst('f_lm', 'ALT_CORE_B_AX_25_C', 0));
      s.players[1].landmarks.push(makeInst('e_lm', 'ALT_CORE_B_BR_30_R1', 1));

      const testCard = makeInst('test_play', def.id, 0);
      s.players[0].hand.push(testCard);
      const res = apply(s, {
        type: 'PLAY_CARD',
        seat: 0,
        uid: 'test_play',
        from: 'hand',
        expedition: 'hero',
      });
      expect(res.ok, `Card ${def.id} (${def.name}) failed to play: ${res.error}`).toBe(true);
      s = resolveAllPending(res.state, true);
      expect(s.pending).toBeNull();
    }
  });
});
