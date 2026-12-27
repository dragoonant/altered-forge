// Altered Forge — One-Door Rules Math & State Queries
// Every number displayed by the UI or evaluated by the AI comes from this module.
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardEffect } from '../data/effects';
import type { CardInstance, ExpeditionKind, GameState, Seat, Terrain } from './types';

export function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

export function otherExpedition(exp: ExpeditionKind): ExpeditionKind {
  return exp === 'hero' ? 'companion' : 'hero';
}

export function allBoardChars(state: GameState, seat: Seat): { card: CardInstance; exp: ExpeditionKind }[] {
  const p = state.players[seat];
  return [
    ...p.expeditions.hero.map((card) => ({ card, exp: 'hero' as ExpeditionKind })),
    ...p.expeditions.companion.map((card) => ({ card, exp: 'companion' as ExpeditionKind })),
  ];
}

export function findBoardChar(
  state: GameState,
  uid: string
): { seat: Seat; exp: ExpeditionKind; card: CardInstance; index: number } | null {
  for (const seat of [0, 1] as Seat[]) {
    for (const exp of ['hero', 'companion'] as ExpeditionKind[]) {
      const list = state.players[seat].expeditions[exp];
      const idx = list.findIndex((c) => c.uid === uid);
      if (idx >= 0) return { seat, exp, card: list[idx], index: idx };
    }
  }
  return null;
}

export function findLandmark(
  state: GameState,
  uid: string
): { seat: Seat; card: CardInstance; index: number } | null {
  for (const seat of [0, 1] as Seat[]) {
    const idx = state.players[seat].landmarks.findIndex((c) => c.uid === uid);
    if (idx >= 0) return { seat, card: state.players[seat].landmarks[idx], index: idx };
  }
  return null;
}

export function countReadyMana(state: GameState, seat: Seat): number {
  return state.players[seat].mana.filter((m) => !m.exhausted).length;
}

export function countZeroBaseStats(state: GameState, seat: Seat): number {
  let zeros = 0;
  for (const { card } of allBoardChars(state, seat)) {
    const def = CARD_BY_ID[card.cardId];
    if (!def) continue;
    if (def.forest === 0) zeros++;
    if (def.mountain === 0) zeros++;
    if (def.water === 0) zeros++;
  }
  return zeros;
}

export function hasZeroBaseStat(cardId: string): boolean {
  const def = CARD_BY_ID[cardId];
  if (!def) return false;
  return def.forest === 0 || def.mountain === 0 || def.water === 0;
}

export function effectiveStats(
  _state: GameState,
  _seat: Seat,
  card: CardInstance
): { forest: number; mountain: number; water: number } {
  const def = CARD_BY_ID[card.cardId];
  if (!def) return { forest: 0, mountain: 0, water: 0 };
  const b = card.boosts;
  return {
    forest: Math.max(0, def.forest + b),
    mountain: Math.max(0, def.mountain + b),
    water: Math.max(0, def.water + b),
  };
}

export function isGigantic(card: CardInstance): boolean {
  return Boolean(getCardEffect(card.cardId).gigantic);
}

export function isSeasoned(card: CardInstance): boolean {
  return Boolean(getCardEffect(card.cardId).seasoned);
}

export function isDefender(state: GameState, seat: Seat, card: CardInstance): boolean {
  const spec = getCardEffect(card.cardId);
  if (spec.defender) return true;
  if (spec.defenderUnless === 'twoOtherBureaucrats') {
    const others = allBoardChars(state, seat).filter(
      ({ card: c }) => c.uid !== card.uid && CARD_BY_ID[c.cardId]?.subtypes.includes('Bureaucrat')
    ).length;
    return others < 2;
  }
  if (spec.defenderUnless === 'eightManaOrbs') {
    return state.players[seat].mana.length < 8;
  }
  // Gulrang & Tocsin: if < 8 Mana Orbs, boosted tokens you control are Defender
  const heroSpec = getCardEffect(state.players[seat].hero.cardId);
  if (heroSpec.heroTag === 'gulrang' && card.isToken && card.boosts > 0 && state.players[seat].mana.length < 8) {
    return true;
  }
  return false;
}

export function expeditionPosition(state: GameState, seat: Seat, exp: ExpeditionKind): number {
  return exp === 'hero' ? state.players[seat].heroPos : state.players[seat].companionPos;
}

/** Progress made (0..7) by seat's expedition */
export function expeditionProgress(state: GameState, seat: Seat, exp: ExpeditionKind): number {
  return exp === 'hero' ? state.players[seat].heroPos : 7 - state.players[seat].companionPos;
}

export function isExpeditionBehind(state: GameState, seat: Seat, exp: ExpeditionKind): boolean {
  const opp = otherSeat(seat);
  return expeditionProgress(state, seat, exp) < expeditionProgress(state, opp, exp);
}

export function isExpeditionBehindOrTied(state: GameState, seat: Seat, exp: ExpeditionKind): boolean {
  const opp = otherSeat(seat);
  return expeditionProgress(state, seat, exp) <= expeditionProgress(state, opp, exp);
}

export function effectiveRegionTerrains(state: GameState, seat: Seat, exp: ExpeditionKind): Terrain[] {
  // Check global Kraken override first (even in Tiebreaker Arena): "All regions are {O} and lose their other terrains."
  for (const s of [0, 1] as Seat[]) {
    if (allBoardChars(state, s).some(({ card }) => getCardEffect(card.cardId).allRegionsWaterOnly)) {
      return ['water'];
    }
  }
  if (state.inArena) return ['forest', 'mountain', 'water'];
  const pos = expeditionPosition(state, seat, exp);
  const slot = state.regions[pos];
  const base = new Set<Terrain>(slot ? slot.terrains : ['forest', 'mountain', 'water']);
  // Check Persephone (character) or Magic Beans (expedition permanent) in ANY expedition currently at this region pos
  let hasForestAdd = false;
  for (const s of [0, 1] as Seat[]) {
    const p = state.players[s];
    for (const e of ['hero', 'companion'] as ExpeditionKind[]) {
      if (expeditionPosition(state, s, e) !== pos) continue;
      if (
        p.expeditions[e].some((c) => getCardEffect(c.cardId).allRegionsForestAdd) ||
        p.landmarks.some((c) => c.attachedExpedition === e && getCardEffect(c.cardId).allRegionsForestAdd)
      ) {
        hasForestAdd = true;
      }
    }
  }
  if (hasForestAdd) base.add('forest');
  return [...base];
}

export function isExpeditionInTerrain(
  state: GameState,
  seat: Seat,
  exp: ExpeditionKind,
  terrain: Terrain
): boolean {
  return effectiveRegionTerrains(state, seat, exp).includes(terrain);
}

export function isEternal(state: GameState, seat: Seat, exp: ExpeditionKind, card: CardInstance): boolean {
  const spec = getCardEffect(card.cardId);
  if (spec.eternal) return true;
  if (spec.eternalInForest && isExpeditionInTerrain(state, seat, exp, 'forest')) return true;
  return false;
}

export function isExpeditionBlockedByDefender(state: GameState, seat: Seat, exp: ExpeditionKind): boolean {
  const chars = state.players[seat].expeditions[exp];
  const anyDef = chars.some((c) => isDefender(state, seat, c));
  if (!anyDef) return false;
  // Sunisa, Dedicated Ensign: "If my Expedition is behind, [Defender] Characters don't prevent it from moving forward."
  const hasSunisa = chars.some((c) => getCardEffect(c.cardId).ignoreDefenderIfBehind);
  if (hasSunisa && isExpeditionBehind(state, seat, exp)) return false;
  return true;
}

export interface ExpeditionTotals {
  forest: number;
  mountain: number;
  water: number;
  hasDefender: boolean;
  activeTerrains: Terrain[];
  willAdvance: boolean;
  winningTerrains: Terrain[];
}

export function rawExpeditionStats(
  state: GameState,
  seat: Seat,
  exp: ExpeditionKind
): { forest: number; mountain: number; water: number } {
  const p = state.players[seat];
  let forest = 0;
  let mountain = 0;
  let water = 0;
  const other = otherExpedition(exp);
  const contributors: CardInstance[] = [
    ...p.expeditions[exp],
    ...p.expeditions[other].filter((c) => isGigantic(c)),
  ];
  for (const c of contributors) {
    if (c.statuses.includes('asleep')) continue;
    const st = effectiveStats(state, seat, c);
    forest += st.forest;
    mountain += st.mountain;
    water += st.water;
  }
  return { forest, mountain, water };
}

export function expeditionTotals(state: GameState, seat: Seat, exp: ExpeditionKind): ExpeditionTotals {
  const my = rawExpeditionStats(state, seat, exp);
  const opp = rawExpeditionStats(state, otherSeat(seat), exp);
  const activeTerrains = effectiveRegionTerrains(state, seat, exp);
  const hasDefender = isExpeditionBlockedByDefender(state, seat, exp);

  const winningTerrains: Terrain[] = [];
  if (!state.inArena && !hasDefender) {
    for (const t of activeTerrains) {
      if (my[t] > 0 && my[t] > opp[t]) winningTerrains.push(t);
    }
  }
  return {
    ...my,
    hasDefender,
    activeTerrains,
    willAdvance: winningTerrains.length > 0,
    winningTerrains,
  };
}

export function arenaTotals(state: GameState, seat: Seat): { forest: number; mountain: number; water: number } {
  // In Arena, sum all characters across both expeditions once (Gigantic does not double-count in Arena per CR)
  let forest = 0;
  let mountain = 0;
  let water = 0;
  for (const { card } of allBoardChars(state, seat)) {
    if (card.statuses.includes('asleep')) continue;
    const st = effectiveStats(state, seat, card);
    forest += st.forest;
    mountain += st.mountain;
    water += st.water;
  }
  return { forest, mountain, water };
}

export function reserveLimit(state: GameState, seat: Seat): number {
  let limit = 2;
  for (const lm of state.players[seat].landmarks) {
    const bonus = getCardEffect(lm.cardId).reserveLimitBonus;
    if (bonus) limit += bonus;
  }
  return limit;
}

export function reserveCountForLimit(state: GameState, seat: Seat): number {
  return state.players[seat].reserve.filter((c) => !getCardEffect(c.cardId).exemptFromReserveLimit).length;
}

export function canPlayExhaustedFromReserve(state: GameState, seat: Seat): boolean {
  return allBoardChars(state, seat).some(({ card }) => getCardEffect(card.cardId).playExhaustedFromReserve);
}

export function toughTax(state: GameState, casterSeat: Seat, targetSeat: Seat, targetCard: CardInstance): number {
  if (casterSeat === targetSeat) return 0;
  let tax = getCardEffect(targetCard.cardId).tough ?? 0;
  // The Spindle, Muna Bastion: Characters you control are [Tough 2] — additive per Altered CR 7.4.6
  const def = CARD_BY_ID[targetCard.cardId];
  if (def && (def.type === 'CHARACTER' || def.type === 'TOKEN')) {
    for (const lm of state.players[targetSeat].landmarks) {
      const ct = getCardEffect(lm.cardId).charactersTough;
      if (ct) tax += ct;
    }
  }
  return tax;
}

export function totalChoiceToughTax(state: GameState, casterSeat: Seat, choiceIds: string[]): number {
  let sum = 0;
  for (const id of choiceIds) {
    const fc = findBoardChar(state, id);
    if (fc) {
      sum += toughTax(state, casterSeat, fc.seat, fc.card);
      continue;
    }
    const fl = findLandmark(state, id);
    if (fl) {
      sum += toughTax(state, casterSeat, fl.seat, fl.card);
    }
  }
  return sum;
}

export function effectiveCost(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  from: 'hand' | 'reserve',
  useScout = false,
  useReserveDiscount = false
): number {
  const def = CARD_BY_ID[card.cardId];
  if (!def) return 99;
  const spec = getCardEffect(card.cardId);

  let cost = useScout && from === 'hand' && spec.scoutCost !== undefined
    ? spec.scoutCost
    : from === 'hand'
      ? def.handCost
      : def.reserveCost;

  // Card self-discounts
  if (spec.costDiscountIfThreeZeros && countZeroBaseStats(state, seat) >= 3) {
    cost -= spec.costDiscountIfThreeZeros;
  }
  if (useReserveDiscount && spec.optionalReserveDiscardDiscount) {
    cost -= spec.optionalReserveDiscardDiscount;
  }

  // Player turn modifiers
  const mods = state.players[seat].turnMods;
  for (const m of mods) {
    if (m.kind === 'NEXT_CARD_DISCOUNT') cost -= m.amount;
    if (m.kind === 'NEXT_PERM_DISCOUNT' && (def.type === 'LANDMARK' || def.type === 'EXPEDITION_PERMANENT')) {
      cost -= m.amount;
    }
    if (m.kind === 'NEXT_SPELL_DISCOUNT' && def.type === 'SPELL') {
      cost -= m.amount;
    }
  }

  // Opponent Robin Hood: Characters your opponents play can't cost less than {2}
  if (def.type === 'CHARACTER') {
    const opp = otherSeat(seat);
    const hasRobin = allBoardChars(state, opp).some(({ card: c }) => (getCardEffect(c.cardId).oppCharsMinCost ?? 0) >= 2);
    if (hasRobin && cost < 2) cost = 2;
  }

  return Math.max(0, cost);
}

export function whyNot(
  state: GameState,
  seat: Seat,
  uid: string,
  from: 'hand' | 'reserve',
  useScout = false
): string | null {
  if (state.winner !== null) return 'Match is over.';
  if (state.pending) return 'Finish the current prompt first.';
  if (state.phase !== 'AFTERNOON') return `Cannot play cards during ${state.phase.replace('_', ' ')}.`;
  if (state.activeSeat !== seat) return "Wait for your turn.";
  const p = state.players[seat];
  if (p.passed) return 'You already passed this Afternoon.';

  const zone = from === 'hand' ? p.hand : p.reserve;
  const card = zone.find((c) => c.uid === uid);
  if (!card) return 'Card is not in that zone.';
  if (from === 'reserve' && card.exhausted && !canPlayExhaustedFromReserve(state, seat)) {
    return 'Exhausted cards in Reserve cannot be played this Day.';
  }
  const spec = getCardEffect(card.cardId);
  if (useScout && (from !== 'hand' || spec.scoutCost === undefined)) {
    return 'This card does not have Scout.';
  }
  if (spec.minManaOrbsToPlay && p.mana.length < spec.minManaOrbsToPlay) {
    return `Requires at least ${spec.minManaOrbsToPlay} Mana Orbs (you have ${p.mana.length}).`;
  }
  const cost = effectiveCost(state, seat, card, from, useScout, false);
  const ready = countReadyMana(state, seat);
  if (cost > ready) {
    // Check optional Reserve discard discount (Paint Prison) — must discard a *different* card in Reserve
    if (spec.optionalReserveDiscardDiscount && p.reserve.some((r) => r.uid !== card.uid)) {
      const discCost = effectiveCost(state, seat, card, from, useScout, true);
      if (discCost <= ready) return null;
    }
    return `Needs ${cost} ready Mana (you have ${ready}).`;
  }
  return null;
}
