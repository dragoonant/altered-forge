import { describe, expect, it } from 'vitest';
import { DOJO_LESSONS } from '../src/dojo/tutorialScenarios';
import { apply, legalActions } from '../src/engine';
import type { CardInstance, GameState, Seat } from '../src/engine/types';

function countOwned(state: GameState, seat: Seat): number {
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
  return n;
}

describe('7-Lesson Tutorial Dojo Deterministic Scenarios (Rule 38)', () => {
  it('Ships Lesson 1 Anatomy + 6 deterministic 39-card-conserving rigged scenarios', () => {
    expect(DOJO_LESSONS.length).toBe(7);
    expect(DOJO_LESSONS[0].kind).toBe('anatomy');
    const scenarios = DOJO_LESSONS.filter((l) => l.kind === 'scenario');
    expect(scenarios.length).toBe(6);

    for (const lesson of scenarios) {
      const s = lesson.buildState!();
      expect(countOwned(s, 0), `${lesson.id} P0 conservation`).toBe(39);
      expect(countOwned(s, 1), `${lesson.id} P1 conservation`).toBe(39);
      expect(legalActions(s).length, `${lesson.id} legal actions`).toBeGreaterThan(0);
    }
  });

  it('Lesson 2 completes when playing Haven Warrior into Hero and passing Dusk', () => {
    const l2 = DOJO_LESSONS[1];
    let s = l2.buildState!();
    const hw = s.players[0].hand.find((c) => c.cardId === 'ALT_CORE_B_BR_17_C')!;
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: hw.uid, from: 'hand', expedition: 'hero' }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    expect(l2.checkComplete!(s)).toBe(true);
  });

  it('Lesson 7 completes when playing Shenlong and passing Dusk to converge Expeditions', () => {
    const l7 = DOJO_LESSONS[6];
    let s = l7.buildState!();
    const shen = s.players[0].hand.find((c) => c.cardId === 'ALT_CORE_B_BR_22_R1')!;
    s = apply(s, { type: 'PLAY_CARD', seat: 0, uid: shen.uid, from: 'hand', expedition: 'hero' }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    expect(l7.checkComplete!(s)).toBe(true);
    expect(s.winner).toBe(0);
  });
});
