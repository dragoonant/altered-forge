import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { audio, AUDIO_MANIFEST, type MusicTrack } from '../audio/audio';
import './styles.css';

const SoundsAudition: React.FC = () => {
  const [status, setStatus] = useState('Click any sound or music track to audition (not verified by ear until owner reviews).');
  const sfxTags = Object.keys(AUDIO_MANIFEST.sfx);
  const musicTracks: MusicTrack[] = ['title', 'battle', 'tense', 'victory', 'defeat'];

  return (
    <div className="af-screen af-sounds-screen">
      <div className="af-title-inner">
        <div className="af-screen-topbar">
          <a className="af-btn af-btn--ghost af-btn--tiny" href="./index.html">
            ← Back to Altered Forge
          </a>
          <h1 className="af-sounds-title">Altered Forge — Sound &amp; Music Audition</h1>
          <button type="button" className="af-btn af-btn--tiny" onClick={() => { audio.stopMusic(); setStatus('Music stopped.'); }}>
            Stop Music
          </button>
        </div>
        <p className="af-modal-sub">{status}</p>

        <h2 className="af-sounds-h2">Day-Cycle Instrumental Music</h2>
        <div className="af-sounds-grid">
          {musicTracks.map((tr) => (
            <button
              key={tr}
              type="button"
              className="af-btn af-btn--gold"
              onClick={() => {
                void audio.playMusic(tr);
                setStatus(`Playing music: ${tr} (${AUDIO_MANIFEST.music[tr] || 'not yet generated'})`);
              }}
            >
              ▶ {tr.toUpperCase()} {AUDIO_MANIFEST.music[tr] ? '' : '(pending M6)'}
            </button>
          ))}
        </div>

        <h2 className="af-sounds-h2">Multi-Take SFX Families ({sfxTags.length} families)</h2>
        <div className="af-sounds-grid">
          {(sfxTags.length > 0 ? sfxTags : ['play_card', 'boost', 'status', 'token', 'sabotage', 'resupply', 'draw', 'mana', 'dice', 'advance', 'tumult', 'hero', 'support', 'pass']).map((tag) => (
            <button
              key={tag}
              type="button"
              className="af-btn af-btn--ghost"
              onClick={() => {
                void audio.playSfx(tag);
                setStatus(`Played SFX: ${tag} (${AUDIO_MANIFEST.sfx[tag]?.length ?? 0} MP3 takes)`);
              }}
            >
              🔊 {tag} ({AUDIO_MANIFEST.sfx[tag]?.length ?? 0} takes)
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('sounds-root')!).render(
  <React.StrictMode>
    <SoundsAudition />
  </React.StrictMode>
);
