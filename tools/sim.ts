// Headless Altered Forge Invariant & Leak Simulator (20+ games across all 18 decks)
import { DECKS } from '../src/data/decks.generated';
import { apply, createGame, legalActions, makeTrace, replayTrace, view } from '../src/engine/engine';
import { nextRand } from '../src/engine/rng';
import type { Action, CardInstance, GameState, Seat } from '../src/engine/types';

function countNonTokenOwned(state: GameState, seat: Seat): number {
  const p = state.players[seat];
  let n = 0;
  const add = (arr: CardInstance[]) => {
    for (const c of arr) if (!c.isToken && c.owner === seat) n++;
  };
  add(p.deck);
  add(p.hand);
  add(p.reserve);
  add(p.discard);
  add(p.mana);
  add(p.landmarks);
  add(p.expeditions.hero);
  add(p.expeditions.companion);

  // Cards temporarily buffered in pending/continuations mid-resolution (poke-forge gotcha)
  const checkData = (d?: Record<string, unknown>) => {
    if (!d) return;
    if (d.card) {
      const c = d.card as CardInstance;
      if (!c.isToken && c.owner === seat) n++;
    }
    if (Array.isArray(d.revealed)) {
      for (const c of d.revealed as CardInstance[]) {
        if (!c.isToken && c.owner === seat) n++;
      }
    }
  };
  if (state.pending) checkData(state.pending.resume.data);
  for (const frame of state.continuations) checkData(frame.data);
  return n;
}

function assertInvariants(state: GameState, gameIdx: number, step: number): void {
  // 1. 39-card conservation per player
  for (const s of [0, 1] as Seat[]) {
    const cnt = countNonTokenOwned(state, s);
    if (cnt !== 39) {
      throw new Error(`Game ${gameIdx} step ${step}: P${s + 1} card conservation broken: got ${cnt} (expected 39) phase=${state.phase} pending=${state.pending?.id}`);
    }
    const p = state.players[s];
    if (Number.isNaN(p.heroPos) || Number.isNaN(p.companionPos) || p.heroPos < 0 || p.heroPos > 7 || p.companionPos < 0 || p.companionPos > 7) {
      throw new Error(`Game ${gameIdx} step ${step}: invalid expedition positions ${p.heroPos}/${p.companionPos}`);
    }
  }

  // 2. Hidden-info leak check on view(state, 0) & view(state, 1)
  for (const s of [0, 1] as Seat[]) {
    const opp: Seat = s === 0 ? 1 : 0;
    const v = view(state, s);
    for (const c of v.players[opp].hand) {
      if (c.cardId !== 'HIDDEN') throw new Error(`Leak: opp hand cardId exposed to seat ${s}`);
    }
    for (const c of v.players[0].deck) {
      if (c.cardId !== 'HIDDEN') throw new Error(`Leak: deck[0] exposed to seat ${s}`);
    }
    for (const c of v.players[1].deck) {
      if (c.cardId !== 'HIDDEN') throw new Error(`Leak: deck[1] exposed to seat ${s}`);
    }
    for (const r of v.regions) {
      if (!r.revealed && r.terrains.length > 0) throw new Error(`Leak: unrevealed tumult terrains exposed`);
    }
    // Check no real opponent hand UID leaked into view
    const realOppHandUids = new Set(state.players[opp].hand.map((c) => c.uid));
    for (const c of v.players[opp].hand) {
      if (realOppHandUids.has(c.uid)) throw new Error(`Leak: opp hand UID leaked to seat ${s}`);
    }
  }
}

const args = process.argv.slice(2);
const gamesArgIdx = args.indexOf('--games');
const totalGames = gamesArgIdx >= 0 ? Number(args[gamesArgIdx + 1]) || 20 : 20;

let completed = 0;
let totalDays = 0;
let totalActions = 0;
let arenaGames = 0;
let reservePlays = 0;
let supportUses = 0;
let scoutPlays = 0;

for (let g = 0; g < totalGames; g++) {
  const d0 = DECKS[g % DECKS.length];
  const d1 = DECKS[(g + 5) % DECKS.length];
  const seed = 1000 + g * 37;
  const setup = { seed, decks: [d0, d1] as [typeof d0, typeof d1] };
  let state = createGame(setup);
  const actionsTaken: Action[] = [];
  let rng = seed * 997 + 17;

  let steps = 0;
  const MAX_STEPS = 1200;
  while (state.winner === null && steps < MAX_STEPS) {
    assertInvariants(state, g, steps);
    const legal = legalActions(state);
    if (legal.length === 0) {
      throw new Error(`Game ${g} step ${steps}: legalActions empty while winner is null (phase=${state.phase}, pending=${state.pending?.id})`);
    }

    // Prefer non-pass actions slightly in random play so cards/mechanics get heavily exercised
    const nonPass = legal.filter((a) => a.type !== 'PASS_TURN');
    let r: number;
    [r, rng] = nextRand(rng);
    let chosen: Action;
    if (nonPass.length > 0 && r < 0.85) {
      [r, rng] = nextRand(rng);
      chosen = nonPass[Math.floor(r * nonPass.length)];
    } else {
      [r, rng] = nextRand(rng);
      chosen = legal[Math.floor(r * legal.length)];
    }

    if (chosen.type === 'PLAY_CARD' && chosen.from === 'reserve') reservePlays++;
    if (chosen.type === 'PLAY_CARD' && chosen.useScout) scoutPlays++;
    if (chosen.type === 'USE_RESERVE_SUPPORT') supportUses++;

    const res = apply(state, chosen);
    if (!res.ok) {
      throw new Error(`Game ${g} step ${steps}: legal action rejected (${res.error}): ${JSON.stringify(chosen)}`);
    }
    actionsTaken.push(chosen);
    state = res.state;
    steps++;
  }

  if (state.winner === null) {
    throw new Error(`Game ${g}: stalled after ${MAX_STEPS} steps (day=${state.day}, phase=${state.phase})`);
  }
  assertInvariants(state, g, steps);

  // Verify replayTrace reproduces identical end state
  const trace = makeTrace(setup, actionsTaken);
  const rep = replayTrace(trace);
  if (!rep.ok || rep.state.winner !== state.winner || rep.state.day !== state.day || rep.state.log.length !== state.log.length) {
    throw new Error(`Game ${g}: replayTrace diverged!`);
  }

  completed++;
  totalDays += state.day;
  totalActions += steps;
  if (state.inArena) arenaGames++;
}

console.log(
  `sim-invariants: OK (${completed}/${totalGames} games completed, avg ${(totalDays / completed).toFixed(1)} days, avg ${(totalActions / completed).toFixed(0)} actions, 0 leaks, 0 conservation errors, arena=${arenaGames}, reservePlays=${reservePlays}, supportUses=${supportUses}, scoutPlays=${scoutPlays})`
);
