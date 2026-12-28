import React, { useEffect, useState } from 'react';
import { ART_MANIFEST } from '../data/artManifest';
import type { FxSpeed, SaveEnvelope, UserPrefs } from './storage';
import { TITLE_VIDEOS } from './titleVideos';

interface TitleScreenProps {
  save: SaveEnvelope | null;
  saveError: string | null;
  prefs: UserPrefs;
  dojoDoneCount: number;
  dojoTotalCount: number;
  onContinue: () => void;
  onDiscardSave: () => void;
  onOpenDeckPicker: () => void;
  onOpenDojo: () => void;
  onOpenDeckBuilder: () => void;
  onOpenCup: () => void;
  onUpdatePrefs: (patch: Partial<UserPrefs>) => void;
}

/** Cartographer's Tumult Atlas Title Screen (Rules 21, 22, 28, 29, 36) */
export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  saveError,
  prefs,
  dojoDoneCount,
  dojoTotalCount,
  onContinue,
  onDiscardSave,
  onOpenDeckPicker,
  onOpenDojo,
  onOpenDeckBuilder,
  onOpenCup,
  onUpdatePrefs,
}) => {
  const [clipIdx, setClipIdx] = useState(0);

  useEffect(() => {
    if (TITLE_VIDEOS.length <= 1) return;
    const iv = window.setInterval(() => {
      setClipIdx((prev) => (prev + 1) % TITLE_VIDEOS.length);
    }, 9000);
    return () => window.clearInterval(iv);
  }, []);

  return (
    <div className="af-screen af-title-screen" data-testid="title-screen">
      <img src={ART_MANIFEST.playmat} alt="" className="af-screen-bg" draggable={false} aria-hidden="true" />
      {TITLE_VIDEOS.length > 0 && (
        <div className="af-title-video-layer" aria-hidden="true">
          {TITLE_VIDEOS.map((vid, idx) => (
            <video
              key={vid.id}
              src={vid.src}
              autoPlay
              loop
              muted
              playsInline
              className={`af-title-video ${idx === clipIdx ? 'is-active' : ''}`}
            />
          ))}
        </div>
      )}
      <div className="af-screen-scrim" aria-hidden="true" />

      <div className="af-title-inner">
        <div className="af-crest-row">
          <span className="af-crest-badge">ASGARTHA REDISCOVERY ARCHIVE • 18 HEROES • 6 FACTIONS</span>
        </div>

        <h1 className="af-title-wordmark">ALTERED FORGE</h1>
        <p className="af-title-tagline">
          Chart the Tumult Horizon across Forest, Mountain, and Water — 6 Official <em>Beyond the Gates</em> Starters &amp; 12 Competitive Meta Decks.
        </p>

        {/* Rule 22: Corrupt-save loud notice OR Continue Match card */}
        {saveError && (
          <div className="af-save-banner af-save-banner--error" data-testid="corrupt-save-banner">
            <div>
              <strong>Saved Match Unavailable:</strong> {saveError}
            </div>
            <button type="button" className="af-btn af-btn--tiny" onClick={onDiscardSave}>
              Discard Corrupt Save
            </button>
          </div>
        )}

        {save && (
          <div className="af-save-banner" data-testid="continue-banner">
            <div className="af-save-info">
              <div className="af-save-kicker">MATCH IN PROGRESS • {save.setup.difficulty.toUpperCase()} AI</div>
              <div className="af-save-matchup">
                {save.setup.deckNames[0]} <span className="af-vs">vs</span> {save.setup.deckNames[1]}
              </div>
              <div className="af-save-meta">
                Day {save.snapshot.day} • {save.snapshot.phase.replace('_', ' ')} • Your Regions:{' '}
                {save.snapshot.players[0].heroPos + (7 - save.snapshot.players[0].companionPos)} • Saved{' '}
                {new Date(save.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div className="af-save-btns">
              <button type="button" className="af-btn af-btn--gold" onClick={onContinue} data-testid="continue-match-btn">
                Continue Match
              </button>
              <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={onDiscardSave}>
                Discard
              </button>
            </div>
          </div>
        )}

        {/* 4 Core Mode Cards */}
        <div className="af-mode-grid">
          <button type="button" className="af-mode-card af-mode-card--primary" onClick={onOpenDeckPicker} data-testid="mode-play-btn">
            <span className="af-mode-icon">🧭</span>
            <span className="af-mode-title">Expedition Match</span>
            <span className="af-mode-desc">
              Pick from 6 Official Starters, 12 Meta Decks, or your Custom builds vs Easy / Normal / Hard AI.
            </span>
          </button>

          <button type="button" className="af-mode-card" onClick={onOpenDojo} data-testid="mode-dojo-btn">
            <span className="af-mode-icon">📜</span>
            <span className="af-mode-title">Tutorial Dojo ({dojoDoneCount}/{dojoTotalCount})</span>
            <span className="af-mode-desc">
              Visual Card Anatomy &amp; Board Tour + 6 deterministic hands-on lessons for Reserve, Fleeting, Dusk &amp; Arena.
            </span>
          </button>

          <button type="button" className="af-mode-card" onClick={onOpenDeckBuilder} data-testid="mode-builder-btn">
            <span className="af-mode-icon">⚒</span>
            <span className="af-mode-title">Deck Builder</span>
            <span className="af-mode-desc">
              Construct mono-faction 39+1 decks with full Altered legality checks (≤3 copies, ≤15 Rares).
            </span>
          </button>

          <button type="button" className="af-mode-card" onClick={onOpenCup} data-testid="mode-cup-btn">
            <span className="af-mode-icon">🏆</span>
            <span className="af-mode-title">Rediscovery Cup</span>
            <span className="af-mode-desc">
              3-Round gauntlet bracket across Asgartha’s factions — Quarterfinal, Semifinal, and Tumult Grand Final.
            </span>
          </button>
        </div>

        {/* Settings Ribbon */}
        <div className="af-prefs-bar">
          <div className="af-pref-item">
            <span>Effect Pace:</span>
            {(['full', 'quick', 'instant'] as FxSpeed[]).map((sp) => (
              <button
                key={sp}
                type="button"
                className={`af-chip ${prefs.fxSpeed === sp ? 'af-chip--active' : ''}`}
                onClick={() => onUpdatePrefs({ fxSpeed: sp })}
              >
                {sp[0].toUpperCase() + sp.slice(1)}
              </button>
            ))}
          </div>
          <div className="af-pref-item">
            <button
              type="button"
              className={`af-chip ${!prefs.muted ? 'af-chip--active' : ''}`}
              onClick={() => onUpdatePrefs({ muted: !prefs.muted })}
            >
              {prefs.muted ? '🔇 Muted' : '🔊 Audio On'}
            </button>
            <a className="af-chip af-chip--link" href="./sounds.html">
              Audition Sounds
            </a>
          </div>
        </div>

        <footer className="af-title-footer">
          Unofficial, non-commercial fan project for the Altered TCG • Original fan art, UI &amp; audio • Maintained by evilgouki
        </footer>
      </div>
    </div>
  );
};
