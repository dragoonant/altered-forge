import { describe, expect, it } from 'vitest';
import { DECK_BY_ID, DECKS } from '../src/data/decks.generated';
import { apply, createGame, legalActions, makeTrace, query, replayTrace, view } from '../src/engine';
import type { GameState } from '../src/engine/types';

function passSetup(state: GameState): GameState {
  let s = state;
  while (s.phase === 'SETUP_MANA') {
    const acts = legalActions(s);
    const res = apply(s, acts[0]);
    expect(res.ok).toBe(true);
    s = res.state;
  }
  return s;
}

describe('Altered TCG Core Rules (AF-R01..AF-R25)', () => {
  it('AF-R05 & AF-R06: Setup builds 8 regions, draws 6, sets 3 Mana Orbs leaving 3 in hand', () => {
    const d0 = DECK_BY_ID['starter-ax-sierra'];
    const d1 = DECK_BY_ID['starter-br-kojo'];
    const s0 = createGame({ seed: 42, decks: [d0, d1], firstPlayer: 0 });
    expect(s0.regions.length).toBe(8);
    expect(s0.regions[0].revealed).toBe(true);
    expect(s0.regions[7].revealed).toBe(true);
    expect(s0.regions[1].revealed).toBe(false);
    expect(s0.players[0].hand.length).toBe(6);
    expect(s0.players[1].hand.length).toBe(6);
    expect(s0.players[0].deck.length).toBe(33);

    const s1 = passSetup(s0);
    expect(s1.players[0].mana.length).toBe(3);
    expect(s1.players[1].mana.length).toBe(3);
    expect(s1.players[0].hand.length).toBe(3);
    expect(s1.players[1].hand.length).toBe(3);
    expect(s1.phase).toBe('AFTERNOON');
    expect(s1.day).toBe(1);
  });

  it('AF-R12: Dusk advances strictly winning Expedition and reveals Tumult region', () => {
    const d0 = DECK_BY_ID['starter-br-kojo'];
    const d1 = DECK_BY_ID['starter-ax-sierra'];
    let s = passSetup(createGame({ seed: 101, decks: [d0, d1], firstPlayer: 0 }));
    // Kojo creates Booda 2/2/2 in Companion Expedition at Noon on Day 1 as First Player!
    expect(s.players[0].expeditions.companion.length).toBe(1);
    expect(s.players[0].expeditions.companion[0].cardId).toBe('ALT_CORE_B_BR_31_C');

    // Both pass Afternoon -> Dusk advances P0 Companion Expedition (7 -> 6) and reveals Tumult card 2 (regions 5 & 6)
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;
    expect(s.day).toBe(2);
    expect(s.players[0].companionPos).toBe(6);
    expect(s.players[0].heroPos).toBe(0);
    expect(s.regions[6].revealed).toBe(true);
    expect(s.regions[5].revealed).toBe(true);
    // Token ceased to exist at Night Rest (not in Reserve or Discard)
    expect(s.players[0].reserve.length).toBe(0);
    expect(s.players[0].discard.length).toBe(0);
    // First Player rotated to seat 1 on Day 2
    expect(s.firstPlayer).toBe(1);
  });

  it('AF-R13 & AF-R17..19: Night Rest keeps Anchored & Asleep, sends normal to Reserve, discards Fleeting', () => {
    const d0 = DECK_BY_ID['starter-mu-teija'];
    const d1 = DECK_BY_ID['starter-br-kojo'];
    let s = passSetup(createGame({ seed: 77, decks: [d0, d1], firstPlayer: 0 }));
    // Inject test characters into P0 Hero Expedition
    const normal = s.players[0].deck.pop()!;
    const anchored = { ...s.players[0].deck.pop()!, statuses: ['anchored' as const] };
    const asleep = { ...s.players[0].deck.pop()!, statuses: ['asleep' as const] };
    const fleeting = { ...s.players[0].deck.pop()!, statuses: ['fleeting' as const] };
    s.players[0].expeditions.hero.push(normal, anchored, asleep, fleeting);

    // Asleep keeps real stats (so Tiny Jail can't target Asleep giants), but contributes 0 to Dusk Expedition totals!
    const asleepSt = query.effectiveStats(s, 0, asleep);
    expect(asleepSt.forest + asleepSt.mountain + asleepSt.water).toBeGreaterThanOrEqual(0);
    const soloAsleepState = {
      ...s,
      players: [
        { ...s.players[0], expeditions: { hero: [asleep], companion: [] } },
        s.players[1],
      ] as [typeof s.players[0], typeof s.players[1]],
    };
    expect(query.rawExpeditionStats(soloAsleepState, 0, 'hero')).toEqual({ forest: 0, mountain: 0, water: 0 });

    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;

    // Anchored & Asleep stayed in Hero Expedition and lost their statuses!
    expect(s.players[0].expeditions.hero.map((c) => c.uid)).toContain(anchored.uid);
    expect(s.players[0].expeditions.hero.map((c) => c.uid)).toContain(asleep.uid);
    expect(s.players[0].expeditions.hero.find((c) => c.uid === anchored.uid)!.statuses).toEqual([]);
    expect(s.players[0].expeditions.hero.find((c) => c.uid === asleep.uid)!.statuses).toEqual([]);
    // Normal went to Reserve; Fleeting went to Discard!
    expect(s.players[0].reserve.map((c) => c.uid)).toContain(normal.uid);
    expect(s.players[0].discard.map((c) => c.uid)).toContain(fleeting.uid);
  });

  it('AF-R14: Night Reserve limit 2 prompts player to choose 2 cards to keep', () => {
    const d0 = DECK_BY_ID['starter-ax-sierra'];
    const d1 = DECK_BY_ID['starter-br-kojo'];
    let s = passSetup(createGame({ seed: 55, decks: [d0, d1], firstPlayer: 0 }));
    // Put 3 cards in P0 Reserve
    s.players[0].reserve.push(s.players[0].deck.pop()!, s.players[0].deck.pop()!, s.players[0].deck.pop()!);
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;
    expect(s.phase).toBe('NIGHT');
    expect(s.activeSeat).toBe(0);
    const keepActs = legalActions(s).filter((a) => a.type === 'NIGHT_KEEP');
    expect(keepActs.length).toBeGreaterThan(0);
    s = apply(s, keepActs[0]).state;
    expect(s.players[0].reserve.length).toBe(2);
    expect(s.players[0].discard.length).toBe(1);
    expect(s.day).toBe(2);
  });

  it('AF-R15 & AF-R16: Simultaneous equal convergence transitions into Tiebreaker Arena and resolves by terrain majority', () => {
    const d0 = DECK_BY_ID['starter-br-kojo'];
    const d1 = DECK_BY_ID['starter-or-sigismar'];
    let s = passSetup(createGame({ seed: 88, decks: [d0, d1], firstPlayer: 0 }));
    // Set both players to meet identically on Day 1
    s.players[0].heroPos = 4;
    s.players[0].companionPos = 4;
    s.players[1].heroPos = 4;
    s.players[1].companionPos = 4;
    s.players[0].expeditions.companion = [];
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;

    expect(s.inArena).toBe(true);
    expect(s.regions.length).toBe(1);
    expect(s.regions[0].name).toBe('The Tiebreaker Arena');
    expect(s.winner).toBeNull();

    // Advance past Morning Expand on Day 2
    while (s.phase === 'MORNING_EXPAND') {
      s = apply(s, { type: 'EXPAND_MANA', seat: s.activeSeat, uid: null }).state;
    }
    // Give P0 a huge Shenlong (9/9/9) so P0 wins 3-0 terrains in Arena Dusk!
    s.players[0].expeditions.hero.push({
      uid: 'shen1',
      cardId: 'ALT_CORE_B_BR_22_R1',
      owner: 0,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
      isToken: true,
    });
    s = apply(s, { type: 'PASS_TURN', seat: s.activeSeat }).state;
    s = apply(s, { type: 'PASS_TURN', seat: s.activeSeat }).state;
    expect(s.winner).toBe(0);
    expect(s.phase).toBe('GAME_OVER');
  });

  it('AF-R21 & AF-R22: Gigantic counts in both Expeditions; Defender blocks own Expedition advance', () => {
    const d0 = DECK_BY_ID['starter-br-kojo'];
    const d1 = DECK_BY_ID['meta-or-waru'];
    let s = passSetup(createGame({ seed: 12, decks: [d0, d1], firstPlayer: 0 }));
    s.players[0].expeditions.companion = [];
    // Atlas (3/3/3 Gigantic) in Hero counts in Companion too!
    s.players[0].expeditions.hero.push({
      uid: 'atlas1',
      cardId: 'ALT_CORE_B_BR_20_C',
      owner: 0,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    });
    expect(query.expeditionTotals(s, 0, 'hero').forest).toBe(3);
    expect(query.expeditionTotals(s, 0, 'companion').forest).toBe(3);
    expect(query.expeditionTotals(s, 0, 'companion').willAdvance).toBe(true);

    // Chrysalis (Defender) in P0 Hero blocks P0 Hero from advancing!
    s.players[0].expeditions.hero.push({
      uid: 'chry1',
      cardId: 'ALT_ALIZE_B_YZ_33_C',
      owner: 0,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    });
    expect(query.expeditionTotals(s, 0, 'hero').hasDefender).toBe(true);
    expect(query.expeditionTotals(s, 0, 'hero').willAdvance).toBe(false);
  });

  it('AF-R25: Scout plays from Hand at Scout cost, triggers enter-play, then sends to Reserve', () => {
    const d0 = DECK_BY_ID['meta-ax-treyst'];
    const d1 = DECK_BY_ID['starter-br-kojo'];
    let s = passSetup(createGame({ seed: 33, decks: [d0, d1], firstPlayer: 0 }));
    // Put Icarus (Hand Cost 4, Scout 1, {J} Ready all cards in Reserve) in P0 hand + 1 exhausted Reserve card
    const icarus = {
      uid: 'icarus1',
      cardId: 'ALT_BISE_B_AX_56_C',
      owner: 0 as const,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    };
    const exCard = { ...s.players[0].deck.pop()!, exhausted: true };
    s.players[0].hand.push(icarus);
    s.players[0].reserve.push(exCard);

    const res = apply(s, { type: 'PLAY_CARD', seat: 0, uid: 'icarus1', from: 'hand', expedition: 'hero', useScout: true });
    expect(res.ok).toBe(true);
    // Paid only 1 Mana (2 of 3 remain ready)
    expect(query.countReadyMana(res.state, 0)).toBe(2);
    // Readied exhausted card in Reserve AND Icarus sent itself to Reserve
    expect(res.state.players[0].reserve.find((c) => c.uid === exCard.uid)?.exhausted).toBe(false);
    expect(res.state.players[0].reserve.some((c) => c.uid === 'icarus1')).toBe(true);
    expect(res.state.players[0].expeditions.hero.some((c) => c.uid === 'icarus1')).toBe(false);
  });

  it('Hidden-info view() masks opponent hand, decks, unrevealed Tumult cards, seed & rngState + replayTrace determinism', () => {
    const d0 = DECKS[0];
    const d1 = DECKS[1];
    const setup = { seed: 777, decks: [d0, d1] as [typeof d0, typeof d1], firstPlayer: 0 as const };
    let s = createGame(setup);
    const v0 = view(s, 0);
    expect(v0.seed).toBe(0);
    expect(v0.rngState).toBe(0);
    expect(v0.players[1].hand.every((c) => c.cardId === 'HIDDEN')).toBe(true);
    expect(v0.players[0].hand.every((c) => c.cardId !== 'HIDDEN')).toBe(true);
    expect(v0.regions[1].terrains.length).toBe(0);

    const actions = [];
    for (let i = 0; i < 6; i++) {
      const a = legalActions(s)[0];
      actions.push(a);
      s = apply(s, a).state;
    }
    const rep = replayTrace(makeTrace(setup, actions));
    expect(rep.ok).toBe(true);
    expect(rep.state.actionCount).toBe(s.actionCount);
    expect(rep.state.log.length).toBe(s.log.length);
  });

  it('M3.5 Audit Regressions: Dual Mighty Jinn, Eternal+Asleep+Anchored Rest, Additive Tough Tax, Tech Lab Reserve Limit', () => {
    const d0 = DECK_BY_ID['starter-mu-teija'];
    const d1 = DECK_BY_ID['starter-yz-akesha'];
    let s = passSetup(createGame({ seed: 202, decks: [d0, d1], firstPlayer: 0 }));

    // 1. Eternal (Hydracaena) with BOTH Asleep and Anchored clears BOTH at Night Rest
    const hydra = {
      uid: 'hydra1',
      cardId: 'ALT_CORE_B_MU_22_C',
      owner: 0 as const,
      boosts: 0,
      statuses: ['anchored' as const, 'asleep' as const],
      exhausted: false,
      counters: 0,
    };
    s.players[0].expeditions.hero.push(hydra);

    // 2. Two Mighty Jinns leaving simultaneously during Night Rest prompt sequentially without losing either card
    const jinn1 = { uid: 'mj1', cardId: 'ALT_CORE_B_BR_19_C', owner: 1 as const, boosts: 0, statuses: [], exhausted: false, counters: 0 };
    const jinn2 = { uid: 'mj2', cardId: 'ALT_CORE_B_BR_19_C', owner: 1 as const, boosts: 0, statuses: [], exhausted: false, counters: 0 };
    s.players[1].expeditions.hero.push(jinn1, jinn2);

    // 3. Tech Lab Unit raises Reserve limit to 3
    s.players[0].landmarks.push({
      uid: 'tlu1',
      cardId: 'ALT_BISE_B_AX_61_R1',
      owner: 0 as const,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    });
    expect(query.reserveLimit(s, 0)).toBe(3);

    // 4. Additive Tough X: Achilles (Tough 2) + The Spindle (Tough 2) = 4
    s.players[0].landmarks.push({
      uid: 'spindle1',
      cardId: 'ALT_CORE_B_MU_30_C',
      owner: 0 as const,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    });
    const achilles = {
      uid: 'ach1',
      cardId: 'ALT_CORE_B_BR_21_R1',
      owner: 0 as const,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    };
    s.players[0].expeditions.companion.push(achilles);
    expect(query.toughTax(s, 1, 0, achilles)).toBe(4);

    // Pass Afternoon -> Night Rest triggers BOTH Mighty Jinn prompts sequentially!
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;

    // Hydracaena stayed and cleared BOTH anchored and asleep
    const stayedHydra = s.players[0].expeditions.hero.find((c) => c.uid === 'hydra1');
    expect(stayedHydra).toBeDefined();
    expect(stayedHydra!.statuses).toEqual([]);

    // First Mighty Jinn prompt
    expect(s.pending?.resume.op).toBe('MIGHTY_JINN_CHOICE');
    s = apply(s, { type: 'ANSWER_CHOICE', seat: 1, choiceIds: ['yes'] }).state;
    // Second Mighty Jinn prompt (NOT overwritten or lost!)
    expect(s.pending?.resume.op).toBe('MIGHTY_JINN_CHOICE');
    s = apply(s, { type: 'ANSWER_CHOICE', seat: 1, choiceIds: ['no'] }).state;
    expect(s.players[1].mana.length).toBe(4);
    expect(s.players[1].reserve.some((c) => c.uid === 'mj2')).toBe(true);
  });

  it('CR 5.0 Optional Extras: End-of-Dusk Victory skips Night Cleanup, Fen Optional Expand, Ouroboros DIE_DROP choice', () => {
    // 1. End-of-Dusk Victory Check (CR 4.2.4.c): P0 converges at Dusk while holding 4 cards in Reserve -> wins immediately without moot Night Keep!
    const d0 = DECK_BY_ID['starter-br-kojo'];
    const d1 = DECK_BY_ID['starter-ax-sierra'];
    let s = passSetup(createGame({ seed: 303, decks: [d0, d1], firstPlayer: 0 }));
    s.players[0].heroPos = 3;
    s.players[0].companionPos = 4; // Kojo Booda 2/2/2 advances Companion 4->3 -> meets Hero immediately at Dusk!
    s.players[0].reserve.push(s.players[0].deck.pop()!, s.players[0].deck.pop()!, s.players[0].deck.pop()!, s.players[0].deck.pop()!);
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;
    expect(s.winner).toBe(0);
    expect(s.phase).toBe('GAME_OVER');
    expect(s.pending).toBeNull();

    // 2. Fen & Crowbar Day 2+ Morning Expand is optional (allows skipping!)
    const dFen = DECK_BY_ID['meta-ly-fen'];
    let sf = passSetup(createGame({ seed: 404, decks: [dFen, d1], firstPlayer: 0 }));
    sf = apply(sf, { type: 'PASS_TURN', seat: 0 }).state;
    sf = apply(sf, { type: 'PASS_TURN', seat: 1 }).state;
    // Day 2 Morning: Seat 1 is First Player -> expands (or skips), then Fen (Seat 0) gets optional RESOLVE_FEN_EXPAND prompt!
    if (sf.phase === 'MORNING_EXPAND' && sf.activeSeat === 1 && !sf.pending) {
      sf = apply(sf, { type: 'EXPAND_MANA', seat: 1, uid: null }).state;
    }
    expect(sf.pending?.resume.op).toBe('RESOLVE_FEN_EXPAND');
    const manaBefore = sf.players[0].mana.length;
    sf = apply(sf, { type: 'ANSWER_CHOICE', seat: 0, choiceIds: ['no'] }).state;
    expect(sf.players[0].mana.length).toBe(manaBefore);
    expect(sf.phase).toBe('AFTERNOON');

    // 3. The Ouroboros interactive DIE_DROP choice lets player pick lower die outcome when dice span threshold!
    let so = passSetup(createGame({ seed: 505, decks: [dFen, d1], firstPlayer: 0 }));
    // Give P0 6 copies of The Ouroboros (7 dice rolled!) so spanning 1-3 and 4-6 is guaranteed
    for (let i = 0; i < 6; i++) {
      so.players[0].landmarks.push({
        uid: `ouro-${i}`,
        cardId: 'ALT_CORE_B_LY_30_R1',
        owner: 0,
        boosts: 0,
        statuses: [],
        exhausted: false,
        counters: 0,
      });
    }
    so.players[0].hand.push({
      uid: 'asmo-test',
      cardId: 'ALT_CORE_B_LY_20_C', // Asmodeus (4+: Anchored, 1-3: +3 boosts!)
      owner: 0,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
    });
    // Ensure ample ready mana for Asmodeus
    for (let i = 0; i < 6; i++) {
      so.players[0].mana.push({ ...so.players[0].deck.pop()!, exhausted: false });
    }
    const asmoRes = apply(so, { type: 'PLAY_CARD', seat: 0, uid: 'asmo-test', from: 'hand', expedition: 'hero' });
    expect(asmoRes.ok).toBe(true);
    so = asmoRes.state;
    expect(so.pending?.kind).toBe('DIE_DROP');
    // Intentionally choose the LOWER die (1-3) for +3 boosts instead of Anchored!
    so = apply(so, { type: 'ANSWER_CHOICE', seat: 0, choiceIds: ['low'] }).state;
    const asmo = so.players[0].expeditions.hero.find((c) => c.uid === 'asmo-test');
    expect(asmo?.boosts).toBe(3);
  });
});
