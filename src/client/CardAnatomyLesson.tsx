import React, { useState } from 'react';
import { CardFace } from './CardFace';
import type { ZoomTarget } from './CardZoom';

interface CardAnatomyLessonProps {
  onComplete: () => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
}

const BOARD_ZONES = [
  {
    id: 'track',
    name: '8-Region Adventure Track',
    analogy: 'Tug-of-War Race (replaces Life Total!)',
    desc: 'Instead of attacking life points, your Hero marches right and your Companion marches left. Win Forest, Mountain, or Water at Dusk to advance — first player whose two markers meet wins!',
  },
  {
    id: 'mana',
    name: 'Mana Orbs',
    analogy: 'Lands / Mana Crystals (MTG / Hearthstone)',
    desc: 'You start Day 1 by turning 3 of your 6 opening cards into ready Mana Orbs. Each Morning after Day 1, you may add 1 more card from Hand as a Mana Orb. All Orbs ready every Morning.',
  },
  {
    id: 'reserve',
    name: 'The Reserve (Open Face-Up)',
    analogy: 'Open 2nd Hand / Staging Bay (limit 2 at Night)',
    desc: 'Every Night, surviving Characters move from Expeditions into your Reserve instead of dying! Next Day you can replay them for their brown Reserve Cost (often triggering {R} bonuses) — but cards played from Reserve gain Fleeting.',
  },
  {
    id: 'fleeting',
    name: 'Fleeting & Discard Pile',
    analogy: 'Exile / Graveyard (one-shot use)',
    desc: 'Normally cards go Expedition → Reserve → Discard (two lives!). A Fleeting card skips Reserve and goes straight to Discard. Discard piles reshuffle into your Deck if your Deck runs empty.',
  },
  {
    id: 'landmarks',
    name: 'Landmarks & Gear Permanents',
    analogy: 'Artifacts / Enchantments (limit 2 at Night)',
    desc: 'Stay on the board across Days giving At Noon bonuses, passive buffs, or tap {T} Quick Actions. Landmarks sit in your Permanent Bay; Expedition Permanents attach to one Expedition.',
  },
];

/** Rule 38 Lesson 1: Visual Card Anatomy & Interactive Asgartha Board Tour */
export const CardAnatomyLesson: React.FC<CardAnatomyLessonProps> = ({
  onComplete,
  onShowZoom,
  onHideZoom,
}) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [selectedZone, setSelectedZone] = useState<string>('track');
  const activeZone = BOARD_ZONES.find((z) => z.id === selectedZone) ?? BOARD_ZONES[0];

  return (
    <div className="af-anatomy-shell" data-testid="card-anatomy-lesson">
      <div className="af-anatomy-steps">
        <button type="button" className={`af-chip ${step === 0 ? 'af-chip--active' : ''}`} onClick={() => setStep(0)}>
          1. Four Card Types
        </button>
        <button type="button" className={`af-chip ${step === 1 ? 'af-chip--active' : ''}`} onClick={() => setStep(1)}>
          2. Reading Numbers &amp; Icons
        </button>
        <button type="button" className={`af-chip ${step === 2 ? 'af-chip--active' : ''}`} onClick={() => setStep(2)}>
          3. Interactive Board Tour
        </button>
      </div>

      {step === 0 && (
        <div className="af-anatomy-panel">
          <h3>The 4 Card Types in Altered</h3>
          <p className="af-modal-sub">
            Hover (desktop) or press &amp; hold (mobile) any card below to inspect its full text and Keyword Guide.
          </p>
          <div className="af-anatomy-cards">
            {[
              { id: 'ALT_CORE_B_BR_01_C', title: '1. Hero', note: 'Starts in play every match. Defines your single Faction & gives a signature ability.' },
              { id: 'ALT_CORE_B_BR_15_C', title: '2. Character', note: 'Deployed into Hero or Companion Expedition. Adds Forest/Mountain/Water power at Dusk, then rests to Reserve.' },
              { id: 'ALT_CORE_B_BR_26_C', title: '3. Spell', note: 'One-shot tactical effect. Goes to Reserve after resolving unless it has Fleeting (goes to Discard).' },
              { id: 'ALT_CORE_B_AX_24_C', title: '4. Permanent', note: 'Stays across Days (up to 2). Generates tokens, discounts, or Noon triggers.' },
            ].map((item) => (
              <div key={item.id} className="af-anatomy-card-col">
                <CardFace cardId={item.id} size="picker" onShowZoom={onShowZoom} onHideZoom={onHideZoom} />
                <strong>{item.title}</strong>
                <span>{item.note}</span>
              </div>
            ))}
          </div>
          <div className="af-modal-footer">
            <span />
            <button type="button" className="af-btn af-btn--gold" onClick={() => setStep(1)}>
              Next: Reading Numbers &amp; Icons →
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="af-anatomy-panel">
          <h3>Card Anatomy — What Every Number &amp; Icon Means</h3>
          <div className="af-callout-layout">
            <div className="af-callout-card">
              <CardFace cardId="ALT_CORE_B_BR_15_C" size="picker" onShowZoom={onShowZoom} onHideZoom={onHideZoom} />
            </div>
            <div className="af-callout-list">
              <div className="af-callout-item">
                <span className="af-orb af-orb--hand">3</span>
                <div>
                  <strong>Blue Orb = Hand Cost:</strong> Mana paid when playing this card from your Hand.
                </div>
              </div>
              <div className="af-callout-item">
                <span className="af-orb af-orb--res">3</span>
                <div>
                  <strong>Amber Orb = Reserve Cost:</strong> Mana paid when replaying from your Reserve (grants <strong>Fleeting</strong>).
                </div>
              </div>
              <div className="af-callout-item">
                <span className="af-pip af-pip--f">🌲 2</span>
                <span className="af-pip af-pip--m">⛰ 2</span>
                <span className="af-pip af-pip--w">🌊 2</span>
                <div>
                  <strong>Three Biome Stats:</strong> Forest, Mountain, and Water. At Dusk, only terrains shown on your Expedition’s current Region are compared!
                </div>
              </div>
              <div className="af-callout-item">
                <span className="af-chip af-chip--active">✋ / ◈ / ✦</span>
                <div>
                  <strong>Trigger Icons:</strong> ✋ <strong>Hand</strong> (played from Hand), ◈ <strong>Reserve</strong> (played from Reserve), ✦ <strong>Play</strong> (from anywhere), ◈ <strong>Support</strong> (discard from Reserve as a free Quick Action).
                </div>
              </div>
            </div>
          </div>
          <div className="af-modal-footer">
            <button type="button" className="af-btn af-btn--ghost" onClick={() => setStep(0)}>
              ← Back
            </button>
            <button type="button" className="af-btn af-btn--gold" onClick={() => setStep(2)}>
              Next: Interactive Board Tour →
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="af-anatomy-panel">
          <h3>Interactive Asgartha Board Tour</h3>
          <p className="af-modal-sub">Tap any board zone below to see how it works in plain-English TCG terms:</p>
          <div className="af-tour-zones">
            {BOARD_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                className={`af-tour-btn ${selectedZone === z.id ? 'af-tour-btn--active' : ''}`}
                onClick={() => setSelectedZone(z.id)}
              >
                <strong>{z.name}</strong>
                <span>{z.analogy}</span>
              </button>
            ))}
          </div>
          <div className="af-tour-detail">
            <div className="af-modal-kicker">{activeZone.analogy.toUpperCase()}</div>
            <h4>{activeZone.name}</h4>
            <p>{activeZone.desc}</p>
          </div>
          <div className="af-modal-footer">
            <button type="button" className="af-btn af-btn--ghost" onClick={() => setStep(1)}>
              ← Back
            </button>
            <button type="button" className="af-btn af-btn--gold" onClick={onComplete} data-testid="complete-lesson-1">
              Complete Lesson 1 &amp; Start Hands-On Drills →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
