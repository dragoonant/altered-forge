import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ART_MANIFEST } from '../data/artManifest';
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardEffect } from '../data/effects';
import { legalActions, query } from '../engine';
import type { Action, CardInstance, ExpeditionKind, GameState, LogEntry, Seat } from '../engine/types';
import type { TutorialHighlight } from '../dojo/tutorialScenarios';
import { BattleFxLayer } from './BattleFxLayer';
import { CardBack } from './CardBack';
import { CardFace } from './CardFace';
import type { ZoomTarget } from './CardZoom';
import { ChoiceModal } from './ChoiceModal';
import type { FxSpeed } from './storage';

interface BattleArenaProps {
  state: GameState;
  fxSpeed: FxSpeed;
  fastMode: boolean;
  autoMode: boolean;
  onDispatch: (action: Action) => void;
  onExitToTitle: () => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
  onClearTransientZoom: () => void;
  onFxBusyChange: (busy: boolean) => void;
  onPlaySfx: (entry: LogEntry) => void;
  onExportBugReport: () => void;
  tutorialBanner?: React.ReactNode;
  tutorialHighlight?: TutorialHighlight;
}

interface DragState {
  uid: string;
  cardId: string;
  from: 'hand' | 'reserve';
  useScout: boolean;
  x: number;
  y: number;
  isTouch: boolean;
  cost: number;
}

const TERRAIN_META = {
  forest: { icon: '🌲', label: 'F', cls: 'af-t--f' },
  mountain: { icon: '⛰', label: 'M', cls: 'af-t--m' },
  water: { icon: '🌊', label: 'W', cls: 'af-t--w' },
};

export const BattleArena: React.FC<BattleArenaProps> = ({
  state,
  fxSpeed,
  fastMode,
  autoMode,
  onDispatch,
  onExitToTitle,
  onShowZoom,
  onHideZoom,
  onClearTransientZoom,
  onFxBusyChange,
  onPlaySfx,
  onExportBugReport,
  tutorialBanner,
  tutorialHighlight,
}) => {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [pileViewer, setPileViewer] = useState<{ title: string; cards: CardInstance[]; sorted?: boolean } | null>(null);
  const [discountPrompt, setDiscountPrompt] = useState<{
    card: CardInstance;
    from: 'hand' | 'reserve';
    exp?: ExpeditionKind;
    useScout: boolean;
    fullCost: number;
    discCost: number;
    candidates: CardInstance[];
  } | null>(null);
  const [toast, setToast] = useState<{ msg: string; expiresAt: number } | null>(null);
  const [scoutToggle, setScoutToggle] = useState(false);

  const handTrayRef = useRef<HTMLDivElement | null>(null);
  const [handGap, setHandGap] = useState<number>(8);

  const legal = useMemo(() => legalActions(state), [state]);
  const p0 = state.players[0];
  const p1 = state.players[1];
  const isMyAfternoon = !state.pending && state.phase === 'AFTERNOON' && state.activeSeat === 0 && !autoMode;

  const canPass = isMyAfternoon && legal.some((a) => a.type === 'PASS_TURN' && a.seat === 0);
  const canHeroAbility = isMyAfternoon && legal.some((a) => a.type === 'USE_HERO_ABILITY' && a.seat === 0);

  const showToast = (msg: string) => {
    setToast({ msg, expiresAt: Date.now() + 4200 });
  };

  // Sweep toast automatically
  useEffect(() => {
    if (!toast) return;
    const iv = window.setInterval(() => {
      if (Date.now() >= toast.expiresAt) setToast(null);
    }, 250);
    return () => window.clearInterval(iv);
  }, [toast]);

  // Clear transient hover zoom & drags on state/log advance, blur, Escape (gundam-forge Safari fix!)
  useEffect(() => {
    onClearTransientZoom();
    setDrag(null);
  }, [state.log.length, onClearTransientZoom]);

  useEffect(() => {
    const onBlur = () => {
      setDrag(null);
      onClearTransientZoom();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'l' || e.key === 'L') setLogOpen((o) => !o);
      if (e.key === 'Escape') {
        setDrag(null);
        setPileViewer(null);
        setLogOpen(false);
      }
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClearTransientZoom]);

  // Measure hand tray width for separated non-cramped cards whenever room permits (Rule 30 / gundam-forge lesson)
  useEffect(() => {
    const el = handTrayRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const recalc = () => {
      const w = el.clientWidth;
      const count = p0.hand.length;
      if (count <= 1) {
        setHandGap(8);
        return;
      }
      const firstCard = el.querySelector('.af-card') as HTMLElement | null;
      const cardW = firstCard?.offsetWidth || (w < 640 ? 74 : 98);
      const needed = count * cardW + (count - 1) * 8;
      if (needed <= w - 8) {
        setHandGap(8);
      } else {
        const overlap = Math.max(-Math.floor(cardW * 0.42), Math.floor((w - 8 - count * cardW) / (count - 1)));
        setHandGap(overlap);
      }
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [p0.hand.length]);

  // Rule 31: Synchronous pointerdown drag-to-play ONLY (never play on tap/click!)
  const startCardDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    card: CardInstance,
    from: 'hand' | 'reserve'
  ) => {
    if (e.button === 2) return;
    const def = CARD_BY_ID[card.cardId];
    const spec = getCardEffect(card.cardId);
    const useScout = Boolean(scoutToggle && from === 'hand' && spec.scoutCost !== undefined);
    const reason = query.whyNot(state, 0, card.uid, from, useScout);

    const startX = e.clientX;
    const startY = e.clientY;
    const isTouch = e.pointerType !== 'mouse';
    const thresh = isTouch ? 10 : 6;
    let dragging = false;
    const cost = query.effectiveCost(state, 0, card, from, useScout, false);

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging && dist >= thresh) {
        if (reason) {
          showToast(reason);
          cleanup();
          return;
        }
        dragging = true;
        onHideZoom();
        setDrag({
          uid: card.uid,
          cardId: card.cardId,
          from,
          useScout,
          x: ev.clientX,
          y: ev.clientY,
          isTouch,
          cost,
        });
      } else if (dragging) {
        setDrag((prev) => (prev ? { ...prev, x: ev.clientX, y: ev.clientY } : null));
      }
    };

    const onUp = (ev: PointerEvent) => {
      cleanup();
      if (!dragging) {
        // Rule 31: Clicking/tapping a card NEVER plays it! Show helpful hint or whyNot.
        if (isMyAfternoon) {
          showToast(reason || `Drag ${def.name} onto the battlefield to play it.`);
        }
        return;
      }
      setDrag(null);
      // Determine drop zone under pointer
      const under = document.elementsFromPoint(ev.clientX, ev.clientY);
      const zoneEl = under.find((el) => el.hasAttribute('data-drop-zone')) as HTMLElement | undefined;
      const dropZone = zoneEl?.getAttribute('data-drop-zone');
      if (!dropZone || dropZone === 'cancel') return;

      const needsExp = def.type === 'CHARACTER' || def.type === 'EXPEDITION_PERMANENT';
      let exp: ExpeditionKind | undefined;
      if (needsExp) {
        if (dropZone === 'exp-hero') exp = 'hero';
        else if (dropZone === 'exp-companion') exp = 'companion';
        else return; // must drop into Hero or Companion Expedition
      }

      // Paint Prison optional Reserve discard discount prompt (Audit #14: let player choose which Reserve card or pay full!)
      const discCandidates = spec.optionalReserveDiscardDiscount
        ? p0.reserve.filter((r) => r.uid !== card.uid)
        : [];
      if (discCandidates.length > 0 && spec.optionalReserveDiscardDiscount) {
        const discCost = query.effectiveCost(state, 0, card, from, useScout, true);
        setDiscountPrompt({
          card,
          from,
          exp,
          useScout,
          fullCost: cost,
          discCost,
          candidates: discCandidates,
        });
        setScoutToggle(false);
        return;
      }

      onDispatch({
        type: 'PLAY_CARD',
        seat: 0,
        uid: card.uid,
        from,
        expedition: exp,
        useScout,
      });
      setScoutToggle(false);
    };

    const onCancel = () => {
      cleanup();
      setDrag(null);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const heroTot0 = query.expeditionTotals(state, 0, 'hero');
  const heroTot1 = query.expeditionTotals(state, 1, 'hero');
  const compTot0 = query.expeditionTotals(state, 0, 'companion');
  const compTot1 = query.expeditionTotals(state, 1, 'companion');
  const readyMana0 = query.countReadyMana(state, 0);
  const readyMana1 = query.countReadyMana(state, 1);

  const openDeckViewer = (seat: Seat) => {
    if (seat === 1) {
      showToast(`Opponent Deck has ${p1.deck.length} hidden cards remaining.`);
      return;
    }
    const sorted = [...p0.deck].sort((a, b) => {
      const ca = CARD_BY_ID[a.cardId];
      const cb = CARD_BY_ID[b.cardId];
      return (ca?.handCost ?? 0) - (cb?.handCost ?? 0) || (ca?.name ?? '').localeCompare(cb?.name ?? '');
    });
    setPileViewer({ title: `Your Deck (${p0.deck.length} remaining — sorted to keep order hidden)`, cards: sorted, sorted: true });
  };

  const openDiscardViewer = (seat: Seat) => {
    const cards = state.players[seat].discard;
    setPileViewer({
      title: `${seat === 0 ? 'Your' : "Opponent's"} Discard Pile (${cards.length})`,
      cards: [...cards].reverse(),
    });
  };

  const openReserveViewer = (seat: Seat) => {
    const cards = state.players[seat].reserve;
    setPileViewer({
      title: `${seat === 0 ? 'Your' : "Opponent's"} Reserve (${cards.length}/${query.reserveLimit(state, seat)})`,
      cards,
    });
  };

  const renderStatBar = (tot: ReturnType<typeof query.expeditionTotals>, oppTot: ReturnType<typeof query.expeditionTotals>) => (
    <div className={`af-exp-stats ${tot.willAdvance ? 'af-exp-stats--win' : ''}`}>
      {(['forest', 'mountain', 'water'] as const).map((t) => {
        const active = tot.activeTerrains.includes(t);
        const winning = active && !tot.hasDefender && tot[t] > 0 && tot[t] > oppTot[t];
        return (
          <span
            key={t}
            className={`af-exp-stat ${TERRAIN_META[t].cls} ${active ? 'af-exp-stat--active' : 'af-exp-stat--idle'} ${winning ? 'af-exp-stat--winning' : ''}`}
          >
            {TERRAIN_META[t].icon} {tot[t]}
          </span>
        );
      })}
      {tot.hasDefender && <span className="af-exp-def-tag">🛡 DEF</span>}
      {tot.willAdvance && <span className="af-exp-adv-tag">▲ ADV</span>}
    </div>
  );

  const dragDef = drag ? CARD_BY_ID[drag.cardId] : null;
  const dragNeedsExp = dragDef && (dragDef.type === 'CHARACTER' || dragDef.type === 'EXPEDITION_PERMANENT');
  const hasScoutInHand = p0.hand.some((c) => getCardEffect(c.cardId).scoutCost !== undefined);

  return (
    <div
      className={`af-arena ${state.inArena ? 'af-arena--tiebreaker' : ''} ${isMyAfternoon ? 'af-arena--my-turn' : ''}`}
      data-testid="battle-arena"
    >
      {/* Rule 39: Real <img> playmat backdrop (never CSS var relative URL) */}
      <img src={ART_MANIFEST.playmat} alt="" className="af-playmat-img" draggable={false} aria-hidden="true" />
      <div className="af-playmat-vignette" aria-hidden="true" />

      {tutorialBanner}

      {/* Top Bar: Opponent Hand (SVG card backs), Opponent Piles, Controls */}
      <header className="af-top-strip">
        <div className="af-top-left">
          <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={onExitToTitle}>
            ← Menu
          </button>
          <div className="af-pile-row af-pile-row--top">
            <button type="button" className="af-pile-chip" data-fx-anchor="deck-1" onClick={() => openDeckViewer(1)}>
              <span className="af-pile-chip-icon">🂠</span>
              <span className="af-pile-chip-val">{p1.deck.length}</span>
              <span className="af-pile-chip-lbl">FOE DECK</span>
            </button>
            <button type="button" className="af-pile-chip" data-fx-anchor="discard-1" onClick={() => openDiscardViewer(1)}>
              <span className="af-pile-chip-icon">✦</span>
              <span className="af-pile-chip-val">{p1.discard.length}</span>
              <span className="af-pile-chip-lbl">FOE DISC</span>
            </button>
          </div>
        </div>

        <div className="af-foe-hand-zone" data-fx-anchor="hand-1">
          <span className="af-foe-hand-lbl">FOE HAND ({p1.hand.length})</span>
          <div className="af-foe-hand-cards">
            {p1.hand.map((c) => (
              <CardBack key={c.uid} compact />
            ))}
          </div>
        </div>

        <div className="af-top-right">
          <div className="af-mana-badge" data-fx-anchor="mana-1">
            <span className="af-mana-gem">◆</span>
            <span>{readyMana1}/{p1.mana.length}</span>
            <span className="af-mana-lbl">FOE MANA</span>
          </div>
          <div className="af-hero-mini" data-fx-anchor="hero-1">
            <CardFace
              cardId={p1.hero.cardId}
              inst={p1.hero}
              size="mini"
              onShowZoom={onShowZoom}
              onHideZoom={onHideZoom}
            />
          </div>
          <button type="button" className="af-btn af-btn--tiny" onClick={() => setLogOpen((o) => !o)} data-testid="toggle-log-btn">
            Log ({state.log.length})
          </button>
        </div>
      </header>

      {/* Opponent Reserve & Landmarks Bar */}
      <div className="af-sub-tray af-sub-tray--foe">
        <div className="af-tray-group" data-fx-anchor="reserve-1">
          <button type="button" className="af-tray-label-btn" onClick={() => openReserveViewer(1)}>
            FOE RESERVE ({p1.reserve.length}/{query.reserveLimit(state, 1)})
          </button>
          <div className="af-mini-row">
            {p1.reserve.map((c) => (
              <CardFace
                key={c.uid}
                cardId={c.cardId}
                inst={c}
                size="mini"
                dataFxAnchor={`card-${c.uid}`}
                onShowZoom={onShowZoom}
                onHideZoom={onHideZoom}
              />
            ))}
          </div>
        </div>
        <div className="af-tray-group" data-fx-anchor="landmarks-1">
          <span className="af-tray-label">FOE PERMANENTS ({p1.landmarks.length}/2)</span>
          <div className="af-mini-row">
            {p1.landmarks.map((c) => (
              <CardFace
                key={c.uid}
                cardId={c.cardId}
                inst={c}
                size="mini"
                dataFxAnchor={`card-${c.uid}`}
                onShowZoom={onShowZoom}
                onHideZoom={onHideZoom}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Main Battlefield: Opponent Expeditions / Center Adventure Track / Player Expeditions */}
      <main className="af-board-core" data-drop-zone={drag && !dragNeedsExp ? 'spell-cast' : undefined}>
        {/* Opponent Expeditions Row */}
        <div className="af-exp-row af-exp-row--foe">
          <section className="af-exp-lane" data-fx-anchor="exp-1-hero">
            <div className="af-exp-header">
              <span className="af-exp-name">FOE HERO EXPEDITION</span>
              {renderStatBar(heroTot1, heroTot0)}
            </div>
            <div className="af-exp-cards">
              {p1.expeditions.hero.map((c) => (
                <CardFace
                  key={c.uid}
                  cardId={c.cardId}
                  inst={c}
                  size="board"
                  dataFxAnchor={`card-${c.uid}`}
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                />
              ))}
            </div>
          </section>

          <section className="af-exp-lane" data-fx-anchor="exp-1-companion">
            <div className="af-exp-header">
              <span className="af-exp-name">FOE COMPANION EXPEDITION</span>
              {renderStatBar(compTot1, compTot0)}
            </div>
            <div className="af-exp-cards">
              {p1.expeditions.companion.map((c) => (
                <CardFace
                  key={c.uid}
                  cardId={c.cardId}
                  inst={c}
                  size="board"
                  dataFxAnchor={`card-${c.uid}`}
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                />
              ))}
            </div>
          </section>
        </div>

        {/* Center Horizontal 8-Region Tumult Adventure Track */}
        <section className={`af-track ${state.inArena ? 'af-track--arena' : ''}`} data-testid="adventure-track">
          {state.regions.map((r) => {
            const p0H = p0.heroPos === r.index;
            const p0C = p0.companionPos === r.index;
            const p1H = p1.heroPos === r.index;
            const p1C = p1.companionPos === r.index;
            return (
              <div
                key={r.index}
                className={`af-region ${r.revealed ? 'af-region--open' : 'af-region--hidden'} ${r.tumultCardIndex === null ? 'af-region--start' : ''}`}
              >
                <div className="af-region-markers af-region-markers--top">
                  {p1H && <span className="af-token af-token--foe-h">F-H ▶</span>}
                  {p1C && <span className="af-token af-token--foe-c">◀ F-C</span>}
                </div>
                <div className="af-region-terrains">
                  {r.revealed ? (
                    r.terrains.map((t) => (
                      <span key={t} className={`af-region-pip ${TERRAIN_META[t].cls}`}>
                        {TERRAIN_META[t].icon}
                      </span>
                    ))
                  ) : (
                    <span className="af-region-mystery">
                      <span className="af-region-mystery-star">✦</span>
                      <span className="af-region-mystery-word"> TUMULT</span>
                    </span>
                  )}
                </div>
                <div className="af-region-name">{r.revealed ? r.name : 'Unexplored'}</div>
                <div className="af-region-markers af-region-markers--bot">
                  {p0H && <span className="af-token af-token--you-h">YOU-H ▶</span>}
                  {p0C && <span className="af-token af-token--you-c">◀ YOU-C</span>}
                </div>
              </div>
            );
          })}
        </section>

        {/* Player Expeditions Row (Drop targets for Characters & Expedition Permanents!) */}
        <div className="af-exp-row af-exp-row--you">
          <section
            className={`af-exp-lane af-exp-lane--you ${drag && dragNeedsExp ? 'af-exp-lane--drop-ready' : ''} ${tutorialHighlight === 'exp-hero' ? 'af-tut-highlight' : ''}`}
            data-drop-zone={drag ? (dragNeedsExp ? 'exp-hero' : 'spell-cast') : undefined}
            data-fx-anchor="exp-0-hero"
          >
            <div className="af-exp-header">
              <span className="af-exp-name">YOUR HERO EXPEDITION {drag && dragNeedsExp ? '• DROP HERE' : ''}</span>
              {renderStatBar(heroTot0, heroTot1)}
            </div>
            <div className="af-exp-cards">
              {p0.expeditions.hero.map((c) => (
                <CardFace
                  key={c.uid}
                  cardId={c.cardId}
                  inst={c}
                  size="board"
                  dataFxAnchor={`card-${c.uid}`}
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                />
              ))}
            </div>
          </section>

          <section
            className={`af-exp-lane af-exp-lane--you ${drag && dragNeedsExp ? 'af-exp-lane--drop-ready' : ''} ${tutorialHighlight === 'exp-companion' ? 'af-tut-highlight' : ''}`}
            data-drop-zone={drag ? (dragNeedsExp ? 'exp-companion' : 'spell-cast') : undefined}
            data-fx-anchor="exp-0-companion"
          >
            <div className="af-exp-header">
              <span className="af-exp-name">YOUR COMPANION EXPEDITION {drag && dragNeedsExp ? '• DROP HERE' : ''}</span>
              {renderStatBar(compTot0, compTot1)}
            </div>
            <div className="af-exp-cards">
              {p0.expeditions.companion.map((c) => (
                <CardFace
                  key={c.uid}
                  cardId={c.cardId}
                  inst={c}
                  size="board"
                  dataFxAnchor={`card-${c.uid}`}
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                />
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Player Reserve, Permanents & Mana Orbs Tray */}
      <div className="af-sub-tray af-sub-tray--you">
        <div className="af-mana-constellation" data-fx-anchor="mana-0">
          <div className="af-mana-readout">
            <span className="af-mana-big">{readyMana0}</span>
            <span className="af-mana-sep">/</span>
            <span>{p0.mana.length}</span>
            <span className="af-mana-lbl">MANA ORBS</span>
          </div>
          <div className="af-mana-orbs">
            {p0.mana.map((m, i) => {
              const readyIdx = p0.mana.slice(0, i + 1).filter((x) => !x.exhausted).length;
              const willSpend = drag && !m.exhausted && readyIdx <= drag.cost;
              return (
                <span
                  key={m.uid}
                  className={`af-mana-dot ${m.exhausted ? 'af-mana-dot--spent' : 'af-mana-dot--ready'} ${willSpend ? 'af-mana-dot--preview' : ''}`}
                />
              );
            })}
          </div>
        </div>

        <div className={`af-tray-group af-tray-group--reserve ${tutorialHighlight === 'reserve' ? 'af-tut-highlight' : ''}`} data-fx-anchor="reserve-0">
          <button type="button" className="af-tray-label-btn" onClick={() => openReserveViewer(0)}>
            YOUR RESERVE ({p0.reserve.length}/{query.reserveLimit(state, 0)})
          </button>
          <div className="af-mini-row">
            {p0.reserve.map((c) => {
              const playableRes = isMyAfternoon && query.whyNot(state, 0, c.uid, 'reserve', false) === null;
              const canSupport =
                isMyAfternoon && legal.some((a) => a.type === 'USE_RESERVE_SUPPORT' && a.seat === 0 && a.uid === c.uid);
              return (
                <div key={c.uid} className="af-reserve-slot">
                  <CardFace
                    cardId={c.cardId}
                    inst={c}
                    size="mini"
                    playable={playableRes}
                    effectiveCost={query.effectiveCost(state, 0, c, 'reserve', false, false)}
                    dataFxAnchor={`card-${c.uid}`}
                    onShowZoom={onShowZoom}
                    onHideZoom={onHideZoom}
                    onPointerDown={(e) => startCardDrag(e, c, 'reserve')}
                  />
                  {canSupport && (
                    <button
                      type="button"
                      className="af-support-pill"
                      onClick={() => onDispatch({ type: 'USE_RESERVE_SUPPORT', seat: 0, uid: c.uid })}
                    >
                      ◈ Support
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="af-tray-group" data-fx-anchor="landmarks-0">
          <span className="af-tray-label">YOUR PERMANENTS ({p0.landmarks.length}/2)</span>
          <div className="af-mini-row">
            {p0.landmarks.map((lm) => {
              const canTap =
                isMyAfternoon && legal.some((a) => a.type === 'USE_LANDMARK_ABILITY' && a.seat === 0 && a.uid === lm.uid);
              return (
                <div key={lm.uid} className="af-reserve-slot">
                  <CardFace
                    cardId={lm.cardId}
                    inst={lm}
                    size="mini"
                    playable={canTap}
                    dataFxAnchor={`card-${lm.uid}`}
                    onShowZoom={onShowZoom}
                    onHideZoom={onHideZoom}
                  />
                  {canTap && (
                    <button
                      type="button"
                      className="af-support-pill"
                      onClick={() => onDispatch({ type: 'USE_LANDMARK_ABILITY', seat: 0, uid: lm.uid })}
                    >
                      ⟳ Activate
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Dock: Deck & Discard Piles | Centered Hand Fan | Hero + Day Sundial Controls */}
      <footer className="af-bottom-dock" data-drop-zone={drag ? 'cancel' : undefined}>
        <div className="af-dock-left">
          <button type="button" className="af-pile-btn" data-fx-anchor="deck-0" onClick={() => openDeckViewer(0)}>
            <CardBack compact />
            <span className="af-pile-count">{p0.deck.length}</span>
            <span className="af-pile-lbl">DECK</span>
          </button>
          <button type="button" className="af-pile-btn" data-fx-anchor="discard-0" onClick={() => openDiscardViewer(0)}>
            <span className="af-pile-disc-box">{p0.discard.length}</span>
            <span className="af-pile-lbl">DISCARD</span>
          </button>
          <div className="af-hero-dock" data-fx-anchor="hero-0">
            <CardFace
              cardId={p0.hero.cardId}
              inst={p0.hero}
              size="mini"
              playable={canHeroAbility}
              onShowZoom={onShowZoom}
              onHideZoom={onHideZoom}
            />
            {canHeroAbility && (
              <button
                type="button"
                className="af-support-pill af-support-pill--hero"
                onClick={() => onDispatch({ type: 'USE_HERO_ABILITY', seat: 0 })}
              >
                ⟳ Hero
              </button>
            )}
          </div>
        </div>

        <div className={`af-hand-tray ${tutorialHighlight === 'hand' ? 'af-tut-highlight' : ''}`} ref={handTrayRef} data-fx-anchor="hand-0">
          {p0.hand.map((c, idx) => {
            const spec = getCardEffect(c.cardId);
            const useS = Boolean(scoutToggle && spec.scoutCost !== undefined);
            const playable = isMyAfternoon && query.whyNot(state, 0, c.uid, 'hand', useS) === null;
            const cost = query.effectiveCost(state, 0, c, 'hand', useS, false);
            return (
              <div
                key={c.uid}
                className={`af-hand-item ${drag?.uid === c.uid ? 'af-hand-item--dragging' : ''}`}
                style={{ marginLeft: idx === 0 ? 0 : handGap }}
              >
                <CardFace
                  cardId={c.cardId}
                  inst={c}
                  size="hand"
                  playable={playable}
                  dimmed={isMyAfternoon && !playable}
                  effectiveCost={cost}
                  scoutCost={spec.scoutCost}
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                  onPointerDown={(e) => startCardDrag(e, c, 'hand')}
                />
              </div>
            );
          })}
        </div>

        <div className="af-sundial">
          <div className="af-sundial-meta">
            <span className="af-day-pill">DAY {state.day}</span>
            <span className="af-phase-pill">{state.phase.replace('_', ' ')}</span>
          </div>
          <div className="af-turn-indicator">
            {state.winner !== null
              ? state.winner === 0
                ? 'VICTORY!'
                : 'DEFEAT'
              : state.activeSeat === 0
                ? 'YOUR TURN'
                : 'OPPONENT THINKING…'}
          </div>
          <div className="af-sundial-actions">
            {hasScoutInHand && isMyAfternoon && (
              <button
                type="button"
                className={`af-btn af-btn--tiny ${scoutToggle ? 'af-btn--teal' : 'af-btn--ghost'}`}
                onClick={() => setScoutToggle((v) => !v)}
              >
                {scoutToggle ? 'Scout ON' : 'Scout'}
              </button>
            )}
            <button
              type="button"
              className={`af-btn af-btn--gold af-pass-btn ${tutorialHighlight === 'pass' ? 'af-tut-highlight' : ''}`}
              disabled={!canPass}
              onClick={() => onDispatch({ type: 'PASS_TURN', seat: 0 })}
              data-testid="pass-turn-btn"
            >
              Pass Afternoon
            </button>
          </div>
        </div>
      </footer>

      {/* Drag Ghost */}
      {drag && (
        <div
          className="af-drag-ghost"
          style={{ left: drag.x, top: drag.isTouch ? drag.y - 68 : drag.y }}
        >
          <CardFace
            cardId={drag.cardId}
            size="hand"
            effectiveCost={drag.cost}
            onShowZoom={() => {}}
            onHideZoom={() => {}}
          />
          <div className="af-drag-hint">
            {dragNeedsExp ? 'Drop on Hero or Companion Expedition' : 'Drop on Battlefield to Cast'}
          </div>
        </div>
      )}

      {/* Toast Hint / whyNot */}
      {toast && <div className="af-toast">{toast.msg}</div>}

      {/* Rule 33 Choice / Setup / Expand / Night Cleanup Modal */}
      {!autoMode && (
        <ChoiceModal
          state={state}
          onSubmitChoice={(ids) => onDispatch({ type: 'ANSWER_CHOICE', seat: 0, choiceIds: ids })}
          onSubmitSetupMana={(uids) => onDispatch({ type: 'SETUP_PICK_MANA', seat: 0, uids })}
          onSubmitExpandMana={(uid) => onDispatch({ type: 'EXPAND_MANA', seat: 0, uid })}
          onSubmitNightKeep={(kind, keepUids) => onDispatch({ type: 'NIGHT_KEEP', seat: 0, kind, keepUids })}
          onShowZoom={onShowZoom}
          onHideZoom={onHideZoom}
        />
      )}

      {/* Paint Prison Optional Reserve-Discard Cost Discount Modal */}
      {discountPrompt && (
        <div className="af-modal-backdrop" onClick={() => setDiscountPrompt(null)}>
          <div className="af-modal af-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="af-modal-header">
              <div>
                <div className="af-modal-kicker">OPTIONAL COST DISCOUNT</div>
                <h2 className="af-modal-title">{CARD_BY_ID[discountPrompt.card.cardId]?.name}</h2>
                <p className="af-modal-sub">
                  Discard a card from your Reserve to cast for {discountPrompt.discCost} Mana, or pay the full {discountPrompt.fullCost} Mana.
                </p>
              </div>
              <button type="button" className="af-btn af-btn--ghost" onClick={() => setDiscountPrompt(null)}>
                Cancel
              </button>
            </div>
            <div className="af-picker-grid">
              {discountPrompt.candidates.map((rc) => (
                <CardFace
                  key={rc.uid}
                  cardId={rc.cardId}
                  inst={rc}
                  size="picker"
                  onShowZoom={onShowZoom}
                  onHideZoom={onHideZoom}
                  onClick={() => {
                    onDispatch({
                      type: 'PLAY_CARD',
                      seat: 0,
                      uid: discountPrompt.card.uid,
                      from: discountPrompt.from,
                      expedition: discountPrompt.exp,
                      useScout: discountPrompt.useScout,
                      discardReserveForDiscountUid: rc.uid,
                    });
                    setDiscountPrompt(null);
                  }}
                />
              ))}
            </div>
            <div className="af-modal-footer">
              <span className="af-modal-count">Ready Mana: {readyMana0}</span>
              <button
                type="button"
                className="af-btn af-btn--gold"
                disabled={discountPrompt.fullCost > readyMana0}
                onClick={() => {
                  onDispatch({
                    type: 'PLAY_CARD',
                    seat: 0,
                    uid: discountPrompt.card.uid,
                    from: discountPrompt.from,
                    expedition: discountPrompt.exp,
                    useScout: discountPrompt.useScout,
                  });
                  setDiscountPrompt(null);
                }}
              >
                Pay Full Cost ({discountPrompt.fullCost} Mana)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Open-Information Pile Viewer Modal (Rule 30 & Rule 33) */}
      {pileViewer && (
        <div className="af-modal-backdrop" onClick={() => setPileViewer(null)}>
          <div className="af-modal af-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="af-modal-header">
              <div>
                <div className="af-modal-kicker">OPEN INFORMATION VIEWER</div>
                <h2 className="af-modal-title">{pileViewer.title}</h2>
              </div>
              <button type="button" className="af-btn af-btn--ghost" onClick={() => setPileViewer(null)}>
                Close
              </button>
            </div>
            {pileViewer.cards.length === 0 ? (
              <p className="af-empty-note">This pile is currently empty.</p>
            ) : (
              <div className="af-picker-grid">
                {pileViewer.cards.map((c) => (
                  <CardFace
                    key={c.uid}
                    cardId={c.cardId}
                    inst={c}
                    size="picker"
                    onShowZoom={onShowZoom}
                    onHideZoom={onHideZoom}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Battle Log Drawer (Rule 30 + interactive hover/tap card zoom) */}
      <aside className={`af-log-drawer ${logOpen ? 'af-log-drawer--open' : ''}`} data-testid="log-drawer">
        <div className="af-log-header">
          <h3>Expedition Chronicle</h3>
          <div className="af-log-header-btns">
            <button type="button" className="af-btn af-btn--tiny af-btn--ghost" onClick={onExportBugReport}>
              Save Bug Report
            </button>
            <button type="button" className="af-btn af-btn--tiny" onClick={() => setLogOpen(false)}>
              Close
            </button>
          </div>
        </div>
        <div className="af-log-list">
          {[...state.log].reverse().map((entry) => {
            const cardId = entry.sourceCardId || entry.targetCardId;
            return (
              <div key={entry.id} className={`af-log-row af-log-row--s${entry.seat}`}>
                <div className="af-log-meta">
                  D{entry.day} • {entry.phase.replace('_', ' ')}
                </div>
                <div className="af-log-head">
                  {cardId ? (
                    <button
                      type="button"
                      className="af-log-card-link"
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'mouse') return;
                        const r = e.currentTarget.getBoundingClientRect();
                        onShowZoom({ cardId, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, preferLeft: true });
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType === 'mouse') onHideZoom();
                      }}
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        onShowZoom({ cardId, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, preferLeft: true, pinned: true });
                      }}
                    >
                      {entry.headline}
                    </button>
                  ) : (
                    <span>{entry.headline}</span>
                  )}
                </div>
                <div className="af-log-detail">{entry.detail}</div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Rule 40 Sequential FIFO Spotlight & SVG Targeting Arrows */}
      <BattleFxLayer
        log={state.log}
        speed={fxSpeed}
        fastMode={fastMode}
        onBusyChange={onFxBusyChange}
        onShowZoom={onShowZoom}
        onHideZoom={onHideZoom}
        onPlaySfx={onPlaySfx}
      />

      {/* Game Over Victory / Defeat Modal */}
      {state.winner !== null && (
        <div className="af-modal-backdrop" data-testid="game-over-modal">
          <div className="af-modal af-modal--gameover">
            <div className="af-modal-kicker">{state.winner === 0 ? 'EXPEDITION CONVERGENCE' : 'OPPONENT CONVERGED FIRST'}</div>
            <h2 className="af-gameover-title">{state.winner === 0 ? 'Victory in Asgartha!' : 'Expedition Defeated'}</h2>
            <p className="af-modal-sub">{state.winReason}</p>
            <div className="af-gameover-stats">
              <div>Days Elapsed: <strong>{state.day}</strong></div>
              <div>Your Progress: <strong>{p0.heroPos + (7 - p0.companionPos)} regions</strong></div>
              <div>Foe Progress: <strong>{p1.heroPos + (7 - p1.companionPos)} regions</strong></div>
            </div>
            <div className="af-modal-footer">
              <button type="button" className="af-btn af-btn--ghost" onClick={onExportBugReport}>
                Export Replay JSON
              </button>
              <button type="button" className="af-btn af-btn--gold" onClick={onExitToTitle}>
                Return to Atlas Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
