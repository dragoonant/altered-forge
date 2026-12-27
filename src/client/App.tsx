import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseAiAction } from '../ai/decider';
import { audio } from '../audio/audio';
import { DECK_BY_ID, DECKS } from '../data/decks.generated';
import { apply, createGame, makeTrace, view } from '../engine';
import type { Action, DeckDef, GameSetup, GameState, LogEntry, Seat } from '../engine/types';
import { BattleArena } from './BattleArena';
import { CardZoom, type ZoomTarget } from './CardZoom';
import { CupScreen, type CupRunState } from './CupScreen';
import { DeckBuilder } from './DeckBuilder';
import { DeckPicker } from './DeckPicker';
import {
  clearSave,
  CUP_KEY,
  loadCustomDecks,
  loadDojoProgress,
  loadPrefs,
  markDojoLessonDone,
  readSave,
  saveCustomDecks,
  savePrefs,
  writeSave,
  type AiDifficulty,
  type SaveEnvelope,
  type UserPrefs,
} from './storage';
import { TitleScreen } from './TitleScreen';
import { TutorialDojoScreen } from './TutorialDojoScreen';

type Screen = 'title' | 'picker' | 'battle' | 'dojo' | 'builder' | 'cup';

export const App: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const autoMode = params.has('auto');
  const fastMode = params.has('fast');

  const [screen, setScreen] = useState<Screen>('title');
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [customDecks, setCustomDecks] = useState<DeckDef[]>(() => loadCustomDecks());
  const [dojoProgress, setDojoProgress] = useState<Record<string, boolean>>(() => loadDojoProgress());

  const initialSave = useMemo(() => readSave(), []);
  const [save, setSave] = useState<SaveEnvelope | null>(initialSave.envelope);
  const [saveError, setSaveError] = useState<string | null>(initialSave.error);

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [matchSetup, setMatchSetup] = useState<GameSetup | null>(null);
  const [matchActions, setMatchActions] = useState<Action[]>([]);
  const [difficulty, setDifficulty] = useState<AiDifficulty>(() => loadPrefs().difficulty);
  const [fxBusy, setFxBusy] = useState(false);
  const [inCupMatch, setInCupMatch] = useState(false);
  const [cup, setCup] = useState<CupRunState | null>(() => {
    try {
      const raw = localStorage.getItem(CUP_KEY);
      return raw ? (JSON.parse(raw) as CupRunState) : null;
    } catch {
      return null;
    }
  });

  const [zoomTarget, setZoomTarget] = useState<ZoomTarget | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const workerReqId = useRef(0);
  const aiPendingRef = useRef(false);

  // Sync audio levels with prefs
  useEffect(() => {
    audio.setLevels(prefs.sfxVolume, prefs.musicVolume, prefs.muted);
  }, [prefs]);

  // Music switching by screen & game tension
  useEffect(() => {
    if (screen === 'battle' && gameState) {
      if (gameState.winner === 0) void audio.playMusic('victory');
      else if (gameState.winner === 1) void audio.playMusic('defeat');
      else {
        const gap0 = gameState.players[0].companionPos - gameState.players[0].heroPos;
        const gap1 = gameState.players[1].companionPos - gameState.players[1].heroPos;
        if (gameState.inArena || gap0 <= 2 || gap1 <= 2) void audio.playMusic('tense');
        else void audio.playMusic('battle');
      }
    } else {
      void audio.playMusic('title');
    }
  }, [screen, gameState]);

  // Rule 24: Global selectstart & contextmenu prevention outside form inputs
  useEffect(() => {
    const isEditable = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onSelect = (e: Event) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    const onCtx = (e: MouseEvent) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    document.addEventListener('selectstart', onSelect);
    document.addEventListener('contextmenu', onCtx);
    return () => {
      document.removeEventListener('selectstart', onSelect);
      document.removeEventListener('contextmenu', onCtx);
    };
  }, []);

  // Spawn AI Web Worker
  useEffect(() => {
    try {
      const w = new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = w;
      return () => {
        w.terminate();
        workerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  // Zoom helpers (protecting explicitly pinned Log Drawer previews)
  const showZoom = useCallback((next: ZoomTarget) => {
    setZoomTarget((prev) => {
      if (prev?.pinned && !next.pinned) return prev;
      return next;
    });
  }, []);

  const hideZoom = useCallback(() => {
    setZoomTarget((prev) => (prev?.pinned ? prev : null));
  }, []);

  const clearTransientZoom = useCallback(() => {
    setZoomTarget((prev) => (prev?.pinned ? prev : null));
  }, []);

  const dismissZoom = useCallback(() => setZoomTarget(null), []);

  const updatePrefs = (patch: Partial<UserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  };

  const persistGame = useCallback(
    (setup: GameSetup, actions: Action[], snapshot: GameState, diff: AiDifficulty) => {
      if (autoMode) return;
      if (snapshot.winner !== null) {
        clearSave();
        setSave(null);
        return;
      }
      const env: SaveEnvelope = {
        version: 1,
        savedAt: new Date().toISOString(),
        setup: {
          seed: setup.seed,
          deckIds: [setup.decks[0].id, setup.decks[1].id],
          deckNames: [setup.decks[0].shortName, setup.decks[1].shortName],
          customDecks: [
            setup.decks[0].category === 'custom' ? setup.decks[0] : null,
            setup.decks[1].category === 'custom' ? setup.decks[1] : null,
          ],
          difficulty: diff,
        },
        actions,
        snapshot,
      };
      const err = writeSave(env);
      if (err) setSaveError(err);
      else {
        setSave(env);
        setSaveError(null);
      }
    },
    [autoMode]
  );

  const startMatch = useCallback(
    (d0: DeckDef, d1: DeckDef, seed = Math.floor(Date.now() % 1_000_000)) => {
      const setup: GameSetup = { seed, decks: [d0, d1] };
      const st = createGame(setup);
      setMatchSetup(setup);
      setMatchActions([]);
      setGameState(st);
      setZoomTarget(null);
      setScreen('battle');
      persistGame(setup, [], st, difficulty);
    },
    [difficulty, persistGame]
  );

  // Auto-launch `?auto&fast&d0=...&d1=...` for Playwright full-deck playtest sweep (gotchas.md)
  useEffect(() => {
    if (!autoMode) return;
    const id0 = params.get('d0') || DECKS[0].id;
    const id1 = params.get('d1') || DECKS[1].id;
    const d0 = DECK_BY_ID[id0] ?? DECKS[0];
    const d1 = DECK_BY_ID[id1] ?? DECKS[1];
    const seed = Number(params.get('seed')) || 4242;
    startMatch(d0, d1, seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMode]);

  const dispatchAction = useCallback(
    (action: Action) => {
      setZoomTarget(null);
      setGameState((prev) => {
        if (!prev) return prev;
        const res = apply(prev, action);
        if (!res.ok) return prev;
        setMatchActions((prevActs) => {
          const nextActs = [...prevActs, action];
          if (matchSetup) persistGame(matchSetup, nextActs, res.state, difficulty);
          return nextActs;
        });
        return res.state;
      });
    },
    [difficulty, matchSetup, persistGame]
  );

  // AI Turn Driver (pauses while Rule 40 FX spotlights display unless fastMode)
  useEffect(() => {
    if (screen !== 'battle' || !gameState || gameState.winner !== null) return;
    const actingSeat: Seat = gameState.pending ? gameState.pending.seat : gameState.activeSeat;
    const aiControls = autoMode || actingSeat === 1;
    if (!aiControls) return;
    if (fxBusy && !fastMode) return;
    if (aiPendingRef.current) return;

    aiPendingRef.current = true;
    const delayMs = fastMode ? 12 : gameState.pending ? 80 : 380;
    const timer = window.setTimeout(() => {
      const masked = view(gameState, actingSeat);
      const w = workerRef.current;
      if (w && !fastMode) {
        const reqId = ++workerReqId.current;
        const onMsg = (ev: MessageEvent<{ id: number; ok: boolean; action?: Action }>) => {
          if (ev.data.id !== reqId) return;
          w.removeEventListener('message', onMsg);
          aiPendingRef.current = false;
          if (ev.data.ok && ev.data.action) dispatchAction(ev.data.action);
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ id: reqId, state: masked, seat: actingSeat, difficulty });
      } else {
        try {
          const act = chooseAiAction(masked, actingSeat, difficulty, gameState.actionCount);
          aiPendingRef.current = false;
          dispatchAction(act);
        } catch {
          aiPendingRef.current = false;
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      aiPendingRef.current = false;
    };
  }, [screen, gameState, fxBusy, fastMode, autoMode, difficulty, dispatchAction]);

  const handleContinue = () => {
    if (!save) return;
    const d0 = save.setup.customDecks?.[0] ?? DECK_BY_ID[save.setup.deckIds[0]] ?? DECKS[0];
    const d1 = save.setup.customDecks?.[1] ?? DECK_BY_ID[save.setup.deckIds[1]] ?? DECKS[1];
    setMatchSetup({ seed: save.setup.seed, decks: [d0, d1] });
    setMatchActions(save.actions);
    setDifficulty(save.setup.difficulty);
    setGameState(save.snapshot);
    setScreen('battle');
  };

  const handleDiscardSave = () => {
    clearSave();
    setSave(null);
    setSaveError(null);
  };

  const handleExportBugReport = () => {
    if (!matchSetup || !gameState) return;
    const trace = makeTrace(matchSetup, matchActions);
    const blob = new Blob([JSON.stringify({ trace, day: gameState.day, phase: gameState.phase }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `altered-forge-replay-d${gameState.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePlaySfx = useCallback((entry: LogEntry) => {
    audio.playForLogType(entry.type);
  }, []);

  const saveCupState = (next: CupRunState | null) => {
    setCup(next);
    try {
      if (next) localStorage.setItem(CUP_KEY, JSON.stringify(next));
      else localStorage.removeItem(CUP_KEY);
    } catch {
      // ignore
    }
  };

  // Update Cup bracket when a Cup match finishes
  useEffect(() => {
    if (!inCupMatch || !cup || !gameState || gameState.winner === null) return;
    if (gameState.winner === 0) {
      if (cup.round < 3) {
        saveCupState({ ...cup, round: (cup.round + 1) as 1 | 2 | 3 });
      } else {
        saveCupState({ ...cup, status: 'won' });
      }
    } else {
      saveCupState({ ...cup, status: 'lost' });
    }
    setInCupMatch(false);
  }, [inCupMatch, cup, gameState]);

  const handleStartCup = (deck: DeckDef, diff: AiDifficulty) => {
    const foes = DECKS.filter((d) => d.faction !== deck.faction);
    const r1 = foes.find((d) => d.category === 'starter') ?? DECKS[1];
    const r2 = foes.find((d) => d.category === 'meta' && d.faction !== r1.faction) ?? DECKS[7];
    const r3 = foes.find((d) => d.category === 'meta' && d.faction !== r1.faction && d.faction !== r2.faction) ?? DECKS[13];
    const next: CupRunState = {
      playerDeckId: deck.id,
      difficulty: diff,
      round: 1,
      opponentIds: [r1.id, r2.id, r3.id],
      status: 'active',
    };
    saveCupState(next);
  };

  const handleLaunchCupRound = () => {
    if (!cup || cup.status !== 'active') return;
    const allDecks = [...DECKS, ...customDecks];
    const d0 = allDecks.find((d) => d.id === cup.playerDeckId) ?? DECKS[0];
    const d1 = DECK_BY_ID[cup.opponentIds[cup.round - 1]] ?? DECKS[1];
    setDifficulty(cup.difficulty);
    setInCupMatch(true);
    startMatch(d0, d1);
  };

  const markDone = (id: string) => setDojoProgress(markDojoLessonDone(id));
  const saveDecks = (next: DeckDef[]) => {
    setCustomDecks(next);
    saveCustomDecks(next);
  };

  return (
    <div className="af-root">
      {screen === 'title' && (
        <TitleScreen
          save={save}
          saveError={saveError}
          prefs={prefs}
          dojoDoneCount={Object.values(dojoProgress).filter(Boolean).length}
          dojoTotalCount={7}
          onContinue={handleContinue}
          onDiscardSave={handleDiscardSave}
          onOpenDeckPicker={() => setScreen('picker')}
          onOpenDojo={() => setScreen('dojo')}
          onOpenDeckBuilder={() => setScreen('builder')}
          onOpenCup={() => setScreen('cup')}
          onUpdatePrefs={updatePrefs}
        />
      )}

      {screen === 'picker' && (
        <DeckPicker
          customDecks={customDecks}
          difficulty={difficulty}
          hasActiveSave={Boolean(save)}
          onDifficultyChange={(d) => {
            setDifficulty(d);
            updatePrefs({ difficulty: d });
          }}
          onStartMatch={(d0, d1) => {
            setInCupMatch(false);
            startMatch(d0, d1);
          }}
          onBack={() => setScreen('title')}
          onShowZoom={showZoom}
          onHideZoom={hideZoom}
        />
      )}

      {screen === 'battle' && gameState && (
        <BattleArena
          state={gameState}
          fxSpeed={prefs.fxSpeed}
          fastMode={fastMode}
          autoMode={autoMode}
          onDispatch={dispatchAction}
          onExitToTitle={() => {
            setZoomTarget(null);
            setScreen(cup && cup.status === 'active' && gameState.winner !== null ? 'cup' : 'title');
          }}
          onShowZoom={showZoom}
          onHideZoom={hideZoom}
          onClearTransientZoom={clearTransientZoom}
          onFxBusyChange={setFxBusy}
          onPlaySfx={handlePlaySfx}
          onExportBugReport={handleExportBugReport}
        />
      )}

      {screen === 'dojo' && (
        <TutorialDojoScreen
          progress={dojoProgress}
          fxSpeed={prefs.fxSpeed}
          onMarkDone={markDone}
          onBack={() => setScreen('title')}
          onShowZoom={showZoom}
          onHideZoom={hideZoom}
          onClearTransientZoom={clearTransientZoom}
          onPlaySfx={handlePlaySfx}
        />
      )}

      {screen === 'builder' && (
        <DeckBuilder
          customDecks={customDecks}
          onSaveDecks={saveDecks}
          onBack={() => setScreen('title')}
          onShowZoom={showZoom}
          onHideZoom={hideZoom}
        />
      )}

      {screen === 'cup' && (
        <CupScreen
          cup={cup}
          customDecks={customDecks}
          difficulty={difficulty}
          onStartCup={handleStartCup}
          onLaunchRound={handleLaunchCupRound}
          onAbandonCup={() => saveCupState(null)}
          onBack={() => setScreen('title')}
        />
      )}

      <CardZoom target={zoomTarget} onDismiss={dismissZoom} />
    </div>
  );
};
