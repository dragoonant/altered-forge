import React, { useEffect } from 'react';
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardArtUrl } from '../data/artManifest';
import type { CardInstance } from '../engine/types';
import { collectGlossaryForCard, formatAlteredText } from './alteredGlossary';

export interface ZoomTarget {
  cardId: string;
  inst?: CardInstance;
  rect: { left: number; top: number; width: number; height: number };
  pointerX?: number;
  pointerY?: number;
  pinned?: boolean;
  preferLeft?: boolean;
  isTouch?: boolean;
}

interface CardZoomProps {
  target: ZoomTarget | null;
  onDismiss: () => void;
}

const FACTION_META: Record<string, { label: string; color: string }> = {
  AX: { label: 'Axiom', color: '#c47644' },
  BR: { label: 'Bravos', color: '#e05547' },
  LY: { label: 'Lyra', color: '#d45c9c' },
  MU: { label: 'Muna', color: '#46b06f' },
  OR: { label: 'Ordis', color: '#4d87db' },
  YZ: { label: 'Yzmir', color: '#9c73fa' },
  NE: { label: 'Tumult', color: '#5eead4' },
};

export const CardZoom: React.FC<CardZoomProps> = ({ target, onDismiss }) => {
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onDismiss]);

  if (!target) return null;
  const def = CARD_BY_ID[target.cardId];
  if (!def) return null;

  const artUrl = getCardArtUrl(def.id, def.name);
  const fMeta = FACTION_META[def.faction] ?? FACTION_META.NE;
  const glossary = collectGlossaryForCard(def, target.inst);
  const hasGlossary = glossary.length > 0;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const isNarrow = vw < 740;

  const cardW = isNarrow ? Math.min(250, vw - 24) : 272;
  const glossW = !isNarrow && hasGlossary ? 248 : 0;
  const totalW = cardW + (glossW ? glossW + 10 : 0);
  const estH = isNarrow ? (hasGlossary ? 470 : 370) : 410;

  // Rule 43: ALWAYS place zoomed card AWAY from the mouse cursor or finger so pointer NEVER blocks card text!
  const { rect, preferLeft, isTouch } = target;
  const px = target.pointerX ?? (rect.left + rect.width / 2);
  const py = target.pointerY ?? (rect.top + rect.height / 2);
  const pad = 10;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const rectRight = rect.left + rect.width;
  const rectBottom = rect.top + rect.height;

  let left = pad;
  let top = pad;

  if (preferLeft) {
    left = Math.min(rect.left - totalW - 16, px - totalW - 24);
    top = clamp(rect.top + rect.height / 2 - estH / 2, pad, vh - estH - pad);
  } else if (isTouch) {
    const aboveTop = Math.min(rect.top, py - 42) - estH - 14;
    const belowTop = Math.max(rectBottom, py + 48) + 14;
    if (aboveTop >= pad) {
      top = aboveTop;
      left = clamp(rect.left + rect.width / 2 - totalW / 2, pad, vw - totalW - pad);
    } else if (belowTop + estH + pad <= vh) {
      top = belowTop;
      left = clamp(rect.left + rect.width / 2 - totalW / 2, pad, vw - totalW - pad);
    } else {
      left = px < vw / 2 ? vw - totalW - pad : pad;
      top = clamp(vh / 2 - estH / 2, pad, vh - estH - pad);
    }
  } else {
    const gutter = 22;
    const rightLeft = Math.max(rectRight + gutter, px + 26);
    const leftLeft = Math.min(rect.left - gutter, px - 26) - totalW;
    const aboveTop = Math.min(rect.top - 16, py - 26) - estH;
    const belowTop = Math.max(rectBottom + 16, py + 26);
    const centeredTop = clamp(rect.top + rect.height / 2 - estH / 2, pad, vh - estH - pad);

    if (rect.top > vh * 0.65 && aboveTop >= pad) {
      top = aboveTop;
      left = clamp(rect.left + rect.width / 2 - totalW / 2, pad, vw - totalW - pad);
    } else if (px < vw / 2 && rightLeft + totalW + pad <= vw) {
      left = rightLeft;
      top = centeredTop;
    } else if (px >= vw / 2 && leftLeft >= pad) {
      left = leftLeft;
      top = centeredTop;
    } else if (rightLeft + totalW + pad <= vw) {
      left = rightLeft;
      top = centeredTop;
    } else if (leftLeft >= pad) {
      left = leftLeft;
      top = centeredTop;
    } else if (aboveTop >= pad) {
      top = aboveTop;
      left = clamp(rect.left + rect.width / 2 - totalW / 2, pad, vw - totalW - pad);
    } else if (belowTop + estH + pad <= vh) {
      top = belowTop;
      left = clamp(rect.left + rect.width / 2 - totalW / 2, pad, vw - totalW - pad);
    } else {
      left = px < vw / 2 ? vw - totalW - pad : pad;
      top = py < vh / 2 ? vh - estH - pad : pad;
    }
  }

  left = clamp(left, pad, Math.max(pad, vw - totalW - pad));
  top = clamp(top, pad, Math.max(pad, vh - estH - pad));

  // Hard Rule 43 guarantee: never let pointer fall inside zoom box when viewport has room on opposite side
  if (!target.pinned && px >= left - 8 && px <= left + totalW + 8 && py >= top - 8 && py <= top + estH + 8) {
    left = vw - totalW - pad - px > px - pad ? Math.max(pad, vw - totalW - pad) : pad;
    if (px >= left - 8 && px <= left + totalW + 8 && py >= top - 8 && py <= top + estH + 8) {
      top = py < vh / 2 ? Math.max(pad, vh - estH - pad) : pad;
    }
  }

  const boosts = target.inst?.boosts ?? 0;
  const asleep = target.inst?.statuses.includes('asleep') ?? false;
  const fStat = asleep ? 0 : def.forest + boosts;
  const mStat = asleep ? 0 : def.mountain + boosts;
  const wStat = asleep ? 0 : def.water + boosts;

  return (
    <div
      className={`af-zoom-wrap ${target.pinned ? 'af-zoom-wrap--pinned' : ''}`}
      style={{ left, top, width: totalW }}
      onClick={target.pinned ? onDismiss : undefined}
    >
      <div
        className={`af-zoom-card ${def.rarity === 'UNIQUE' ? 'af-zoom-card--unique' : ''}`}
        style={{ width: cardW, borderColor: def.rarity === 'UNIQUE' ? '#fde047' : fMeta.color }}
      >
        <div className="af-zoom-head" style={{ background: `linear-gradient(135deg, ${fMeta.color}44, #21170f)` }}>
          <div className="af-zoom-costs">
            {def.type !== 'HERO' && def.type !== 'TOKEN' && (
              <>
                <span className="af-cost-orb af-cost-orb--hand">{def.handCost}</span>
                <span className="af-cost-orb af-cost-orb--res">{def.reserveCost}</span>
              </>
            )}
          </div>
          <div className="af-zoom-title-block">
            <div className="af-zoom-name">{def.name}</div>
            <div className="af-zoom-sub">
              <span>{fMeta.label}</span>
              <span>•</span>
              <span>{def.type.replace('_', ' ')}</span>
              {def.rarity === 'RARE' && <span className="af-rare-tag">RARE</span>}
              {def.subtypes.length > 0 && <span>• {def.subtypes.join(', ')}</span>}
            </div>
          </div>
        </div>

        <div className="af-zoom-art">
          {artUrl ? (
            <img src={artUrl} alt={def.name} className="af-zoom-art-img" />
          ) : (
            <div className="af-art-fallback" style={{ background: `radial-gradient(circle at 50% 35%, ${fMeta.color}55, #1b130d)` }}>
              <span className="af-art-monogram">{fMeta.label.slice(0, 2).toUpperCase()}</span>
              <span className="af-art-fallback-label">{def.subtypes[0] || def.type}</span>
            </div>
          )}
          {(def.type === 'CHARACTER' || def.type === 'TOKEN') && (
            <div className="af-zoom-stats">
              <span className="af-stat af-stat--f">🌲 {fStat}</span>
              <span className="af-stat af-stat--m">⛰ {mStat}</span>
              <span className="af-stat af-stat--w">🌊 {wStat}</span>
            </div>
          )}
        </div>

        {target.inst && (target.inst.statuses.length > 0 || boosts > 0 || target.inst.counters > 0 || target.inst.exhausted) && (
          <div className="af-zoom-live-badges">
            {boosts > 0 && <span className="af-pill af-pill--boost">+{boosts} Boost</span>}
            {target.inst.counters > 0 && <span className="af-pill af-pill--counter">{target.inst.counters} Counters</span>}
            {target.inst.exhausted && <span className="af-pill af-pill--exhaust">Exhausted</span>}
            {target.inst.statuses.map((st) => (
              <span key={st} className={`af-pill af-pill--${st}`}>{st.toUpperCase()}</span>
            ))}
          </div>
        )}

        <div className="af-zoom-body">
          {def.mainEffect && <p className="af-zoom-text">{formatAlteredText(def.mainEffect)}</p>}
          {def.echoEffect && (
            <p className="af-zoom-echo">{formatAlteredText(def.echoEffect)}</p>
          )}
          {!def.mainEffect && !def.echoEffect && (
            <p className="af-zoom-text af-zoom-text--muted">Pure expedition stats — no triggered abilities.</p>
          )}
        </div>
        {target.pinned && <div className="af-zoom-pin-hint">Click or press Esc to close</div>}
      </div>

      {hasGlossary && (
        <div className="af-zoom-glossary" style={{ width: isNarrow ? cardW : glossW }}>
          <div className="af-gloss-title">Keyword &amp; Trigger Guide</div>
          {glossary.slice(0, 5).map((g) => (
            <div key={g.term} className="af-gloss-row">
              <div className="af-gloss-head">
                <span className="af-gloss-term">{g.term}</span>
                <span className="af-gloss-badge">{g.badge}</span>
              </div>
              <div className="af-gloss-desc">{g.desc}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
