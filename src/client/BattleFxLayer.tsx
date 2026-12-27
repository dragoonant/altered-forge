import React, { useEffect, useRef, useState } from 'react';
import { CARD_BY_ID } from '../data/cards.generated';
import { getCardArtUrl } from '../data/artManifest';
import type { LogEntry } from '../engine/types';
import type { FxSpeed } from './storage';
import type { ZoomTarget } from './CardZoom';

interface FxBeat {
  id: number;
  entry: LogEntry;
  durationMs: number;
  createdAt: number;
  expiresAt: number;
  remainingMs: number;
}

interface RecapPill {
  id: number;
  entry: LogEntry;
  expiresAt: number;
}

interface ArrowGeom {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}

interface BattleFxLayerProps {
  log: LogEntry[];
  speed: FxSpeed;
  fastMode: boolean;
  onBusyChange: (busy: boolean) => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
  onPlaySfx: (entry: LogEntry) => void;
}

const SPOTLIGHT_TYPES = new Set<LogEntry['type']>([
  'PLAY_CARD',
  'HERO_ABILITY',
  'LANDMARK_ABILITY',
  'RESERVE_SUPPORT',
  'TRIGGER',
  'BOOST',
  'STATUS',
  'TOKEN',
  'SABOTAGE',
  'RESUPPLY',
  'DIE_ROLL',
  'AFTER_YOU',
  'ADVANCE',
  'RETREAT_EXP',
  'TUMULT_REVEAL',
  'ARENA_START',
  'GAME_OVER',
]);

function computeDurationMs(entry: LogEntry, speed: FxSpeed): number {
  if (speed === 'instant') return 0;
  const words = `${entry.headline} ${entry.detail}`.trim().split(/\s+/).length;
  // Rule 40 comfortable reading pace: ~3.5-5.2s Full, ~1.8-2.6s Quick
  let fullMs = Math.min(5400, Math.max(3500, 2600 + words * 165));
  if (entry.type === 'ADVANCE' || entry.type === 'TUMULT_REVEAL' || entry.type === 'ARENA_START' || entry.type === 'SABOTAGE') {
    fullMs = Math.max(fullMs, 4400);
  }
  return speed === 'quick' ? Math.round(fullMs * 0.52) : fullMs;
}

function resolveAnchorCenter(anchorId: string | null): { x: number; y: number } | null {
  if (!anchorId || typeof document === 'undefined') return null;
  const el = document.querySelector(`[data-fx-anchor="${anchorId}"]`) as HTMLElement | null;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function anchorForEntry(entry: LogEntry, isTarget: boolean): string | null {
  const seat = isTarget ? (entry.targetSeat ?? entry.seat) : entry.seat;
  const exp = isTarget ? entry.targetExpedition : entry.sourceExpedition;
  const zone = isTarget ? entry.targetZone : entry.sourceZone;
  const uid = isTarget ? entry.targetUid : entry.sourceUid;

  if (uid && document.querySelector(`[data-fx-anchor="card-${uid}"]`)) {
    return `card-${uid}`;
  }
  if (exp) return `exp-${seat}-${exp}`;
  if (zone === 'reserve') return `reserve-${seat}`;
  if (zone === 'landmarks') return `landmarks-${seat}`;
  if (zone === 'mana') return `mana-${seat}`;
  if (zone === 'hand') return `hand-${seat}`;
  if (zone === 'deck') return `deck-${seat}`;
  if (zone === 'discard') return `discard-${seat}`;
  if (!isTarget) return `hero-${seat}`;
  return null;
}

/** Rule 40 Sequential FIFO Effect Spotlight Queue + SVG Target Arrows + Click-Anywhere Skip + Recap Rail */
export const BattleFxLayer: React.FC<BattleFxLayerProps> = ({
  log,
  speed,
  fastMode,
  onBusyChange,
  onShowZoom,
  onHideZoom,
  onPlaySfx,
}) => {
  const seenLogId = useRef<number>(log.length > 0 ? log[log.length - 1].id : 0);
  const [queue, setQueue] = useState<FxBeat[]>([]);
  const [recap, setRecap] = useState<RecapPill[]>([]);
  const [paused, setPaused] = useState(false);
  const [arrow, setArrow] = useState<ArrowGeom | null>(null);
  const [, setTick] = useState(0);

  // Enqueue fresh log entries without cancelling existing timers (gundam-forge/weiss-forge gotcha!)
  useEffect(() => {
    const fresh = log.filter((e) => e.id > seenLogId.current);
    if (fresh.length === 0) return;
    seenLogId.current = fresh[fresh.length - 1].id;

    if (fastMode || speed === 'instant') {
      return;
    }

    const now = Date.now();
    const newBeats: FxBeat[] = [];
    for (const entry of fresh) {
      if (!SPOTLIGHT_TYPES.has(entry.type)) continue;
      const dur = computeDurationMs(entry, speed);
      if (dur <= 0) continue;
      newBeats.push({
        id: entry.id,
        entry,
        durationMs: dur,
        createdAt: now,
        expiresAt: now + dur,
        remainingMs: dur,
      });
    }
    if (newBeats.length > 0) {
      setQueue((prev) => {
        const wasEmpty = prev.length === 0;
        const merged = [...prev, ...newBeats];
        if (wasEmpty && merged[0]) {
          merged[0] = { ...merged[0], createdAt: now, expiresAt: now + merged[0].durationMs };
          onPlaySfx(merged[0].entry);
        }
        return merged;
      });
    }
  }, [log, speed, fastMode, onPlaySfx]);

  const active = queue[0] ?? null;

  useEffect(() => {
    onBusyChange(active !== null && !fastMode && speed !== 'instant');
  }, [active, fastMode, speed, onBusyChange]);

  // Compute SVG source->target arrow for the currently active beat
  useEffect(() => {
    if (!active) {
      setArrow(null);
      return;
    }
    const src = resolveAnchorCenter(anchorForEntry(active.entry, false));
    const dst = resolveAnchorCenter(anchorForEntry(active.entry, true));
    if (src && dst && Math.hypot(dst.x - src.x, dst.y - src.y) > 24) {
      setArrow({
        x1: src.x,
        y1: src.y,
        x2: dst.x,
        y2: dst.y,
        label: active.entry.type === 'BOOST' ? `+${active.entry.value ?? 1} BOOST` : active.entry.type,
      });
    } else {
      setArrow(null);
    }
  }, [active]);

  // Independent interval sweeper (never cancelled on [log] changes!)
  useEffect(() => {
    const iv = window.setInterval(() => {
      const now = Date.now();
      setRecap((prev) => {
        const next = prev.filter((p) => p.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
      if (paused) return;
      setQueue((prev) => {
        if (prev.length === 0) return prev;
        if (now >= prev[0].expiresAt) {
          const done = prev[0];
          setRecap((r) => [...r.slice(-3), { id: done.id, entry: done.entry, expiresAt: now + 6800 }]);
          const rest = prev.slice(1);
          if (rest[0]) {
            rest[0] = { ...rest[0], createdAt: now, expiresAt: now + rest[0].durationMs };
            onPlaySfx(rest[0].entry);
          }
          return rest;
        }
        return prev;
      });
      setTick((t) => (t + 1) % 1000);
    }, 90);
    return () => window.clearInterval(iv);
  }, [paused, onPlaySfx]);

  const skipCurrent = () => {
    if (!active) return;
    const now = Date.now();
    setRecap((r) => [...r.slice(-3), { id: active.id, entry: active.entry, expiresAt: now + 6800 }]);
    setQueue((prev) => {
      const rest = prev.slice(1);
      if (rest[0]) {
        rest[0] = { ...rest[0], createdAt: now, expiresAt: now + rest[0].durationMs };
        onPlaySfx(rest[0].entry);
      }
      return rest;
    });
    setPaused(false);
  };

  const skipAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    setRecap((r) => [
      ...r.slice(-2),
      ...queue.slice(-2).map((b) => ({ id: b.id, entry: b.entry, expiresAt: now + 6800 })),
    ]);
    setQueue([]);
    setPaused(false);
  };

  // Space / Enter / Escape skips current spotlight
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        skipCurrent();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const srcDef = active?.entry.sourceCardId ? CARD_BY_ID[active.entry.sourceCardId] : undefined;
  const artUrl = srcDef ? getCardArtUrl(srcDef.id, srcDef.name) : null;
  const progress = active
    ? Math.max(0, Math.min(100, ((active.expiresAt - Date.now()) / active.durationMs) * 100))
    : 0;

  return (
    <>
      {/* Non-blocking 6.8s Recent-Event Recap Pills */}
      {recap.length > 0 && (
        <div className="af-recap-rail">
          {recap.map((pill) => {
            const cId = pill.entry.sourceCardId || pill.entry.targetCardId;
            return (
              <div
                key={pill.id}
                className="af-recap-pill"
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse' || !cId) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  onShowZoom({ cardId: cId, rect: { left: r.left, top: r.top, width: r.width, height: r.height } });
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') onHideZoom();
                }}
              >
                <span className="af-recap-dot" />
                <span className="af-recap-text">{pill.entry.headline}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Spotlight + Full-Screen Click/Tap-Anywhere Skip + Animated SVG Targeting Arrow */}
      {active && (
        <div className="af-fx-overlay" onClick={skipCurrent} data-testid="fx-spotlight-overlay">
          {arrow && (
            <svg className="af-fx-arrow-svg" aria-hidden="true">
              <defs>
                <marker id="afArrowHead" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#5eead4" />
                </marker>
              </defs>
              <path
                d={`M ${arrow.x1} ${arrow.y1} Q ${(arrow.x1 + arrow.x2) / 2} ${Math.min(arrow.y1, arrow.y2) - 55} ${arrow.x2} ${arrow.y2}`}
                fill="none"
                stroke="#5eead4"
                strokeWidth="4"
                strokeDasharray="10 6"
                markerEnd="url(#afArrowHead)"
                className="af-fx-arrow-path"
              />
              <circle cx={arrow.x2} cy={arrow.y2} r="24" className="af-fx-reticle" />
            </svg>
          )}

          <div
            className="af-fx-card"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setPaused(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setPaused(false);
                setQueue((prev) =>
                  prev.length > 0 ? [{ ...prev[0], expiresAt: Date.now() + Math.max(1200, prev[0].remainingMs) }, ...prev.slice(1)] : prev
                );
              }
            }}
          >
            {srcDef && (
              <div className="af-fx-thumb">
                {artUrl ? (
                  <img src={artUrl} alt={srcDef.name} />
                ) : (
                  <div className="af-fx-thumb-fallback">{srcDef.faction}</div>
                )}
              </div>
            )}
            <div className="af-fx-copy">
              <div className="af-fx-kicker">
                <span>{active.entry.seat === 0 ? 'YOUR ACTION' : 'OPPONENT ACTION'}</span>
                {paused && <span className="af-fx-paused">PAUSED WHILE READING</span>}
                {queue.length > 1 && <span className="af-fx-count">+{queue.length - 1} more</span>}
              </div>
              <div className="af-fx-headline">{active.entry.headline}</div>
              <div className="af-fx-detail">{active.entry.detail}</div>
              <div className="af-fx-bar">
                <div className="af-fx-bar-fill" style={{ width: `${progress}%` }} />
              </div>
              <div className="af-fx-skip-row">
                <span>Click or tap anywhere to skip</span>
                {queue.length > 1 && (
                  <button type="button" className="af-btn af-btn--tiny" onClick={skipAll}>
                    Skip All ({queue.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
