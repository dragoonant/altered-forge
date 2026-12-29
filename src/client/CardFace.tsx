import React, { useEffect, useRef } from 'react';
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardArtUrl } from '../data/artManifest';
import type { CardInstance } from '../engine/types';
import type { ZoomTarget } from './CardZoom';

export const FACTION_COLORS: Record<string, string> = {
  AX: '#c47644',
  BR: '#e05547',
  LY: '#d45c9c',
  MU: '#46b06f',
  OR: '#4d87db',
  YZ: '#9c73fa',
  NE: '#5eead4',
};

interface CardFaceProps {
  cardId: string;
  inst?: CardInstance;
  size?: 'mini' | 'board' | 'hand' | 'picker';
  playable?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  effectiveCost?: number;
  scoutCost?: number;
  countBadge?: number;
  zoneLabel?: string;
  onShowZoom: (target: ZoomTarget) => void;
  onHideZoom: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  className?: string;
  dataFxAnchor?: string;
}

/** Universal Cartographer's Tumult Atlas Card Face (Rules 24, 31, 32) */
export const CardFace: React.FC<CardFaceProps> = ({
  cardId,
  inst,
  size = 'hand',
  playable = false,
  selected = false,
  dimmed = false,
  effectiveCost,
  scoutCost,
  countBadge,
  zoneLabel,
  onShowZoom,
  onHideZoom,
  onPointerDown,
  onClick,
  className = '',
  dataFxAnchor,
}) => {
  const def = CARD_BY_ID[cardId];
  const holdTimer = useRef<number | null>(null);
  const holdActive = useRef(false);
  const suppressClick = useRef(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const elRef = useRef<HTMLDivElement | null>(null);

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (holdActive.current) {
      holdActive.current = false;
      onHideZoom();
    }
  };

  useEffect(() => {
    return () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
      if (holdActive.current) onHideZoom();
    };
  }, [onHideZoom]);

  if (!def) return null;

  const color = FACTION_COLORS[def.faction] ?? '#c99846';
  const artUrl = getCardArtUrl(def.id, def.name);
  const boosts = inst?.boosts ?? 0;
  const asleep = inst?.statuses.includes('asleep') ?? false;
  const exhausted = inst?.exhausted ?? false;
  const fStat = asleep ? 0 : def.forest + boosts;
  const mStat = asleep ? 0 : def.mountain + boosts;
  const wStat = asleep ? 0 : def.water + boosts;
  const shownCost = effectiveCost ?? def.handCost;

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    // Rule 32 & 43: mouse hover zoom ONLY for pointing devices, passing cursor coordinates
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    onShowZoom({
      cardId,
      inst,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      pointerX: e.clientX,
      pointerY: e.clientY,
      isTouch: false,
    });
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    onHideZoom();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerDown?.(e);
    if (e.pointerType === 'mouse') return;
    // Touch tap-and-hold (~380ms, <10px movement) inspects card in place (Rule 32)
    startPos.current = { x: e.clientX, y: e.clientY };
    holdActive.current = false;
    suppressClick.current = false;
    const el = e.currentTarget;

    const onMove = (ev: PointerEvent) => {
      if (!startPos.current) return;
      if (Math.hypot(ev.clientX - startPos.current.x, ev.clientY - startPos.current.y) > 10) {
        cleanup();
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (holdTimer.current !== null) {
        window.clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }
      if (holdActive.current) {
        holdActive.current = false;
        suppressClick.current = true;
        onHideZoom();
        window.setTimeout(() => {
          suppressClick.current = false;
        }, 350);
      }
    };
    const onEnd = () => cleanup();

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd, { passive: true });
    window.addEventListener('pointercancel', onEnd, { passive: true });

    holdTimer.current = window.setTimeout(() => {
      holdActive.current = true;
      const rect = el.getBoundingClientRect();
      onShowZoom({
        cardId,
        inst,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        pointerX: startPos.current?.x,
        pointerY: startPos.current?.y,
        isTouch: true,
      });
    }, 380);
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    clearHold();
    onClick?.(e);
  };

  return (
    <div
      ref={elRef}
      data-card-id={cardId}
      data-fx-anchor={dataFxAnchor}
      className={[
        'af-card',
        `af-card--${size}`,
        playable ? 'af-card--playable' : '',
        selected ? 'af-card--selected' : '',
        dimmed ? 'af-card--dimmed' : '',
        exhausted ? 'af-card--exhausted' : '',
        def.rarity === 'RARE' ? 'af-card--rare' : '',
        def.rarity === 'UNIQUE' ? 'af-card--unique' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--af-faction': color } as React.CSSProperties}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <div className="af-card-stripe" />
      <div className="af-card-art-box">
        {artUrl ? (
          <img src={artUrl} alt={def.name} className="af-card-img" draggable={false} />
        ) : (
          <div
            className="af-card-art-placeholder"
            style={{ background: `radial-gradient(circle at 50% 35%, ${color}55, #1b130d 85%)` }}
          >
            <span className="af-card-emblem">{def.faction}</span>
            <span className="af-card-type-tiny">{def.subtypes[0] || def.type}</span>
          </div>
        )}

        {/* Top-left cost orbs (hand + reserve) */}
        {def.type !== 'HERO' && def.type !== 'TOKEN' && (
          <div className="af-card-costs">
            <span className="af-orb af-orb--hand">{shownCost}</span>
            <span className="af-orb af-orb--res">{def.reserveCost}</span>
            {scoutCost !== undefined && <span className="af-orb af-orb--scout">S{scoutCost}</span>}
          </div>
        )}

        {/* Top-right live status / boost / count pills */}
        <div className="af-card-badges">
          {def.rarity === 'UNIQUE' && size !== 'mini' && <span className="af-mini-badge af-mini-badge--unique">★</span>}
          {countBadge !== undefined && countBadge > 1 && <span className="af-mini-badge af-mini-badge--qty">×{countBadge}</span>}
          {boosts > 0 && <span className="af-mini-badge af-mini-badge--boost">+{boosts}</span>}
          {inst && inst.counters > 0 && <span className="af-mini-badge af-mini-badge--ctr">{inst.counters}</span>}
          {inst?.statuses.includes('anchored') && <span className="af-mini-badge af-mini-badge--anchored">⚓</span>}
          {inst?.statuses.includes('asleep') && <span className="af-mini-badge af-mini-badge--asleep">💤</span>}
          {inst?.statuses.includes('fleeting') && <span className="af-mini-badge af-mini-badge--fleeting">✦</span>}
          {exhausted && <span className="af-mini-badge af-mini-badge--exh">⟳</span>}
        </div>
      </div>

      <div className="af-card-footer">
        <div className="af-card-title">{def.name}</div>
        {(def.type === 'CHARACTER' || def.type === 'TOKEN') ? (
          <div className="af-card-stats">
            <span className="af-pip af-pip--f">{fStat}</span>
            <span className="af-pip af-pip--m">{mStat}</span>
            <span className="af-pip af-pip--w">{wStat}</span>
          </div>
        ) : (
          <div className="af-card-kind">{zoneLabel || def.type.replace('_', ' ')}</div>
        )}
      </div>
    </div>
  );
};
