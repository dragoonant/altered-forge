import React, { useEffect, useState } from 'react';
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardEffect } from '../data/effects';
import { query } from '../engine';
import type { CardInstance, GameState } from '../engine/types';
import { CardFace } from './CardFace';
import type { ZoomTarget } from './CardZoom';

interface ChoiceModalProps {
  state: GameState;
  onSubmitChoice: (choiceIds: string[]) => void;
  onSubmitSetupMana: (uids: string[]) => void;
  onSubmitExpandMana: (uid: string | null) => void;
  onSubmitNightKeep: (kind: 'reserve' | 'landmarks', keepUids: string[]) => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
}

/** Rule 33 Visual Card-Grid Picker with Named Confirm & "Hide — Check Board" Peek Toggle */
export const ChoiceModal: React.FC<ChoiceModalProps> = ({
  state,
  onSubmitChoice,
  onSubmitSetupMana,
  onSubmitExpandMana,
  onSubmitNightKeep,
  onShowZoom,
  onHideZoom,
}) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [peeking, setPeeking] = useState(false);

  // Determine which player-0 prompt is active
  const isSetup = !state.pending && state.phase === 'SETUP_MANA' && state.activeSeat === 0;
  const isExpand = !state.pending && state.phase === 'MORNING_EXPAND' && state.activeSeat === 0;
  const rLimit = query.reserveLimit(state, 0);
  const countableReserve = state.players[0].reserve.filter((c) => !getCardEffect(c.cardId).exemptFromReserveLimit);
  const exemptReserve = state.players[0].reserve.filter((c) => Boolean(getCardEffect(c.cardId).exemptFromReserveLimit));
  const trueLandmarks = state.players[0].landmarks.filter((c) => CARD_BY_ID[c.cardId]?.type === 'LANDMARK');
  const isNightReserve =
    !state.pending &&
    state.phase === 'NIGHT' &&
    state.activeSeat === 0 &&
    countableReserve.length > rLimit;
  const isNightLandmark =
    !state.pending &&
    state.phase === 'NIGHT' &&
    state.activeSeat === 0 &&
    !isNightReserve &&
    trueLandmarks.length > 2;
  const pd = state.pending && state.pending.seat === 0 ? state.pending : null;

  const modalKey = pd
    ? pd.id
    : isSetup
      ? 'setup-0'
      : isExpand
        ? `expand-${state.day}`
        : isNightReserve
          ? `night-res-${state.day}`
          : isNightLandmark
            ? `night-lm-${state.day}`
            : '';

  useEffect(() => {
    setSelected([]);
    setPeeking(false);
    onHideZoom();
  }, [modalKey, onHideZoom]);

  if (!modalKey) return null;

  if (peeking) {
    return (
      <div className="af-peek-pill">
        <button type="button" className="af-btn af-btn--gold" onClick={() => setPeeking(false)}>
          Return to Prompt
        </button>
      </div>
    );
  }

  const toggleId = (id: string, max: number) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (max === 1) return [id];
      if (prev.length >= max) return prev;
      return [...prev, id];
    });
  };

  // 1. Setup: Pick 3 of 6 starting cards as Mana Orbs
  if (isSetup) {
    const hand = state.players[0].hand;
    const need = Math.min(3, hand.length);
    return (
      <div className="af-modal-backdrop" data-testid="choice-modal">
        <div className="af-modal af-modal--wide">
          <div className="af-modal-header">
            <div>
              <div className="af-modal-kicker">DAY 1 SETUP • STARTING MANA</div>
              <h2 className="af-modal-title">Choose {need} Cards to Place as Ready Mana Orbs</h2>
              <p className="af-modal-sub">
                Your remaining {hand.length - need} cards form your opening Hand. Hover (or press &amp; hold) any card to inspect.
              </p>
            </div>
            <button type="button" className="af-btn af-btn--ghost" onClick={() => setPeeking(true)}>
              Hide — Check Board
            </button>
          </div>
          <div className="af-picker-grid">
            {hand.map((c) => (
              <CardFace
                key={c.uid}
                cardId={c.cardId}
                inst={c}
                size="picker"
                selected={selected.includes(c.uid)}
                onShowZoom={onShowZoom}
                onHideZoom={onHideZoom}
                onClick={() => toggleId(c.uid, need)}
              />
            ))}
          </div>
          <div className="af-modal-footer">
            <span className="af-modal-count">Selected {selected.length} / {need} Mana Orbs</span>
            <button
              type="button"
              className="af-btn af-btn--gold"
              disabled={selected.length !== need}
              onClick={() => onSubmitSetupMana(selected)}
              data-testid="confirm-setup-mana"
            >
              Confirm {need} Mana Orbs
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Morning Expand (optional 1 card from Hand -> Mana Orb)
  if (isExpand) {
    const hand = state.players[0].hand;
    return (
      <div className="af-modal-backdrop" data-testid="choice-modal">
        <div className="af-modal af-modal--wide">
          <div className="af-modal-header">
            <div>
              <div className="af-modal-kicker">DAY {state.day} MORNING • EXPAND MANA</div>
              <h2 className="af-modal-title">Place 1 Card in Your Mana Zone? (Currently {state.players[0].mana.length} Orbs)</h2>
              <p className="af-modal-sub">
                Pick a card from your Hand to turn into a ready Mana Orb, or skip to keep all {hand.length} cards in Hand.
              </p>
            </div>
            <button type="button" className="af-btn af-btn--ghost" onClick={() => setPeeking(true)}>
              Hide — Check Board
            </button>
          </div>
          <div className="af-picker-grid">
            {hand.map((c) => (
              <CardFace
                key={c.uid}
                cardId={c.cardId}
                inst={c}
                size="picker"
                selected={selected.includes(c.uid)}
                onShowZoom={onShowZoom}
                onHideZoom={onHideZoom}
                onClick={() => toggleId(c.uid, 1)}
              />
            ))}
          </div>
          <div className="af-modal-footer">
            <button type="button" className="af-btn af-btn--ghost" onClick={() => onSubmitExpandMana(null)}>
              Skip — Keep Hand ({state.players[0].mana.length} Mana)
            </button>
            <button
              type="button"
              className="af-btn af-btn--gold"
              disabled={selected.length !== 1}
              onClick={() => onSubmitExpandMana(selected[0])}
            >
              Place Selected as Mana Orb
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Night Cleanup (Reserve Limit / Landmark Limit)
  if (isNightReserve || isNightLandmark) {
    const kind = isNightReserve ? 'reserve' : 'landmarks';
    const cards: CardInstance[] = isNightReserve ? countableReserve : trueLandmarks;
    const keepCount = isNightReserve ? rLimit : 2;
    return (
      <div className="af-modal-backdrop" data-testid="choice-modal">
        <div className="af-modal af-modal--wide">
          <div className="af-modal-header">
            <div>
              <div className="af-modal-kicker">DAY {state.day} NIGHT • {kind.toUpperCase()} LIMIT</div>
              <h2 className="af-modal-title">Keep {keepCount} Cards in Your {isNightReserve ? 'Reserve' : 'Landmark Zone'}</h2>
              <p className="af-modal-sub">
                Select the {keepCount} cards to keep; all others will be discarded.
                {isNightReserve && exemptReserve.length > 0
                  ? ` (${exemptReserve.map((c) => CARD_BY_ID[c.cardId]?.name).join(', ')} kept automatically — exempt from Reserve limit.)`
                  : ''}
              </p>
            </div>
            <button type="button" className="af-btn af-btn--ghost" onClick={() => setPeeking(true)}>
              Hide — Check Board
            </button>
          </div>
          <div className="af-picker-grid">
            {cards.map((c) => (
              <CardFace
                key={c.uid}
                cardId={c.cardId}
                inst={c}
                size="picker"
                selected={selected.includes(c.uid)}
                onShowZoom={onShowZoom}
                onHideZoom={onHideZoom}
                onClick={() => toggleId(c.uid, keepCount)}
              />
            ))}
          </div>
          <div className="af-modal-footer">
            <span className="af-modal-count">Keeping {selected.length} / {keepCount}</span>
            <button
              type="button"
              className="af-btn af-btn--gold"
              disabled={selected.length !== keepCount}
              onClick={() => onSubmitNightKeep(kind, selected)}
            >
              Keep {keepCount} &amp; Discard Rest
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Generic Engine PendingDecision (Cards, Targets, Expeditions, Modes, Yes/No)
  if (!pd) return null;
  const hasCardOptions = pd.options.some((o) => Boolean(o.cardId));

  let totalCostSelected = 0;
  if (pd.maxTotalHandCost !== undefined) {
    for (const id of selected) {
      const opt = pd.options.find((o) => o.id === id);
      if (opt?.cardId) totalCostSelected += CARD_BY_ID[opt.cardId]?.handCost ?? 0;
    }
  }
  const overCost = pd.maxTotalHandCost !== undefined && totalCostSelected > pd.maxTotalHandCost;
  const readyMana = query.countReadyMana(state, 0);
  const totalToughTax = query.totalChoiceToughTax(state, 0, selected);
  const overTough = totalToughTax > readyMana;
  const canConfirm = selected.length >= pd.min && selected.length <= pd.max && !overCost && !overTough;

  return (
    <div className="af-modal-backdrop" data-testid="choice-modal">
      <div className={`af-modal ${hasCardOptions ? 'af-modal--wide' : ''}`}>
        <div className="af-modal-header">
          <div>
            <div className="af-modal-kicker">DECISION REQUIRED</div>
            <h2 className="af-modal-title">{pd.title}</h2>
            <p className="af-modal-sub">{pd.prompt}</p>
          </div>
          <button type="button" className="af-btn af-btn--ghost" onClick={() => setPeeking(true)}>
            Hide — Check Board
          </button>
        </div>

        {hasCardOptions ? (
          <div className="af-picker-grid">
            {pd.options.map((opt) => (
              <div key={opt.id} className="af-picker-item">
                {opt.cardId ? (
                  <CardFace
                    cardId={opt.cardId}
                    size="picker"
                    selected={selected.includes(opt.id)}
                    zoneLabel={opt.seat === 0 ? `Your ${opt.expedition || opt.zone || ''}` : `Foe ${opt.expedition || opt.zone || ''}`}
                    onShowZoom={onShowZoom}
                    onHideZoom={onHideZoom}
                    onClick={() => toggleId(opt.id, pd.max)}
                  />
                ) : (
                  <button
                    type="button"
                    className={`af-choice-btn ${selected.includes(opt.id) ? 'af-choice-btn--sel' : ''}`}
                    onClick={() => toggleId(opt.id, pd.max)}
                  >
                    {opt.label}
                  </button>
                )}
                <div className="af-picker-caption">{opt.label}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="af-mode-list">
            {pd.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`af-choice-btn ${selected.includes(opt.id) ? 'af-choice-btn--sel' : ''}`}
                onClick={() => toggleId(opt.id, pd.max)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <div className="af-modal-footer">
          <span className="af-modal-count">
            {pd.maxTotalHandCost !== undefined
              ? `Selected ${selected.length}/${pd.max} • Cost ${totalCostSelected}/${pd.maxTotalHandCost}`
              : `Selected ${selected.length} / ${pd.min === pd.max ? pd.max : `${pd.min}–${pd.max}`}`}
            {totalToughTax > 0 ? ` • Tough Tax ${totalToughTax}/${readyMana} Mana` : ''}
          </span>
          <div className="af-modal-actions">
            {pd.min === 0 && (
              <button type="button" className="af-btn af-btn--ghost" onClick={() => onSubmitChoice([])}>
                {pd.declineLabel || 'Decline'}
              </button>
            )}
            <button
              type="button"
              className="af-btn af-btn--gold"
              disabled={!canConfirm}
              onClick={() => onSubmitChoice(selected)}
            >
              {pd.confirmLabel || 'Confirm'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
