import { describe, expect, it } from 'vitest';
import { chooseAiAction } from '../src/ai/decider';
import { DECK_BY_ID } from '../src/data/decks.generated';
import { apply, createGame, legalActions, view } from '../src/engine';

describe('Altered Forge AI Tactical Sanity', () => {
  it('Hard AI picks an active play over passing when holding affordable Characters on Day 1', () => {
    let s = createGame({
      seed: 4242,
      decks: [DECK_BY_ID['starter-br-kojo'], DECK_BY_ID['starter-ax-sierra']],
      firstPlayer: 0,
    });
    while (s.phase === 'SETUP_MANA') {
      const seat = s.activeSeat;
      const act = chooseAiAction(view(s, seat), seat, 'hard');
      s = apply(s, act).state;
    }
    expect(s.phase).toBe('AFTERNOON');
    const act = chooseAiAction(view(s, s.activeSeat), s.activeSeat, 'hard');
    // Should play a card rather than pass when holding playable cards
    const playable = legalActions(s).filter((a) => a.type === 'PLAY_CARD');
    if (playable.length > 0) {
      expect(act.type).not.toBe('PASS_TURN');
    }
  });

  it('Hard AI expands Mana early (Day 2 with 3 Mana Orbs) rather than skipping', () => {
    let s = createGame({
      seed: 1337,
      decks: [DECK_BY_ID['starter-mu-teija'], DECK_BY_ID['starter-or-sigismar']],
      firstPlayer: 0,
    });
    while (s.phase === 'SETUP_MANA') s = apply(s, legalActions(s)[0]).state;
    s = apply(s, { type: 'PASS_TURN', seat: 0 }).state;
    s = apply(s, { type: 'PASS_TURN', seat: 1 }).state;
    expect(s.phase).toBe('MORNING_EXPAND');
    const act = chooseAiAction(view(s, s.activeSeat), s.activeSeat, 'hard');
    expect(act.type).toBe('EXPAND_MANA');
    if (act.type === 'EXPAND_MANA') {
      expect(act.uid).not.toBeNull();
    }
  });
});
