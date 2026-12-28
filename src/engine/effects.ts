// Altered Forge — One-Door Card Movement, Triggers, Tokens & Declarative Effect Execution
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardEffect, type EffectOp, type TokenKind } from '../data/effects';
import {
  allBoardChars,
  countReadyMana,
  countZeroBaseStats,
  effectiveStats,
  findBoardChar,
  findLandmark,
  hasZeroBaseStat,
  isExpeditionBehind,
  isExpeditionBehindOrTied,
  isExpeditionInTerrain,
  otherExpedition,
  otherSeat,
  toughTax,
} from './query';
import { randInt, shuffleDeterministic } from './rng';
import type {
  CardInstance,
  ChoiceOption,
  ContinuationFrame,
  ExpeditionKind,
  GameState,
  LogEntry,
  PendingDecision,
  Seat,
  StatusKind,
} from './types';

export const TOKEN_CARD_ID: Record<TokenKind, string> = {
  brassbug: 'ALT_CORE_B_AX_31_C',
  booda: 'ALT_CORE_B_BR_31_C',
  recruit: 'ALT_CORE_B_OR_31_C',
  maw: 'ALT_CORE_B_YZ_31_C',
  dragon_shade: 'ALT_ALIZE_B_NE_02_C',
  mana_moth: 'ALT_ALIZE_B_YZ_47_C',
};

export function mintUid(state: GameState, prefix = 'c'): string {
  const uid = `${prefix}${state.nextUid++}`;
  return uid;
}

/** Mint a fresh UID whenever a card returns from a public zone to hidden Hand or Deck (poke-forge leak fix) */
export function refreshHiddenUid(state: GameState, card: CardInstance): CardInstance {
  return {
    ...card,
    uid: mintUid(state, 'c'),
    boosts: 0,
    statuses: [],
    exhausted: false,
    counters: 0,
    attachedExpedition: undefined,
  };
}

export function emitLog(
  state: GameState,
  entry: Omit<LogEntry, 'id' | 'day' | 'phase'>
): void {
  state.log.push({
    ...entry,
    id: state.nextLogId++,
    day: state.day,
    phase: state.phase,
  });
}

export function cardName(cardId: string): string {
  return CARD_BY_ID[cardId]?.name ?? cardId;
}

export function spendMana(state: GameState, seat: Seat, amount: number): boolean {
  const p = state.players[seat];
  const ready = p.mana.filter((m) => !m.exhausted);
  if (ready.length < amount) return false;
  for (let i = 0; i < amount; i++) {
    ready[i].exhausted = true;
  }
  return true;
}

export function addStatus(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  status: StatusKind,
  sourceCardId?: string,
  exp?: ExpeditionKind
): void {
  if (!card.statuses.includes(status)) {
    card.statuses.push(status);
    emitLog(state, {
      seat,
      type: 'STATUS',
      headline: `${cardName(card.cardId)} gains ${status.toUpperCase()}`,
      detail: `${cardName(card.cardId)} is now ${status}.`,
      sourceCardId: sourceCardId ?? card.cardId,
      targetCardId: card.cardId,
      targetUid: card.uid,
      targetSeat: seat,
      targetZone: 'expedition',
      targetExpedition: exp,
    });

    // Trigger: Ordis Nightwarden — When I gain [[Asleep]] — I gain 1 boost
    if (status === 'asleep') {
      const spec = getCardEffect(card.cardId);
      if (spec.onGainAsleep) {
        queueOps(state, spec.onGainAsleep, seat, card.uid, card.cardId, exp);
      }
    }
    // Trigger: Cuddly Corgi — When a Character you control gains [[Anchored]] — I gain 1 boost
    if (status === 'anchored') {
      for (const { card: ally, exp: allyExp } of allBoardChars(state, seat)) {
        const allySpec = getCardEffect(ally.cardId);
        if (allySpec.onFriendlyAnchor) {
          queueOps(state, allySpec.onFriendlyAnchor, seat, ally.uid, ally.cardId, allyExp);
        }
      }
    }
  }
}

export function removeStatus(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  status: StatusKind,
  sourceCardId?: string,
  exp?: ExpeditionKind
): void {
  const idx = card.statuses.indexOf(status);
  if (idx >= 0) {
    card.statuses.splice(idx, 1);
    emitLog(state, {
      seat,
      type: 'STATUS',
      headline: `${cardName(card.cardId)} loses ${status.toUpperCase()}`,
      detail: `${cardName(card.cardId)} is no longer ${status}.`,
      sourceCardId: sourceCardId ?? card.cardId,
      targetCardId: card.cardId,
      targetUid: card.uid,
      targetSeat: seat,
      targetZone: 'expedition',
      targetExpedition: exp,
    });
  }
}

export function addBoosts(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  amount: number,
  sourceCardId?: string,
  exp?: ExpeditionKind
): void {
  if (amount <= 0) return;
  card.boosts += amount;
  emitLog(state, {
    seat,
    type: 'BOOST',
    headline: `+${amount} Boost → ${cardName(card.cardId)}`,
    detail: `${cardName(card.cardId)} gains +${amount}/+${amount}/+${amount} (now ${card.boosts} boost${card.boosts === 1 ? '' : 's'}).`,
    sourceCardId: sourceCardId ?? card.cardId,
    targetCardId: card.cardId,
    targetUid: card.uid,
    targetSeat: seat,
    targetZone: 'expedition',
    targetExpedition: exp,
    value: amount,
  });

  // Hero Trigger: Basira & Kaizaimon — When a Character you control gains 1+ boosts — You may exhaust me ({T}) to give target Character 1 boost
  const hero = state.players[seat].hero;
  if (
    getCardEffect(hero.cardId).heroTag === 'basira' &&
    !hero.exhausted &&
    sourceCardId !== hero.cardId
  ) {
    state.continuations.unshift({
      op: 'BASIRA_TRIGGER',
      seat,
      sourceUid: hero.uid,
      sourceCardId: hero.cardId,
    });
  }
}

export function drawCards(
  state: GameState,
  seat: Seat,
  count: number,
  sourceCardId?: string,
  isMorning = false
): number {
  const p = state.players[seat];
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (p.deck.length === 0) {
      if (p.discard.length === 0) break;
      const recycled = p.discard.map((c) => refreshHiddenUid(state, c));
      p.discard = [];
      let shuffled: CardInstance[];
      [shuffled, state.rngState] = shuffleDeterministic(recycled, state.rngState);
      p.deck = shuffled;
    }
    const top = p.deck.shift();
    if (!top) break;
    p.hand.push(top);
    drawn++;
  }
  if (drawn > 0) {
    emitLog(state, {
      seat,
      type: isMorning ? 'MORNING_DRAW' : 'DRAW',
      headline: isMorning ? `Morning Draw (${drawn})` : `Drew ${drawn} card${drawn === 1 ? '' : 's'}`,
      detail: `Player ${seat + 1} drew ${drawn} card${drawn === 1 ? '' : 's'}.`,
      sourceCardId,
      targetSeat: seat,
      targetZone: 'hand',
      value: drawn,
    });
    if (!isMorning) {
      triggerOppDrawOrResupply(state, seat);
    }
  }
  return drawn;
}

export function triggerOppDrawOrResupply(state: GameState, actingSeat: Seat): void {
  const opp = otherSeat(actingSeat);
  for (const { card, exp } of allBoardChars(state, opp)) {
    const spec = getCardEffect(card.cardId);
    if (spec.onOppDrawOrResupply) {
      queueOps(state, spec.onOppDrawOrResupply, opp, card.uid, card.cardId, exp);
    }
  }
}

export function doResupply(
  state: GameState,
  seat: Seat,
  exhausted = false,
  sourceCardId?: string
): void {
  const p = state.players[seat];
  // Check The Ouroboros (AX R2): reveal top 2, put 1 in Reserve, discard other
  const hasPickTwo = p.landmarks.some((lm) => getCardEffect(lm.cardId).resupplyPickTwo);
  if (hasPickTwo && !exhausted) {
    const revealed: CardInstance[] = [];
    for (let i = 0; i < 2; i++) {
      if (p.deck.length === 0 && p.discard.length > 0) {
        const recycled = p.discard.map((c) => refreshHiddenUid(state, c));
        p.discard = [];
        [p.deck, state.rngState] = shuffleDeterministic(recycled, state.rngState);
      }
      const c = p.deck.shift();
      if (c) revealed.push(c);
    }
    if (revealed.length === 2) {
      const options: ChoiceOption[] = revealed.map((c) => ({
        id: c.uid,
        label: `Put ${cardName(c.cardId)} in Reserve`,
        cardUid: c.uid,
        cardId: c.cardId,
        seat,
        zone: 'deck',
      }));
      setPending(state, {
        id: `resupply-pick-${state.nextLogId}`,
        seat,
        kind: 'RESUPPLY_PICK',
        title: 'Ouroboros Resupply',
        prompt: 'Choose 1 revealed card to put in Reserve (the other is discarded).',
        sourceCardId: sourceCardId ?? 'ALT_CORE_B_LY_30_R2',
        min: 1,
        max: 1,
        options,
        confirmLabel: 'Put in Reserve',
        resume: {
          op: 'FINISH_RESUPPLY_PICK',
          seat,
          sourceCardId,
          data: { revealed },
        },
      });
      return;
    } else if (revealed.length === 1) {
      putCardInReserve(state, seat, revealed[0], false, sourceCardId, 'deck');
      triggerOppDrawOrResupply(state, seat);
      return;
    }
    return;
  }

  if (p.deck.length === 0 && p.discard.length > 0) {
    const recycled = p.discard.map((c) => refreshHiddenUid(state, c));
    p.discard = [];
    [p.deck, state.rngState] = shuffleDeterministic(recycled, state.rngState);
  }
  const top = p.deck.shift();
  if (!top) return;
  putCardInReserve(state, seat, top, exhausted, sourceCardId, 'deck');
  triggerOppDrawOrResupply(state, seat);
}

export function putCardInReserve(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  exhausted = false,
  sourceCardId?: string,
  fromZone = 'expedition'
): void {
  const owner = card.owner;
  const p = state.players[owner];
  if (card.isToken) return; // Tokens cease to exist when leaving Expedition

  const spec = getCardEffect(card.cardId);
  const keepBoosts = Boolean(spec.seasoned);
  card.boosts = keepBoosts ? card.boosts : 0;
  card.statuses = [];
  card.counters = 0;
  card.attachedExpedition = undefined;
  card.exhausted = exhausted || Boolean(spec.exhaustOnEnterReserve);
  p.reserve.push(card);

  emitLog(state, {
    seat,
    type: fromZone === 'deck' ? 'RESUPPLY' : 'MOVE_CARD',
    headline:
      fromZone === 'deck'
        ? `${exhausted ? 'Exhausted ' : ''}Resupply → ${cardName(card.cardId)}`
        : `${cardName(card.cardId)} → Reserve`,
    detail: `${cardName(card.cardId)} entered Player ${owner + 1}'s Reserve${card.exhausted ? ' (Exhausted)' : ''}.`,
    sourceCardId: sourceCardId ?? card.cardId,
    targetCardId: card.cardId,
    targetUid: card.uid,
    targetSeat: owner,
    targetZone: 'reserve',
  });

  // Ouroboros Inkcaster: When I go to Reserve from the Expedition zone — You may return another card from your Reserve to your hand.
  if (fromZone === 'expedition' && spec.onReserveFromExp) {
    queueOps(state, spec.onReserveFromExp, owner, card.uid, card.cardId);
  }
}

export function removeCardFromBoard(
  state: GameState,
  uid: string,
  destination: 'reserve' | 'discard' | 'hand' | 'top_deck' | 'mana' | 'sacrifice',
  actingSeat: Seat,
  sourceCardId?: string,
  exhaustInReserve = false
): boolean {
  const found = findBoardChar(state, uid);
  if (found) {
    const { seat: owner, exp, card, index } = found;
    const spec = getCardEffect(card.cardId);
    const wasFleeting = card.statuses.includes('fleeting');
    const wasBoosted = card.boosts > 0;
    const p = state.players[owner];

    // Remove from expedition
    p.expeditions[exp].splice(index, 1);

    // Check replacement effects on leaving Expedition: Tiny Jinn / Mighty Jinn (applies to any non-Mana destination!)
    if (destination !== 'mana') {
      if (spec.leaveToManaIfBoosted && wasBoosted) {
        p.mana.push({ ...refreshHiddenUid(state, card), exhausted: true });
        emitLog(state, {
          seat: owner,
          type: 'MOVE_CARD',
          headline: `${cardName(card.cardId)} → Mana Orb`,
          detail: `${cardName(card.cardId)} was Boosted and became an exhausted Mana Orb.`,
          sourceCardId: card.cardId,
          targetCardId: card.cardId,
          targetSeat: owner,
          targetZone: 'mana',
        });
        fireLeaveTriggers(state, owner, exp, card, wasFleeting, destination === 'sacrifice');
        return true;
      }
      if (spec.leaveToManaOptional && !card.isToken) {
        // Queue continuation frame (never overwrite active state.pending when multiple Mighty Jinns leave simultaneously!)
        state.continuations.push({
          op: 'MIGHTY_JINN_PROMPT',
          seat: owner,
          sourceCardId: card.cardId,
          expedition: exp,
          data: { card, destination, wasFleeting, exhaustInReserve },
        });
        fireLeaveTriggers(state, owner, exp, card, wasFleeting, destination === 'sacrifice');
        return true;
      }
    }

    // Sacrifice special case: Moonlight Jellyfish R
    if (destination === 'sacrifice' && spec.onSacrificed && !card.isToken) {
      if (!wasFleeting) {
        putCardInReserve(state, owner, card, false, card.cardId, 'expedition');
      } else {
        card.boosts = 0;
        card.statuses = [];
        card.exhausted = false;
        p.discard.push(card);
        queueOps(state, spec.onSacrificed.fleeting ?? [], owner, card.uid, card.cardId, exp);
      }
      fireLeaveTriggers(state, owner, exp, card, wasFleeting, true);
      return true;
    }

    if (card.isToken) {
      emitLog(state, {
        seat: actingSeat,
        type: 'DISCARD',
        headline: `${cardName(card.cardId)} token removed`,
        detail: `${cardName(card.cardId)} left the Expedition and ceased to exist.`,
        sourceCardId: sourceCardId ?? card.cardId,
        targetCardId: card.cardId,
        targetSeat: owner,
        targetZone: 'discard',
      });
    } else if (destination === 'hand') {
      p.hand.push(refreshHiddenUid(state, card));
      emitLog(state, {
        seat: actingSeat,
        type: 'MOVE_CARD',
        headline: `${cardName(card.cardId)} → Hand`,
        detail: `Returned ${cardName(card.cardId)} to Player ${owner + 1}'s Hand.`,
        sourceCardId: sourceCardId ?? card.cardId,
        targetCardId: card.cardId,
        targetSeat: owner,
        targetZone: 'hand',
      });
    } else if (destination === 'top_deck') {
      p.deck.unshift(refreshHiddenUid(state, card));
      emitLog(state, {
        seat: actingSeat,
        type: 'MOVE_CARD',
        headline: `${cardName(card.cardId)} → Top of Deck`,
        detail: `Put ${cardName(card.cardId)} on top of Player ${owner + 1}'s Deck.`,
        sourceCardId: sourceCardId ?? card.cardId,
        targetCardId: card.cardId,
        targetSeat: owner,
        targetZone: 'deck',
      });
    } else if (destination === 'mana') {
      p.mana.push({ ...refreshHiddenUid(state, card), exhausted: true });
      emitLog(state, {
        seat: actingSeat,
        type: 'MOVE_CARD',
        headline: `${cardName(card.cardId)} → Mana Orb`,
        detail: `Put ${cardName(card.cardId)} into Player ${owner + 1}'s Mana Zone (exhausted).`,
        sourceCardId: sourceCardId ?? card.cardId,
        targetCardId: card.cardId,
        targetSeat: owner,
        targetZone: 'mana',
      });
    } else if (destination === 'reserve' && !wasFleeting) {
      putCardInReserve(state, actingSeat, card, exhaustInReserve, sourceCardId, 'expedition');
    } else {
      // Discard (or Fleeting to Discard)
      card.boosts = 0;
      card.statuses = [];
      card.exhausted = false;
      p.discard.push(card);
      emitLog(state, {
        seat: actingSeat,
        type: 'DISCARD',
        headline:
          destination === 'reserve' && wasFleeting
            ? `${cardName(card.cardId)} (Fleeting) → Discard`
            : `${cardName(card.cardId)} → Discard`,
        detail: `${cardName(card.cardId)} moved to Player ${owner + 1}'s Discard pile.`,
        sourceCardId: sourceCardId ?? card.cardId,
        targetCardId: card.cardId,
        targetSeat: owner,
        targetZone: 'discard',
      });
    }

    fireLeaveTriggers(state, owner, exp, card, wasFleeting, destination === 'sacrifice');
    return true;
  }

  // Check Landmarks / Expedition Permanents
  const lm = findLandmark(state, uid);
  if (lm) {
    const { seat: owner, card, index } = lm;
    const p = state.players[owner];
    p.landmarks.splice(index, 1);
    if (destination === 'hand') {
      p.hand.push(refreshHiddenUid(state, card));
    } else if (destination === 'top_deck') {
      p.deck.unshift(refreshHiddenUid(state, card));
    } else if (destination === 'mana') {
      p.mana.push({ ...refreshHiddenUid(state, card), exhausted: true });
    } else {
      card.counters = 0;
      card.exhausted = false;
      card.attachedExpedition = undefined;
      p.discard.push(card);
    }
    emitLog(state, {
      seat: actingSeat,
      type: destination === 'discard' || destination === 'sacrifice' ? 'DISCARD' : 'MOVE_CARD',
      headline: `${cardName(card.cardId)} → ${destination === 'hand' ? 'Hand' : destination === 'top_deck' ? 'Deck' : destination === 'mana' ? 'Mana' : 'Discard'}`,
      detail: `${cardName(card.cardId)} left Player ${owner + 1}'s Landmark zone.`,
      sourceCardId: sourceCardId ?? card.cardId,
      targetCardId: card.cardId,
      targetSeat: owner,
      targetZone: destination === 'hand' ? 'hand' : destination === 'mana' ? 'mana' : 'discard',
    });
    return true;
  }

  return false;
}

function fireLeaveTriggers(
  state: GameState,
  owner: Seat,
  exp: ExpeditionKind,
  card: CardInstance,
  wasFleeting: boolean,
  wasSacrifice: boolean
): void {
  const spec = getCardEffect(card.cardId);
  if (spec.onLeave) {
    queueOps(state, spec.onLeave, owner, card.uid, card.cardId, exp);
  }
  if (wasFleeting && spec.onLeaveIfFleeting) {
    queueOps(state, spec.onLeaveIfFleeting, owner, card.uid, card.cardId, exp);
  }
  if (wasSacrifice) {
    // Maw token: When you sacrifice a Character — I gain 2 boosts
    for (const { card: ally, exp: allyExp } of allBoardChars(state, owner)) {
      const aSpec = getCardEffect(ally.cardId);
      if (aSpec.onFriendlySacrifice) {
        queueOps(state, aSpec.onFriendlySacrifice, owner, ally.uid, ally.cardId, allyExp);
      }
    }
  }
}

export function createToken(
  state: GameState,
  seat: Seat,
  token: TokenKind,
  exp: ExpeditionKind,
  count = 1,
  sourceCardId?: string
): void {
  const cardId = TOKEN_CARD_ID[token];
  const p = state.players[seat];
  for (let i = 0; i < count; i++) {
    const inst: CardInstance = {
      uid: mintUid(state, 't'),
      cardId,
      owner: seat,
      boosts: 0,
      statuses: [],
      exhausted: false,
      counters: 0,
      isToken: true,
    };
    p.expeditions[exp].push(inst);
    emitLog(state, {
      seat,
      type: 'TOKEN',
      headline: `Created ${cardName(cardId)} Token`,
      detail: `Deployed ${cardName(cardId)} in ${exp === 'hero' ? 'Hero' : 'Companion'} Expedition.`,
      sourceCardId: sourceCardId ?? cardId,
      targetCardId: cardId,
      targetUid: inst.uid,
      targetSeat: seat,
      targetZone: 'expedition',
      targetExpedition: exp,
    });
    onCharacterJoinedExpedition(state, seat, inst, exp, true);
  }
}

export function onCharacterJoinedExpedition(
  state: GameState,
  seat: Seat,
  card: CardInstance,
  exp: ExpeditionKind,
  isToken = false
): void {
  const p = state.players[seat];
  const def = CARD_BY_ID[card.cardId];

  // Gulrang & Tocsin: When you create a token Character — It gains 1 boost
  if (isToken && getCardEffect(p.hero.cardId).heroTag === 'gulrang') {
    addBoosts(state, seat, card, 1, p.hero.cardId, exp);
  }

  // The Monolith, Ordis Bastion: When a Character joins your Expeditions — It gains 1 boost
  for (const lm of p.landmarks) {
    const lmSpec = getCardEffect(lm.cardId);
    if (lmSpec.onFriendlyCharJoin) {
      addBoosts(state, seat, card, 1, lm.cardId, exp);
    }
    if (lmSpec.onFriendlyRobotJoin && def?.subtypes.includes('Robot')) {
      addBoosts(state, seat, card, 1, lm.cardId, exp);
    }
  }
}

function describeOpsShort(ops: EffectOp[]): string {
  if (!ops || ops.length === 0) return 'No effect';
  const o = ops[0];
  switch (o.op) {
    case 'RESUPPLY':
      return o.exhausted ? 'Exhausted Resupply' : 'Resupply';
    case 'SABOTAGE':
      return 'Sabotage';
    case 'DRAW':
      return `Draw ${o.count}`;
    case 'BOOST_SELF':
      return `+${o.amount} Boost${o.amount > 1 ? 's' : ''}`;
    case 'SELF_STATUS':
      return o.status[0].toUpperCase() + o.status.slice(1);
    default:
      return o.op.replace(/_/g, ' ').toLowerCase();
  }
}

export function rollDicePool(state: GameState, seat: Seat, sourceCardId?: string): number[] {
  const p = state.players[seat];
  const extraCount = p.landmarks.filter((lm) => getCardEffect(lm.cardId).extraDieKeepBest).length;
  const rolls: number[] = [];
  for (let i = 0; i < 1 + extraCount; i++) {
    let r: number;
    [r, state.rngState] = randInt(state.rngState, 6);
    rolls.push(r + 1);
  }
  // Trigger Lakshmi & Kadigiran Mage-Dancer (LY R2): When you roll one or more dice — I gain 1 boost
  for (const { card, exp } of allBoardChars(state, seat)) {
    const spec = getCardEffect(card.cardId);
    if (spec.onFriendlyDieRoll) {
      addBoosts(state, seat, card, 1, card.cardId, exp);
    }
  }
  if (rolls.length === 1) {
    emitLog(state, {
      seat,
      type: 'DIE_ROLL',
      headline: `Die Roll: ${rolls[0]}`,
      detail: `Player ${seat + 1} rolled a ${rolls[0]}.`,
      sourceCardId,
      value: rolls[0],
    });
  }
  return rolls;
}

export function rollDie(state: GameState, seat: Seat, sourceCardId?: string): number {
  const rolls = rollDicePool(state, seat, sourceCardId);
  const final = Math.max(...rolls);
  if (rolls.length > 1) {
    emitLog(state, {
      seat,
      type: 'DIE_ROLL',
      headline: `Die Roll: ${final} (Ouroboros: ${rolls.join(', ')})`,
      detail: `Rolled ${rolls.join(', ')} via The Ouroboros, keeping ${final}.`,
      sourceCardId,
      value: final,
    });
  }
  return final;
}

export function setPending(state: GameState, pending: PendingDecision): void {
  state.pending = pending;
}

export function queueOps(
  state: GameState,
  ops: EffectOp[],
  seat: Seat,
  sourceUid?: string,
  sourceCardId?: string,
  expedition?: ExpeditionKind
): void {
  if (!ops || ops.length === 0) return;
  // Push onto front of continuation stack so nested ops resolve in exact LIFO/FIFO order
  const frames: ContinuationFrame[] = ops.map((op) => ({
    op: 'RUN_EFFECT_OP',
    seat,
    sourceUid,
    sourceCardId,
    expedition,
    data: { effectOp: op },
  }));
  state.continuations.unshift(...frames);
}

export function notifyReserveLeftAfternoon(state: GameState, seat: Seat): void {
  if (state.phase !== 'AFTERNOON') return;
  const hero = state.players[seat].hero;
  if (getCardEffect(hero.cardId).heroTag === 'treyst' && hero.counters < 5) {
    hero.counters++;
    emitLog(state, {
      seat,
      type: 'TRIGGER',
      headline: `Treyst Scrap (${hero.counters}/5)`,
      detail: `Treyst & Rossum gained 1 Scrap counter (${hero.counters}/5).`,
      sourceCardId: hero.cardId,
      value: hero.counters,
    });
  }
}

/** Drain continuations until either a PendingDecision is created or the stack is empty */
export function drainContinuations(
  state: GameState,
  onEngineHook?: (state: GameState, frame: ContinuationFrame) => void
): void {
  let guard = 0;
  while (!state.pending && state.continuations.length > 0 && guard < 200) {
    guard++;
    const frame = state.continuations.shift()!;
    if (frame.op.startsWith('ENGINE_') && onEngineHook) {
      onEngineHook(state, frame);
      continue;
    }
    if (handleSpecialContinuation(state, frame)) continue;
    executeContinuationFrame(state, frame);
  }
}

function getEligibleChars(
  state: GameState,
  casterSeat: Seat,
  filter?: {
    maxHandCost?: number; // positive = <= N, negative = >= |N|
    maxEveryStat?: number;
    otherUid?: string;
    inForest?: boolean;
    sameExp?: { seat: Seat; exp: ExpeditionKind };
    friendlyOnly?: boolean;
    statusOnly?: boolean;
  }
): { seat: Seat; exp: ExpeditionKind; card: CardInstance; tax: number }[] {
  const ready = countReadyMana(state, casterSeat);
  const res: { seat: Seat; exp: ExpeditionKind; card: CardInstance; tax: number }[] = [];
  for (const s of [0, 1] as Seat[]) {
    if (filter?.friendlyOnly && s !== casterSeat) continue;
    for (const exp of ['hero', 'companion'] as ExpeditionKind[]) {
      if (filter?.sameExp && (s !== filter.sameExp.seat || exp !== filter.sameExp.exp)) continue;
      for (const card of state.players[s].expeditions[exp]) {
        if (filter?.otherUid && card.uid === filter.otherUid) continue;
        const def = CARD_BY_ID[card.cardId];
        if (!def) continue;
        if (filter?.maxHandCost !== undefined) {
          if (filter.maxHandCost >= 0 && def.handCost > filter.maxHandCost) continue;
          if (filter.maxHandCost < 0 && def.handCost < Math.abs(filter.maxHandCost)) continue;
        }
        if (filter?.maxEveryStat !== undefined) {
          const st = effectiveStats(state, s, card);
          if (st.forest > filter.maxEveryStat || st.mountain > filter.maxEveryStat || st.water > filter.maxEveryStat) {
            continue;
          }
        }
        if (filter?.inForest && !isExpeditionInTerrain(state, s, exp, 'forest')) continue;
        if (filter?.statusOnly && card.statuses.length === 0) continue;
        const tax = toughTax(state, casterSeat, s, card);
        if (tax > ready) continue;
        res.push({ seat: s, exp, card, tax });
      }
    }
  }
  return res;
}

function getEligiblePerms(
  state: GameState,
  casterSeat: Seat,
  maxHandCost?: number,
  friendlyOnly = false
): { seat: Seat; card: CardInstance; tax: number }[] {
  const ready = countReadyMana(state, casterSeat);
  const res: { seat: Seat; card: CardInstance; tax: number }[] = [];
  for (const s of [0, 1] as Seat[]) {
    if (friendlyOnly && s !== casterSeat) continue;
    for (const card of state.players[s].landmarks) {
      const def = CARD_BY_ID[card.cardId];
      if (!def) continue;
      if (maxHandCost !== undefined) {
        if (maxHandCost >= 0 && def.handCost > maxHandCost) continue;
        if (maxHandCost < 0 && def.handCost < Math.abs(maxHandCost)) continue;
      }
      const tax = toughTax(state, casterSeat, s, card);
      if (tax > ready) continue;
      res.push({ seat: s, card, tax });
    }
  }
  return res;
}

function executeContinuationFrame(state: GameState, frame: ContinuationFrame): void {
  const seat = frame.seat;
  const p = state.players[seat];

  if (frame.op === 'MIGHTY_JINN_PROMPT') {
    const card = frame.data?.card as CardInstance;
    const destination = String(frame.data?.destination ?? 'reserve');
    const wasFleeting = Boolean(frame.data?.wasFleeting);
    const exhaustInReserve = Boolean(frame.data?.exhaustInReserve);
    const fallbackLabel =
      destination === 'hand'
        ? 'Return to Hand'
        : destination === 'top_deck'
          ? 'Put on Top of Deck'
          : destination === 'reserve' && !wasFleeting
            ? 'Send to Reserve'
            : 'Send to Discard';
    setPending(state, {
      id: `jinn-mana-${state.nextLogId}`,
      seat,
      kind: 'YES_NO',
      title: 'Mighty Jinn — Mana Zone?',
      prompt: `Put ${cardName(card.cardId)} into your Mana Zone as an exhausted Mana Orb instead of ${fallbackLabel}?`,
      sourceCardId: card.cardId,
      min: 1,
      max: 1,
      options: [
        { id: 'yes', label: 'Put in Mana Zone (Exhausted Orb)' },
        { id: 'no', label: fallbackLabel },
      ],
      confirmLabel: 'Confirm',
      resume: {
        op: 'MIGHTY_JINN_CHOICE',
        seat,
        sourceCardId: card.cardId,
        expedition: frame.expedition,
        data: { card, destination, wasFleeting, exhaustInReserve },
      },
    });
    return;
  }

  if (frame.op === 'BASIRA_TRIGGER') {
    if (p.hero.exhausted) return;
    const targets = getEligibleChars(state, seat);
    if (targets.length === 0) return;
    setPending(state, {
      id: `basira-${state.nextLogId}`,
      seat,
      kind: 'TARGET_CHAR',
      title: 'Basira & Kaizaimon',
      prompt: 'Exhaust Basira & Kaizaimon to give target Character +1 Boost?',
      sourceCardId: p.hero.cardId,
      sourceUid: p.hero.uid,
      min: 0,
      max: 1,
      declineLabel: 'Keep Ready',
      confirmLabel: 'Exhaust & Boost +1',
      options: targets.map((t) => ({
        id: t.card.uid,
        label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
        cardUid: t.card.uid,
        cardId: t.card.cardId,
        seat: t.seat,
        expedition: t.exp,
        zone: 'expedition',
      })),
      resume: { op: 'RESOLVE_BASIRA', seat, sourceCardId: p.hero.cardId },
    });
    return;
  }

  if (frame.op === 'SIERRA_TRIGGER') {
    if (p.hero.exhausted) return;
    setPending(state, {
      id: `sierra-${state.nextLogId}`,
      seat,
      kind: 'TARGET_EXPEDITION',
      title: 'Sierra & Oddball',
      prompt: 'Exhaust Sierra & Oddball to create a Brassbug 2/2/2 token in target Expedition?',
      sourceCardId: p.hero.cardId,
      sourceUid: p.hero.uid,
      min: 0,
      max: 1,
      declineLabel: 'Keep Ready',
      confirmLabel: 'Create Brassbug',
      options: [
        { id: 'hero', label: 'Hero Expedition', expedition: 'hero', seat },
        { id: 'companion', label: 'Companion Expedition', expedition: 'companion', seat },
      ],
      resume: { op: 'RESOLVE_SIERRA', seat, sourceCardId: p.hero.cardId },
    });
    return;
  }

  if (frame.op === 'SUBHASH_NOON') {
    if (countReadyMana(state, seat) < 1 || p.hand.length === 0) return;
    setPending(state, {
      id: `subhash-noon-${state.nextLogId}`,
      seat,
      kind: 'HAND_CARD',
      title: 'Subhash & Marmo (At Noon)',
      prompt: 'Pay 1 Mana and put a card from your Hand into Reserve to create a Brassbug 2/2/2 token?',
      sourceCardId: p.hero.cardId,
      min: 0,
      max: 1,
      declineLabel: 'Skip Noon Ability',
      confirmLabel: 'Pay 1 & Send to Reserve',
      options: p.hand.map((c) => ({
        id: c.uid,
        label: cardName(c.cardId),
        cardUid: c.uid,
        cardId: c.cardId,
        seat,
        zone: 'hand',
      })),
      resume: { op: 'RESOLVE_SUBHASH_HAND', seat, sourceCardId: p.hero.cardId },
    });
    return;
  }

  if (frame.op === 'AURAQ_NOON') {
    if (p.hero.counters < 5) return;
    setPending(state, {
      id: `auraq-noon-${state.nextLogId}`,
      seat,
      kind: 'YES_NO',
      title: 'Auraq & Kibble (At Noon)',
      prompt: 'Spend 5 Performance counters to reveal the top card of your deck and play it for free (or put it in Hand)?',
      sourceCardId: p.hero.cardId,
      min: 1,
      max: 1,
      options: [
        { id: 'yes', label: 'Spend 5 Performance Counters' },
        { id: 'no', label: 'Keep Counters' },
      ],
      confirmLabel: 'Confirm',
      resume: { op: 'RESOLVE_AURAQ_SPEND', seat, sourceCardId: p.hero.cardId },
    });
    return;
  }

  if (frame.op === 'AFANAS_TRIGGER') {
    const ownChars = getEligibleChars(state, seat, { friendlyOnly: true });
    if (ownChars.length === 0) return;
    setPending(state, {
      id: `afanas-${state.nextLogId}`,
      seat,
      kind: 'TARGET_CHAR',
      title: 'Afanas & Senka',
      prompt: 'Choose a Character you control to gain +1 Boost (Spell cast trigger).',
      sourceCardId: p.hero.cardId,
      min: 1,
      max: 1,
      confirmLabel: 'Boost +1',
      options: ownChars.map((t) => ({
        id: t.card.uid,
        label: `${cardName(t.card.cardId)} (${t.exp})`,
        cardUid: t.card.uid,
        cardId: t.card.cardId,
        seat: t.seat,
        expedition: t.exp,
        zone: 'expedition',
      })),
      resume: { op: 'RESOLVE_BOOST_TARGETS', seat, sourceCardId: p.hero.cardId, data: { amount: 1 } },
    });
    return;
  }

  if (frame.op === 'RIN_FOREST_DRAW') {
    drawCards(state, seat, 1, p.hero.cardId);
    if (p.hand.length > 0) {
      queueOps(state, [{ op: 'HAND_TO_RESERVE', optional: false }], seat, p.hero.uid, p.hero.cardId);
    }
    return;
  }

  if (frame.op === 'RUN_EFFECT_OP') {
    const effectOp = frame.data?.effectOp as EffectOp;
    executeEffectOp(state, effectOp, seat, frame.sourceUid, frame.sourceCardId, frame.expedition);
    return;
  }

  if (frame.op === 'ADVANCE_AFTER_NOON') {
    state.phase = 'AFTERNOON';
    state.activeSeat = state.firstPlayer;
    state.players[0].passed = false;
    state.players[1].passed = false;
    emitLog(state, {
      seat: state.activeSeat,
      type: 'PHASE_CHANGE',
      headline: `Day ${state.day} — Afternoon`,
      detail: `Afternoon begins. Player ${state.activeSeat + 1} acts first.`,
    });
    return;
  }

  if (frame.op === 'AFTER_YOU_HOOK') {
    const oppSeat = otherSeat(seat);
    if (!state.players[oppSeat].passed) {
      state.activeSeat = oppSeat;
    }
    return;
  }
}

function executeEffectOp(
  state: GameState,
  effectOp: EffectOp,
  seat: Seat,
  sourceUid?: string,
  sourceCardId?: string,
  expedition?: ExpeditionKind
): void {
  const p = state.players[seat];
  const opp = otherSeat(seat);
  const srcName = sourceCardId ? cardName(sourceCardId) : 'Ability';

  switch (effectOp.op) {
    case 'DRAW': {
      if (effectOp.target === 'opp') drawCards(state, opp, effectOp.count, sourceCardId);
      else if (effectOp.target === 'both') {
        drawCards(state, seat, effectOp.count, sourceCardId);
        drawCards(state, opp, effectOp.count, sourceCardId);
      } else {
        drawCards(state, seat, effectOp.count, sourceCardId);
      }
      return;
    }
    case 'RESUPPLY': {
      if (effectOp.ifControlsToken) {
        if (!allBoardChars(state, seat).some(({ card }) => card.isToken)) return;
      }
      const n = effectOp.count ?? 1;
      for (let i = 0; i < n; i++) {
        if (state.pending) {
          // Queue remaining resupplies after current pick
          state.continuations.unshift({
            op: 'RUN_EFFECT_OP',
            seat,
            sourceUid,
            sourceCardId,
            expedition,
            data: { effectOp: { op: 'RESUPPLY', count: n - i, exhausted: effectOp.exhausted } },
          });
          return;
        }
        doResupply(state, seat, Boolean(effectOp.exhausted), sourceCardId);
      }
      return;
    }
    case 'SABOTAGE': {
      if (effectOp.afterRest) {
        state.afterRestQueue.push({
          op: 'RUN_EFFECT_OP',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { effectOp: { op: 'SABOTAGE', afterRest: false } },
        });
        return;
      }
      const targets: ChoiceOption[] = [];
      for (const s of [opp, seat] as Seat[]) {
        for (const c of state.players[s].reserve) {
          targets.push({
            id: c.uid,
            label: `${cardName(c.cardId)} (${s === opp ? "Opponent's Reserve" : 'Your Reserve'})`,
            cardUid: c.uid,
            cardId: c.cardId,
            seat: s,
            zone: 'reserve',
          });
        }
      }
      if (targets.length === 0) return;
      setPending(state, {
        id: `sabotage-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Sabotage`,
        prompt: 'Choose up to 1 card in a Reserve to discard.',
        sourceCardId,
        sourceUid,
        min: 0,
        max: 1,
        declineLabel: 'Decline Sabotage',
        confirmLabel: 'Discard from Reserve',
        options: targets,
        resume: { op: 'RESOLVE_SABOTAGE', seat, sourceCardId },
      });
      return;
    }
    case 'HAND_TO_RESERVE': {
      if (p.hand.length === 0) return;
      setPending(state, {
        id: `h2r-${state.nextLogId}`,
        seat,
        kind: 'HAND_CARD',
        title: `${srcName} — Hand to Reserve`,
        prompt: effectOp.drawIfDone
          ? 'Put a card from your Hand into Reserve to draw a card?'
          : 'Choose a card from your Hand to put in Reserve.',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Put in Reserve',
        options: p.hand.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'hand',
        })),
        resume: {
          op: 'RESOLVE_HAND_TO_RESERVE',
          seat,
          sourceCardId,
          data: { drawIfDone: Boolean(effectOp.drawIfDone) },
        },
      });
      return;
    }
    case 'RESERVE_TO_HAND': {
      const cands = p.reserve.filter((c) => {
        if (effectOp.otherOnly && c.uid === sourceUid) return false;
        if (effectOp.spellsOnly && CARD_BY_ID[c.cardId]?.type !== 'SPELL') return false;
        return true;
      });
      if (cands.length === 0) return;
      setPending(state, {
        id: `r2h-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Return to Hand`,
        prompt: 'Choose a card in your Reserve to return to your Hand.',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Return to Hand',
        options: cands.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'reserve',
        })),
        resume: { op: 'RESOLVE_RESERVE_TO_HAND', seat, sourceCardId },
      });
      return;
    }
    case 'RESERVE_DISCARD_DRAW': {
      if (p.reserve.length === 0) return;
      setPending(state, {
        id: `rdd-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Discard & Draw`,
        prompt: 'Discard a card from your Reserve to draw a card?',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Discard & Draw 1',
        options: p.reserve.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'reserve',
        })),
        resume: { op: 'RESOLVE_RESERVE_DISCARD_DRAW', seat, sourceCardId },
      });
      return;
    }
    case 'RESERVE_DISCARD_SPELL_BOOST_SELF': {
      const spells = p.reserve.filter((c) => CARD_BY_ID[c.cardId]?.type === 'SPELL');
      if (spells.length === 0 || !sourceUid) return;
      setPending(state, {
        id: `rdsb-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Discard Spell for Boost`,
        prompt: `Discard a Spell from your Reserve to give ${srcName} +${effectOp.amount} Boost?`,
        sourceCardId,
        sourceUid,
        min: 0,
        max: 1,
        declineLabel: 'Skip',
        confirmLabel: `Discard & Gain +${effectOp.amount} Boost`,
        options: spells.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'reserve',
        })),
        resume: {
          op: 'RESOLVE_RESERVE_DISCARD_BOOST_SELF',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { amount: effectOp.amount },
        },
      });
      return;
    }
    case 'RESERVE_TO_MANA': {
      if (p.reserve.length === 0) return;
      setPending(state, {
        id: `r2m-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Reserve to Mana`,
        prompt: 'Put a card from your Reserve into your Mana Zone as an exhausted Mana Orb?',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Add Mana Orb',
        options: p.reserve.map((c) => ({
          id: c.uid,
          label: cardName(c.cardId),
          cardUid: c.uid,
          cardId: c.cardId,
          seat,
          zone: 'reserve',
        })),
        resume: { op: 'RESOLVE_RESERVE_TO_MANA', seat, sourceCardId },
      });
      return;
    }
    case 'TOP_DECK_TO_MANA': {
      const seats: Seat[] = effectOp.target === 'both' ? [seat, opp] : [seat];
      for (const s of seats) {
        const pl = state.players[s];
        if (pl.deck.length === 0 && pl.discard.length > 0) {
          const recycled = pl.discard.map((c) => refreshHiddenUid(state, c));
          pl.discard = [];
          [pl.deck, state.rngState] = shuffleDeterministic(recycled, state.rngState);
        }
        const top = pl.deck.shift();
        if (top) {
          pl.mana.push({ ...refreshHiddenUid(state, top), exhausted: true });
          emitLog(state, {
            seat: s,
            type: 'EXPAND_MANA',
            headline: `Player ${s + 1} gained a Mana Orb`,
            detail: `${srcName} put the top card of Player ${s + 1}'s deck into Mana (exhausted).`,
            sourceCardId,
            targetSeat: s,
            targetZone: 'mana',
          });
        }
      }
      return;
    }
    case 'BOOST_SELF': {
      if (!sourceUid) return;
      const found = findBoardChar(state, sourceUid);
      if (found) addBoosts(state, found.seat, found.card, effectOp.amount, sourceCardId, found.exp);
      return;
    }
    case 'BOOST_SELF_IF': {
      if (!sourceUid) return;
      const found = findBoardChar(state, sourceUid);
      if (!found) return;
      let ok = false;
      if (effectOp.cond === 'twoLandmarks') {
        ok = p.landmarks.filter((lm) => CARD_BY_ID[lm.cardId]?.type === 'LANDMARK').length >= 2;
      }
      else if (effectOp.cond === 'twoPlants') {
        ok = allBoardChars(state, seat).filter(({ card }) => CARD_BY_ID[card.cardId]?.subtypes.includes('Plant')).length >= 2;
      } else if (effectOp.cond === 'twoInReserve') ok = p.reserve.length >= 2;
      else if (effectOp.cond === 'threeZeros') ok = countZeroBaseStats(state, seat) >= 3;
      else if (effectOp.cond === 'threeOtherChars') ok = allBoardChars(state, seat).length - 1 >= 3;
      else if (effectOp.cond === 'behind') ok = isExpeditionBehind(state, seat, found.exp);
      if (ok) {
        addBoosts(state, found.seat, found.card, effectOp.amount, sourceCardId, found.exp);
        if (effectOp.alsoFleeting) addStatus(state, found.seat, found.card, 'fleeting', sourceCardId, found.exp);
      }
      return;
    }
    case 'BOOST_SELF_PER': {
      if (!sourceUid) return;
      const found = findBoardChar(state, sourceUid);
      if (!found) return;
      let n = 0;
      if (effectOp.per === 'allReserves') n = state.players[0].reserve.length + state.players[1].reserve.length;
      else if (effectOp.per === 'boostedFriendly') {
        n = allBoardChars(state, seat).filter(({ card }) => card.boosts > 0).length;
      } else if (effectOp.per === 'manaOrbs') n = p.mana.length;
      else if (effectOp.per === 'oppChars') n = allBoardChars(state, opp).length;
      else if (effectOp.per === 'expeditionsInForest') {
        for (const s of [0, 1] as Seat[]) {
          for (const e of ['hero', 'companion'] as ExpeditionKind[]) {
            if (isExpeditionInTerrain(state, s, e, 'forest')) n++;
          }
        }
      }
      if (n > 0) addBoosts(state, found.seat, found.card, n, sourceCardId, found.exp);
      return;
    }
    case 'BOOST_TARGET_CHAR': {
      const targets = getEligibleChars(state, seat, {
        otherUid: effectOp.otherOnly ? sourceUid : undefined,
        inForest: effectOp.inForest,
        sameExp: effectOp.sameExp && expedition ? { seat, exp: expedition } : undefined,
        friendlyOnly: effectOp.friendlyOnly,
      });
      if (targets.length === 0) return;
      const maxCount = Math.min(effectOp.count ?? 1, targets.length);
      const minCount = effectOp.optional || effectOp.upTo ? 0 : 1;
      setPending(state, {
        id: `boost-tgt-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Boost Character`,
        prompt: `Choose ${minCount === 0 ? 'up to ' : ''}${maxCount} target Character${maxCount > 1 ? 's' : ''} to gain +${effectOp.amount} Boost${effectOp.alsoLoseFleeting ? ' and lose Fleeting' : ''}${effectOp.alsoWake ? ' (wakes if Asleep)' : ''}.`,
        sourceCardId,
        sourceUid,
        min: minCount,
        max: maxCount,
        declineLabel: minCount === 0 ? 'Skip' : undefined,
        confirmLabel: `Boost +${effectOp.amount}`,
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: {
          op: 'RESOLVE_BOOST_TARGETS',
          seat,
          sourceCardId,
          data: {
            amount: effectOp.amount,
            alsoLoseFleeting: Boolean(effectOp.alsoLoseFleeting),
            alsoWake: Boolean(effectOp.alsoWake),
          },
        },
      });
      return;
    }
    case 'BOOST_ALL_FRIENDLY': {
      for (const { card, exp } of allBoardChars(state, seat)) {
        if (effectOp.otherOnly && card.uid === sourceUid) continue;
        if (effectOp.subtype && !CARD_BY_ID[card.cardId]?.subtypes.includes(effectOp.subtype)) continue;
        addBoosts(state, seat, card, effectOp.amount, sourceCardId, exp);
      }
      return;
    }
    case 'SELF_STATUS': {
      if (!sourceUid) return;
      const found = findBoardChar(state, sourceUid);
      if (!found) return;
      if (effectOp.optionalPayMana) {
        if (countReadyMana(state, seat) < effectOp.optionalPayMana) return;
        setPending(state, {
          id: `pay-self-status-${state.nextLogId}`,
          seat,
          kind: 'YES_NO',
          title: `${srcName} — Pay ${effectOp.optionalPayMana} Mana?`,
          prompt: `Pay ${effectOp.optionalPayMana} Mana to give ${srcName} ${effectOp.status.toUpperCase()}?`,
          sourceCardId,
          sourceUid,
          min: 1,
          max: 1,
          options: [
            { id: 'yes', label: `Pay ${effectOp.optionalPayMana} Mana → Gain ${effectOp.status}` },
            { id: 'no', label: 'Decline' },
          ],
          confirmLabel: 'Confirm',
          resume: {
            op: 'RESOLVE_PAY_SELF_STATUS',
            seat,
            sourceUid,
            sourceCardId,
            expedition: found.exp,
            data: { mana: effectOp.optionalPayMana, status: effectOp.status },
          },
        });
        return;
      }
      if (effectOp.remove) removeStatus(state, found.seat, found.card, effectOp.status, sourceCardId, found.exp);
      else addStatus(state, found.seat, found.card, effectOp.status, sourceCardId, found.exp);
      return;
    }
    case 'SELF_FLEETING_TO_BOOST_OTHER': {
      if (!sourceUid) return;
      const targets = getEligibleChars(state, seat, { otherUid: sourceUid });
      if (targets.length === 0) return;
      setPending(state, {
        id: `sfb-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Gain Fleeting to Boost`,
        prompt: `Give ${srcName} Fleeting to give another target Character +${effectOp.amount} Boost?`,
        sourceCardId,
        sourceUid,
        min: 0,
        max: 1,
        declineLabel: 'Decline',
        confirmLabel: `Gain Fleeting & Boost +${effectOp.amount}`,
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: {
          op: 'RESOLVE_SELF_FLEETING_BOOST',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { amount: effectOp.amount },
        },
      });
      return;
    }
    case 'TARGET_CHAR_STATUS': {
      const targets = getEligibleChars(state, seat, {
        maxHandCost: effectOp.maxHandCost,
        otherUid: effectOp.otherOnly ? sourceUid : undefined,
      });
      if (targets.length === 0) return;
      const min = effectOp.optional ? 0 : 1;
      setPending(state, {
        id: `tcs-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — ${effectOp.remove ? 'Remove' : 'Grant'} ${effectOp.status.toUpperCase()}`,
        prompt: `Choose target Character to ${effectOp.remove ? 'lose' : 'gain'} ${effectOp.status}${effectOp.alsoBoost ? ` and gain +${effectOp.alsoBoost} Boost` : ''}.`,
        sourceCardId,
        sourceUid,
        min,
        max: 1,
        declineLabel: min === 0 ? 'Skip' : undefined,
        confirmLabel: 'Confirm Target',
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: {
          op: 'RESOLVE_TARGET_STATUS',
          seat,
          sourceCardId,
          data: { status: effectOp.status, remove: Boolean(effectOp.remove), alsoBoost: effectOp.alsoBoost ?? 0 },
        },
      });
      return;
    }
    case 'EACH_PLAYER_SLEEP_OWN': {
      // Queue opponent's choice after acting seat's choice
      state.continuations.unshift({
        op: 'RUN_EFFECT_OP',
        seat: opp,
        sourceCardId,
        data: { effectOp: { op: 'TARGET_CHAR_STATUS', status: 'asleep', optional: false } },
      });
      // Actually filter to own characters for Hypothermia!
      const myChars = getEligibleChars(state, seat, { friendlyOnly: true });
      const oppChars = getEligibleChars(state, opp, { friendlyOnly: true });
      state.continuations.shift(); // replace with dedicated friendly-only frames
      if (oppChars.length > 0) {
        state.continuations.unshift({ op: 'HYPOTHERMIA_SLEEP', seat: opp, sourceCardId });
      }
      if (myChars.length > 0) {
        state.continuations.unshift({ op: 'HYPOTHERMIA_SLEEP', seat, sourceCardId });
      }
      return;
    }
    case 'SEND_SELF_TO_RESERVE': {
      if (sourceUid) removeCardFromBoard(state, sourceUid, 'reserve', seat, sourceCardId);
      return;
    }
    case 'SEND_TARGET_CHAR_TO_RESERVE': {
      const targets = getEligibleChars(state, seat, {
        maxHandCost: effectOp.maxHandCost,
        maxEveryStat: effectOp.maxEveryStat,
        inForest: effectOp.inForest,
      });
      if (targets.length === 0) return;
      const min = effectOp.optional ? 0 : 1;
      setPending(state, {
        id: `s2r-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Send to Reserve`,
        prompt: `Choose target Character to send to Reserve${effectOp.thenExhaust ? ' and Exhaust' : ''}.`,
        sourceCardId,
        sourceUid,
        min,
        max: 1,
        declineLabel: min === 0 ? 'Skip' : undefined,
        confirmLabel: 'Send to Reserve',
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: {
          op: 'RESOLVE_SEND_TO_RESERVE',
          seat,
          sourceCardId,
          data: { thenExhaust: Boolean(effectOp.thenExhaust) },
        },
      });
      return;
    }
    case 'KRAKENS_WRATH': {
      const targets = getEligibleChars(state, seat, { maxHandCost: effectOp.maxTotalCost });
      if (targets.length === 0) return;
      setPending(state, {
        id: `kw-${state.nextLogId}`,
        seat,
        kind: 'MULTI_TARGET_CHAR',
        title: `${srcName} — Multi-Send to Reserve`,
        prompt: `Choose up to ${effectOp.maxCount} Characters with total Hand Cost ≤ ${effectOp.maxTotalCost} to send to Reserve.`,
        sourceCardId,
        sourceUid,
        min: 0,
        max: Math.min(effectOp.maxCount, targets.length),
        maxTotalHandCost: effectOp.maxTotalCost,
        declineLabel: 'Send None',
        confirmLabel: 'Send Selected to Reserve',
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} [Cost ${CARD_BY_ID[t.card.cardId]?.handCost ?? 0}] (${t.seat === seat ? 'Yours' : 'Foe'})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
          tax: t.tax,
        })),
        resume: { op: 'RESOLVE_SEND_TO_RESERVE', seat, sourceCardId, data: { thenExhaust: false } },
      });
      return;
    }
    case 'BOUNCE_TARGET_TO_HAND': {
      const chars = getEligibleChars(state, seat, { maxHandCost: effectOp.maxHandCost });
      const perms = effectOp.includePerm ? getEligiblePerms(state, seat, effectOp.maxHandCost) : [];
      const opts: ChoiceOption[] = [
        ...chars.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        ...perms.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Your' : 'Foe'} Permanent)`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          zone: 'landmarks',
        })),
      ];
      if (opts.length === 0) return;
      setPending(state, {
        id: `bounce-${state.nextLogId}`,
        seat,
        kind: effectOp.includePerm ? 'TARGET_CHAR_OR_PERM' : 'TARGET_CHAR',
        title: `${srcName} — Return to Hand`,
        prompt: 'Choose target to return to its owner’s Hand.',
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: 'Return to Hand',
        options: opts,
        resume: { op: 'RESOLVE_MOVE_BOARD_TARGET', seat, sourceCardId, data: { dest: 'hand' } },
      });
      return;
    }
    case 'TOP_DECK_TARGET': {
      const chars = getEligibleChars(state, seat);
      const perms = effectOp.includePerm ? getEligiblePerms(state, seat) : [];
      const opts: ChoiceOption[] = [
        ...chars.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        ...perms.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Your' : 'Foe'} Permanent)`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          zone: 'landmarks',
        })),
      ];
      if (opts.length === 0) return;
      setPending(state, {
        id: `topdeck-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR_OR_PERM',
        title: `${srcName} — Return to Top of Deck`,
        prompt: 'Choose target to return to the top of its owner’s Deck.',
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: 'Put on Top of Deck',
        options: opts,
        resume: { op: 'RESOLVE_MOVE_BOARD_TARGET', seat, sourceCardId, data: { dest: 'top_deck' } },
      });
      return;
    }
    case 'TARGET_TO_MANA': {
      const chars = getEligibleChars(state, seat);
      const perms = effectOp.includePerm ? getEligiblePerms(state, seat) : [];
      const opts: ChoiceOption[] = [
        ...chars.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        ...perms.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Your' : 'Foe'} Permanent)`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          zone: 'landmarks',
        })),
      ];
      if (opts.length === 0) return;
      setPending(state, {
        id: `t2m-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR_OR_PERM',
        title: `${srcName} — Mana Reaping`,
        prompt: 'Choose target Character or Permanent to put in its owner’s Mana Zone (exhausted).',
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: 'Move to Mana',
        options: opts,
        resume: { op: 'RESOLVE_MOVE_BOARD_TARGET', seat, sourceCardId, data: { dest: 'mana' } },
      });
      return;
    }
    case 'DISCARD_TARGET': {
      const opts: ChoiceOption[] = [];
      if (effectOp.target === 'char' || effectOp.target === 'charOrPerm' || effectOp.target === 'charOrReserve') {
        for (const t of getEligibleChars(state, seat, { maxHandCost: effectOp.maxHandCost })) {
          opts.push({
            id: t.card.uid,
            label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
            cardUid: t.card.uid,
            cardId: t.card.cardId,
            seat: t.seat,
            expedition: t.exp,
            zone: 'expedition',
          });
        }
      }
      if (effectOp.target === 'statusCharOrPerm') {
        for (const t of getEligibleChars(state, seat, { statusOnly: true })) {
          opts.push({
            id: t.card.uid,
            label: `${cardName(t.card.cardId)} [${t.card.statuses.join('/')}] (${t.seat === seat ? 'Yours' : 'Foe'})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
            cardUid: t.card.uid,
            cardId: t.card.cardId,
            seat: t.seat,
            expedition: t.exp,
            zone: 'expedition',
            tax: t.tax,
          });
        }
      }
      if (effectOp.target === 'perm' || effectOp.target === 'charOrPerm') {
        for (const t of getEligiblePerms(state, seat, effectOp.maxHandCost)) {
          opts.push({
            id: t.card.uid,
            label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Your' : 'Foe'} Permanent)`,
            cardUid: t.card.uid,
            cardId: t.card.cardId,
            seat: t.seat,
            zone: 'landmarks',
          });
        }
      }
      if (effectOp.target === 'charOrReserve') {
        for (const s of [opp, seat] as Seat[]) {
          for (const c of state.players[s].reserve) {
            if (CARD_BY_ID[c.cardId]?.type === 'CHARACTER') {
              opts.push({
                id: `res:${c.uid}`,
                label: `${cardName(c.cardId)} (${s === opp ? 'Foe' : 'Your'} Reserve)`,
                cardUid: c.uid,
                cardId: c.cardId,
                seat: s,
                zone: 'reserve',
              });
            }
          }
        }
      }
      if (opts.length === 0) return;
      const max = effectOp.upTo ? Math.min(effectOp.upTo, opts.length) : 1;
      const min = effectOp.upTo ? 0 : 1;
      setPending(state, {
        id: `disc-tgt-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR_OR_PERM',
        title: `${srcName} — Discard Target`,
        prompt: `Choose ${min === 0 ? 'up to ' : ''}${max} target${max > 1 ? 's' : ''} to discard.`,
        sourceCardId,
        sourceUid,
        min,
        max,
        declineLabel: min === 0 ? 'Skip' : undefined,
        confirmLabel: 'Discard Selected',
        options: opts,
        resume: { op: 'RESOLVE_DISCARD_TARGETS', seat, sourceCardId },
      });
      return;
    }
    case 'CHOOSE_MODE': {
      setPending(state, {
        id: `mode-${state.nextLogId}`,
        seat,
        kind: 'MODE',
        title: `${srcName} — Choose One`,
        prompt: 'Choose which effect to resolve:',
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: 'Choose Mode',
        options: effectOp.modes.map((m, idx) => ({ id: String(idx), label: m.label })),
        resume: { op: 'RESOLVE_MODE', seat, sourceUid, sourceCardId, expedition, data: { modes: effectOp.modes } },
      });
      return;
    }
    case 'SACRIFICE_OWN_CHAR': {
      const count = effectOp.count ?? 1;
      const opts: ChoiceOption[] = [];
      if (effectOp.robotOrPerm) {
        for (const { card, exp } of allBoardChars(state, seat)) {
          if (card.uid === sourceUid) continue;
          if (CARD_BY_ID[card.cardId]?.subtypes.includes('Robot')) {
            opts.push({ id: card.uid, label: `${cardName(card.cardId)} (Robot, ${exp})`, cardUid: card.uid, cardId: card.cardId, seat, expedition: exp, zone: 'expedition' });
          }
        }
        for (const lm of p.landmarks) {
          opts.push({ id: lm.uid, label: `${cardName(lm.cardId)} (Permanent)`, cardUid: lm.uid, cardId: lm.cardId, seat, zone: 'landmarks' });
        }
        if (opts.length === 0) {
          if (effectOp.sacSelfIfNone && sourceUid) {
            removeCardFromBoard(state, sourceUid, 'sacrifice', seat, sourceCardId);
          }
          return;
        }
      } else {
        for (const { card, exp } of allBoardChars(state, seat)) {
          opts.push({ id: card.uid, label: `${cardName(card.cardId)} (${exp})`, cardUid: card.uid, cardId: card.cardId, seat, expedition: exp, zone: 'expedition' });
        }
        if (opts.length === 0) return;
      }
      const need = Math.min(count, opts.length);
      const min = effectOp.optional ? 0 : need;
      setPending(state, {
        id: `sac-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Sacrifice`,
        prompt: `Choose ${min === 0 ? 'up to ' : ''}${need} ${effectOp.robotOrPerm ? 'Robot or Permanent' : `Character${need > 1 ? 's' : ''}`} you control to sacrifice.`,
        sourceCardId,
        sourceUid,
        min,
        max: need,
        declineLabel: min === 0 ? 'Skip Sacrifice' : undefined,
        confirmLabel: 'Sacrifice',
        options: opts,
        resume: {
          op: 'RESOLVE_SACRIFICE',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { thenOps: effectOp.thenOps ?? [] },
        },
      });
      return;
    }
    case 'DISCARD_OWN_MANA_THEN': {
      if (p.mana.length === 0) return;
      // Discard one Mana Orb (prefer exhausted orb first so player keeps ready mana!)
      const exIdx = p.mana.findIndex((m) => m.exhausted);
      const idx = exIdx >= 0 ? exIdx : p.mana.length - 1;
      const [orb] = p.mana.splice(idx, 1);
      orb.exhausted = false;
      p.discard.push(orb);
      emitLog(state, {
        seat,
        type: 'DISCARD',
        headline: `${srcName}: Sacrificed 1 Mana Orb`,
        detail: `Player ${seat + 1} discarded a Mana Orb to fuel ${srcName}.`,
        sourceCardId,
        targetSeat: seat,
        targetZone: 'mana',
      });
      queueOps(state, effectOp.thenOps, seat, sourceUid, sourceCardId, expedition);
      return;
    }
    case 'CREATE_TOKEN': {
      if (effectOp.afterRest) {
        state.afterRestQueue.push({
          op: 'RUN_EFFECT_OP',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { effectOp: { ...effectOp, afterRest: false } },
        });
        return;
      }
      if (effectOp.ifBehind && expedition && !isExpeditionBehind(state, seat, expedition)) return;
      const cnt = effectOp.count ?? 1;
      if (effectOp.payManaOptional) {
        if (countReadyMana(state, seat) < effectOp.payManaOptional) return;
        setPending(state, {
          id: `pay-tok-${state.nextLogId}`,
          seat,
          kind: 'TARGET_EXPEDITION',
          title: `${srcName} — Pay ${effectOp.payManaOptional} Mana for Token?`,
          prompt: `Pay ${effectOp.payManaOptional} Mana to create a ${cardName(TOKEN_CARD_ID[effectOp.token])} token in target Expedition?`,
          sourceCardId,
          sourceUid,
          min: 0,
          max: 1,
          declineLabel: 'Decline',
          confirmLabel: `Pay ${effectOp.payManaOptional} & Create Token`,
          options: [
            { id: 'hero', label: 'Hero Expedition', expedition: 'hero', seat },
            { id: 'companion', label: 'Companion Expedition', expedition: 'companion', seat },
          ],
          resume: {
            op: 'RESOLVE_CREATE_TOKEN_EXP',
            seat,
            sourceCardId,
            data: { token: effectOp.token, count: cnt, payMana: effectOp.payManaOptional },
          },
        });
        return;
      }
      if (effectOp.where === 'same' && expedition) {
        createToken(state, seat, effectOp.token, expedition, cnt, sourceCardId);
      } else if (effectOp.where === 'other' && expedition) {
        createToken(state, seat, effectOp.token, otherExpedition(expedition), cnt, sourceCardId);
      } else if (effectOp.where === 'both') {
        createToken(state, seat, effectOp.token, 'hero', cnt, sourceCardId);
        createToken(state, seat, effectOp.token, 'companion', cnt, sourceCardId);
      } else if (effectOp.where === 'hero') {
        createToken(state, seat, effectOp.token, 'hero', cnt, sourceCardId);
      } else if (effectOp.where === 'companion') {
        createToken(state, seat, effectOp.token, 'companion', cnt, sourceCardId);
      } else if (effectOp.where === 'behindOrTied') {
        if (isExpeditionBehindOrTied(state, seat, 'hero')) createToken(state, seat, effectOp.token, 'hero', cnt, sourceCardId);
        if (isExpeditionBehindOrTied(state, seat, 'companion')) createToken(state, seat, effectOp.token, 'companion', cnt, sourceCardId);
      } else if (effectOp.where === 'distribute') {
        // Open the Gates R: choose split of 4 tokens (4/0, 3/1, 2/2, 1/3, 0/4)
        const splits: ChoiceOption[] = [];
        for (let h = cnt; h >= 0; h--) {
          const c = cnt - h;
          splits.push({ id: `${h}:${c}`, label: `${h} in Hero / ${c} in Companion` });
        }
        setPending(state, {
          id: `dist-tok-${state.nextLogId}`,
          seat,
          kind: 'MODE',
          title: `${srcName} — Distribute ${cnt} Tokens`,
          prompt: `Choose how to distribute ${cnt} ${cardName(TOKEN_CARD_ID[effectOp.token])} tokens:`,
          sourceCardId,
          sourceUid,
          min: 1,
          max: 1,
          confirmLabel: 'Deploy Tokens',
          options: splits,
          resume: { op: 'RESOLVE_DISTRIBUTE_TOKENS', seat, sourceCardId, data: { token: effectOp.token } },
        });
      } else {
        // target Expedition
        setPending(state, {
          id: `tok-exp-${state.nextLogId}`,
          seat,
          kind: 'TARGET_EXPEDITION',
          title: `${srcName} — Create Token`,
          prompt: `Choose which Expedition receives ${cnt} ${cardName(TOKEN_CARD_ID[effectOp.token])} token${cnt > 1 ? 's' : ''}:`,
          sourceCardId,
          sourceUid,
          min: 1,
          max: 1,
          confirmLabel: 'Deploy Token',
          options: [
            { id: 'hero', label: 'Hero Expedition', expedition: 'hero', seat },
            { id: 'companion', label: 'Companion Expedition', expedition: 'companion', seat },
          ],
          resume: {
            op: 'RESOLVE_CREATE_TOKEN_EXP',
            seat,
            sourceCardId,
            data: { token: effectOp.token, count: cnt, payMana: 0 },
          },
        });
      }
      return;
    }
    case 'READY_EXHAUSTED_RESERVE': {
      if (effectOp.all) {
        const ex = p.reserve.filter((c) => c.exhausted);
        if (ex.length === 0) return;
        for (const c of ex) c.exhausted = false;
        emitLog(state, {
          seat,
          type: 'TRIGGER',
          headline: `${srcName} readied Reserve`,
          detail: `Readied ${ex.length} exhausted card${ex.length === 1 ? '' : 's'} in Reserve.`,
          sourceCardId,
          targetSeat: seat,
          targetZone: 'reserve',
        });
        return;
      }
      // Rocket Puffin: "You may ready an exhausted card in Reserve" (either player's Reserve)
      const exOpts: ChoiceOption[] = [];
      for (const s of [seat, opp] as Seat[]) {
        for (const c of state.players[s].reserve) {
          if (c.exhausted) {
            exOpts.push({
              id: c.uid,
              label: `${cardName(c.cardId)} (${s === seat ? 'Your' : 'Foe'} Reserve)`,
              cardUid: c.uid,
              cardId: c.cardId,
              seat: s,
              zone: 'reserve',
            });
          }
        }
      }
      if (exOpts.length === 0) return;
      setPending(state, {
        id: `ready-res-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Ready Reserve Card`,
        prompt: `Ready an exhausted card in Reserve${effectOp.boostSelfIfDone ? ` to give ${srcName} +${effectOp.boostSelfIfDone} Boost` : ''}?`,
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Ready Card',
        options: exOpts,
        resume: {
          op: 'RESOLVE_READY_RESERVE',
          seat,
          sourceUid,
          sourceCardId,
          expedition,
          data: { boostSelfIfDone: effectOp.boostSelfIfDone ?? 0 },
        },
      });
      return;
    }
    case 'EXHAUST_RESERVE_CARD': {
      const opts: ChoiceOption[] = [];
      for (const s of [opp, seat] as Seat[]) {
        for (const c of state.players[s].reserve) {
          if (!c.exhausted) {
            opts.push({
              id: c.uid,
              label: `${cardName(c.cardId)} (${s === opp ? 'Foe' : 'Your'} Reserve)`,
              cardUid: c.uid,
              cardId: c.cardId,
              seat: s,
              zone: 'reserve',
            });
          }
        }
      }
      if (opts.length === 0) return;
      setPending(state, {
        id: `ex-res-${state.nextLogId}`,
        seat,
        kind: 'TARGET_RESERVE',
        title: `${srcName} — Exhaust Reserve Card`,
        prompt: 'Choose a ready card in Reserve to Exhaust.',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Exhaust Card',
        options: opts,
        resume: { op: 'RESOLVE_EXHAUST_RESERVE', seat, sourceCardId },
      });
      return;
    }
    case 'ADD_COUNTERS_SELF': {
      if (!sourceUid) return;
      const lm = findLandmark(state, sourceUid);
      if (lm) {
        lm.card.counters += effectOp.count;
        emitLog(state, {
          seat,
          type: 'TRIGGER',
          headline: `${srcName} +${effectOp.count} Counters`,
          detail: `${srcName} now has ${lm.card.counters} counters.`,
          sourceCardId,
          targetSeat: seat,
          targetZone: 'landmarks',
        });
      }
      return;
    }
    case 'PAY_AND_SPEND_COUNTER_FOR_TOKEN': {
      if (!sourceUid) return;
      const lm = findLandmark(state, sourceUid);
      if (!lm || lm.card.counters <= 0 || countReadyMana(state, seat) < effectOp.mana) return;
      setPending(state, {
        id: `hub-noon-${state.nextLogId}`,
        seat,
        kind: 'TARGET_EXPEDITION',
        title: `${srcName} (At Noon)`,
        prompt: `Pay ${effectOp.mana} Mana and spend 1 counter (${lm.card.counters} left) to create a ${cardName(TOKEN_CARD_ID[effectOp.token])} token?`,
        sourceCardId,
        sourceUid,
        min: 0,
        max: 1,
        declineLabel: 'Skip',
        confirmLabel: `Pay ${effectOp.mana} & Create Token`,
        options: [
          { id: 'hero', label: 'Hero Expedition', expedition: 'hero', seat },
          { id: 'companion', label: 'Companion Expedition', expedition: 'companion', seat },
        ],
        resume: {
          op: 'RESOLVE_HUB_NOON',
          seat,
          sourceUid,
          sourceCardId,
          data: { mana: effectOp.mana, token: effectOp.token },
        },
      });
      return;
    }
    case 'ACTIVATE_PERM_J': {
      const perms = p.landmarks.filter((lm) => (getCardEffect(lm.cardId).onPlay?.length ?? 0) > 0);
      if (perms.length === 0) return;
      setPending(state, {
        id: `act-perm-${state.nextLogId}`,
        seat,
        kind: 'TARGET_PERM',
        title: `${srcName} — Activate Permanent {J}`,
        prompt: 'Choose a Permanent you control to activate its enter-play {J} ability:',
        sourceCardId,
        sourceUid,
        min: effectOp.optional ? 0 : 1,
        max: 1,
        declineLabel: effectOp.optional ? 'Skip' : undefined,
        confirmLabel: 'Activate {J}',
        options: perms.map((lm) => ({
          id: lm.uid,
          label: cardName(lm.cardId),
          cardUid: lm.uid,
          cardId: lm.cardId,
          seat,
          zone: 'landmarks',
        })),
        resume: { op: 'RESOLVE_ACTIVATE_PERM_J', seat, sourceCardId },
      });
      return;
    }
    case 'TURN_MOD': {
      p.turnMods.push({ kind: effectOp.mod, amount: effectOp.amount, scope: effectOp.scope });
      emitLog(state, {
        seat,
        type: 'TRIGGER',
        headline: `${srcName} Modifier Active`,
        detail: `Applied ${effectOp.mod.replace(/_/g, ' ').toLowerCase()} (${effectOp.amount}).`,
        sourceCardId,
        targetSeat: seat,
      });
      return;
    }
    case 'AFTER_YOU': {
      emitLog(state, {
        seat,
        type: 'AFTER_YOU',
        headline: `After You! (${srcName})`,
        detail: `Player ${seat + 1} ends their turn without passing — may still play later this Afternoon.`,
        sourceCardId,
      });
      // Push to back of continuations so sacrifice/leave triggers resolve first & turnMods clear cleanly!
      if (!state.continuations.some((f) => f.op === 'ENGINE_FINISH_AFTERNOON_TURN' && f.seat === seat)) {
        state.continuations.push({ op: 'ENGINE_FINISH_AFTERNOON_TURN', seat });
      }
      return;
    }
    case 'SWITCH_ALL_FRIENDLY_EXPS': {
      const tmpH = p.expeditions.hero;
      p.expeditions.hero = p.expeditions.companion;
      p.expeditions.companion = tmpH;
      emitLog(state, {
        seat,
        type: 'MOVE_CARD',
        headline: `${srcName} — Expeditions Swapped!`,
        detail: `All Characters controlled by Player ${seat + 1} switched Expeditions.`,
        sourceCardId,
        targetSeat: seat,
      });
      return;
    }
    case 'OPP_EXP_MOVE_BACK': {
      if (state.inArena || !expedition) return;
      const oppP = state.players[opp];
      if (expedition === 'hero' && oppP.heroPos > 0) {
        oppP.heroPos--;
        emitLog(state, {
          seat,
          type: 'RETREAT_EXP',
          headline: `${srcName} pushed Foe Hero back!`,
          detail: `Opponent's Hero Expedition moved back to Region ${oppP.heroPos + 1}.`,
          sourceCardId,
          targetSeat: opp,
          targetExpedition: 'hero',
        });
      } else if (expedition === 'companion' && oppP.companionPos < 7) {
        oppP.companionPos++;
        emitLog(state, {
          seat,
          type: 'RETREAT_EXP',
          headline: `${srcName} pushed Foe Companion back!`,
          detail: `Opponent's Companion Expedition moved back to Region ${oppP.companionPos + 1}.`,
          sourceCardId,
          targetSeat: opp,
          targetExpedition: 'companion',
        });
      }
      return;
    }
    case 'METAMORPHOSIS': {
      const targets = getEligibleChars(state, seat);
      if (targets.length === 0) return;
      setPending(state, {
        id: `meta-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Transform into Mana Moth`,
        prompt: 'Choose target Character to discard and replace with a Mana Moth 2/2/2 token in its Expedition.',
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: 'Metamorphose',
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: { op: 'RESOLVE_METAMORPHOSIS', seat, sourceCardId },
      });
      return;
    }
    case 'DIE_ROLL_BRANCH': {
      const rolls = rollDicePool(state, seat, sourceCardId);
      const highRoll = rolls.find((r) => r >= effectOp.threshold);
      const lowRoll = rolls.find((r) => r < effectOp.threshold);
      if (rolls.length > 1 && highRoll !== undefined && lowRoll !== undefined) {
        // The Ouroboros lets the player choose WHICH rolled die outcome to keep!
        setPending(state, {
          id: `ouro-die-${state.nextLogId}`,
          seat,
          kind: 'DIE_DROP',
          title: `${srcName} + The Ouroboros — Choose Die Roll`,
          prompt: `You rolled [${rolls.join(', ')}]. Choose which die result to keep (ignoring the other roll):`,
          sourceCardId,
          sourceUid,
          min: 1,
          max: 1,
          confirmLabel: 'Keep Selected Roll',
          options: [
            { id: 'high', label: `Keep ${highRoll} (${effectOp.threshold}+): ${describeOpsShort(effectOp.highOps)}` },
            { id: 'low', label: `Keep ${lowRoll} (1–${effectOp.threshold - 1}): ${describeOpsShort(effectOp.lowOps)}` },
          ],
          resume: {
            op: 'RESOLVE_OUROBOROS_BRANCH',
            seat,
            sourceUid,
            sourceCardId,
            expedition,
            data: { rolls, highRoll, lowRoll, highOps: effectOp.highOps, lowOps: effectOp.lowOps },
          },
        });
        return;
      }
      const chosen = Math.max(...rolls);
      if (rolls.length > 1) {
        emitLog(state, {
          seat,
          type: 'DIE_ROLL',
          headline: `Die Roll: ${chosen} (Ouroboros: ${rolls.join(', ')})`,
          detail: `Rolled ${rolls.join(', ')} via The Ouroboros (same outcome), keeping ${chosen}.`,
          sourceCardId,
          value: chosen,
        });
      }
      const branch = chosen >= effectOp.threshold ? effectOp.highOps : effectOp.lowOps;
      queueOps(state, branch, seat, sourceUid, sourceCardId, expedition);
      return;
    }
    case 'DIE_ROLL_BOOST_TARGET': {
      const roll = rollDie(state, seat, sourceCardId);
      const targets = getEligibleChars(state, seat);
      if (targets.length === 0) return;
      setPending(state, {
        id: `allin-${state.nextLogId}`,
        seat,
        kind: 'TARGET_CHAR',
        title: `${srcName} — Rolled ${roll}!`,
        prompt: `Choose target Character to gain +${roll} Boosts!`,
        sourceCardId,
        sourceUid,
        min: 1,
        max: 1,
        confirmLabel: `Give +${roll} Boosts`,
        options: targets.map((t) => ({
          id: t.card.uid,
          label: `${cardName(t.card.cardId)} (${t.seat === seat ? 'Yours' : 'Foe'} ${t.exp})${t.tax ? ` [+${t.tax} Mana]` : ''}`,
          cardUid: t.card.uid,
          cardId: t.card.cardId,
          seat: t.seat,
          expedition: t.exp,
          zone: 'expedition',
        })),
        resume: { op: 'RESOLVE_BOOST_TARGETS', seat, sourceCardId, data: { amount: roll } },
      });
      return;
    }
    case 'DUSK_DRAW_IF_BOOSTS': {
      if (!sourceUid) return;
      const found = findBoardChar(state, sourceUid);
      if (found && found.card.boosts >= effectOp.minBoosts) {
        drawCards(state, found.seat, 1, sourceCardId);
      }
      return;
    }
  }
}

export function resolvePendingAnswer(state: GameState, choiceIds: string[]): void {
  const pending = state.pending;
  if (!pending) return;
  const resume = pending.resume;
  const seat = resume.seat;
  const p = state.players[seat];
  state.pending = null;

  switch (resume.op) {
    case 'FINISH_RESUPPLY_PICK': {
      const revealed = (resume.data?.revealed as CardInstance[]) ?? [];
      const chosenUid = choiceIds[0];
      for (const c of revealed) {
        if (c.uid === chosenUid) {
          putCardInReserve(state, seat, c, false, resume.sourceCardId, 'deck');
        } else {
          p.discard.push(c);
          emitLog(state, {
            seat,
            type: 'DISCARD',
            headline: `Ouroboros discarded ${cardName(c.cardId)}`,
            detail: `${cardName(c.cardId)} was placed in Discard.`,
            sourceCardId: resume.sourceCardId,
            targetCardId: c.cardId,
            targetSeat: seat,
            targetZone: 'discard',
          });
        }
      }
      triggerOppDrawOrResupply(state, seat);
      break;
    }
    case 'MIGHTY_JINN_CHOICE': {
      const card = resume.data?.card as CardInstance;
      const destination = resume.data?.destination as string;
      const wasFleeting = Boolean(resume.data?.wasFleeting);
      const exhaustInReserve = Boolean(resume.data?.exhaustInReserve);
      if (choiceIds[0] === 'yes') {
        p.mana.push({ ...refreshHiddenUid(state, card), exhausted: true });
        emitLog(state, {
          seat,
          type: 'MOVE_CARD',
          headline: `Mighty Jinn → Mana Orb`,
          detail: `Player ${seat + 1} placed Mighty Jinn in Mana Zone as an exhausted Orb.`,
          sourceCardId: card.cardId,
          targetSeat: seat,
          targetZone: 'mana',
        });
      } else if (destination === 'hand') {
        p.hand.push(refreshHiddenUid(state, card));
      } else if (destination === 'top_deck') {
        p.deck.unshift(refreshHiddenUid(state, card));
      } else if (destination === 'reserve' && !wasFleeting) {
        putCardInReserve(state, seat, card, exhaustInReserve, card.cardId, 'expedition');
      } else {
        card.boosts = 0;
        card.statuses = [];
        card.exhausted = false;
        p.discard.push(card);
      }
      break;
    }
    case 'RESOLVE_BASIRA': {
      const uid = choiceIds[0];
      if (!uid) break;
      const found = findBoardChar(state, uid);
      if (!found) break;
      const tax = toughTax(state, seat, found.seat, found.card);
      if (tax > 0 && !spendMana(state, seat, tax)) break;
      p.hero.exhausted = true;
      addBoosts(state, found.seat, found.card, 1, p.hero.cardId, found.exp);
      break;
    }
    case 'RESOLVE_SIERRA': {
      const exp = choiceIds[0] as ExpeditionKind | undefined;
      if (!exp) break;
      p.hero.exhausted = true;
      createToken(state, seat, 'brassbug', exp, 1, p.hero.cardId);
      break;
    }
    case 'RESOLVE_SUBHASH_HAND': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.hand.findIndex((c) => c.uid === uid);
      if (idx < 0 || !spendMana(state, seat, 1)) break;
      const [card] = p.hand.splice(idx, 1);
      putCardInReserve(state, seat, card, false, p.hero.cardId, 'hand');
      queueOps(state, [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }], seat, p.hero.uid, p.hero.cardId);
      break;
    }
    case 'RESOLVE_AURAQ_SPEND': {
      if (choiceIds[0] !== 'yes' || p.hero.counters < 5) break;
      p.hero.counters -= 5;
      if (p.deck.length === 0 && p.discard.length > 0) {
        const recycled = p.discard.map((c) => refreshHiddenUid(state, c));
        p.discard = [];
        [p.deck, state.rngState] = shuffleDeterministic(recycled, state.rngState);
      }
      const top = p.deck.shift();
      if (!top) break;
      const def = CARD_BY_ID[top.cardId];
      if (def && (def.type === 'CHARACTER' || def.type === 'EXPEDITION_PERMANENT')) {
        setPending(state, {
          id: `auraq-play-${state.nextLogId}`,
          seat,
          kind: 'MODE',
          title: `Auraq Revealed: ${def.name}`,
          prompt: `Play ${def.name} for free or put it into your Hand? (No {H} abilities activate.)`,
          sourceCardId: top.cardId,
          min: 1,
          max: 1,
          confirmLabel: 'Confirm',
          options: [
            { id: 'hero', label: `Play in Hero Expedition (Free)` },
            { id: 'companion', label: `Play in Companion Expedition (Free)` },
            { id: 'hand', label: `Put ${def.name} in Hand` },
          ],
          resume: { op: 'RESOLVE_AURAQ_REVEAL', seat, sourceCardId: p.hero.cardId, data: { card: top } },
        });
      } else if (def && (def.type === 'SPELL' || def.type === 'LANDMARK')) {
        setPending(state, {
          id: `auraq-play-${state.nextLogId}`,
          seat,
          kind: 'MODE',
          title: `Auraq Revealed: ${def.name}`,
          prompt: `Play ${def.name} (${def.type.toLowerCase()}) for free or put it into your Hand?`,
          sourceCardId: top.cardId,
          min: 1,
          max: 1,
          confirmLabel: 'Confirm',
          options: [
            { id: 'cast', label: `Play ${def.name} for Free` },
            { id: 'hand', label: `Put ${def.name} in Hand` },
          ],
          resume: { op: 'RESOLVE_AURAQ_REVEAL', seat, sourceCardId: p.hero.cardId, data: { card: top } },
        });
      } else {
        p.hand.push(refreshHiddenUid(state, top));
        emitLog(state, {
          seat,
          type: 'DRAW',
          headline: `Auraq revealed ${cardName(top.cardId)} → Hand`,
          detail: `Added ${cardName(top.cardId)} to Hand.`,
          sourceCardId: p.hero.cardId,
          targetCardId: top.cardId,
          targetSeat: seat,
          targetZone: 'hand',
        });
      }
      break;
    }
    case 'RESOLVE_AURAQ_REVEAL': {
      const card = resume.data?.card as CardInstance;
      const pick = choiceIds[0];
      const def = CARD_BY_ID[card.cardId];
      const spec = getCardEffect(card.cardId);
      if ((pick === 'hero' || pick === 'companion') && def?.type === 'CHARACTER') {
        card.exhausted = false;
        card.statuses = [];
        p.expeditions[pick].push(card);
        emitLog(state, {
          seat,
          type: 'PLAY_CARD',
          headline: `Auraq Showtime! ${cardName(card.cardId)} (Free)`,
          detail: `Played ${cardName(card.cardId)} for free into ${pick} Expedition.`,
          sourceCardId: card.cardId,
          targetSeat: seat,
          targetExpedition: pick,
        });
        if (hasZeroBaseStat(card.cardId)) {
          p.hero.counters++;
          emitLog(state, {
            seat,
            type: 'TRIGGER',
            headline: `Auraq Performance (${p.hero.counters}/5)`,
            detail: `${cardName(card.cardId)} has a 0 base stat — Auraq gained 1 Performance counter.`,
            sourceCardId: p.hero.cardId,
            value: p.hero.counters,
          });
        }
        onCharacterJoinedExpedition(state, seat, card, pick, false);
        if (spec.onPlay) queueOps(state, spec.onPlay, seat, card.uid, card.cardId, pick);
      } else if ((pick === 'hero' || pick === 'companion') && def?.type === 'EXPEDITION_PERMANENT') {
        card.exhausted = false;
        card.attachedExpedition = pick;
        p.landmarks.push(card);
        emitLog(state, {
          seat,
          type: 'PLAY_CARD',
          headline: `Auraq Showtime! ${cardName(card.cardId)} (Free)`,
          detail: `Played Gear ${cardName(card.cardId)} for free into ${pick} Expedition.`,
          sourceCardId: card.cardId,
          targetSeat: seat,
          targetZone: 'landmarks',
          targetExpedition: pick,
        });
        if (spec.onPlay) queueOps(state, spec.onPlay, seat, card.uid, card.cardId, pick);
      } else if (pick === 'cast' && def?.type === 'LANDMARK') {
        card.exhausted = false;
        card.attachedExpedition = undefined;
        p.landmarks.push(card);
        emitLog(state, {
          seat,
          type: 'PLAY_CARD',
          headline: `Auraq Showtime! ${cardName(card.cardId)} (Free)`,
          detail: `Deployed Landmark ${cardName(card.cardId)} for free.`,
          sourceCardId: card.cardId,
          targetSeat: seat,
          targetZone: 'landmarks',
        });
        if (spec.onPlay) queueOps(state, spec.onPlay, seat, card.uid, card.cardId);
      } else if (pick === 'cast' && def?.type === 'SPELL') {
        p.spellsPlayedThisDay++;
        emitLog(state, {
          seat,
          type: 'PLAY_CARD',
          headline: `Auraq Showtime! Cast ${cardName(card.cardId)} (Free)`,
          detail: `Cast ${cardName(card.cardId)} for free via Auraq & Kibble.`,
          sourceCardId: card.cardId,
          targetSeat: seat,
        });
        if (spec.onSpell) queueOps(state, spec.onSpell, seat, card.uid, card.cardId);
        state.continuations.push({
          op: 'ENGINE_SPELL_FINISH',
          seat,
          sourceUid: card.uid,
          sourceCardId: card.cardId,
          data: { card, from: 'hand' },
        });
      } else {
        p.hand.push(refreshHiddenUid(state, card));
      }
      break;
    }
    case 'RESOLVE_SABOTAGE': {
      const uid = choiceIds[0];
      if (!uid) break;
      for (const s of [0, 1] as Seat[]) {
        const idx = state.players[s].reserve.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [card] = state.players[s].reserve.splice(idx, 1);
          card.boosts = 0;
          card.exhausted = false;
          state.players[s].discard.push(card);
          notifyReserveLeftAfternoon(state, s);
          emitLog(state, {
            seat,
            type: 'SABOTAGE',
            headline: `Sabotage! Discarded ${cardName(card.cardId)}`,
            detail: `Discarded ${cardName(card.cardId)} from Player ${s + 1}'s Reserve.`,
            sourceCardId: resume.sourceCardId,
            targetCardId: card.cardId,
            targetSeat: s,
            targetZone: 'reserve',
          });
          break;
        }
      }
      break;
    }
    case 'RESOLVE_HAND_TO_RESERVE': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.hand.findIndex((c) => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.hand.splice(idx, 1);
        putCardInReserve(state, seat, card, false, resume.sourceCardId, 'hand');
        if (resume.data?.drawIfDone) drawCards(state, seat, 1, resume.sourceCardId);
      }
      break;
    }
    case 'RESOLVE_RESERVE_TO_HAND': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.reserve.findIndex((c) => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.reserve.splice(idx, 1);
        p.hand.push(refreshHiddenUid(state, card));
        notifyReserveLeftAfternoon(state, seat);
        emitLog(state, {
          seat,
          type: 'MOVE_CARD',
          headline: `${cardName(card.cardId)} → Hand`,
          detail: `Returned ${cardName(card.cardId)} from Reserve to Hand.`,
          sourceCardId: resume.sourceCardId,
          targetCardId: card.cardId,
          targetSeat: seat,
          targetZone: 'hand',
        });
      }
      break;
    }
    case 'RESOLVE_RESERVE_DISCARD_DRAW': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.reserve.findIndex((c) => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.reserve.splice(idx, 1);
        card.exhausted = false;
        p.discard.push(card);
        notifyReserveLeftAfternoon(state, seat);
        drawCards(state, seat, 1, resume.sourceCardId);
      }
      break;
    }
    case 'RESOLVE_RESERVE_DISCARD_BOOST_SELF': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.reserve.findIndex((c) => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.reserve.splice(idx, 1);
        card.exhausted = false;
        p.discard.push(card);
        notifyReserveLeftAfternoon(state, seat);
        if (resume.sourceUid) {
          const found = findBoardChar(state, resume.sourceUid);
          if (found) addBoosts(state, found.seat, found.card, Number(resume.data?.amount ?? 1), resume.sourceCardId, found.exp);
        }
      }
      break;
    }
    case 'RESOLVE_RESERVE_TO_MANA': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.reserve.findIndex((c) => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.reserve.splice(idx, 1);
        p.mana.push({ ...refreshHiddenUid(state, card), exhausted: true });
        notifyReserveLeftAfternoon(state, seat);
        emitLog(state, {
          seat,
          type: 'EXPAND_MANA',
          headline: `${cardName(card.cardId)} → Mana Orb`,
          detail: `Moved ${cardName(card.cardId)} from Reserve to Mana Zone (exhausted).`,
          sourceCardId: resume.sourceCardId,
          targetSeat: seat,
          targetZone: 'mana',
        });
      }
      break;
    }
    case 'RESOLVE_BOOST_TARGETS': {
      const amount = Number(resume.data?.amount ?? 1);
      const alsoLoseFleeting = Boolean(resume.data?.alsoLoseFleeting);
      const alsoWake = Boolean(resume.data?.alsoWake);
      for (const uid of choiceIds) {
        const found = findBoardChar(state, uid);
        if (!found) continue;
        const tax = toughTax(state, seat, found.seat, found.card);
        if (tax > 0 && !spendMana(state, seat, tax)) continue;
        addBoosts(state, found.seat, found.card, amount, resume.sourceCardId, found.exp);
        if (alsoLoseFleeting) removeStatus(state, found.seat, found.card, 'fleeting', resume.sourceCardId, found.exp);
        if (alsoWake) removeStatus(state, found.seat, found.card, 'asleep', resume.sourceCardId, found.exp);
      }
      break;
    }
    case 'RESOLVE_PAY_SELF_STATUS': {
      if (choiceIds[0] !== 'yes') break;
      const mana = Number(resume.data?.mana ?? 1);
      const status = resume.data?.status as StatusKind;
      if (resume.sourceUid && spendMana(state, seat, mana)) {
        const found = findBoardChar(state, resume.sourceUid);
        if (found) addStatus(state, found.seat, found.card, status, resume.sourceCardId, found.exp);
      }
      break;
    }
    case 'RESOLVE_SELF_FLEETING_BOOST': {
      const uid = choiceIds[0];
      if (!uid || !resume.sourceUid) break;
      const selfFound = findBoardChar(state, resume.sourceUid);
      const tgtFound = findBoardChar(state, uid);
      if (!selfFound || !tgtFound) break;
      const tax = toughTax(state, seat, tgtFound.seat, tgtFound.card);
      if (tax > 0 && !spendMana(state, seat, tax)) break;
      addStatus(state, selfFound.seat, selfFound.card, 'fleeting', resume.sourceCardId, selfFound.exp);
      addBoosts(state, tgtFound.seat, tgtFound.card, Number(resume.data?.amount ?? 1), resume.sourceCardId, tgtFound.exp);
      break;
    }
    case 'RESOLVE_TARGET_STATUS': {
      const uid = choiceIds[0];
      if (!uid) break;
      const found = findBoardChar(state, uid);
      if (!found) break;
      const tax = toughTax(state, seat, found.seat, found.card);
      if (tax > 0 && !spendMana(state, seat, tax)) break;
      const status = resume.data?.status as StatusKind;
      if (resume.data?.remove) removeStatus(state, found.seat, found.card, status, resume.sourceCardId, found.exp);
      else addStatus(state, found.seat, found.card, status, resume.sourceCardId, found.exp);
      const alsoBoost = Number(resume.data?.alsoBoost ?? 0);
      if (alsoBoost > 0) addBoosts(state, found.seat, found.card, alsoBoost, resume.sourceCardId, found.exp);
      break;
    }
    case 'RESOLVE_SEND_TO_RESERVE': {
      const thenExhaust = Boolean(resume.data?.thenExhaust);
      for (const uid of choiceIds) {
        const found = findBoardChar(state, uid);
        if (!found) continue;
        const tax = toughTax(state, seat, found.seat, found.card);
        if (tax > 0 && !spendMana(state, seat, tax)) continue;
        removeCardFromBoard(state, uid, 'reserve', seat, resume.sourceCardId, thenExhaust);
      }
      break;
    }
    case 'RESOLVE_MOVE_BOARD_TARGET': {
      const dest = resume.data?.dest as 'hand' | 'top_deck' | 'mana';
      for (const uid of choiceIds) {
        const foundC = findBoardChar(state, uid);
        if (foundC) {
          const tax = toughTax(state, seat, foundC.seat, foundC.card);
          if (tax > 0 && !spendMana(state, seat, tax)) continue;
        }
        removeCardFromBoard(state, uid, dest, seat, resume.sourceCardId);
      }
      break;
    }
    case 'RESOLVE_DISCARD_TARGETS': {
      for (const id of choiceIds) {
        if (id.startsWith('res:')) {
          const uid = id.slice(4);
          for (const s of [0, 1] as Seat[]) {
            const idx = state.players[s].reserve.findIndex((c) => c.uid === uid);
            if (idx >= 0) {
              const [card] = state.players[s].reserve.splice(idx, 1);
              card.exhausted = false;
              state.players[s].discard.push(card);
              notifyReserveLeftAfternoon(state, s);
              emitLog(state, {
                seat,
                type: 'DISCARD',
                headline: `Discarded ${cardName(card.cardId)} from Reserve`,
                detail: `${cardName(card.cardId)} discarded from Player ${s + 1}'s Reserve.`,
                sourceCardId: resume.sourceCardId,
                targetCardId: card.cardId,
                targetSeat: s,
                targetZone: 'reserve',
              });
              break;
            }
          }
        } else {
          const foundC = findBoardChar(state, id);
          if (foundC) {
            const tax = toughTax(state, seat, foundC.seat, foundC.card);
            if (tax > 0 && !spendMana(state, seat, tax)) continue;
          }
          removeCardFromBoard(state, id, 'discard', seat, resume.sourceCardId);
        }
      }
      break;
    }
    case 'RESOLVE_MODE': {
      const modes = (resume.data?.modes as { label: string; ops: EffectOp[] }[]) ?? [];
      const idx = Number(choiceIds[0] ?? 0);
      const chosen = modes[idx];
      if (chosen) {
        queueOps(state, chosen.ops, seat, resume.sourceUid, resume.sourceCardId, resume.expedition);
      }
      break;
    }
    case 'RESOLVE_SACRIFICE': {
      if (choiceIds.length === 0) break;
      let anySac = false;
      for (const uid of choiceIds) {
        if (removeCardFromBoard(state, uid, 'sacrifice', seat, resume.sourceCardId)) anySac = true;
      }
      const thenOps = (resume.data?.thenOps as EffectOp[]) ?? [];
      if (anySac && thenOps.length > 0) {
        // Append thenOps AFTER any sacrifice/leave triggers so Maw/Jellyfish resolve before AFTER_YOU
        const frames: ContinuationFrame[] = thenOps.map((op) => ({
          op: 'RUN_EFFECT_OP',
          seat,
          sourceUid: resume.sourceUid,
          sourceCardId: resume.sourceCardId,
          expedition: resume.expedition,
          data: { effectOp: op },
        }));
        state.continuations.push(...frames);
      }
      break;
    }
    case 'RESOLVE_CREATE_TOKEN_EXP': {
      const exp = choiceIds[0] as ExpeditionKind | undefined;
      if (!exp) break;
      const payMana = Number(resume.data?.payMana ?? 0);
      if (payMana > 0 && !spendMana(state, seat, payMana)) break;
      const token = resume.data?.token as TokenKind;
      const count = Number(resume.data?.count ?? 1);
      createToken(state, seat, token, exp, count, resume.sourceCardId);
      break;
    }
    case 'RESOLVE_DISTRIBUTE_TOKENS': {
      const [hStr, cStr] = (choiceIds[0] ?? '2:2').split(':');
      const token = resume.data?.token as TokenKind;
      const h = Number(hStr);
      const c = Number(cStr);
      if (h > 0) createToken(state, seat, token, 'hero', h, resume.sourceCardId);
      if (c > 0) createToken(state, seat, token, 'companion', c, resume.sourceCardId);
      break;
    }
    case 'RESOLVE_READY_RESERVE': {
      const uid = choiceIds[0];
      if (!uid) break;
      for (const s of [0, 1] as Seat[]) {
        const card = state.players[s].reserve.find((c) => c.uid === uid);
        if (card) {
          card.exhausted = false;
          emitLog(state, {
            seat,
            type: 'TRIGGER',
            headline: `Readied ${cardName(card.cardId)}`,
            detail: `${cardName(card.cardId)} in Player ${s + 1}'s Reserve is now ready.`,
            sourceCardId: resume.sourceCardId,
            targetCardId: card.cardId,
            targetSeat: s,
            targetZone: 'reserve',
          });
          const boostSelf = Number(resume.data?.boostSelfIfDone ?? 0);
          if (boostSelf > 0 && resume.sourceUid) {
            const found = findBoardChar(state, resume.sourceUid);
            if (found) addBoosts(state, found.seat, found.card, boostSelf, resume.sourceCardId, found.exp);
          }
          break;
        }
      }
      break;
    }
    case 'RESOLVE_EXHAUST_RESERVE': {
      const uid = choiceIds[0];
      if (!uid) break;
      for (const s of [0, 1] as Seat[]) {
        const card = state.players[s].reserve.find((c) => c.uid === uid);
        if (card) {
          card.exhausted = true;
          emitLog(state, {
            seat,
            type: 'TRIGGER',
            headline: `Exhausted ${cardName(card.cardId)}`,
            detail: `${cardName(card.cardId)} in Player ${s + 1}'s Reserve is now exhausted.`,
            sourceCardId: resume.sourceCardId,
            targetCardId: card.cardId,
            targetSeat: s,
            targetZone: 'reserve',
          });
          break;
        }
      }
      break;
    }
    case 'RESOLVE_HUB_NOON': {
      const exp = choiceIds[0] as ExpeditionKind | undefined;
      if (!exp || !resume.sourceUid) break;
      const lm = findLandmark(state, resume.sourceUid);
      const mana = Number(resume.data?.mana ?? 1);
      if (!lm || lm.card.counters <= 0 || !spendMana(state, seat, mana)) break;
      lm.card.counters--;
      const token = resume.data?.token as TokenKind;
      createToken(state, seat, token, exp, 1, resume.sourceCardId);
      break;
    }
    case 'RESOLVE_ACTIVATE_PERM_J': {
      const uid = choiceIds[0];
      if (!uid) break;
      const lm = findLandmark(state, uid);
      if (!lm) break;
      const onPlay = getCardEffect(lm.card.cardId).onPlay;
      if (onPlay) queueOps(state, onPlay, seat, lm.card.uid, lm.card.cardId, lm.card.attachedExpedition);
      break;
    }
    case 'RESOLVE_METAMORPHOSIS': {
      const uid = choiceIds[0];
      if (!uid) break;
      const found = findBoardChar(state, uid);
      if (!found) break;
      const tax = toughTax(state, seat, found.seat, found.card);
      if (tax > 0 && !spendMana(state, seat, tax)) break;
      const targetOwner = found.seat;
      const targetExp = found.exp;
      removeCardFromBoard(state, uid, 'discard', seat, resume.sourceCardId);
      createToken(state, targetOwner, 'mana_moth', targetExp, 1, resume.sourceCardId);
      break;
    }
    case 'RESOLVE_FEN_EXPAND': {
      p.expandedThisMorning = true;
      if (choiceIds[0] === 'yes') {
        if (p.deck.length === 0 && p.discard.length > 0) {
          const recycled = p.discard.map((c) => refreshHiddenUid(state, c));
          p.discard = [];
          [p.deck, state.rngState] = shuffleDeterministic(recycled, state.rngState);
        }
        const top = p.deck.shift();
        if (top) {
          p.mana.push({ ...refreshHiddenUid(state, top), exhausted: false });
          emitLog(state, {
            seat,
            type: 'EXPAND_MANA',
            headline: `Fen Morning: Top of Deck → Ready Mana Orb (${p.mana.length})`,
            detail: `Fen & Crowbar added the top card of Player ${seat + 1}'s deck as a ready Mana Orb.`,
            sourceCardId: p.hero.cardId,
            targetSeat: seat,
            targetZone: 'mana',
          });
        }
      } else {
        emitLog(state, {
          seat,
          type: 'EXPAND_MANA',
          headline: `Fen Skipped Morning Expand (${p.mana.length} Mana)`,
          detail: `Player ${seat + 1} kept top of deck (${p.mana.length} Mana Orbs).`,
          sourceCardId: p.hero.cardId,
        });
      }
      break;
    }
    case 'RESOLVE_OUROBOROS_BRANCH': {
      const pick = choiceIds[0];
      const rolls = (resume.data?.rolls as number[]) ?? [];
      const val = pick === 'low' ? Number(resume.data?.lowRoll ?? 1) : Number(resume.data?.highRoll ?? 6);
      const ops = (pick === 'low' ? resume.data?.lowOps : resume.data?.highOps) as EffectOp[];
      emitLog(state, {
        seat,
        type: 'DIE_ROLL',
        headline: `Ouroboros Kept ${val} (from ${rolls.join(', ')})`,
        detail: `Player ${seat + 1} chose ${val} (${describeOpsShort(ops)}).`,
        sourceCardId: resume.sourceCardId,
        value: val,
      });
      queueOps(state, ops, seat, resume.sourceUid, resume.sourceCardId, resume.expedition);
      break;
    }
    case 'RESOLVE_OUROBOROS_NEVENKA': {
      const targetUid = String(resume.data?.targetUid ?? '');
      const rolls = (resume.data?.rolls as number[]) ?? [];
      const val = Number(choiceIds[0] ?? Math.max(...rolls));
      emitLog(state, {
        seat,
        type: 'DIE_ROLL',
        headline: `Nevenka + Ouroboros Kept ${val} (from ${rolls.join(', ')})`,
        detail: `Player ${seat + 1} chose die roll ${val}.`,
        sourceCardId: p.hero.cardId,
        value: val,
      });
      const found = findBoardChar(state, targetUid);
      if (!found) break;
      if (val >= 6) addStatus(state, found.seat, found.card, 'anchored', p.hero.cardId, found.exp);
      else if (val >= 2) addBoosts(state, found.seat, found.card, 1, p.hero.cardId, found.exp);
      else removeCardFromBoard(state, found.card.uid, 'reserve', seat, p.hero.cardId);
      break;
    }
    case 'RESOLVE_NEVENKA_HERO': {
      const uid = choiceIds[0];
      if (!uid) break;
      const found = findBoardChar(state, uid);
      if (!found) break;
      p.hero.exhausted = true;
      const rolls = rollDicePool(state, seat, p.hero.cardId);
      const bucket = (r: number) => (r >= 6 ? 'anchor' : r >= 2 ? 'boost' : 'reserve');
      const byBucket = new Map<string, number>();
      for (const r of rolls) {
        const b = bucket(r);
        if (!byBucket.has(b)) byBucket.set(b, r);
      }
      if (rolls.length > 1 && byBucket.size > 1) {
        const opts: ChoiceOption[] = [];
        if (byBucket.has('anchor')) opts.push({ id: String(byBucket.get('anchor')), label: `Keep ${byBucket.get('anchor')} (6+): Gain Anchored` });
        if (byBucket.has('boost')) opts.push({ id: String(byBucket.get('boost')), label: `Keep ${byBucket.get('boost')} (2–5): Gain +1 Boost` });
        if (byBucket.has('reserve')) opts.push({ id: String(byBucket.get('reserve')), label: `Keep ${byBucket.get('reserve')} (1): Send to Reserve` });
        setPending(state, {
          id: `nevenka-ouro-${state.nextLogId}`,
          seat,
          kind: 'DIE_DROP',
          title: 'Nevenka + The Ouroboros — Choose Die Roll',
          prompt: `You rolled [${rolls.join(', ')}] targeting ${cardName(found.card.cardId)}. Choose which roll to keep:`,
          sourceCardId: p.hero.cardId,
          min: 1,
          max: 1,
          confirmLabel: 'Keep Selected Roll',
          options: opts,
          resume: { op: 'RESOLVE_OUROBOROS_NEVENKA', seat, sourceCardId: p.hero.cardId, data: { targetUid: found.card.uid, rolls } },
        });
        break;
      }
      const roll = Math.max(...rolls);
      if (rolls.length > 1) {
        emitLog(state, {
          seat,
          type: 'DIE_ROLL',
          headline: `Die Roll: ${roll} (Ouroboros: ${rolls.join(', ')})`,
          detail: `Rolled ${rolls.join(', ')} via The Ouroboros, keeping ${roll}.`,
          sourceCardId: p.hero.cardId,
          value: roll,
        });
      }
      if (roll >= 6) {
        addStatus(state, found.seat, found.card, 'anchored', p.hero.cardId, found.exp);
      } else if (roll >= 2) {
        addBoosts(state, found.seat, found.card, 1, p.hero.cardId, found.exp);
      } else {
        removeCardFromBoard(state, found.card.uid, 'reserve', seat, p.hero.cardId);
      }
      break;
    }
    case 'RESOLVE_ARJUN_HERO': {
      const uid = choiceIds[0];
      if (!uid) break;
      const idx = p.reserve.findIndex((c) => c.uid === uid);
      if (idx < 0) break;
      const [card] = p.reserve.splice(idx, 1);
      card.exhausted = false;
      p.discard.push(card);
      notifyReserveLeftAfternoon(state, seat);
      p.hero.exhausted = true;
      p.turnMods.push({ kind: 'NEXT_CHAR_ANCHOR_MAX3', amount: 1, scope: 'turn' });
      emitLog(state, {
        seat,
        type: 'HERO_ABILITY',
        headline: `Arjun & Spike: Next Cost ≤ 3 Character Anchored`,
        detail: `Discarded ${cardName(card.cardId)} from Reserve — next Character (Cost ≤ 3) gains Anchored.`,
        sourceCardId: p.hero.cardId,
        targetCardId: card.cardId,
      });
      break;
    }
    case 'RESOLVE_HYPOTHERMIA': {
      const uid = choiceIds[0];
      if (!uid) break;
      const found = findBoardChar(state, uid);
      if (found) addStatus(state, found.seat, found.card, 'asleep', resume.sourceCardId, found.exp);
      break;
    }
  }
}

export function handleSpecialContinuation(state: GameState, frame: ContinuationFrame): boolean {
  if (frame.op === 'HYPOTHERMIA_SLEEP') {
    const seat = frame.seat;
    const ownChars = getEligibleChars(state, seat, { friendlyOnly: true });
    if (ownChars.length === 0) return true;
    setPending(state, {
      id: `hypo-${state.nextLogId}`,
      seat,
      kind: 'TARGET_CHAR',
      title: 'Hypothermia — Choose Own Character',
      prompt: 'Choose a Character you control to become Asleep.',
      sourceCardId: frame.sourceCardId,
      min: 1,
      max: 1,
      confirmLabel: 'Put Asleep',
      options: ownChars.map((t) => ({
        id: t.card.uid,
        label: `${cardName(t.card.cardId)} (${t.exp})`,
        cardUid: t.card.uid,
        cardId: t.card.cardId,
        seat: t.seat,
        expedition: t.exp,
        zone: 'expedition',
      })),
      resume: { op: 'RESOLVE_HYPOTHERMIA', seat, sourceCardId: frame.sourceCardId },
    });
    return true;
  }
  return false;
}
