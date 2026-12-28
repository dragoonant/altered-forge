import React, { useMemo, useState } from 'react';
import { ART_MANIFEST } from '../data/artManifest';
import { CARDS, CARD_BY_ID } from '../data/cards.generated';
import { DECKS } from '../data/decks.generated';
import type { DeckDef, PlayableFaction } from '../engine/types';
import { CardFace, FACTION_COLORS } from './CardFace';
import type { ZoomTarget } from './CardZoom';

interface DeckBuilderProps {
  customDecks: DeckDef[];
  onSaveDecks: (next: DeckDef[]) => void;
  onBack: () => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
}

const FACTIONS: { id: PlayableFaction; name: string }[] = [
  { id: 'AX', name: 'Axiom' },
  { id: 'BR', name: 'Bravos' },
  { id: 'LY', name: 'Lyra' },
  { id: 'MU', name: 'Muna' },
  { id: 'OR', name: 'Ordis' },
  { id: 'YZ', name: 'Yzmir' },
];

/** Full Altered Constructed Deck Builder (AF-R01..AF-R04: 39+1, mono-faction, <=3/name, <=15 Rares) */
export const DeckBuilder: React.FC<DeckBuilderProps> = ({
  customDecks,
  onSaveDecks,
  onBack,
  onShowZoom,
  onHideZoom,
}) => {
  const [faction, setFaction] = useState<PlayableFaction>('BR');
  const [heroId, setHeroId] = useState<string>('ALT_CORE_B_BR_01_C');
  const [deckName, setDeckName] = useState<string>('My Bravos Expedition');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [msg, setMsg] = useState<string | null>(null);

  const factionHeroes = useMemo(
    () => CARDS.filter((c) => c.type === 'HERO' && c.faction === faction),
    [faction]
  );

  const poolCards = useMemo(
    () =>
      CARDS.filter((c) => {
        if (c.faction !== faction || c.type === 'HERO' || c.type === 'TOKEN') return false;
        if (typeFilter === 'UNIQUE') {
          if (c.rarity !== 'UNIQUE') return false;
        } else if (typeFilter !== 'ALL' && c.type !== typeFilter) {
          return false;
        }
        if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      }).sort((a, b) => (a.rarity === 'UNIQUE' ? -1 : b.rarity === 'UNIQUE' ? 1 : 0) || a.handCost - b.handCost || a.name.localeCompare(b.name)),
    [faction, typeFilter, search]
  );

  const stats = useMemo(() => {
    let total = 0;
    let rares = 0;
    let uniques = 0;
    const byName = new Map<string, number>();
    for (const [cid, qty] of Object.entries(counts)) {
      if (qty <= 0) continue;
      const c = CARD_BY_ID[cid];
      if (!c) continue;
      total += qty;
      if (c.rarity === 'RARE') rares += qty;
      if (c.rarity === 'UNIQUE') uniques += qty;
      byName.set(c.name, (byName.get(c.name) ?? 0) + qty);
    }
    const overName = [...byName.entries()].find(([, q]) => q > 3);
    const errors: string[] = [];
    if (total < 39) errors.push(`Need ${39 - total} more cards (min 39).`);
    if (rares > 15) errors.push(`Too many Rares (${rares}/15).`);
    if (uniques > 3) errors.push(`Too many Uniques (${uniques}/3).`);
    if (overName) errors.push(`Max 3 copies of "${overName[0]}" (have ${overName[1]}).`);
    return { total, rares, uniques, byName, errors, valid: errors.length === 0 };
  }, [counts]);

  const switchFaction = (f: PlayableFaction) => {
    setFaction(f);
    const firstHero = CARDS.find((c) => c.type === 'HERO' && c.faction === f);
    if (firstHero) setHeroId(firstHero.id);
    setCounts({});
    setEditingId(null);
    setMsg(null);
  };

  const adjustCard = (cardId: string, delta: number) => {
    const def = CARD_BY_ID[cardId];
    if (!def) return;
    setCounts((prev) => {
      const cur = prev[cardId] ?? 0;
      const next = Math.max(0, cur + delta);
      if (delta > 0) {
        if (def.rarity === 'UNIQUE' && cur >= 1) return prev;
        // Check <= 3 per name across rarities
        let nameTotal = 0;
        for (const [k, v] of Object.entries(prev)) {
          if (CARD_BY_ID[k]?.name === def.name) nameTotal += v;
        }
        if (nameTotal >= 3) return prev;
      }
      const copy = { ...prev };
      if (next === 0) delete copy[cardId];
      else copy[cardId] = next;
      return copy;
    });
  };

  const loadTemplate = (deck: DeckDef) => {
    setFaction(deck.faction);
    setHeroId(deck.heroId);
    setDeckName(deck.category === 'custom' ? deck.name : `${deck.shortName} (Custom)`);
    setEditingId(deck.category === 'custom' ? deck.id : null);
    const next: Record<string, number> = {};
    for (const [cid, qty] of deck.cards) next[cid] = qty;
    setCounts(next);
    setMsg(`Loaded "${deck.name}" into editor.`);
  };

  const handleSave = () => {
    if (!stats.valid) return;
    const id = editingId ?? `custom-${faction.toLowerCase()}-${Date.now()}`;
    const trimmed = deckName.trim() || `Custom ${faction} Deck`;
    const newDeck: DeckDef = {
      id,
      name: trimmed,
      shortName: trimmed.slice(0, 18),
      category: 'custom',
      faction,
      heroId,
      tagline: `Custom ${faction} deck (${stats.total}+1 cards, ${stats.rares} Rares).`,
      cards: Object.entries(counts).filter(([, q]) => q > 0) as [string, number][],
    };
    const next = [...customDecks.filter((d) => d.id !== id), newDeck];
    onSaveDecks(next);
    setEditingId(id);
    setMsg(`Saved "${trimmed}"! Available in Expedition Match & Rediscovery Cup.`);
  };

  const deleteCustom = (id: string) => {
    onSaveDecks(customDecks.filter((d) => d.id !== id));
    if (editingId === id) setEditingId(null);
  };

  return (
    <div className="af-screen af-builder-screen" data-testid="deck-builder-screen">
      <img src={ART_MANIFEST.playmat} alt="" className="af-screen-bg" draggable={false} aria-hidden="true" />
      <div className="af-screen-scrim" aria-hidden="true" />

      <div className="af-picker-shell">
        <div className="af-screen-topbar">
          <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={onBack}>
            ← Title
          </button>
          <div className="af-tab-row">
            {FACTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`af-chip ${faction === f.id ? 'af-chip--active' : ''}`}
                style={{ borderColor: FACTION_COLORS[f.id] }}
                onClick={() => switchFaction(f.id)}
              >
                {f.name}
              </button>
            ))}
          </div>
          <select
            className="af-select"
            value=""
            onChange={(e) => {
              const found = [...DECKS, ...customDecks].find((d) => d.id === e.target.value);
              if (found) loadTemplate(found);
            }}
          >
            <option value="">Clone Existing Deck…</option>
            {DECKS.map((d) => (
              <option key={d.id} value={d.id}>
                [{d.faction}] {d.shortName}
              </option>
            ))}
          </select>
        </div>

        <div className="af-builder-layout">
          {/* Left: Card Catalog */}
          <div className="af-builder-catalog">
            <div className="af-builder-filters">
              <input
                type="text"
                className="af-input"
                placeholder="Search card name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {(['ALL', 'UNIQUE', 'CHARACTER', 'SPELL', 'LANDMARK', 'EXPEDITION_PERMANENT'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`af-chip ${typeFilter === t ? 'af-chip--active' : ''}`}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'ALL'
                    ? 'All'
                    : t === 'UNIQUE'
                      ? '★ Unique'
                      : t === 'EXPEDITION_PERMANENT'
                        ? 'Gear'
                        : t[0] + t.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <div className="af-picker-grid">
              {poolCards.map((c) => {
                const qty = counts[c.id] ?? 0;
                return (
                  <div key={c.id} className="af-builder-card-slot">
                    <CardFace
                      cardId={c.id}
                      size="picker"
                      countBadge={qty > 0 ? qty : undefined}
                      onShowZoom={onShowZoom}
                      onHideZoom={onHideZoom}
                      onClick={() => adjustCard(c.id, 1)}
                    />
                    <div className="af-builder-qty-row">
                      <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={() => adjustCard(c.id, -1)} disabled={qty === 0}>
                        −
                      </button>
                      <span>{qty}/3</span>
                      <button type="button" className="af-btn af-btn--tiny" onClick={() => adjustCard(c.id, 1)}>
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Current Deck Roster */}
          <div className="af-builder-sidebar">
            <input
              type="text"
              className="af-input"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder="Deck Name"
            />
            <div className="af-hero-pick-row">
              {factionHeroes.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`af-chip ${heroId === h.id ? 'af-chip--active' : ''}`}
                  onClick={() => setHeroId(h.id)}
                >
                  {h.name.split('&')[0].trim()}
                </button>
              ))}
            </div>

            <div className="af-builder-legality">
              <span>Cards: <strong>{stats.total}/39+</strong></span>
              <span>Rares: <strong>{stats.rares}/15</strong></span>
              <span>Uniques: <strong>{stats.uniques}/3</strong></span>
            </div>
            {stats.errors.length > 0 && (
              <div className="af-builder-errors">
                {stats.errors.map((e) => <div key={e}>• {e}</div>)}
              </div>
            )}
            {msg && <div className="af-builder-msg">{msg}</div>}

            <button type="button" className="af-btn af-btn--gold" disabled={!stats.valid} onClick={handleSave}>
              Save Custom Deck
            </button>

            <div className="af-builder-roster">
              {Object.entries(counts).map(([cid, qty]) => {
                const c = CARD_BY_ID[cid];
                if (!c) return null;
                return (
                  <div key={cid} className="af-roster-row">
                    <span>{qty}× {c.name} {c.rarity === 'RARE' ? '★' : ''}</span>
                    <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={() => adjustCard(cid, -1)}>
                      −
                    </button>
                  </div>
                );
              })}
            </div>

            {customDecks.length > 0 && (
              <div className="af-custom-list">
                <div className="af-modal-kicker">SAVED CUSTOM DECKS ({customDecks.length})</div>
                {customDecks.map((cd) => (
                  <div key={cd.id} className="af-roster-row">
                    <button type="button" className="af-log-card-link" onClick={() => loadTemplate(cd)}>
                      [{cd.faction}] {cd.name}
                    </button>
                    <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={() => deleteCustom(cd.id)}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
