// Altered Forge — Pure Deterministic Game Engine
import { CARD_BY_ID } from '../data/cards.generated';
import { DECK_BY_ID } from '../data/decks.generated';
import { getCardEffect } from '../data/effects';
import {
  addBoosts,
  addStatus,
  cardName,
  createToken,
  drainContinuations,
  drawCards,
  emitLog,
  mintUid,
  notifyReserveLeftAfternoon,
  onCharacterJoinedExpedition,
  putCardInReserve,
  queueOps,
  refreshHiddenUid,
  removeCardFromBoard,
  removeStatus,
  resolvePendingAnswer,
  setPending,
  spendMana,
} from './effects';
import {
  allBoardChars,
  arenaTotals,
  countReadyMana,
  effectiveCost,
  effectiveRegionTerrains,
  expeditionTotals,
  hasZeroBaseStat,
  isEternal,
  isExpeditionInTerrain,
  otherSeat,
  reserveLimit,
  totalChoiceToughTax,
  whyNot,
} from './query';
import { buildAdventureRegions, randInt, shuffleDeterministic } from './rng';
import type {
  Action,
  ApplyResult,
  CardInstance,
  ContinuationFrame,
  DeckDef,
  ExpeditionKind,
  GameSetup,
  GameState,
  PlayerState,
  ReplayTrace,
  Seat,
} from './types';

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function buildPlayerDeck(state: GameState, seat: Seat, deck: DeckDef): PlayerState {
  const hero: CardInstance = {
    uid: mintUid(state, 'h'),
    cardId: deck.heroId,
    owner: seat,
    boosts: 0,
    statuses: [],
    exhausted: false,
    counters: getCardEffect(deck.heroId).heroTag === 'atsadi' ? 5 : 0, // Atsadi starts with 5 Heroism counters
  };

  const cards: CardInstance[] = [];
  for (const [cardId, qty] of deck.cards) {
    for (let i = 0; i < qty; i++) {
      cards.push({
        uid: mintUid(state, 'c'),
        cardId,
        owner: seat,
        boosts: 0,
        statuses: [],
        exhausted: false,
        counters: 0,
      });
    }
  }
  let shuffled: CardInstance[];
  [shuffled, state.rngState] = shuffleDeterministic(cards, state.rngState);

  return {
    seat,
    deckId: deck.id,
    deckName: deck.name,
    faction: deck.faction,
    hero,
    deck: shuffled,
    hand: [],
    reserve: [],
    discard: [],
    mana: [],
    landmarks: [],
    expeditions: { hero: [], companion: [] },
    heroPos: 0,
    companionPos: 7,
    passed: false,
    expandedThisMorning: false,
    charactersPlayedThisAfternoon: 0,
    spellsPlayedThisDay: 0,
    turnMods: [],
  };
}

export function createGame(setup: GameSetup): GameState {
  let rng = (setup.seed >>> 0) || 1;
  let firstPlayer: Seat;
  if (setup.firstPlayer !== undefined) {
    firstPlayer = setup.firstPlayer;
  } else {
    let pick: number;
    [pick, rng] = randInt(rng, 2);
    firstPlayer = pick as Seat;
  }

  let regions;
  [regions, rng] = buildAdventureRegions(rng, setup.tumultIndices);

  const state: GameState = {
    version: 1,
    seed: setup.seed,
    rngState: rng,
    day: 1,
    phase: 'SETUP_MANA',
    firstPlayer,
    activeSeat: firstPlayer,
    inArena: false,
    regions,
    players: [null as unknown as PlayerState, null as unknown as PlayerState],
    pending: null,
    continuations: [],
    afterRestQueue: [],
    nextUid: 1,
    nextLogId: 1,
    winner: null,
    winReason: null,
    log: [],
    actionCount: 0,
    setupDone: [false, false],
    duskDoneForDay: false,
  };

  state.players[0] = buildPlayerDeck(state, 0, setup.decks[0]);
  state.players[1] = buildPlayerDeck(state, 1, setup.decks[1]);

  emitLog(state, {
    seat: firstPlayer,
    type: 'GAME_START',
    headline: 'Expeditions Ready — Day 1',
    detail: `${setup.decks[0].shortName} vs ${setup.decks[1].shortName}. Player ${firstPlayer + 1} goes first.`,
  });

  // AF-R06: Draw 6 cards each, choose 3 as initial ready Mana Orbs
  drawCards(state, 0, 6, undefined, true);
  drawCards(state, 1, 6, undefined, true);

  return state;
}

function revealTumultAt(state: GameState, pos: number, seat: Seat): void {
  const slot = state.regions[pos];
  if (!slot || slot.revealed) return;
  const ti = slot.tumultCardIndex;
  const revealedNames: string[] = [];
  for (const r of state.regions) {
    if (r.tumultCardIndex === ti) {
      r.revealed = true;
      revealedNames.push(`${r.name} (${r.terrains.map((t) => t[0].toUpperCase()).join('/')})`);
    }
  }
  emitLog(state, {
    seat,
    type: 'TUMULT_REVEAL',
    headline: `Tumult Revealed!`,
    detail: `Uncovered ${revealedNames.join(' & ')}.`,
  });
}

function startNoonPhase(state: GameState): void {
  state.phase = 'NOON';
  emitLog(state, {
    seat: state.firstPlayer,
    type: 'PHASE_CHANGE',
    headline: `Day ${state.day} — Noon`,
    detail: 'Resolving At Noon abilities.',
  });

  const order: Seat[] = [state.firstPlayer, otherSeat(state.firstPlayer)];
  // Queue ADVANCE_AFTER_NOON at the end of Noon
  const noonFrames: ContinuationFrame[] = [];

  for (const s of order) {
    const p = state.players[s];
    const heroTag = getCardEffect(p.hero.cardId).heroTag;

    // Hero At Noon triggers
    if (heroTag === 'kojo' && s === state.firstPlayer) {
      noonFrames.push({
        op: 'RUN_EFFECT_OP',
        seat: s,
        sourceUid: p.hero.uid,
        sourceCardId: p.hero.cardId,
        data: { effectOp: { op: 'CREATE_TOKEN', token: 'booda', where: 'companion' } },
      });
    } else if (heroTag === 'sigismar' && state.day >= 2) {
      noonFrames.push({
        op: 'RUN_EFFECT_OP',
        seat: s,
        sourceUid: p.hero.uid,
        sourceCardId: p.hero.cardId,
        data: { effectOp: { op: 'CREATE_TOKEN', token: 'recruit', where: 'hero' } },
      });
    } else if (heroTag === 'fen' && state.day >= 2) {
      noonFrames.push({
        op: 'RUN_EFFECT_OP',
        seat: s,
        sourceUid: p.hero.uid,
        sourceCardId: p.hero.cardId,
        data: { effectOp: { op: 'RESUPPLY' } },
      });
    } else if (heroTag === 'subhash') {
      noonFrames.push({ op: 'SUBHASH_NOON', seat: s, sourceUid: p.hero.uid, sourceCardId: p.hero.cardId });
    } else if (heroTag === 'auraq' && p.hero.counters >= 5) {
      noonFrames.push({ op: 'AURAQ_NOON', seat: s, sourceUid: p.hero.uid, sourceCardId: p.hero.cardId });
    }

    // Characters & Landmarks At Noon triggers
    for (const { card, exp } of allBoardChars(state, s)) {
      const ops = getCardEffect(card.cardId).onNoon;
      if (ops) {
        for (const op of ops) {
          noonFrames.push({
            op: 'RUN_EFFECT_OP',
            seat: s,
            sourceUid: card.uid,
            sourceCardId: card.cardId,
            expedition: exp,
            data: { effectOp: op },
          });
        }
      }
    }
    for (const lm of p.landmarks) {
      const ops = getCardEffect(lm.cardId).onNoon;
      if (ops) {
        for (const op of ops) {
          noonFrames.push({
            op: 'RUN_EFFECT_OP',
            seat: s,
            sourceUid: lm.uid,
            sourceCardId: lm.cardId,
            expedition: lm.attachedExpedition,
            data: { effectOp: op },
          });
        }
      }
    }
  }

  noonFrames.push({ op: 'ADVANCE_AFTER_NOON', seat: state.firstPlayer });
  state.continuations.push(...noonFrames);
  drainEngine(state);
}

function startMorningPhase(state: GameState): void {
  state.day += 1;
  state.firstPlayer = otherSeat(state.firstPlayer);
  state.activeSeat = state.firstPlayer;
  state.duskDoneForDay = false;

  emitLog(state, {
    seat: state.firstPlayer,
    type: 'DAY_START',
    headline: `Day ${state.day} — Morning`,
    detail: `First Player passes to Player ${state.firstPlayer + 1}. Readying Mana, Heroes, Landmarks & Reserve.`,
  });

  // Ready everything
  for (const s of [0, 1] as Seat[]) {
    const p = state.players[s];
    p.hero.exhausted = false;
    for (const m of p.mana) m.exhausted = false;
    for (const lm of p.landmarks) lm.exhausted = false;
    for (const r of p.reserve) r.exhausted = false;
    p.passed = false;
    p.expandedThisMorning = false;
    p.charactersPlayedThisAfternoon = 0;
    p.spellsPlayedThisDay = 0;
    p.turnMods = [];
  }

  // Draw phase (Fen & Crowbar Day 2+: draw 1, then optional top-of-deck -> Mana Orb during Morning Expand!)
  for (const s of [state.firstPlayer, otherSeat(state.firstPlayer)] as Seat[]) {
    const p = state.players[s];
    const isFen = getCardEffect(p.hero.cardId).heroTag === 'fen' && state.day >= 2;
    if (isFen) {
      drawCards(state, s, 1, p.hero.cardId, true);
    } else {
      drawCards(state, s, 2, undefined, true);
    }
  }

  // Move to Morning Expand
  state.phase = 'MORNING_EXPAND';
  advanceMorningExpand(state);
}

function advanceMorningExpand(state: GameState): void {
  const order: Seat[] = [state.firstPlayer, otherSeat(state.firstPlayer)];
  for (const s of order) {
    const p = state.players[s];
    if (!p.expandedThisMorning) {
      const isFen = getCardEffect(p.hero.cardId).heroTag === 'fen' && state.day >= 2;
      if (isFen) {
        if (p.deck.length === 0 && p.discard.length === 0) {
          p.expandedThisMorning = true;
          continue;
        }
        state.activeSeat = s;
        state.pending = {
          id: `fen-expand-${state.day}-${s}-${state.nextLogId}`,
          seat: s,
          kind: 'YES_NO',
          title: 'Fen & Crowbar — Morning Expand?',
          prompt: `Put the top card of your deck into your Mana Zone as a ready Mana Orb? (Currently ${p.mana.length} Orbs)`,
          sourceCardId: p.hero.cardId,
          min: 1,
          max: 1,
          confirmLabel: 'Confirm',
          options: [
            { id: 'yes', label: `Expand Top of Deck → Ready Mana Orb (${p.mana.length + 1} Mana)` },
            { id: 'no', label: `Skip Expand (Stay at ${p.mana.length} Mana)` },
          ],
          resume: { op: 'RESOLVE_FEN_EXPAND', seat: s, sourceCardId: p.hero.cardId },
        };
        state.continuations.push({ op: 'ENGINE_ADVANCE_MORNING_EXPAND', seat: state.firstPlayer });
        return;
      }
      if (p.hand.length === 0) {
        p.expandedThisMorning = true;
        continue;
      }
      state.activeSeat = s;
      return;
    }
  }
  startNoonPhase(state);
}

function runDuskPhase(state: GameState): void {
  state.phase = 'DUSK';
  emitLog(state, {
    seat: state.firstPlayer,
    type: 'PHASE_CHANGE',
    headline: `Day ${state.day} — Dusk`,
    detail: state.inArena
      ? 'Resolving Tiebreaker Arena Dusk comparison!'
      : 'Comparing Forest, Mountain, and Water totals in both Expeditions.',
  });

  // Fire At Dusk triggers BEFORE evaluating progress (CR 4.2.4.a), in FIFO [firstPlayer, secondPlayer] order
  const duskFrames: ContinuationFrame[] = [];
  for (const s of [state.firstPlayer, otherSeat(state.firstPlayer)] as Seat[]) {
    for (const { card, exp } of allBoardChars(state, s)) {
      const ops = getCardEffect(card.cardId).onDusk;
      if (ops) {
        for (const op of ops) {
          duskFrames.push({
            op: 'RUN_EFFECT_OP',
            seat: s,
            sourceUid: card.uid,
            sourceCardId: card.cardId,
            expedition: exp,
            data: { effectOp: op },
          });
        }
      }
    }
  }
  duskFrames.push({ op: 'ENGINE_DUSK_PROGRESS', seat: state.firstPlayer });
  state.continuations.push(...duskFrames);
  drainEngine(state);
}

function runDuskProgress(state: GameState): void {
  if (state.inArena) {
    // AF-R16: Arena comparison — win majority of active Arena terrains (honoring The Kraken if in play!)
    const activeTerrains = effectiveRegionTerrains(state, 0, 'hero');
    const t0 = arenaTotals(state, 0);
    const t1 = arenaTotals(state, 1);
    let w0 = 0;
    let w1 = 0;
    for (const k of activeTerrains) {
      if (t0[k] > t1[k]) w0++;
      else if (t1[k] > t0[k]) w1++;
    }
    emitLog(state, {
      seat: state.firstPlayer,
      type: 'DUSK_COMPARE',
      headline: `Arena Dusk: P1 (${t0.forest}/${t0.mountain}/${t0.water}) vs P2 (${t1.forest}/${t1.mountain}/${t1.water})`,
      detail: `Terrains won (${activeTerrains.join('/')}) — Player 1: ${w0}, Player 2: ${w1}.`,
    });
    if (w0 > w1) {
      state.winner = 0;
      state.phase = 'GAME_OVER';
      state.winReason = `Won Tiebreaker Arena (${w0}–${w1} terrains)!`;
      emitLog(state, { seat: 0, type: 'GAME_OVER', headline: 'Player 1 Wins in the Arena!', detail: state.winReason });
      return;
    }
    if (w1 > w0) {
      state.winner = 1;
      state.phase = 'GAME_OVER';
      state.winReason = `Won Tiebreaker Arena (${w1}–${w0} terrains)!`;
      emitLog(state, { seat: 1, type: 'GAME_OVER', headline: 'Player 2 Wins in the Arena!', detail: state.winReason });
      return;
    }
    // Still tied -> proceed to Night and another Arena Day
    state.advancedThisDusk = { 0: { hero: false, companion: false }, 1: { hero: false, companion: false } };
    state.continuations.push({ op: 'ENGINE_START_NIGHT', seat: state.firstPlayer });
    return;
  }

  // Standard Dusk progress
  const advanced: { 0: { hero: boolean; companion: boolean }; 1: { hero: boolean; companion: boolean } } = {
    0: { hero: false, companion: false },
    1: { hero: false, companion: false },
  };
  const forestAdvanceSeats: Seat[] = [];
  const failAdvanceFrames: ContinuationFrame[] = [];
  const seatOrder: Seat[] = [state.firstPlayer, otherSeat(state.firstPlayer)];

  for (const exp of ['hero', 'companion'] as ExpeditionKind[]) {
    const t0 = expeditionTotals(state, 0, exp);
    const t1 = expeditionTotals(state, 1, exp);
    emitLog(state, {
      seat: state.firstPlayer,
      type: 'DUSK_COMPARE',
      headline: `Dusk ${exp === 'hero' ? 'Hero' : 'Companion'} Expedition`,
      detail: `P1 (${t0.forest}/${t0.mountain}/${t0.water}) vs P2 (${t1.forest}/${t1.mountain}/${t1.water}).`,
      targetExpedition: exp,
    });

    for (const s of seatOrder) {
      const tot = s === 0 ? t0 : t1;
      if (tot.willAdvance) {
        advanced[s][exp] = true;
        const p = state.players[s];
        if (exp === 'hero' && p.heroPos < 7) {
          p.heroPos += 1;
          revealTumultAt(state, p.heroPos, s);
        } else if (exp === 'companion' && p.companionPos > 0) {
          p.companionPos -= 1;
          revealTumultAt(state, p.companionPos, s);
        }
        emitLog(state, {
          seat: s,
          type: 'ADVANCE',
          headline: `P${s + 1} ${exp === 'hero' ? 'Hero' : 'Companion'} Advances!`,
          detail: `Won ${tot.winningTerrains.map((w) => w.toUpperCase()).join('/')} — advanced 1 region.`,
          targetSeat: s,
          targetExpedition: exp,
        });
        if (tot.winningTerrains.includes('forest') && getCardEffect(p.hero.cardId).heroTag === 'rin') {
          forestAdvanceSeats.push(s);
        }
      } else {
        // Trigger onFailAdvance (Monolith Legate, Ordis Attorney, Thoth) in FIFO [firstPlayer, secondPlayer] order
        for (const card of state.players[s].expeditions[exp]) {
          const failOps = getCardEffect(card.cardId).onFailAdvance;
          if (failOps) {
            for (const op of failOps) {
              failAdvanceFrames.push({
                op: 'RUN_EFFECT_OP',
                seat: s,
                sourceUid: card.uid,
                sourceCardId: card.cardId,
                expedition: exp,
                data: { effectOp: op },
              });
            }
          }
        }
      }
    }
  }

  state.advancedThisDusk = advanced;
  if (failAdvanceFrames.length > 0) {
    state.continuations.push(...failAdvanceFrames);
  }
  // Rin & Orchid: When one of your Expeditions moves forward due to Forest — Draw a card, then put a card from hand in Reserve
  for (const s of forestAdvanceSeats) {
    state.continuations.push({ op: 'RIN_FOREST_DRAW', seat: s, sourceCardId: state.players[s].hero.cardId });
  }

  // CR 4.2.4.c: Check Victory / Tiebreaker Arena immediately at the end of Dusk (before Night Rest & Cleanup!)
  state.continuations.push({ op: 'ENGINE_DUSK_VICTORY_CHECK', seat: state.firstPlayer });
  state.continuations.push({ op: 'ENGINE_START_NIGHT', seat: state.firstPlayer });
}

function checkConvergenceVictoryOrArena(state: GameState): boolean {
  if (state.inArena) return false;
  const p0Met = state.players[0].heroPos >= state.players[0].companionPos;
  const p1Met = state.players[1].heroPos >= state.players[1].companionPos;
  if (p0Met && !p1Met) {
    state.winner = 0;
    state.phase = 'GAME_OVER';
    state.winReason = 'Hero and Companion Expeditions converged!';
    emitLog(state, { seat: 0, type: 'GAME_OVER', headline: 'Player 1 Wins!', detail: state.winReason });
    state.continuations = [];
    return true;
  }
  if (p1Met && !p0Met) {
    state.winner = 1;
    state.phase = 'GAME_OVER';
    state.winReason = 'Hero and Companion Expeditions converged!';
    emitLog(state, { seat: 1, type: 'GAME_OVER', headline: 'Player 2 Wins!', detail: state.winReason });
    state.continuations = [];
    return true;
  }
  if (p0Met && p1Met) {
    const cross0 = state.players[0].heroPos + (7 - state.players[0].companionPos);
    const cross1 = state.players[1].heroPos + (7 - state.players[1].companionPos);
    if (cross0 > cross1) {
      state.winner = 0;
      state.phase = 'GAME_OVER';
      state.winReason = `Both converged on Day ${state.day} — P1 crossed more regions (${cross0} vs ${cross1})!`;
      emitLog(state, { seat: 0, type: 'GAME_OVER', headline: 'Player 1 Wins!', detail: state.winReason });
      state.continuations = [];
      return true;
    }
    if (cross1 > cross0) {
      state.winner = 1;
      state.phase = 'GAME_OVER';
      state.winReason = `Both converged on Day ${state.day} — P2 crossed more regions (${cross1} vs ${cross0})!`;
      emitLog(state, { seat: 1, type: 'GAME_OVER', headline: 'Player 2 Wins!', detail: state.winReason });
      state.continuations = [];
      return true;
    }
    // Enter Tiebreaker Arena (still proceeds into Night Rest & Cleanup before Arena Day begins!)
    state.inArena = true;
    state.regions = [
      {
        index: 0,
        tumultCardIndex: null,
        revealed: true,
        terrains: ['forest', 'mountain', 'water'],
        name: 'The Tiebreaker Arena',
      },
    ];
    state.players[0].heroPos = 0;
    state.players[0].companionPos = 0;
    state.players[1].heroPos = 0;
    state.players[1].companionPos = 0;
    emitLog(state, {
      seat: state.firstPlayer,
      type: 'ARENA_START',
      headline: 'TIEBREAKER — THE ARENA!',
      detail: 'Both Expeditions converged equally! All regions merge into the Arena — win the majority of Forest, Mountain, and Water at Dusk.',
    });
  }
  return false;
}

function startNightPhase(state: GameState): void {
  state.phase = 'NIGHT';
  emitLog(state, {
    seat: state.firstPlayer,
    type: 'PHASE_CHANGE',
    headline: `Day ${state.day} — Night (Rest & Cleanup)`,
    detail: 'Resting Expeditions to Reserve and checking Reserve/Landmark limits.',
  });

  // AF-R13: Evaluate Rest simultaneously before mutating (so Persephone + Demeter & Eternal + Asleep/Anchored work per CR 4.2.5.a!)
  const toRest: { seat: Seat; exp: ExpeditionKind; card: CardInstance }[] = [];
  const toStayClear: { seat: Seat; exp: ExpeditionKind; card: CardInstance }[] = [];

  for (const s of [state.firstPlayer, otherSeat(state.firstPlayer)] as Seat[]) {
    for (const exp of ['hero', 'companion'] as ExpeditionKind[]) {
      for (const card of state.players[s].expeditions[exp]) {
        const stays =
          isEternal(state, s, exp, card) ||
          card.statuses.includes('anchored') ||
          card.statuses.includes('asleep');
        if (stays) {
          toStayClear.push({ seat: s, exp, card });
        } else {
          toRest.push({ seat: s, exp, card });
        }
      }
    }
  }

  // Clear BOTH anchored and asleep on every staying character (including Eternal characters!)
  for (const { seat: s, exp, card } of toStayClear) {
    if (card.statuses.includes('anchored')) {
      removeStatus(state, s, card, 'anchored', card.cardId, exp);
    }
    if (card.statuses.includes('asleep')) {
      removeStatus(state, s, card, 'asleep', card.cardId, exp);
    }
  }

  // Rest all non-staying characters in [firstPlayer, secondPlayer] order
  for (const { seat: s, card } of toRest) {
    removeCardFromBoard(state, card.uid, 'reserve', s, card.cardId);
  }

  // Rest Expedition Permanents (Gear) whose attached Expedition advanced at Dusk (Trial by Frost CR)
  const adv = state.advancedThisDusk;
  if (adv) {
    for (const s of [state.firstPlayer, otherSeat(state.firstPlayer)] as Seat[]) {
      const gearSnap = state.players[s].landmarks.filter(
        (lm) =>
          CARD_BY_ID[lm.cardId]?.type === 'EXPEDITION_PERMANENT' &&
          lm.attachedExpedition &&
          adv[s][lm.attachedExpedition]
      );
      for (const gear of gearSnap) {
        const dest = gear.statuses.includes('fleeting') ? 'discard' : 'reserve';
        removeCardFromBoard(state, gear.uid, dest, s, gear.cardId);
      }
    }
  }

  // Queue deferred after-Rest triggers (Monolith Legate, Thoth)
  if (state.afterRestQueue.length > 0) {
    state.continuations.push(...state.afterRestQueue);
    state.afterRestQueue = [];
  }

  state.continuations.push({ op: 'ENGINE_NIGHT_CLEANUP', seat: state.firstPlayer });
  drainEngine(state);
}

function runNightCleanup(state: GameState): void {
  // AF-R14: Check Reserve limit & Landmark limit (true Landmarks only, not Gear) for First Player, then Second Player
  const order: Seat[] = [state.firstPlayer, otherSeat(state.firstPlayer)];
  for (const s of order) {
    const p = state.players[s];
    const rLim = reserveLimit(state, s);
    const countable = p.reserve.filter((c) => !getCardEffect(c.cardId).exemptFromReserveLimit);
    if (countable.length > rLim) {
      state.activeSeat = s;
      // Waiting on NIGHT_KEEP action (kind: 'reserve')
      return;
    }
    const trueLandmarks = p.landmarks.filter((c) => CARD_BY_ID[c.cardId]?.type === 'LANDMARK');
    if (trueLandmarks.length > 2) {
      state.activeSeat = s;
      // Waiting on NIGHT_KEEP action (kind: 'landmarks')
      return;
    }
  }

  // Also re-check victory in case any post-Rest effect altered positions (normally resolved at end of Dusk per CR 4.2.4.c)
  if (checkConvergenceVictoryOrArena(state)) return;

  // Safety Day cap (prevents infinite stall in pathological edge states)
  if (state.day >= 30) {
    const p0Score = state.players[0].heroPos + (7 - state.players[0].companionPos);
    const p1Score = state.players[1].heroPos + (7 - state.players[1].companionPos);
    state.winner = p0Score >= p1Score ? 0 : 1;
    state.phase = 'GAME_OVER';
    state.winReason = 'Day 30 limit reached — highest Expedition progress wins.';
    return;
  }

  startMorningPhase(state);
}

function finishAfternoonTurn(state: GameState, seatJustActed: Seat): void {
  // Clear 'turn'-scoped modifiers for the player who just finished their turn
  state.players[seatJustActed].turnMods = state.players[seatJustActed].turnMods.filter(
    (m) => m.scope !== 'turn'
  );
  const opp = otherSeat(seatJustActed);
  if (state.players[0].passed && state.players[1].passed) {
    runDuskPhase(state);
    return;
  }
  if (!state.players[opp].passed) {
    state.activeSeat = opp;
  } else {
    state.activeSeat = seatJustActed;
  }
}

function handleEngineHook(state: GameState, frame: ContinuationFrame): void {
  if (frame.op === 'ENGINE_ADVANCE_MORNING_EXPAND') {
    advanceMorningExpand(state);
  } else if (frame.op === 'ENGINE_DUSK_PROGRESS') {
    runDuskProgress(state);
  } else if (frame.op === 'ENGINE_DUSK_VICTORY_CHECK') {
    checkConvergenceVictoryOrArena(state);
  } else if (frame.op === 'ENGINE_START_NIGHT') {
    startNightPhase(state);
  } else if (frame.op === 'ENGINE_NIGHT_CLEANUP') {
    runNightCleanup(state);
  } else if (frame.op === 'ENGINE_FINISH_AFTERNOON_TURN') {
    finishAfternoonTurn(state, frame.seat);
  } else if (frame.op === 'ENGINE_SPELL_FINISH') {
    const card = frame.data?.card as CardInstance;
    const from = frame.data?.from as 'hand' | 'reserve';
    const spec = getCardEffect(card.cardId);
    const def = CARD_BY_ID[card.cardId];
    const p = state.players[frame.seat];
    const isAfanas = getCardEffect(p.hero.cardId).heroTag === 'afanas';
    const isFleeting = Boolean(spec.fleeting) || from === 'reserve' || (isAfanas && def.handCost <= 1);
    if (isFleeting) {
      card.exhausted = false;
      p.discard.push(card);
    } else {
      putCardInReserve(state, frame.seat, card, Boolean(spec.cooldown), card.cardId, 'spell');
    }
    // Afanas & Senka: When you play a Spell — Target Character you control gains 1 boost (after spell resolves)
    if (isAfanas) {
      state.continuations.unshift({ op: 'AFANAS_TRIGGER', seat: frame.seat, sourceCardId: p.hero.cardId });
    }
    // Kadigiran Mage-Dancer (YZ R1): When you play a Spell — I gain 1 boost
    for (const { card: ally, exp } of allBoardChars(state, frame.seat)) {
      const aSpec = getCardEffect(ally.cardId);
      if (aSpec.onFriendlySpell) {
        addBoosts(state, frame.seat, ally, 1, ally.cardId, exp);
      }
    }
  }
}

function drainEngine(state: GameState): void {
  drainContinuations(state, handleEngineHook);
}

/** Generate combinations of k elements (capped for large choice sets in legalActions) */
function combinations<T>(arr: T[], k: number, maxOut = 30): T[][] {
  const out: T[][] = [];
  function rec(start: number, cur: T[]) {
    if (out.length >= maxOut) return;
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i <= arr.length - (k - cur.length); i++) {
      cur.push(arr[i]);
      rec(i + 1, cur);
      cur.pop();
    }
  }
  rec(0, []);
  return out;
}

export function legalActions(state: GameState): Action[] {
  if (state.winner !== null || state.phase === 'GAME_OVER') return [];

  // 1. Pending choice prompt
  if (state.pending) {
    const pd = state.pending;
    const out: Action[] = [];
    if (pd.min === 0) {
      out.push({ type: 'ANSWER_CHOICE', seat: pd.seat, choiceIds: [] });
    }
    const ids = pd.options.map((o) => o.id);
    if (pd.max === 1) {
      for (const id of ids) {
        out.push({ type: 'ANSWER_CHOICE', seat: pd.seat, choiceIds: [id] });
      }
    } else {
      const lo = Math.max(1, pd.min);
      const ready = countReadyMana(state, pd.seat);
      for (let k = lo; k <= Math.min(pd.max, ids.length); k++) {
        for (const comb of combinations(ids, k, 24)) {
          if (pd.maxTotalHandCost !== undefined) {
            let sum = 0;
            for (const cid of comb) {
              const opt = pd.options.find((o) => o.id === cid);
              sum += opt?.cardId ? (CARD_BY_ID[opt.cardId]?.handCost ?? 0) : 0;
            }
            if (sum > pd.maxTotalHandCost) continue;
          }
          if (totalChoiceToughTax(state, pd.seat, comb) > ready) continue;
          out.push({ type: 'ANSWER_CHOICE', seat: pd.seat, choiceIds: comb });
        }
      }
    }
    // Guarantee non-empty
    if (out.length === 0) out.push({ type: 'ANSWER_CHOICE', seat: pd.seat, choiceIds: [] });
    return out;
  }

  // 2. Setup Mana pick (3 of 6)
  if (state.phase === 'SETUP_MANA') {
    const seat = state.activeSeat;
    const hand = state.players[seat].hand;
    const pickCount = Math.min(3, hand.length);
    return combinations(
      hand.map((c) => c.uid),
      pickCount,
      20
    ).map((uids) => ({ type: 'SETUP_PICK_MANA', seat, uids }));
  }

  // 3. Morning Expand
  if (state.phase === 'MORNING_EXPAND') {
    const seat = state.activeSeat;
    const out: Action[] = [{ type: 'EXPAND_MANA', seat, uid: null }];
    for (const c of state.players[seat].hand) {
      out.push({ type: 'EXPAND_MANA', seat, uid: c.uid });
    }
    return out;
  }

  // 4. Night Cleanup (Reserve limit / Landmark limit)
  if (state.phase === 'NIGHT') {
    const seat = state.activeSeat;
    const p = state.players[seat];
    const rLim = reserveLimit(state, seat);
    const countable = p.reserve.filter((c) => !getCardEffect(c.cardId).exemptFromReserveLimit);
    if (countable.length > rLim) {
      return combinations(
        countable.map((c) => c.uid),
        rLim,
        25
      ).map((keepUids) => ({ type: 'NIGHT_KEEP', seat, kind: 'reserve', keepUids }));
    }
    const trueLandmarks = p.landmarks.filter((c) => CARD_BY_ID[c.cardId]?.type === 'LANDMARK');
    if (trueLandmarks.length > 2) {
      return combinations(
        trueLandmarks.map((c) => c.uid),
        2,
        20
      ).map((keepUids) => ({ type: 'NIGHT_KEEP', seat, kind: 'landmarks', keepUids }));
    }
    return [];
  }

  // 5. Afternoon Main & Quick Actions
  if (state.phase === 'AFTERNOON') {
    const seat = state.activeSeat;
    const p = state.players[seat];
    const actions: Action[] = [];
    const readyMana = countReadyMana(state, seat);

    // Quick Action: Hero activated abilities
    if (!p.hero.exhausted) {
      const tag = getCardEffect(p.hero.cardId).heroTag;
      if (tag === 'treyst' && p.hero.counters >= 5) {
        actions.push({ type: 'USE_HERO_ABILITY', seat });
      } else if (tag === 'nevenka' && allBoardChars(state, seat).length > 0) {
        actions.push({ type: 'USE_HERO_ABILITY', seat });
      } else if (tag === 'arjun' && p.reserve.length > 0) {
        actions.push({ type: 'USE_HERO_ABILITY', seat });
      } else if (tag === 'akesha' && seat === state.firstPlayer) {
        actions.push({ type: 'USE_HERO_ABILITY', seat });
      } else if (tag === 'lindiwe') {
        const extra = seat === state.firstPlayer ? 0 : 1;
        if (readyMana >= extra) actions.push({ type: 'USE_HERO_ABILITY', seat });
      }
    }

    // Quick Action: Landmark tap abilities
    for (const lm of p.landmarks) {
      if (lm.exhausted) continue;
      const tap = getCardEffect(lm.cardId).landmarkTap;
      if (!tap) continue;
      if (tap.manaCost && readyMana < tap.manaCost) continue;
      if (tap.sacrificeChar && allBoardChars(state, seat).length === 0) continue;
      actions.push({ type: 'USE_LANDMARK_ABILITY', seat, uid: lm.uid });
    }

    // Quick Action: Reserve {D} Support abilities
    for (const card of p.reserve) {
      if (card.exhausted) continue;
      const spec = getCardEffect(card.cardId);
      if (!spec.supportEcho) continue;
      // Avoid offering unusable support if it strictly requires another card in Reserve (Hathor) and none exists
      if (
        spec.supportEcho.length === 1 &&
        spec.supportEcho[0].op === 'RESERVE_TO_HAND' &&
        p.reserve.length < 2
      ) {
        continue;
      }
      if (
        spec.supportEcho.length === 1 &&
        spec.supportEcho[0].op === 'ACTIVATE_PERM_J' &&
        !p.landmarks.some((lm) => (getCardEffect(lm.cardId).onPlay?.length ?? 0) > 0)
      ) {
        continue;
      }
      actions.push({ type: 'USE_RESERVE_SUPPORT', seat, uid: card.uid });
    }

    // Main Actions: Play from Hand or Reserve
    for (const from of ['hand', 'reserve'] as const) {
      const zone = from === 'hand' ? p.hand : p.reserve;
      for (const card of zone) {
        const def = CARD_BY_ID[card.cardId];
        const spec = getCardEffect(card.cardId);
        // Normal play
        if (whyNot(state, seat, card.uid, from, false) === null) {
          const baseCost = effectiveCost(state, seat, card, from, false, false);
          if (baseCost <= readyMana) {
            if (def.type === 'CHARACTER' || def.type === 'EXPEDITION_PERMANENT') {
              actions.push({ type: 'PLAY_CARD', seat, uid: card.uid, from, expedition: 'hero' });
              actions.push({ type: 'PLAY_CARD', seat, uid: card.uid, from, expedition: 'companion' });
            } else {
              actions.push({ type: 'PLAY_CARD', seat, uid: card.uid, from });
            }
          }
          // Paint Prison optional Reserve discard discount
          if (spec.optionalReserveDiscardDiscount && p.reserve.length > 0) {
            const discCost = effectiveCost(state, seat, card, from, false, true);
            if (discCost <= readyMana) {
              for (const rc of p.reserve) {
                if (rc.uid === card.uid) continue;
                actions.push({
                  type: 'PLAY_CARD',
                  seat,
                  uid: card.uid,
                  from,
                  discardReserveForDiscountUid: rc.uid,
                });
              }
            }
          }
        }
        // Scout alternative play from Hand
        if (from === 'hand' && spec.scoutCost !== undefined && whyNot(state, seat, card.uid, 'hand', true) === null) {
          if (def.type === 'CHARACTER') {
            actions.push({ type: 'PLAY_CARD', seat, uid: card.uid, from: 'hand', expedition: 'hero', useScout: true });
            actions.push({ type: 'PLAY_CARD', seat, uid: card.uid, from: 'hand', expedition: 'companion', useScout: true });
          }
        }
      }
    }

    // Main Action: Pass
    actions.push({ type: 'PASS_TURN', seat });
    return actions;
  }

  return [];
}

export function apply(prevState: GameState, action: Action): ApplyResult {
  if (prevState.winner !== null) {
    return { ok: false, state: prevState, error: 'Game is already over.' };
  }

  const state = cloneState(prevState);

  if (action.type === 'ANSWER_CHOICE') {
    if (!state.pending || state.pending.seat !== action.seat) {
      return { ok: false, state: prevState, error: 'No matching pending choice.' };
    }
    const pd = state.pending;
    if (action.choiceIds.length < pd.min || action.choiceIds.length > pd.max) {
      return { ok: false, state: prevState, error: `Expected ${pd.min}..${pd.max} choices.` };
    }
    const validIds = new Set(pd.options.map((o) => o.id));
    for (const id of action.choiceIds) {
      if (!validIds.has(id)) return { ok: false, state: prevState, error: `Invalid choice id: ${id}` };
    }
    if (pd.maxTotalHandCost !== undefined) {
      let sum = 0;
      for (const id of action.choiceIds) {
        const opt = pd.options.find((o) => o.id === id);
        sum += opt?.cardId ? (CARD_BY_ID[opt.cardId]?.handCost ?? 0) : 0;
      }
      if (sum > pd.maxTotalHandCost) {
        return { ok: false, state: prevState, error: `Total Hand Cost exceeds ${pd.maxTotalHandCost}.` };
      }
    }
    const taxTotal = totalChoiceToughTax(state, pd.seat, action.choiceIds);
    if (taxTotal > countReadyMana(state, pd.seat)) {
      return { ok: false, state: prevState, error: `Combined Tough tax (${taxTotal} Mana) exceeds ready Mana.` };
    }
    state.actionCount++;
    resolvePendingAnswer(state, action.choiceIds);
    drainEngine(state);
    return { ok: true, state };
  }

  if (state.pending) {
    return { ok: false, state: prevState, error: 'Resolve pending choice first.' };
  }

  if (action.type === 'SETUP_PICK_MANA') {
    if (state.phase !== 'SETUP_MANA' || state.activeSeat !== action.seat) {
      return { ok: false, state: prevState, error: 'Not setup mana pick for this seat.' };
    }
    const p = state.players[action.seat];
    const need = Math.min(3, p.hand.length);
    const unique = new Set(action.uids);
    if (unique.size !== need) {
      return { ok: false, state: prevState, error: `Must select ${need} distinct cards as Mana Orbs.` };
    }
    for (const uid of unique) {
      const idx = p.hand.findIndex((c) => c.uid === uid);
      if (idx < 0) return { ok: false, state: prevState, error: `Card ${uid} not in hand.` };
      const [card] = p.hand.splice(idx, 1);
      p.mana.push({ ...refreshHiddenUid(state, card), exhausted: false });
    }
    state.setupDone[action.seat] = true;
    state.actionCount++;
    emitLog(state, {
      seat: action.seat,
      type: 'SETUP_MANA',
      headline: `Player ${action.seat + 1} Set 3 Mana Orbs`,
      detail: `Player ${action.seat + 1} placed ${need} starting cards into their Mana Zone.`,
      targetSeat: action.seat,
      targetZone: 'mana',
    });

    const opp = otherSeat(action.seat);
    if (!state.setupDone[opp]) {
      state.activeSeat = opp;
    } else {
      // Day 1 skips Morning Expand (already placed 3 Orbs) and goes straight to Noon!
      startNoonPhase(state);
    }
    return { ok: true, state };
  }

  if (action.type === 'EXPAND_MANA') {
    if (state.phase !== 'MORNING_EXPAND' || state.activeSeat !== action.seat) {
      return { ok: false, state: prevState, error: 'Not Morning Expand for this seat.' };
    }
    const p = state.players[action.seat];
    if (action.uid !== null) {
      const idx = p.hand.findIndex((c) => c.uid === action.uid);
      if (idx < 0) return { ok: false, state: prevState, error: 'Card not in hand.' };
      const [card] = p.hand.splice(idx, 1);
      p.mana.push({ ...refreshHiddenUid(state, card), exhausted: false });
      emitLog(state, {
        seat: action.seat,
        type: 'EXPAND_MANA',
        headline: `Player ${action.seat + 1} Expanded Mana (${p.mana.length})`,
        detail: `Added 1 card to Mana Zone (now ${p.mana.length} Mana Orbs).`,
        targetSeat: action.seat,
        targetZone: 'mana',
      });
    } else {
      emitLog(state, {
        seat: action.seat,
        type: 'EXPAND_MANA',
        headline: `Player ${action.seat + 1} Skipped Mana Expand`,
        detail: `Kept full Hand (${p.mana.length} Mana Orbs).`,
      });
    }
    p.expandedThisMorning = true;
    state.actionCount++;
    advanceMorningExpand(state);
    return { ok: true, state };
  }

  if (action.type === 'NIGHT_KEEP') {
    if (state.phase !== 'NIGHT' || state.activeSeat !== action.seat) {
      return { ok: false, state: prevState, error: 'Not Night cleanup for this seat.' };
    }
    const p = state.players[action.seat];
    const keepSet = new Set(action.keepUids);
    if (action.kind === 'reserve') {
      const rLim = reserveLimit(state, action.seat);
      const countable = p.reserve.filter((c) => !getCardEffect(c.cardId).exemptFromReserveLimit);
      if (keepSet.size !== rLim) {
        return { ok: false, state: prevState, error: `Must keep exactly ${rLim} Reserve cards.` };
      }
      const nextReserve: CardInstance[] = [];
      let discarded = 0;
      for (const c of p.reserve) {
        if (getCardEffect(c.cardId).exemptFromReserveLimit || keepSet.has(c.uid)) {
          nextReserve.push(c);
        } else {
          c.boosts = 0;
          c.exhausted = false;
          p.discard.push(c);
          discarded++;
        }
      }
      if (countable.length - discarded !== rLim) {
        return { ok: false, state: prevState, error: 'Invalid Reserve keep UIDs.' };
      }
      p.reserve = nextReserve;
      emitLog(state, {
        seat: action.seat,
        type: 'NIGHT_CLEANUP',
        headline: `Night Reserve Cleanup (${discarded} discarded)`,
        detail: `Player ${action.seat + 1} trimmed Reserve to ${rLim}.`,
        targetSeat: action.seat,
        targetZone: 'reserve',
      });
    } else {
      if (keepSet.size !== 2) {
        return { ok: false, state: prevState, error: 'Must keep exactly 2 Permanents.' };
      }
      const nextLms: CardInstance[] = [];
      let keptLandmarks = 0;
      let discarded = 0;
      for (const c of p.landmarks) {
        const isTrueLandmark = CARD_BY_ID[c.cardId]?.type === 'LANDMARK';
        if (!isTrueLandmark) {
          // Expedition Permanents (Gear) do not count toward the 2-Landmark limit
          nextLms.push(c);
        } else if (keepSet.has(c.uid)) {
          nextLms.push(c);
          keptLandmarks++;
        } else {
          c.counters = 0;
          c.boosts = 0;
          c.exhausted = false;
          c.attachedExpedition = undefined;
          p.discard.push(c);
          discarded++;
        }
      }
      if (keptLandmarks !== 2) return { ok: false, state: prevState, error: 'Invalid Landmark keep UIDs.' };
      p.landmarks = nextLms;
      emitLog(state, {
        seat: action.seat,
        type: 'NIGHT_CLEANUP',
        headline: `Night Landmark Cleanup (${discarded} discarded)`,
        detail: `Player ${action.seat + 1} kept 2 Permanents.`,
        targetSeat: action.seat,
        targetZone: 'landmarks',
      });
    }
    state.actionCount++;
    runNightCleanup(state);
    return { ok: true, state };
  }

  // Afternoon actions
  if (state.phase !== 'AFTERNOON' || state.activeSeat !== action.seat) {
    return { ok: false, state: prevState, error: 'Not your Afternoon turn.' };
  }
  const seat = action.seat;
  const p = state.players[seat];

  if (action.type === 'USE_HERO_ABILITY') {
    if (p.hero.exhausted) return { ok: false, state: prevState, error: 'Hero already exhausted.' };
    const tag = getCardEffect(p.hero.cardId).heroTag;
    state.actionCount++;
    if (tag === 'treyst' && p.hero.counters >= 5) {
      p.hero.exhausted = true;
      emitLog(state, {
        seat,
        type: 'HERO_ABILITY',
        headline: 'Treyst & Rossum: Draw & Reserve',
        detail: 'Exhausted Treyst to draw 1 card and put a card from Hand in Reserve.',
        sourceCardId: p.hero.cardId,
      });
      drawCards(state, seat, 1, p.hero.cardId);
      queueOps(state, [{ op: 'HAND_TO_RESERVE', optional: false }], seat, p.hero.uid, p.hero.cardId);
      drainEngine(state);
      return { ok: true, state };
    }
    if (tag === 'nevenka') {
      const ownChars = allBoardChars(state, seat);
      if (ownChars.length === 0) return { ok: false, state: prevState, error: 'No Character to target.' };
      setPending(state, {
        id: `nevenka-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: 'Nevenka & Blotch — Roll the Die!',
        prompt: 'Target a Character you control, then roll a die (6+: Anchored, 2–5: +1 Boost, 1: Send to Reserve).',
        sourceCardId: p.hero.cardId,
        min: 1,
        max: 1,
        confirmLabel: 'Roll Die!',
        options: ownChars.map(({ card, exp }) => ({
          id: card.uid,
          label: `${cardName(card.cardId)} (${exp})`,
          cardUid: card.uid,
          cardId: card.cardId,
          seat,
          expedition: exp,
          zone: 'expedition',
        })),
        resume: { op: 'RESOLVE_NEVENKA_HERO', seat, sourceCardId: p.hero.cardId },
      });
      return { ok: true, state };
    }
    if (tag === 'arjun') {
      if (p.reserve.length === 0) return { ok: false, state: prevState, error: 'Reserve is empty.' };
      setPending(state, {
        id: `arjun-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: 'Arjun & Spike — Anchor Next Character',
        prompt: 'Discard a card from your Reserve so your next Cost ≤ 3 Character this turn gains Anchored.',
        sourceCardId: p.hero.cardId,
        min: 1,
        max: 1,
        confirmLabel: 'Discard & Activate',
        options: p.reserve.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'reserve',
        })),
        resume: { op: 'RESOLVE_ARJUN_HERO', seat, sourceCardId: p.hero.cardId },
      });
      return { ok: true, state };
    }
    if (tag === 'akesha') {
      if (seat !== state.firstPlayer) return { ok: false, state: prevState, error: 'Only usable as First Player.' };
      p.hero.exhausted = true;
      emitLog(state, {
        seat,
        type: 'AFTER_YOU',
        headline: 'Akesha & Taru: After You!',
        detail: 'Ended turn without passing — Akesha may still play later this Afternoon.',
        sourceCardId: p.hero.cardId,
      });
      finishAfternoonTurn(state, seat);
      return { ok: true, state };
    }
    if (tag === 'lindiwe') {
      const extra = seat === state.firstPlayer ? 0 : 1;
      if (extra > 0 && !spendMana(state, seat, extra)) {
        return { ok: false, state: prevState, error: 'Need 1 ready Mana when second player.' };
      }
      p.hero.exhausted = true;
      emitLog(state, {
        seat,
        type: 'HERO_ABILITY',
        headline: 'Lindiwe & Maw: Summon Maw',
        detail: 'Created a Maw 0/0/0 Companion token in Companion Expedition.',
        sourceCardId: p.hero.cardId,
      });
      createToken(state, seat, 'maw', 'companion', 1, p.hero.cardId);
      drainEngine(state);
      return { ok: true, state };
    }
    return { ok: false, state: prevState, error: 'Hero has no active ability right now.' };
  }

  if (action.type === 'USE_LANDMARK_ABILITY') {
    const lm = p.landmarks.find((c) => c.uid === action.uid);
    if (!lm || lm.exhausted) return { ok: false, state: prevState, error: 'Landmark unavailable.' };
    const tap = getCardEffect(lm.cardId).landmarkTap;
    if (!tap) return { ok: false, state: prevState, error: 'Landmark has no tap ability.' };
    if (tap.manaCost && !spendMana(state, seat, tap.manaCost)) {
      return { ok: false, state: prevState, error: `Need ${tap.manaCost} ready Mana.` };
    }
    lm.exhausted = true;
    state.actionCount++;
    emitLog(state, {
      seat,
      type: 'LANDMARK_ABILITY',
      headline: `${cardName(lm.cardId)} Activated`,
      detail: `Player ${seat + 1} exhausted ${cardName(lm.cardId)}.`,
      sourceCardId: lm.cardId,
      sourceZone: 'landmarks',
    });
    if (tap.sacrificeChar) {
      queueOps(state, [{ op: 'SACRIFICE_OWN_CHAR', thenOps: tap.ops }], seat, lm.uid, lm.cardId);
    } else {
      queueOps(state, tap.ops, seat, lm.uid, lm.cardId);
    }
    drainEngine(state);
    return { ok: true, state };
  }

  if (action.type === 'USE_RESERVE_SUPPORT') {
    const idx = p.reserve.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return { ok: false, state: prevState, error: 'Card not in Reserve.' };
    const card = p.reserve[idx];
    if (card.exhausted) return { ok: false, state: prevState, error: 'Exhausted Reserve card has no Support.' };
    const spec = getCardEffect(card.cardId);
    if (!spec.supportEcho) return { ok: false, state: prevState, error: 'Card has no Support ability.' };
    p.reserve.splice(idx, 1);
    card.boosts = 0;
    p.discard.push(card);
    notifyReserveLeftAfternoon(state, seat);
    state.actionCount++;
    emitLog(state, {
      seat,
      type: 'RESERVE_SUPPORT',
      headline: `Support {R}: ${cardName(card.cardId)}`,
      detail: `Discarded ${cardName(card.cardId)} from Reserve to trigger its Support ability.`,
      sourceCardId: card.cardId,
      sourceZone: 'reserve',
    });
    queueOps(state, spec.supportEcho, seat, card.uid, card.cardId);
    drainEngine(state);
    return { ok: true, state };
  }

  if (action.type === 'PASS_TURN') {
    p.passed = true;
    state.actionCount++;
    emitLog(state, {
      seat,
      type: 'PASS',
      headline: `Player ${seat + 1} Passed`,
      detail: `Player ${seat + 1} passed for the remainder of Afternoon.`,
    });
    finishAfternoonTurn(state, seat);
    return { ok: true, state };
  }

  if (action.type === 'PLAY_CARD') {
    const reason = whyNot(state, seat, action.uid, action.from, Boolean(action.useScout));
    if (reason) return { ok: false, state: prevState, error: reason };

    const zone = action.from === 'hand' ? p.hand : p.reserve;
    const idx = zone.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return { ok: false, state: prevState, error: 'Card not found.' };
    const card = zone[idx];
    const def = CARD_BY_ID[card.cardId];
    const spec = getCardEffect(card.cardId);
    const useDiscount = Boolean(action.discardReserveForDiscountUid && spec.optionalReserveDiscardDiscount);
    const cost = effectiveCost(state, seat, card, action.from, Boolean(action.useScout), useDiscount);

    if (countReadyMana(state, seat) < cost) {
      return { ok: false, state: prevState, error: `Need ${cost} ready Mana.` };
    }

    // Pay optional Reserve discard discount (Paint Prison)
    if (useDiscount && action.discardReserveForDiscountUid) {
      const rIdx = p.reserve.findIndex((c) => c.uid === action.discardReserveForDiscountUid && c.uid !== card.uid);
      if (rIdx < 0) return { ok: false, state: prevState, error: 'Discount Reserve card not found.' };
      const [disc] = p.reserve.splice(rIdx, 1);
      disc.boosts = 0;
      disc.exhausted = false;
      p.discard.push(disc);
      notifyReserveLeftAfternoon(state, seat);
    }

    // Re-find card index in case Reserve shifted
    const curZone = action.from === 'hand' ? p.hand : p.reserve;
    const curIdx = curZone.findIndex((c) => c.uid === action.uid);
    const [played] = curZone.splice(curIdx, 1);
    spendMana(state, seat, cost);
    state.actionCount++;

    if (action.from === 'reserve') {
      notifyReserveLeftAfternoon(state, seat);
    }

    // Consume cost-discount turnMods that applied
    const remainingMods = [];
    for (const m of p.turnMods) {
      if (m.kind === 'NEXT_CARD_DISCOUNT') continue;
      if (m.kind === 'NEXT_PERM_DISCOUNT' && (def.type === 'LANDMARK' || def.type === 'EXPEDITION_PERMANENT')) continue;
      if (m.kind === 'NEXT_SPELL_DISCOUNT' && def.type === 'SPELL') continue;
      remainingMods.push(m);
    }
    p.turnMods = remainingMods;

    const exp: ExpeditionKind = action.expedition ?? 'hero';

    if (def.type === 'CHARACTER') {
      played.exhausted = false;
      played.statuses = [];
      if (action.from === 'reserve') {
        played.statuses.push('fleeting');
      }
      p.expeditions[exp].push(played);
      p.charactersPlayedThisAfternoon++;

      emitLog(state, {
        seat,
        type: 'PLAY_CARD',
        headline: `${action.useScout ? 'Scout! ' : ''}Played ${def.name} (${cost} Mana)`,
        detail: `Deployed ${def.name} (${def.forest}/${def.mountain}/${def.water}) from ${action.from} into ${exp === 'hero' ? 'Hero' : 'Companion'} Expedition${action.from === 'reserve' ? ' [Fleeting]' : ''}.`,
        sourceCardId: played.cardId,
        sourceUid: played.uid,
        sourceZone: action.from,
        targetSeat: seat,
        targetZone: 'expedition',
        targetExpedition: exp,
      });

      // Apply character play turnMods (boost / anchor / forest boost)
      const nextMods = [];
      for (const m of p.turnMods) {
        if (m.kind === 'NEXT_CHAR_BOOST') {
          addBoosts(state, seat, played, m.amount, played.cardId, exp);
        } else if (m.kind === 'NEXT_CHAR_ANCHOR_MAX3' && def.handCost <= 3) {
          addStatus(state, seat, played, 'anchored', p.hero.cardId, exp);
        } else if (m.kind === 'NEXT_CHAR_FOREST_BOOST' && isExpeditionInTerrain(state, seat, exp, 'forest')) {
          addBoosts(state, seat, played, m.amount, played.cardId, exp);
        } else {
          nextMods.push(m);
        }
      }
      p.turnMods = nextMods;

      // Hero triggers on Character played
      const heroTag = getCardEffect(p.hero.cardId).heroTag;
      if (heroTag === 'teija' && p.charactersPlayedThisAfternoon === 1) {
        addBoosts(state, seat, played, 1, p.hero.cardId, exp);
      }
      if (heroTag === 'waru' && def.subtypes.includes('Bureaucrat')) {
        addStatus(state, seat, played, 'asleep', p.hero.cardId, exp);
      }
      if (heroTag === 'atsadi' && def.handCost >= p.hero.counters) {
        p.hero.counters++;
        emitLog(state, {
          seat,
          type: 'TRIGGER',
          headline: `Atsadi & Surge: Draw 1 (Heroism ${p.hero.counters})`,
          detail: `${def.name} triggered Atsadi — drew a card and gained 1 Heroism counter.`,
          sourceCardId: p.hero.cardId,
        });
        drawCards(state, seat, 1, p.hero.cardId);
      }
      if (heroTag === 'auraq' && hasZeroBaseStat(played.cardId)) {
        p.hero.counters++;
        emitLog(state, {
          seat,
          type: 'TRIGGER',
          headline: `Auraq Performance (${p.hero.counters}/5)`,
          detail: `${def.name} has a 0 base stat — Auraq gained 1 Performance counter.`,
          sourceCardId: p.hero.cardId,
          value: p.hero.counters,
        });
      }

      // Haven, Bravos Bastion: Your Characters have "{R} I gain 1 boost"
      if (action.from === 'reserve') {
        for (const lm of p.landmarks) {
          const bonus = getCardEffect(lm.cardId).allCharsFromReserveBoost;
          if (bonus) addBoosts(state, seat, played, bonus, lm.cardId, exp);
        }
      }

      onCharacterJoinedExpedition(state, seat, played, exp, false);

      // Card triggers: {J}, {H}, {R}, plus Scout "[h] Send me to Reserve"
      const opsToQueue = [];
      if (spec.onPlay) opsToQueue.push(...spec.onPlay);
      if (action.from === 'hand' && spec.onHand) opsToQueue.push(...spec.onHand);
      if (action.from === 'reserve' && spec.onReserve) opsToQueue.push(...spec.onReserve);
      if (action.useScout) opsToQueue.push({ op: 'SEND_SELF_TO_RESERVE' as const });

      queueOps(state, opsToQueue, seat, played.uid, played.cardId, exp);
      state.continuations.push({ op: 'ENGINE_FINISH_AFTERNOON_TURN', seat });
      drainEngine(state);
      return { ok: true, state };
    }

    if (def.type === 'LANDMARK' || def.type === 'EXPEDITION_PERMANENT') {
      played.exhausted = false;
      played.statuses = [];
      if (def.type === 'EXPEDITION_PERMANENT' && action.from === 'reserve') {
        played.statuses.push('fleeting');
      }
      played.attachedExpedition = def.type === 'EXPEDITION_PERMANENT' ? exp : undefined;
      p.landmarks.push(played);

      emitLog(state, {
        seat,
        type: 'PLAY_CARD',
        headline: `Played ${def.name} (${cost} Mana)`,
        detail: `Deployed ${def.type === 'EXPEDITION_PERMANENT' ? `Gear in ${exp} Expedition` : 'Landmark'} (${def.name}).`,
        sourceCardId: played.cardId,
        sourceUid: played.uid,
        sourceZone: action.from,
        targetSeat: seat,
        targetZone: 'landmarks',
        targetExpedition: played.attachedExpedition,
      });

      // Sierra & Oddball: When you play a Permanent with Hand Cost >= 3 — You may exhaust me to create a Brassbug
      if (getCardEffect(p.hero.cardId).heroTag === 'sierra' && def.handCost >= 3 && !p.hero.exhausted) {
        state.continuations.push({ op: 'SIERRA_TRIGGER', seat, sourceUid: p.hero.uid, sourceCardId: p.hero.cardId });
      }

      const opsToQueue = [];
      if (spec.onPlay) opsToQueue.push(...spec.onPlay);
      if (action.from === 'hand' && spec.onHand) opsToQueue.push(...spec.onHand);
      if (action.from === 'reserve' && spec.onReserve) opsToQueue.push(...spec.onReserve);
      queueOps(state, opsToQueue, seat, played.uid, played.cardId, played.attachedExpedition);
      state.continuations.push({ op: 'ENGINE_FINISH_AFTERNOON_TURN', seat });
      drainEngine(state);
      return { ok: true, state };
    }

    if (def.type === 'SPELL') {
      p.spellsPlayedThisDay++;
      emitLog(state, {
        seat,
        type: 'PLAY_CARD',
        headline: `Cast ${def.name} (${cost} Mana)`,
        detail: `Player ${seat + 1} cast ${def.name} from ${action.from}.`,
        sourceCardId: played.cardId,
        sourceUid: played.uid,
        sourceZone: action.from,
      });

      if (spec.onSpell) {
        queueOps(state, spec.onSpell, seat, played.uid, played.cardId);
      }
      state.continuations.push({
        op: 'ENGINE_SPELL_FINISH',
        seat,
        sourceUid: played.uid,
        sourceCardId: played.cardId,
        data: { card: played, from: action.from },
      });
      state.continuations.push({ op: 'ENGINE_FINISH_AFTERNOON_TURN', seat });
      drainEngine(state);
      return { ok: true, state };
    }

    return { ok: false, state: prevState, error: 'Unsupported card type.' };
  }

  return { ok: false, state: prevState, error: 'Unknown action.' };
}

/** Hidden-information projection for a given seat (Rule / Dead of Winter + Weiss Forge M3.5 lesson) */
export function view(state: GameState, seat: Seat): GameState {
  const v = cloneState(state);
  v.seed = 0;
  v.rngState = 0;
  const opp = otherSeat(seat);

  // Mask opponent hand cards & both decks & both mana orbs (face-down)
  v.players[opp].hand = v.players[opp].hand.map((_, idx) => ({
    uid: `hidden-opp-hand-${idx}`,
    cardId: 'HIDDEN',
    owner: opp,
    boosts: 0,
    statuses: [],
    exhausted: false,
    counters: 0,
    hidden: true,
  }));

  for (const s of [0, 1] as Seat[]) {
    v.players[s].deck = v.players[s].deck.map((_, idx) => ({
      uid: `hidden-deck-${s}-${idx}`,
      cardId: 'HIDDEN',
      owner: s,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
      hidden: true,
    }));
    v.players[s].mana = v.players[s].mana.map((m, idx) => ({
      uid: `hidden-mana-${s}-${idx}`,
      cardId: 'HIDDEN',
      owner: s,
      boosts: 0,
      statuses: [],
      exhausted: m.exhausted,
      counters: 0,
      hidden: true,
    }));
  }

  // Mask unrevealed Tumult regions
  v.regions = v.regions.map((r) =>
    r.revealed
      ? r
      : {
          ...r,
          terrains: [],
          name: 'Unexplored Tumult',
        }
  );

  // Strip opponent pending continuation / hidden revealed data (Weiss Forge M3.5 lesson!)
  if (v.pending && v.pending.seat !== seat) {
    v.pending = {
      ...v.pending,
      options: [],
      resume: { op: 'HIDDEN', seat: v.pending.seat },
    };
  }
  v.continuations = [];
  v.afterRestQueue = [];
  return v;
}

export function makeTrace(
  setup: GameSetup,
  actions: Action[],
  customDecks?: [DeckDef | null, DeckDef | null]
): ReplayTrace {
  return {
    version: 1,
    setup: {
      seed: setup.seed,
      deckIds: [setup.decks[0].id, setup.decks[1].id],
      customDecks,
      firstPlayer: setup.firstPlayer,
    },
    actions,
  };
}

export function replayTrace(trace: ReplayTrace): { ok: boolean; state: GameState; error?: string; failedAt?: number } {
  const d0 = trace.setup.customDecks?.[0] ?? DECK_BY_ID[trace.setup.deckIds[0]];
  const d1 = trace.setup.customDecks?.[1] ?? DECK_BY_ID[trace.setup.deckIds[1]];
  if (!d0 || !d1) {
    throw new Error(`Replay deck not found: ${trace.setup.deckIds.join(', ')}`);
  }
  let state = createGame({
    seed: trace.setup.seed,
    decks: [d0, d1],
    firstPlayer: trace.setup.firstPlayer,
  });
  for (let i = 0; i < trace.actions.length; i++) {
    const res = apply(state, trace.actions[i]);
    if (!res.ok) {
      return { ok: false, state, error: res.error, failedAt: i };
    }
    state = res.state;
  }
  return { ok: true, state };
}
