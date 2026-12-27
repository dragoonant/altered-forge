// Altered Forge — 7-Lesson Guided Tutorial Dojo (Weiss Forge Coach Pattern, Rule 38)
// Every live scenario runs on the REAL engine with exact 39-card conservation and live step-by-step coaching!
import { DECK_BY_ID } from '../data/decks.generated';
import { createGame } from '../engine';
import type { CardInstance, GameState } from '../engine/types';

export type TutorialHighlight =
  | 'hand'
  | 'exp-hero'
  | 'exp-companion'
  | 'reserve'
  | 'pass'
  | 'track'
  | 'mana'
  | null;

export interface TutorialCoachStep {
  step: number;
  totalSteps: number;
  badge: string;
  title: string;
  body: string;
  actionHint: string;
  highlight: TutorialHighlight;
  isComplete?: boolean;
  takeaway?: string;
}

export interface DojoLesson {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  duration: string;
  concepts: string[];
  kind: 'anatomy' | 'scenario';
  goalSummary: string;
  coachTip: string;
  takeaway: string;
  buildState?: () => GameState;
  checkComplete?: (state: GameState) => boolean;
  evaluateCoach?: (state: GameState) => TutorialCoachStep;
}

function pullCardFromDeck(state: GameState, seat: 0 | 1, cardId: string): CardInstance {
  const p = state.players[seat];
  const idx = p.deck.findIndex((c) => c.cardId === cardId);
  if (idx >= 0) return p.deck.splice(idx, 1)[0];
  const hIdx = p.hand.findIndex((c) => c.cardId === cardId);
  if (hIdx >= 0) return p.hand.splice(hIdx, 1)[0];
  return p.deck.pop()!;
}

function makeBaseAfternoon(deck0Id: string, deck1Id: string, seed: number, manaCount = 4): GameState {
  const s = createGame({
    seed,
    decks: [DECK_BY_ID[deck0Id], DECK_BY_ID[deck1Id]],
    firstPlayer: 0,
    tumultIndices: [0, 1, 2],
  });
  // Put starting 6 cards back into deck so we can rig exact hands cleanly while preserving 39 cards!
  for (const seat of [0, 1] as const) {
    s.players[seat].deck.push(...s.players[seat].hand);
    s.players[seat].hand = [];
    for (let i = 0; i < manaCount; i++) {
      const orb = s.players[seat].deck.pop()!;
      orb.exhausted = false;
      s.players[seat].mana.push(orb);
    }
  }
  s.setupDone = [true, true];
  s.phase = 'AFTERNOON';
  s.activeSeat = 0;
  return s;
}

export const DOJO_LESSONS: DojoLesson[] = [
  {
    id: 'lesson-1-anatomy',
    number: 1,
    title: 'Card Anatomy & Asgartha Board Tour',
    subtitle: 'Visual primer: read every cost, terrain stat, trigger icon, and board zone before your first match.',
    duration: '~1–2 min',
    concepts: ['Hand vs Reserve Cost', '🌲/⛰/🌊 Stats', 'Board Zones'],
    kind: 'anatomy',
    goalSummary: 'Walk through the 4 card types and click through the Asgartha board map.',
    coachTip: 'Start here! Learn Hand vs Reserve cost, Forest/Mountain/Water stats, and what Reserve & Fleeting mean.',
    takeaway: 'Every card has two costs (blue Hand cost & amber Reserve cost) and Characters contribute Forest, Mountain, and Water stats to their Expedition.',
  },
  {
    id: 'lesson-2-afternoon',
    number: 2,
    title: 'Afternoon Play & Dual Expeditions',
    subtitle: 'Drag Characters into your Hero or Companion Expedition, then Pass to trigger Dusk.',
    duration: '~1 min',
    concepts: ['Drag-to-Play', 'Hero vs Companion Lanes', 'Passing to Dusk'],
    kind: 'scenario',
    goalSummary: 'Drag a Character from your Hand into your Hero Expedition and advance at Dusk!',
    coachTip:
      'Drag Haven Warrior (4/2/4) from your Hand into YOUR HERO EXPEDITION on the left, then click "Pass Afternoon" to score Dusk.',
    takeaway: 'During Afternoon, drag Characters into either Expedition. Passing ends your Afternoon — once both players pass, Dusk scores both lanes!',
    buildState: () => {
      const s = makeBaseAfternoon('starter-br-kojo', 'starter-ax-sierra', 201, 4);
      s.players[0].hand.push(
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_17_C'), // Haven Warrior 3 mana, 4/2/4
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_08_C')  // Bravos Pathfinder 2 mana, 0/3/3
      );
      s.players[1].hand.push(pullCardFromDeck(s, 1, 'ALT_CORE_B_AX_11_C'));
      s.players[1].passed = true; // Opponent already passed so your play + Pass scores Dusk immediately!
      return s;
    },
    checkComplete: (s) => s.players[0].heroPos >= 1 || s.players[0].companionPos <= 6,
    evaluateCoach: (s) => {
      if (s.players[0].heroPos >= 1 || s.players[0].companionPos <= 6) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'COMPLETE',
          title: 'Your Expedition Advanced!',
          body: 'Because your Expedition outscored the opponent in at least one active terrain at Dusk, your token moved forward 1 region and uncovered a Tumult card!',
          actionHint: 'Lesson complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'During Afternoon, drag Characters into either Expedition. Once both players Pass, Dusk scores both lanes and winning Expeditions march forward.',
        };
      }
      const deployed = s.players[0].expeditions.hero.length + s.players[0].expeditions.companion.length > 0;
      if (!deployed) {
        return {
          step: 1,
          totalSteps: 2,
          badge: 'DEPLOY CHARACTER',
          title: 'Drag Haven Warrior onto Hero Expedition',
          body: 'You have 4 ready Mana Orbs and your opponent already passed. Drag Haven Warrior (3 Mana, 4/2/4) from your Hand onto YOUR HERO EXPEDITION on the left.',
          actionHint: 'Action: Drag Haven Warrior from Hand → YOUR HERO EXPEDITION',
          highlight: 'hand',
        };
      }
      return {
        step: 2,
        totalSteps: 2,
        badge: 'SCORE DUSK',
        title: 'Click "Pass Afternoon" to Trigger Dusk',
        body: 'Nice deployment! Your Hero Expedition shows ▲ ADV because it beats the opponent’s 0/0/0. Click "Pass Afternoon" in the Sundial to score Dusk.',
        actionHint: 'Action: Click "Pass Afternoon" in the bottom-right Sundial',
        highlight: 'pass',
      };
    },
  },
  {
    id: 'lesson-3-dusk-tumult',
    number: 3,
    title: 'Dusk Terrain Math & Tumult Reveals',
    subtitle: 'Only terrains active on your current Region count! Win a matching terrain to advance & reveal Tumult.',
    duration: '~1 min',
    concepts: ['Active Region Terrains', 'Ignoring Inactive Stats', 'Tumult Flip'],
    kind: 'scenario',
    goalSummary: 'Win the Forest (🌲) or Water (🌊) terrain on Whispering Canopy to advance and flip the next Tumult.',
    coachTip:
      'Your Hero sits on Whispering Canopy (🌲 Forest / 🌊 Water). Opponent has 3 Mountain — ignore Mountain and drag Kappa (4/4/5) into Hero Expedition to beat their 0 Forest/Water!',
    takeaway: 'You only need to beat your opponent in ONE active terrain (strictly greater, and > 0) for that Expedition to advance — inactive terrains are ignored.',
    buildState: () => {
      const s = makeBaseAfternoon('starter-br-kojo', 'starter-ax-sierra', 301, 5);
      s.players[0].heroPos = 1; // Whispering Canopy (Forest / Water)
      s.regions[1].revealed = true;
      s.regions[2].revealed = true;
      s.players[1].expeditions.hero.push(pullCardFromDeck(s, 1, 'ALT_CORE_B_AX_04_C')); // 1/3/3
      s.players[0].hand.push(pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_13_C')); // Kappa 4/4/5 (Cost 4)
      s.players[1].passed = true;
      return s;
    },
    checkComplete: (s) => s.players[0].heroPos >= 2,
    evaluateCoach: (s) => {
      if (s.players[0].heroPos >= 2) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'COMPLETE',
          title: 'Terrain Mastery Unlocked!',
          body: 'Kappa’s 4 Forest and 5 Water overpowered the opponent on Whispering Canopy, marching your Hero onto Region 3!',
          actionHint: 'Lesson complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'Always check the glowing active terrain badges in your Expedition header — winning even ONE active terrain (strictly higher and > 0) advances you!',
        };
      }
      if (s.players[0].expeditions.hero.length === 0) {
        return {
          step: 1,
          totalSteps: 2,
          badge: 'READ THE REGION',
          title: 'Match Whispering Canopy’s Active Terrains',
          body: 'Look at the Adventure Track: your Hero sits on Whispering Canopy (🌲 Forest & 🌊 Water). Drag Kappa (4/4/5) into YOUR HERO EXPEDITION to overpower the opponent’s 1/3/3!',
          actionHint: 'Action: Drag Kappa from Hand → YOUR HERO EXPEDITION',
          highlight: 'exp-hero',
        };
      }
      return {
        step: 2,
        totalSteps: 2,
        badge: 'SCORE DUSK',
        title: 'Pass Afternoon to Advance!',
        body: 'Kappa puts you ahead on both 🌲 Forest (4 vs 1) and 🌊 Water (5 vs 3). Click "Pass Afternoon" to score Dusk and move forward!',
        actionHint: 'Action: Click "Pass Afternoon"',
        highlight: 'pass',
      };
    },
  },
  {
    id: 'lesson-4-reserve-fleeting',
    number: 4,
    title: 'The Reserve, Fleeting & Night Cleanup',
    subtitle: 'Characters rest into your Reserve at Night. Replay them from Reserve for bonus {R} triggers + Fleeting!',
    duration: '~1–2 min',
    concepts: ['Playing from Reserve', '{R} Triggers', 'Fleeting Status'],
    kind: 'scenario',
    goalSummary: 'Drag Ratatoskr from your Reserve onto an Expedition to trigger its {R} +2 Boost and see Fleeting in action.',
    coachTip:
      'Look at YOUR RESERVE above your hand: Ratatoskr (1/1/1) gains +2/+2/+2 when played from Reserve! Drag Ratatoskr into either Expedition.',
    takeaway: 'Every Character played from Reserve enters with Fleeting (✦) — it gets a second life and triggers {R} abilities, then goes to Discard at Night instead of returning to Reserve.',
    buildState: () => {
      const s = makeBaseAfternoon('starter-br-kojo', 'starter-ax-sierra', 401, 4);
      s.players[0].reserve.push(
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_04_C'), // Ratatoskr: {R} +2 boosts!
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_15_C')  // Haven Bouncer: {R} +1 boost
      );
      s.players[0].hand.push(pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_08_C'));
      s.players[1].passed = true;
      return s;
    },
    checkComplete: (s) =>
      s.players[0].expeditions.hero.some((c) => c.statuses.includes('fleeting') && c.boosts >= 1) ||
      s.players[0].expeditions.companion.some((c) => c.statuses.includes('fleeting') && c.boosts >= 1) ||
      s.day >= 2,
    evaluateCoach: (s) => {
      const done =
        s.players[0].expeditions.hero.some((c) => c.statuses.includes('fleeting') && c.boosts >= 1) ||
        s.players[0].expeditions.companion.some((c) => c.statuses.includes('fleeting') && c.boosts >= 1) ||
        s.day >= 2;
      if (done) {
        return {
          step: 1,
          totalSteps: 1,
          badge: 'COMPLETE',
          title: 'Reserve {R} Trigger Fired!',
          body: 'Playing from Reserve paid the amber Reserve cost, activated the {R} Boost trigger, and marked the Character Fleeting (✦) so it discards after this Day.',
          actionHint: 'Lesson complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'The Reserve is Altered’s signature comeback zone: cards get a second play with {R} triggers, and at Night you trim Reserve down to 2 cards.',
        };
      }
      return {
        step: 1,
        totalSteps: 1,
        badge: 'PLAY FROM RESERVE',
        title: 'Drag Ratatoskr out of YOUR RESERVE',
        body: 'Characters in YOUR RESERVE (the glowing tray just above your Hand) can be dragged onto the board just like Hand cards! Drag Ratatoskr onto either Expedition to trigger its {R} +2 Boost.',
        actionHint: 'Action: Drag Ratatoskr from YOUR RESERVE → Hero or Companion Expedition',
        highlight: 'reserve',
      };
    },
  },
  {
    id: 'lesson-5-support-hero',
    number: 5,
    title: 'Quick Actions: Reserve Support & Hero Powers',
    subtitle: 'Discard a Support card from Reserve or exhaust your Hero BEFORE taking your Main Action!',
    duration: '~1 min',
    concepts: ['Quick Actions', '◈ Reserve Support', 'Combo Sequencing'],
    kind: 'scenario',
    goalSummary: 'Use Issun-bōshi’s ◈ Support from Reserve (Quick Action), then drag a Character to get +1 free Boost!',
    coachTip:
      'Click "◈ Support" under Issun-bōshi in YOUR RESERVE first — it costs 0 Mana and does NOT end your turn! Then drag Bravos Pathfinder into an Expedition to receive the +1 Boost.',
    takeaway: 'Quick Actions (Reserve ◈ Support, Hero ⟳ abilities, Landmark activations) do NOT end your Afternoon turn — always fire them BEFORE your Main Action!',
    buildState: () => {
      const s = makeBaseAfternoon('starter-br-kojo', 'starter-or-sigismar', 501, 3);
      s.players[0].reserve.push(pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_05_C')); // Issun-boshi {D}: next char +1 boost
      s.players[0].hand.push(pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_08_C')); // Bravos Pathfinder
      s.players[1].passed = true;
      return s;
    },
    checkComplete: (s) =>
      s.players[0].expeditions.hero.some((c) => c.boosts >= 1) ||
      s.players[0].expeditions.companion.some((c) => c.boosts >= 1),
    evaluateCoach: (s) => {
      const boosted =
        s.players[0].expeditions.hero.some((c) => c.boosts >= 1) ||
        s.players[0].expeditions.companion.some((c) => c.boosts >= 1);
      if (boosted) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'COMPLETE',
          title: 'Quick Action + Main Action Combo!',
          body: 'You fired Issun-bōshi’s 0-Mana ◈ Support from Reserve and immediately followed up with a boosted Character on the very same turn!',
          actionHint: 'Lesson complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'Quick Actions never pass priority to your opponent — chain Reserve Supports and Hero powers before dropping your Character or Spell.',
        };
      }
      const supportUsed = s.players[0].reserve.length === 0;
      if (!supportUsed) {
        return {
          step: 1,
          totalSteps: 2,
          badge: 'QUICK ACTION',
          title: 'Activate ◈ Support on Issun-bōshi',
          body: 'Look at YOUR RESERVE: Issun-bōshi has a teal "◈ Support" button. Click it to discard Issun-bōshi for 0 Mana and buff your next Character this turn (+1/+1/+1) without ending your turn!',
          actionHint: 'Action: Click "◈ Support" under Issun-bōshi in YOUR RESERVE',
          highlight: 'reserve',
        };
      }
      return {
        step: 2,
        totalSteps: 2,
        badge: 'MAIN ACTION',
        title: 'Now Drag Bravos Pathfinder into Play!',
        body: 'Your turn is still active! Drag Bravos Pathfinder from your Hand onto either Expedition — it will enter with +1 Boost (1/4/4)!',
        actionHint: 'Action: Drag Bravos Pathfinder from Hand → either Expedition',
        highlight: 'hand',
      };
    },
  },
  {
    id: 'lesson-6-statuses',
    number: 6,
    title: 'Anchored, Asleep & Sabotage',
    subtitle: 'Anchored Characters stay through Night; Asleep shuts down a foe’s stats; Sabotage snipes their Reserve!',
    duration: '~1–2 min',
    concepts: ['💤 Asleep', '⚓ Anchored', 'Spell Casting'],
    kind: 'scenario',
    goalSummary: 'Put the opponent’s giant Cernunnos Asleep with Beauty Sleep OR deploy an Anchored Character.',
    coachTip:
      'Drag Beauty Sleep (1 Mana) onto the battlefield and target the opponent’s 4/4/4 Cernunnos to drop its Dusk stats to 0/0/0 — or play Sneezer Shroom to stay Anchored through Night!',
    takeaway: 'Asleep (💤) ignores a Character’s stats during Dusk (saving you from huge threats), while Anchored (⚓) lets your Character stay in its Expedition across Night Rest!',
    buildState: () => {
      const s = makeBaseAfternoon('starter-mu-teija', 'starter-mu-teija', 601, 4);
      s.players[1].expeditions.hero.push(pullCardFromDeck(s, 1, 'ALT_CORE_B_MU_14_C')); // Foe Cernunnos 4/4/4
      s.players[0].hand.push(
        pullCardFromDeck(s, 0, 'ALT_CORE_B_MU_28_C'), // Beauty Sleep (Cost 1)
        pullCardFromDeck(s, 0, 'ALT_CORE_B_MU_08_C')  // Sneezer Shroom (Anchored)
      );
      s.players[1].passed = true;
      return s;
    },
    checkComplete: (s) =>
      s.players[1].expeditions.hero.some((c) => c.statuses.includes('asleep')) ||
      s.players[0].expeditions.hero.some((c) => c.statuses.includes('anchored')) ||
      s.players[0].expeditions.companion.some((c) => c.statuses.includes('anchored')),
    evaluateCoach: (s) => {
      const done =
        s.players[1].expeditions.hero.some((c) => c.statuses.includes('asleep')) ||
        s.players[0].expeditions.hero.some((c) => c.statuses.includes('anchored')) ||
        s.players[0].expeditions.companion.some((c) => c.statuses.includes('anchored'));
      if (done) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'COMPLETE',
          title: 'Status Mastery Achieved!',
          body: 'You’ve seen how Status tokens reshape Dusk and Night Rest. Both ⚓ Anchored and 💤 Asleep keep a Character on the board through Night and clear afterward.',
          actionHint: 'Lesson complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'Use 💤 Asleep to neutralize giant opposing Characters for Dusk, and ⚓ Anchored to carry your own board presence into tomorrow!',
        };
      }
      if (s.pending) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'CHOOSE TARGET',
          title: 'Select Cernunnos in the Picker',
          body: 'Click the opponent’s Cernunnos (4/4/4) in the targeting modal and press Confirm to put it 💤 Asleep!',
          actionHint: 'Action: Click Cernunnos and click Confirm',
          highlight: null,
        };
      }
      return {
        step: 1,
        totalSteps: 2,
        badge: 'CAST SPELL OR ANCHOR',
        title: 'Drag Beauty Sleep onto the Battlefield',
        body: 'The foe’s Cernunnos (4/4/4) threatens Hero Expedition. Drag Beauty Sleep (1 Mana Spell) anywhere onto the battlefield to put it 💤 Asleep — or drag Sneezer Shroom to deploy an ⚓ Anchored Character!',
        actionHint: 'Action: Drag Beauty Sleep (or Sneezer Shroom) from Hand onto the board',
        highlight: 'hand',
      };
    },
  },
  {
    id: 'lesson-7-convergence',
    number: 7,
    title: 'Expedition Convergence & Winning the Game',
    subtitle: 'Win when your Hero and Companion Expeditions meet on the Adventure Track!',
    duration: '~1 min',
    concepts: ['Gigantic Keyword', 'Expedition Convergence', 'Claiming Victory'],
    kind: 'scenario',
    goalSummary: 'Deploy Shenlong (9/9/9) or Atlas (Gigantic!) and Pass Dusk to make your Expeditions meet and win!',
    coachTip:
      'Your Hero is on Region 4 and Companion is on Region 5 — just 1 step apart! Drag Atlas (Gigantic: counts in BOTH Expeditions!) or Shenlong into play, then Pass Afternoon to claim Victory!',
    takeaway: 'Victory belongs to the first explorer whose Hero and Companion Expeditions meet (or cross) on the Tumult Adventure Track. If both converge equally, play continues in the Tiebreaker Arena!',
    buildState: () => {
      const s = makeBaseAfternoon('starter-br-kojo', 'starter-ax-sierra', 701, 7);
      for (const r of s.regions) r.revealed = true;
      s.players[0].heroPos = 3;
      s.players[0].companionPos = 4; // 1 advance in either lane converges (heroPos >= companionPos)!
      s.players[1].heroPos = 2;
      s.players[1].companionPos = 5;
      s.players[0].hand.push(
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_20_C'), // Atlas (Gigantic 3/3/3)
        pullCardFromDeck(s, 0, 'ALT_CORE_B_BR_22_R1') // Shenlong (9/9/9)
      );
      s.players[1].passed = true;
      return s;
    },
    checkComplete: (s) => s.winner === 0,
    evaluateCoach: (s) => {
      if (s.winner === 0) {
        return {
          step: 2,
          totalSteps: 2,
          badge: 'GRADUATED',
          title: 'Victory in Asgartha!',
          body: 'Your Hero and Companion Expeditions converged on the Tumult Adventure Track! You are ready for full Expedition Matches, Deck Building, and the Rediscovery Cup!',
          actionHint: 'Dojo complete!',
          highlight: null,
          isComplete: true,
          takeaway: 'You’ve mastered every core Altered TCG phase: Morning Expand, Noon, Afternoon Quick/Main Actions, Reserve & Fleeting, Dusk Terrain Math, and Convergence!',
        };
      }
      const deployed = s.players[0].expeditions.hero.length + s.players[0].expeditions.companion.length > 0;
      if (!deployed) {
        return {
          step: 1,
          totalSteps: 2,
          badge: 'FINAL PUSH',
          title: 'Deploy Atlas (Gigantic) or Shenlong (9/9/9)',
          body: 'Look at the Adventure Track: YOU-H and YOU-C are only 1 region apart! Drag Atlas (Gigantic: counts in BOTH lanes!) or Shenlong (9/9/9) onto either Expedition.',
          actionHint: 'Action: Drag Atlas or Shenlong from Hand → either Expedition',
          highlight: 'hand',
        };
      }
      return {
        step: 2,
        totalSteps: 2,
        badge: 'CLAIM VICTORY',
        title: 'Pass Afternoon to Converge & Win!',
        body: 'Your Expedition is guaranteed to advance at Dusk and converge with its partner! Click "Pass Afternoon" to win the match.',
        actionHint: 'Action: Click "Pass Afternoon" in the Sundial',
        highlight: 'pass',
      };
    },
  },
];
