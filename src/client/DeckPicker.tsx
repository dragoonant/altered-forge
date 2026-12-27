import React, { useMemo, useState } from 'react';
import { ART_MANIFEST } from '../data/artManifest';
import { CARD_BY_ID } from '../data/cards.generated';
import { DECKS } from '../data/decks.generated';
import type { DeckDef } from '../engine/types';
import { CardFace, FACTION_COLORS } from './CardFace';
import type { ZoomTarget } from './CardZoom';
import type { AiDifficulty } from './storage';

interface DeckPickerProps {
  customDecks: DeckDef[];
  difficulty: AiDifficulty;
  hasActiveSave: boolean;
  onDifficultyChange: (d: AiDifficulty) => void;
  onStartMatch: (d0: DeckDef, d1: DeckDef) => void;
  onBack: () => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
}

function computeDeckRadar(deck: DeckDef): {
  forest: number;
  mountain: number;
  water: number;
  tempo: number;
  reserve: number;
} {
  let f = 0;
  let m = 0;
  let w = 0;
  let lowCost = 0;
  let resVal = 0;
  let total = 0;
  for (const [cid, qty] of deck.cards) {
    const c = CARD_BY_ID[cid];
    if (!c) continue;
    total += qty;
    f += c.forest * qty;
    m += c.mountain * qty;
    w += c.water * qty;
    if (c.handCost <= 2) lowCost += qty;
    if (c.echoEffect || /\{R\}|Resupply|Reserve/i.test(c.mainEffect)) resVal += qty;
  }
  const scale = (v: number, max: number) => Math.min(100, Math.round((v / max) * 100));
  return {
    forest: scale(f, 115),
    mountain: scale(m, 115),
    water: scale(w, 115),
    tempo: scale(lowCost, Math.max(18, total * 0.5)),
    reserve: scale(resVal, 22),
  };
}

/** Dual Explorer Ledger Deck Picker with Starter/Meta/Custom Tabs + 5-Axis Matchup Telemetry */
export const DeckPicker: React.FC<DeckPickerProps> = ({
  customDecks,
  difficulty,
  hasActiveSave,
  onDifficultyChange,
  onStartMatch,
  onBack,
  onShowZoom,
  onHideZoom,
}) => {
  const allDecks = useMemo(() => [...DECKS, ...customDecks], [customDecks]);
  const [tab, setTab] = useState<'all' | 'starter' | 'meta' | 'custom'>('all');
  const [d0Id, setD0Id] = useState<string>(DECKS[0].id);
  const [d1Id, setD1Id] = useState<string>(DECKS[1].id);
  const [peekDeck, setPeekDeck] = useState<DeckDef | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const filtered = useMemo(() => {
    if (tab === 'all') return allDecks;
    return allDecks.filter((d) => d.category === tab);
  }, [allDecks, tab]);

  const d0 = allDecks.find((d) => d.id === d0Id) ?? DECKS[0];
  const d1 = allDecks.find((d) => d.id === d1Id) ?? DECKS[1];

  const r0 = useMemo(() => computeDeckRadar(d0), [d0]);
  const r1 = useMemo(() => computeDeckRadar(d1), [d1]);

  const handleRandomize = () => {
    const pool = filtered.length >= 2 ? filtered : allDecks;
    const i0 = Math.floor(Math.random() * pool.length);
    let i1 = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i1 === i0) i1 = (i0 + 1) % pool.length;
    setD0Id(pool[i0].id);
    setD1Id(pool[i1].id);
  };

  const handleLaunch = () => {
    if (hasActiveSave && !confirmOverwrite) {
      setConfirmOverwrite(true);
      return;
    }
    onStartMatch(d0, d1);
  };

  const renderLedger = (deck: DeckDef, side: 'you' | 'foe', onSelect: (id: string) => void) => {
    const fCol = FACTION_COLORS[deck.faction] ?? '#c99846';
    return (
      <div className="af-ledger" style={{ '--af-faction': fCol } as React.CSSProperties}>
        <div className="af-ledger-head">
          <span className="af-ledger-side">{side === 'you' ? 'YOUR EXPEDITION' : 'OPPONENT EXPEDITION'}</span>
          <span className={`af-cat-badge af-cat-badge--${deck.category}`}>{deck.category.toUpperCase()}</span>
        </div>
        <div className="af-ledger-hero-row">
          <CardFace
            cardId={deck.heroId}
            size="board"
            onShowZoom={onShowZoom}
            onHideZoom={onHideZoom}
          />
          <div className="af-ledger-info">
            <h3 className="af-ledger-name">{deck.name}</h3>
            <p className="af-ledger-tag">{deck.tagline}</p>
            <button type="button" className="af-btn af-btn--tiny" onClick={() => setPeekDeck(deck)}>
              Peek 40 Cards
            </button>
          </div>
        </div>
        <div className="af-deck-strip">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`af-deck-pill ${item.id === deck.id ? 'af-deck-pill--active' : ''}`}
              style={{ borderColor: item.id === deck.id ? FACTION_COLORS[item.faction] : undefined }}
              onClick={() => onSelect(item.id)}
            >
              <span className="af-deck-dot" style={{ background: FACTION_COLORS[item.faction] }} />
              <span className="af-deck-pill-txt">{item.shortName}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="af-screen af-picker-screen" data-testid="deck-picker-screen">
      <img src={ART_MANIFEST.playmat} alt="" className="af-screen-bg" draggable={false} aria-hidden="true" />
      <div className="af-screen-scrim" aria-hidden="true" />

      <div className="af-picker-shell">
        <div className="af-screen-topbar">
          <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={onBack}>
            ← Title
          </button>
          <div className="af-tab-row">
            {([
              ['all', `All (${allDecks.length})`],
              ['starter', 'Starters (6)'],
              ['meta', 'Meta (12)'],
              ['custom', `Custom (${customDecks.length})`],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`af-chip ${tab === k ? 'af-chip--active' : ''}`}
                onClick={() => setTab(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="af-top-actions">
            <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={() => { setD0Id(d1.id); setD1Id(d0.id); }}>
              ⇄ Swap
            </button>
            <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={() => setD1Id(d0.id)}>
              Mirror
            </button>
            <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={handleRandomize}>
              🎲 Surprise Me
            </button>
          </div>
        </div>

        <div className="af-dual-hangar">
          {renderLedger(d0, 'you', setD0Id)}

          {/* Center Matchup Telemetry */}
          <div className="af-telemetry">
            <div className="af-telemetry-title">MATCHUP TELEMETRY</div>
            {([
              ['🌲 Forest', r0.forest, r1.forest],
              ['⛰ Mountain', r0.mountain, r1.mountain],
              ['🌊 Water', r0.water, r1.water],
              ['⚡ Tempo', r0.tempo, r1.tempo],
              ['◈ Reserve', r0.reserve, r1.reserve],
            ] as const).map(([lbl, v0, v1]) => (
              <div key={lbl} className="af-radar-row">
                <span className="af-radar-val">{v0}</span>
                <div className="af-radar-bar af-radar-bar--l">
                  <div style={{ width: `${v0}%`, background: FACTION_COLORS[d0.faction] }} />
                </div>
                <span className="af-radar-lbl">{lbl}</span>
                <div className="af-radar-bar af-radar-bar--r">
                  <div style={{ width: `${v1}%`, background: FACTION_COLORS[d1.faction] }} />
                </div>
                <span className="af-radar-val">{v1}</span>
              </div>
            ))}

            <div className="af-diff-box">
              <span className="af-diff-lbl">AI Difficulty</span>
              <div className="af-diff-row">
                {(['easy', 'normal', 'hard'] as AiDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    className={`af-chip ${difficulty === diff ? 'af-chip--active' : ''}`}
                    onClick={() => onDifficultyChange(diff)}
                  >
                    {diff[0].toUpperCase() + diff.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {confirmOverwrite ? (
              <div className="af-overwrite-box">
                <span>Starting a new match will replace your saved match.</span>
                <div className="af-overwrite-btns">
                  <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={() => setConfirmOverwrite(false)}>
                    Cancel
                  </button>
                  <button type="button" className="af-btn af-btn--gold" onClick={() => onStartMatch(d0, d1)} data-testid="launch-match-btn">
                    Replace Save &amp; Launch
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="af-btn af-btn--gold af-launch-btn" onClick={handleLaunch} data-testid="launch-match-btn">
                Begin Expedition
              </button>
            )}
          </div>

          {renderLedger(d1, 'foe', setD1Id)}
        </div>
      </div>

      {/* Peek 40 Cards Modal (Rule 33) */}
      {peekDeck && (
        <div className="af-modal-backdrop" onClick={() => setPeekDeck(null)}>
          <div className="af-modal af-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="af-modal-header">
              <div>
                <div className="af-modal-kicker">{peekDeck.category.toUpperCase()} DECKLIST • 39 CARDS + 1 HERO</div>
                <h2 className="af-modal-title">{peekDeck.name}</h2>
              </div>
              <button type="button" className="af-btn af-btn--ghost" onClick={() => setPeekDeck(null)}>
                Close
              </button>
            </div>
            <div className="af-picker-grid">
              <CardFace cardId={peekDeck.heroId} size="picker" zoneLabel="HERO" onShowZoom={onShowZoom} onHideZoom={onHideZoom} />
              {peekDeck.cards.map(([cid, qty]) => (
                <CardFace key={cid} cardId={cid} size="picker" countBadge={qty} onShowZoom={onShowZoom} onHideZoom={onHideZoom} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
