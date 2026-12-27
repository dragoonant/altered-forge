// Altered Forge — Tactical AI Decider (Easy / Normal / Hard)
// Follows KB §4 lessons: score candidates against do-nothing Dusk/Night baseline; pass is fallback, not candidate!
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardEffect } from '../data/effects';
import { apply, legalActions, query } from '../engine';
import { nextRand } from '../engine/rng';
import type { Action, GameState, Seat } from '../engine/types';

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Evaluate a state from `seat`'s perspective using Altered-specific strategic heuristics */
export function evaluateState(state: GameState, seat: Seat): number {
  if (state.winner === seat) return 100_000;
  if (state.winner !== null) return -100_000;

  const opp = query.otherSeat(seat);
  const p = state.players[seat];
  const o = state.players[opp];

  let score = 0;

  // 1. Expedition progress (primary win condition: distance toward convergence!)
  const myProg = p.heroPos + (7 - p.companionPos);
  const oppProg = o.heroPos + (7 - o.companionPos);
  score += (myProg - oppProg) * 320;
  // Bonus for being 1 step away from meeting
  const myGap = Math.max(0, p.companionPos - p.heroPos);
  const oppGap = Math.max(0, o.companionPos - o.heroPos);
  if (myGap <= 1) score += 260;
  if (oppGap <= 1) score -= 280;

  // 2. Projected Dusk Advances on the current board!
  if (state.inArena) {
    const aMe = query.arenaTotals(state, seat);
    const aOpp = query.arenaTotals(state, opp);
    let myTerr = 0;
    let oppTerr = 0;
    for (const t of ['forest', 'mountain', 'water'] as const) {
      if (aMe[t] > aOpp[t]) myTerr++;
      else if (aOpp[t] > aMe[t]) oppTerr++;
      score += Math.max(-12, Math.min(12, aMe[t] - aOpp[t])) * 14;
    }
    score += (myTerr - oppTerr) * 420;
  } else {
    for (const exp of ['hero', 'companion'] as const) {
      const myTot = query.expeditionTotals(state, seat, exp);
      const oppTot = query.expeditionTotals(state, opp, exp);

      if (myTot.willAdvance) score += 235;
      if (oppTot.willAdvance) score -= 245;

      // Diminishing marginal value of stats in active terrains (don't waste 5 mana to win a lane by 14!)
      const alreadyWinning = myTot.willAdvance;
      for (const t of myTot.activeTerrains) {
        const diff = myTot[t] - oppTot[t];
        if (diff > 0) score += (alreadyWinning ? 16 : 24) + Math.min(diff, 3) * (alreadyWinning ? 5 : 9);
        else if (diff === 0 && myTot[t] > 0) score += 12;
        else score += Math.max(diff, -5) * 9;
      }
      // Also value contesting opponent's active terrains
      for (const t of oppTot.activeTerrains) {
        const diff = myTot[t] - oppTot[t];
        if (diff >= 0) score += 16;
        else score += Math.max(diff, -4) * 7;
      }
    }
  }

  // 3. Persistent board value: deployed stats + Anchored / Eternal / Asleep bodies & Landmarks
  for (const { card } of query.allBoardChars(state, seat)) {
    const def = CARD_BY_ID[card.cardId];
    if (!def) continue;
    const avgStat = (def.forest + def.mountain + def.water) / 3 + card.boosts;
    score += 14 + avgStat * 5;
    if (card.statuses.includes('anchored')) score += 52 + avgStat * 9;
    if (card.statuses.includes('asleep')) score += 24 + avgStat * 5;
    if (getCardEffect(card.cardId).eternal) score += 85 + avgStat * 11;
    // Non-fleeting, non-token characters will rest into Reserve (future card value!)
    if (!card.isToken && !card.statuses.includes('fleeting')) score += 32;
  }
  for (const { card } of query.allBoardChars(state, opp)) {
    const def = CARD_BY_ID[card.cardId];
    if (!def) continue;
    const avgStat = (def.forest + def.mountain + def.water) / 3 + card.boosts;
    score -= 14 + avgStat * 5;
    if (card.statuses.includes('anchored')) score -= 52 + avgStat * 9;
    if (getCardEffect(card.cardId).eternal) score -= 85 + avgStat * 11;
    if (!card.isToken && !card.statuses.includes('fleeting')) score -= 26;
  }

  // Landmarks value
  score += p.landmarks.length * 68;
  score -= o.landmarks.length * 65;

  // 4. Card Economy: Hand + Reserve (capped at Reserve limit so overstuffing Reserve isn't over-valued)
  const myResLim = query.reserveLimit(state, seat);
  const oppResLim = query.reserveLimit(state, opp);
  const myReadyRes = p.reserve.filter((c) => !c.exhausted).length;
  const oppReadyRes = o.reserve.filter((c) => !c.exhausted).length;

  score += p.hand.length * 36;
  score -= o.hand.length * 34;
  score += Math.min(p.reserve.length, myResLim) * 24 + Math.min(myReadyRes, myResLim) * 10;
  score -= Math.min(o.reserve.length, oppResLim) * 22 + Math.min(oppReadyRes, oppResLim) * 8;

  // 5. Mana Curve Value (early ramp valuable up to ~7-8 orbs, diminishing afterward)
  const manaVal = (n: number) => Math.min(n, 6) * 44 + Math.max(0, Math.min(n - 6, 3)) * 18;
  score += manaVal(p.mana.length) - manaVal(o.mana.length);
  // Slight bonus for remaining ready mana during Afternoon (flexibility / Tough defense)
  if (state.phase === 'AFTERNOON') {
    score += query.countReadyMana(state, seat) * 4;
  }

  // Hero counter progress (Treyst Scrap / Auraq Performance)
  score += p.hero.counters * 14;
  score -= o.hero.counters * 10;

  return score;
}

/** Fast-forward a state through Dusk (both passing) to evaluate do-nothing baseline cleanly */
function scoreAfterCandidate(state: GameState, seat: Seat, action: Action, difficulty: Difficulty): number {
  const res = apply(state, action);
  if (!res.ok) return -999_999;
  let next = res.state;

  // Resolve immediate chained prompts for `seat` greedily (1-ply)
  let guard = 0;
  while (next.pending && next.pending.seat === seat && guard < 4) {
    guard++;
    const subActs = legalActions(next);
    if (subActs.length === 0) break;
    let bestSub = subActs[0];
    let bestSubScore = -Infinity;
    for (const sa of subActs.slice(0, 12)) {
      const sr = apply(next, sa);
      if (!sr.ok) continue;
      const sc = evaluateState(sr.state, seat);
      if (sc > bestSubScore) {
        bestSubScore = sc;
        bestSub = sa;
      }
    }
    next = apply(next, bestSub).state;
  }

  let val = evaluateState(next, seat);

  // Action-specific tactical adjustments (never blind positive draw priors!)
  if (action.type === 'EXPAND_MANA') {
    const curMana = state.players[seat].mana.length;
    if (action.uid !== null) {
      // Strong ramp up to 6 mana, moderate to 7, stop expanding after 8 unless hand is huge
      if (curMana < 6) val += 55;
      else if (curMana === 6) val += 18;
      else if (curMana === 7 && state.players[seat].hand.length >= 5) val += 10;
      else val -= 45;
      // Prefer expanding higher-cost/less-urgent cards early
      const c = state.players[seat].hand.find((x) => x.uid === action.uid);
      if (c) {
        const def = CARD_BY_ID[c.cardId];
        if (def) {
          if (curMana <= 4 && def.handCost >= 6) val += 16;
          if (def.handCost <= 2 && curMana <= 4) val -= 12;
        }
      }
    } else if (curMana < 5) {
      val -= 60;
    }
  }

  if (action.type === 'SETUP_PICK_MANA') {
    // Keep playable 1-3 cost cards in opening hand; put high-cost (5+) cards into initial 3 Mana Orbs!
    const kept = state.players[seat].hand.filter((c) => !action.uids.includes(c.uid));
    let lowPlayables = 0;
    let highKept = 0;
    for (const c of kept) {
      const def = CARD_BY_ID[c.cardId];
      if (!def) continue;
      if (def.handCost <= 3) lowPlayables++;
      if (def.handCost >= 5) highKept++;
    }
    val += lowPlayables * 45 - highKept * 35;
  }

  // Hard AI: same-horizon 2-ply tactical lookahead (accounts for opponent's visible Reserve/Hero/Landmark reply + own follow-up tempo)
  if (difficulty === 'hard' && state.phase === 'AFTERNOON' && next.phase === 'AFTERNOON' && next.winner === null && !next.pending) {
    const opp = query.otherSeat(seat);
    let afterOpp = next;
    if (next.activeSeat === opp) {
      const oppActs = legalActions(next).filter((a) => a.type !== 'PASS_TURN');
      let worstForMe = evaluateState(next, seat);
      let worstState = next;
      const stride = Math.max(1, Math.floor(oppActs.length / 8));
      for (let i = 0; i < oppActs.length; i += stride) {
        const or = apply(next, oppActs[i]);
        if (!or.ok) continue;
        const sc = evaluateState(or.state, seat);
        if (sc < worstForMe) {
          worstForMe = sc;
          worstState = or.state;
        }
      }
      afterOpp = worstState;
    }

    // Check our best follow-up play if we still have ready mana after opponent's reply (or if opponent passed)!
    const followState = afterOpp.activeSeat === seat ? afterOpp : (next.activeSeat === seat ? next : null);
    let bestFollowUp = evaluateState(afterOpp, seat);
    if (followState && followState.phase === 'AFTERNOON' && !followState.pending && query.countReadyMana(followState, seat) >= 1) {
      const followActs = legalActions(followState).filter((a) => a.type !== 'PASS_TURN');
      const fStride = Math.max(1, Math.floor(followActs.length / 8));
      for (let i = 0; i < followActs.length; i += fStride) {
        const fr = apply(followState, followActs[i]);
        if (!fr.ok) continue;
        const sc = evaluateState(fr.state, seat);
        if (sc > bestFollowUp) bestFollowUp = sc;
      }
    }
    val = val * 0.65 + bestFollowUp * 0.35;
  }

  return val;
}

export function chooseAiAction(
  state: GameState,
  seat: Seat,
  difficulty: Difficulty,
  seedHint = 0
): Action {
  const actions = legalActions(state);
  if (actions.length === 0) {
    throw new Error(`AI called with 0 legal actions (phase=${state.phase})`);
  }
  if (actions.length === 1) return actions[0];

  // Easy AI: 70% random non-pass play, 30% 1-ply heuristic (friendly entry rung for new players)
  let rng = ((state.rngState ^ (state.actionCount * 2654435761) ^ seedHint) >>> 0) || 1;
  if (difficulty === 'easy') {
    let r: number;
    [r, rng] = nextRand(rng);
    if (r < 0.7) {
      const nonPass = actions.filter((a) => a.type !== 'PASS_TURN');
      const pool = nonPass.length > 0 ? nonPass : actions;
      let r2: number;
      [r2, rng] = nextRand(rng);
      return pool[Math.floor(r2 * pool.length)];
    }
  }

  // Even-stride sampling if action list is very large
  const cap = difficulty === 'hard' ? 30 : 22;
  let candidates = actions;
  if (actions.length > cap) {
    const sampled: Action[] = [];
    const step = actions.length / cap;
    for (let i = 0; i < cap; i++) {
      sampled.push(actions[Math.floor(i * step)]);
    }
    const passAct = actions.find((a) => a.type === 'PASS_TURN');
    if (passAct && !sampled.includes(passAct)) sampled.push(passAct);
    candidates = sampled;
  }

  // Score every non-pass candidate vs same-horizon do-nothing baseline (KB §4: pass is fallback!)
  const passAction = candidates.find((a) => a.type === 'PASS_TURN');
  const nonPass = candidates.filter((a) => a.type !== 'PASS_TURN');

  if (state.phase === 'AFTERNOON' && passAction && nonPass.length > 0) {
    // Same-horizon do-nothing baseline: current board state (with same opponent visible reply for Hard!)
    let baseline = evaluateState(state, seat);
    if (difficulty === 'hard') {
      const opp = query.otherSeat(seat);
      const passRes = apply(state, passAction);
      if (passRes.ok && passRes.state.phase === 'AFTERNOON' && passRes.state.activeSeat === opp) {
        const oppActs = legalActions(passRes.state).filter((a) => a.type !== 'PASS_TURN');
        let worstPass = baseline;
        const stride = Math.max(1, Math.floor(oppActs.length / 8));
        for (let i = 0; i < oppActs.length; i += stride) {
          const or = apply(passRes.state, oppActs[i]);
          if (or.ok) {
            const sc = evaluateState(or.state, seat);
            if (sc < worstPass) worstPass = sc;
          }
        }
        baseline = baseline * 0.65 + worstPass * 0.35;
      }
    }

    let bestAct: Action | null = null;
    let bestScore = -Infinity;

    for (const act of nonPass) {
      let sc = scoreAfterCandidate(state, seat, act, difficulty);
      // Small deterministic jitter to break exact ties cleanly
      let r: number;
      [r, rng] = nextRand(rng);
      sc += r * 0.5;
      if (sc > bestScore) {
        bestScore = sc;
        bestAct = act;
      }
    }

    // Only pass if no action improves upon or stays within small tempo margin of same-horizon baseline
    if (bestAct && bestScore >= baseline - 12) {
      return bestAct;
    }
    return passAction;
  }

  let best = candidates[0];
  let bestScore = -Infinity;
  for (const act of candidates) {
    let sc = scoreAfterCandidate(state, seat, act, difficulty);
    let r: number;
    [r, rng] = nextRand(rng);
    sc += r * 0.5;
    if (sc > bestScore) {
      bestScore = sc;
      best = act;
    }
  }
  return best;
}
