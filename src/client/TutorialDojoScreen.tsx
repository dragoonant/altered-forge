import React, { useCallback, useEffect, useState } from 'react';
import { chooseAiAction } from '../ai/decider';
import { ART_MANIFEST } from '../data/artManifest';
import { DOJO_LESSONS, type DojoLesson, type TutorialHighlight } from '../dojo/tutorialScenarios';
import { apply, view } from '../engine';
import type { Action, GameState, LogEntry } from '../engine/types';
import { BattleArena } from './BattleArena';
import { CardAnatomyLesson } from './CardAnatomyLesson';
import type { ZoomTarget } from './CardZoom';
import type { FxSpeed } from './storage';
import { TutorialCoach } from './TutorialCoach';

interface TutorialDojoScreenProps {
  progress: Record<string, boolean>;
  fxSpeed: FxSpeed;
  onMarkDone: (lessonId: string) => void;
  onBack: () => void;
  onShowZoom: (t: ZoomTarget) => void;
  onHideZoom: () => void;
  onClearTransientZoom: () => void;
  onPlaySfx: (entry: LogEntry) => void;
}

/** Rule 38: 7-Lesson Tutorial Dojo (separate from main match af-save) */
export const TutorialDojoScreen: React.FC<TutorialDojoScreenProps> = ({
  progress,
  fxSpeed,
  onMarkDone,
  onBack,
  onShowZoom,
  onHideZoom,
  onClearTransientZoom,
  onPlaySfx,
}) => {
  const [activeLesson, setActiveLesson] = useState<DojoLesson | null>(null);
  const [scenarioState, setScenarioState] = useState<GameState | null>(null);
  const [lessonCleared, setLessonCleared] = useState(false);
  const [fxBusy, setFxBusy] = useState(false);

  const openLesson = (lesson: DojoLesson) => {
    setActiveLesson(lesson);
    setLessonCleared(false);
    if (lesson.kind === 'scenario' && lesson.buildState) {
      setScenarioState(lesson.buildState());
    } else {
      setScenarioState(null);
    }
  };

  const dispatchDojo = useCallback(
    (action: Action) => {
      setScenarioState((prev) => {
        if (!prev) return prev;
        const res = apply(prev, action);
        if (!res.ok) return prev;
        if (activeLesson?.checkComplete?.(res.state)) {
          setLessonCleared(true);
          onMarkDone(activeLesson.id);
        }
        return res.state;
      });
    },
    [activeLesson, onMarkDone]
  );

  // Simple AI driver for seat 1 during Dojo live scenarios
  useEffect(() => {
    if (!scenarioState || scenarioState.winner !== null || fxBusy) return;
    const seat = scenarioState.pending ? scenarioState.pending.seat : scenarioState.activeSeat;
    if (seat !== 1) return;
    const t = window.setTimeout(() => {
      const act = chooseAiAction(view(scenarioState, 1), 1, 'easy', scenarioState.actionCount);
      dispatchDojo(act);
    }, 350);
    return () => window.clearTimeout(t);
  }, [scenarioState, fxBusy, dispatchDojo]);

  // Live scenario view with Weiss-Forge-grade live step-by-step TutorialCoach & pulsing zone highlights!
  if (activeLesson && activeLesson.kind === 'scenario' && scenarioState) {
    const coachStep = activeLesson.evaluateCoach
      ? activeLesson.evaluateCoach(scenarioState)
      : {
          step: 1,
          totalSteps: 1,
          badge: lessonCleared ? 'COMPLETE' : 'PRACTICE',
          title: activeLesson.title,
          body: activeLesson.coachTip,
          actionHint: activeLesson.goalSummary,
          highlight: null as TutorialHighlight,
          isComplete: lessonCleared,
          takeaway: activeLesson.takeaway,
        };
    return (
      <BattleArena
        state={scenarioState}
        fxSpeed={fxSpeed}
        fastMode={false}
        autoMode={false}
        onDispatch={dispatchDojo}
        onExitToTitle={() => setActiveLesson(null)}
        onShowZoom={onShowZoom}
        onHideZoom={onHideZoom}
        onClearTransientZoom={onClearTransientZoom}
        onFxBusyChange={setFxBusy}
        onPlaySfx={onPlaySfx}
        onExportBugReport={() => {}}
        tutorialHighlight={coachStep.highlight}
        tutorialBanner={
          <TutorialCoach
            lesson={activeLesson}
            step={coachStep}
            onReplay={() => openLesson(activeLesson)}
            onNextLesson={(nextL) => openLesson(nextL)}
            onExitToDojo={() => setActiveLesson(null)}
          />
        }
      />
    );
  }

  return (
    <div className="af-screen af-dojo-screen" data-testid="tutorial-dojo-screen">
      <img src={ART_MANIFEST.playmat} alt="" className="af-screen-bg" draggable={false} aria-hidden="true" />
      <div className="af-screen-scrim" aria-hidden="true" />

      <div className="af-title-inner">
        <div className="af-screen-topbar">
          <button type="button" className="af-btn af-btn--ghost af-btn--tiny" onClick={activeLesson ? () => setActiveLesson(null) : onBack}>
            ← {activeLesson ? 'All Lessons' : 'Title'}
          </button>
          <h1 className="af-sounds-title">Altered Expedition Dojo — 7 Guided Lessons</h1>
          <span className="af-crest-badge">
            {Object.values(progress).filter(Boolean).length} / {DOJO_LESSONS.length} COMPLETE
          </span>
        </div>

        {activeLesson && activeLesson.kind === 'anatomy' ? (
          <CardAnatomyLesson
            onComplete={() => {
              onMarkDone(activeLesson.id);
              const l2 = DOJO_LESSONS[1];
              if (l2) openLesson(l2);
            }}
            onShowZoom={onShowZoom}
            onHideZoom={onHideZoom}
          />
        ) : (
          <div className="af-dojo-grid">
            {DOJO_LESSONS.map((lesson) => {
              const done = Boolean(progress[lesson.id]);
              return (
                <button
                  key={lesson.id}
                  type="button"
                  className={`af-dojo-card ${done ? 'af-dojo-card--done' : ''}`}
                  onClick={() => openLesson(lesson)}
                  data-testid={`dojo-${lesson.id}`}
                >
                  <div className="af-dojo-card-top">
                    <span className="af-day-pill">LESSON {lesson.number} • {lesson.duration}</span>
                    {done && <span className="af-dojo-check">✓ DONE</span>}
                  </div>
                  <div className="af-mode-title">{lesson.title}</div>
                  <div className="af-mode-desc">{lesson.subtitle}</div>
                  <div className="af-dojo-tags">
                    {lesson.concepts.map((tag) => (
                      <span key={tag} className="af-dojo-tag">{tag}</span>
                    ))}
                  </div>
                  <div className="af-dojo-goal">Goal: {lesson.goalSummary}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
