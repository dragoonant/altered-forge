// Mirrored-pair AI Benchmark (poke-forge gotcha: pairIdx = Math.floor(g / 2), seatA = g % 2)
import { chooseAiAction, type Difficulty } from '../src/ai/decider';
import { DECKS } from '../src/data/decks.generated';
import { apply, createGame, legalActions, view } from '../src/engine/engine';
import { nextRand } from '../src/engine/rng';
import type { Action, Seat } from '../src/engine/types';

type BotKind = Difficulty | 'random';

function pickAction(state: ReturnType<typeof createGame>, seat: Seat, bot: BotKind, rngBox: { s: number }): Action {
  const masked = view(state, seat);
  if (bot === 'random') {
    const acts = legalActions(masked);
    let r: number;
    [r, rngBox.s] = nextRand(rngBox.s);
    return acts[Math.floor(r * acts.length)];
  }
  return chooseAiAction(masked, seat, bot, rngBox.s++);
}

function runBench(botA: BotKind, botB: BotKind, games: number): { winsA: number; winsB: number; capped: number; emptyDaysA: number; totalDaysA: number } {
  let winsA = 0;
  let winsB = 0;
  let capped = 0;
  let emptyDaysA = 0;
  let totalDaysA = 0;

  for (let g = 0; g < games; g++) {
    const pairIdx = Math.floor(g / 2);
    const seatA = (g % 2) as Seat;
    const d0 = DECKS[pairIdx % DECKS.length];
    const d1 = DECKS[(pairIdx + 7) % DECKS.length];
    const seed = 5000 + pairIdx * 101;
    let state = createGame({ seed, decks: [d0, d1], firstPlayer: 0 });
    const rngBox = { s: seed * 13 + g };

    let steps = 0;
    let actedThisDayA = false;
    let lastDay = state.day;

    while (state.winner === null && steps < 900) {
      if (state.day !== lastDay) {
        totalDaysA++;
        if (!actedThisDayA) emptyDaysA++;
        actedThisDayA = false;
        lastDay = state.day;
      }
      const seat = state.pending ? state.pending.seat : state.activeSeat;
      const bot = seat === seatA ? botA : botB;
      const act = pickAction(state, seat, bot, rngBox);
      if (seat === seatA && (act.type === 'PLAY_CARD' || act.type === 'USE_HERO_ABILITY' || act.type === 'USE_RESERVE_SUPPORT')) {
        actedThisDayA = true;
      }
      const res = apply(state, act);
      if (!res.ok) throw new Error(`AI illegal action (${bot}): ${res.error}`);
      state = res.state;
      steps++;
    }

    if (state.winner === null) capped++;
    else if (state.winner === seatA) winsA++;
    else winsB++;
  }

  return { winsA, winsB, capped, emptyDaysA, totalDaysA };
}

const gCount = Number(process.argv[2] || 20);
const r1 = runBench('normal', 'random', gCount);
const r2 = runBench('hard', 'easy', gCount);
const r3 = runBench('hard', 'normal', Math.min(16, gCount));

console.log(`Normal vs Random (${gCount} mirrored games): ${r1.winsA}W-${r1.winsB}L (${((r1.winsA / gCount) * 100).toFixed(1)}%), capped=${r1.capped}, emptyDays=${r1.emptyDaysA}/${r1.totalDaysA}`);
console.log(`Hard vs Easy     (${gCount} mirrored games): ${r2.winsA}W-${r2.winsB}L (${((r2.winsA / gCount) * 100).toFixed(1)}%), capped=${r2.capped}, emptyDays=${r2.emptyDaysA}/${r2.totalDaysA}`);
console.log(`Hard vs Normal   (${Math.min(16, gCount)} mirrored games): ${r3.winsA}W-${r3.winsB}L (${((r3.winsA / Math.min(16, gCount)) * 100).toFixed(1)}%), capped=${r3.capped}`);

if (r1.winsA / gCount < 0.9 || r2.winsA / gCount < 0.8 || r1.capped > 0 || r2.capped > 0) {
  process.exit(1);
}
