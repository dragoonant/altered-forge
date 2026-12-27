import React, { useState } from 'react';
import { ART_MANIFEST } from '../data/artManifest';
import { DECK_BY_ID, DECKS } from '../data/decks.generated';
import type { DeckDef } from '../engine/types';
import { FACTION_COLORS } from './CardFace';
import type { AiDifficulty } from './storage';

export interface CupRunState {
  playerDeckId: string;
  difficulty: AiDifficulty;
  round: 1 | 2 | 3;
  opponentIds: [string, string, string];
  status: 'active' | 'won' | 'lost';
}

interface CupScreenProps {
  cup: CupRunState | null;
  customDecks: DeckDef[];
  difficulty: AiDifficulty;
  onStartCup: (deck: DeckDef, diff: AiDifficulty) => void;
  onLaunchRound: () => void;
  onAbandonCup: () => void;
  onBack: () => void;
}

const ROUND_LABELS = ['Quarterfinal — Beyond the Gates', 'Semifinal — Trial by Frost', 'Grand Final — Tumult Convergence'];

/** 3-Round Rediscovery Cup Gauntlet Screen */
export const CupScreen: React.FC<CupScreenProps> = ({
  cup,
  customDecks,
  difficulty,
  onStartCup,
  onLaunchRound,
  onAbandonCup,
  onBack,
}) => {
  const allDecks = [...DECKS, ...customDecks];
  const [selectedId, setSelectedId] = useState(DECKS[0].id);
  const [diff, setDiff] = useState<AiDifficulty>(difficulty);
  const chosenDeck = allDecks.find((d) => d.id === selectedId) ?? DECKS[0];

  return (
    <div className="af-screen af-cup-screen" data-testid="cup-screen">
      <img src={ART_MANIFEST.playmat} alt="" className="af-screen-bg" draggable={false} aria-hidden="true" />
      <div className="af-screen-scrim" aria-hidden="true" />

      <div className="af-title-inner">
        <div className="af-screen-topbar">
          <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={onBack}>
            ← Title
          </button>
          <h1 className="af-sounds-title">🏆 Asgartha Rediscovery Cup</h1>
          {cup && (
            <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={onAbandonCup}>
              Reset Bracket
            </button>
          )}
        </div>

        {!cup ? (
          <div className="af-modal af-modal--wide" style={{ margin: '0 auto' }}>
            <div className="af-modal-kicker">3-ROUND TOURNAMENT BRACKET</div>
            <h2 className="af-modal-title">Choose Your Expedition Deck</h2>
            <div className="af-deck-strip" style={{ maxHeight: 280 }}>
              {allDecks.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`af-deck-pill ${d.id === selectedId ? 'af-deck-pill--active' : ''}`}
                  style={{ borderColor: d.id === selectedId ? FACTION_COLORS[d.faction] : undefined }}
                  onClick={() => setSelectedId(d.id)}
                >
                  <span className="af-deck-dot" style={{ background: FACTION_COLORS[d.faction] }} />
                  <span className="af-deck-pill-txt">{d.name}</span>
                </button>
              ))}
            </div>
            <div className="af-modal-footer">
              <div className="af-diff-row">
                {(['easy', 'normal', 'hard'] as AiDifficulty[]).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    className={`af-chip ${diff === lv ? 'af-chip--active' : ''}`}
                    onClick={() => setDiff(lv)}
                  >
                    {lv[0].toUpperCase() + lv.slice(1)} AI
                  </button>
                ))}
              </div>
              <button type="button" className="af-btn af-btn--gold" onClick={() => onStartCup(chosenDeck, diff)}>
                Enter Rediscovery Cup
              </button>
            </div>
          </div>
        ) : (
          <div className="af-cup-bracket">
            {cup.opponentIds.map((oppId, idx) => {
              const rNum = (idx + 1) as 1 | 2 | 3;
              const opp = DECK_BY_ID[oppId] ?? DECKS[idx];
              const isCurrent = cup.status === 'active' && cup.round === rNum;
              const isCleared = cup.status === 'won' || cup.round > rNum;
              return (
                <div key={oppId} className={`af-cup-round ${isCurrent ? 'af-cup-round--now' : ''} ${isCleared ? 'af-cup-round--done' : ''}`}>
                  <div className="af-modal-kicker">ROUND {rNum} • {ROUND_LABELS[idx]}</div>
                  <h3>vs {opp.name}</h3>
                  <p className="af-modal-sub">{opp.tagline}</p>
                  {isCleared && <span className="af-dojo-check">✓ VICTORY</span>}
                  {isCurrent && (
                    <button type="button" className="af-btn af-btn--gold" onClick={onLaunchRound}>
                      Play Round {rNum} Match
                    </button>
                  )}
                </div>
              );
            })}
            {cup.status === 'won' && (
              <div className="af-save-banner">
                <strong>🏆 Rediscovery Cup Champion!</strong>
                <button type="button" className="af-btn af-btn--gold" onClick={onAbandonCup}>
                  Start New Cup
                </button>
              </div>
            )}
            {cup.status === 'lost' && (
              <div className="af-save-banner af-save-banner--error">
                <strong>Eliminated in Round {cup.round}.</strong>
                <button type="button" className="af-btn af-btn--gold" onClick={onAbandonCup}>
                  Try Again
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
