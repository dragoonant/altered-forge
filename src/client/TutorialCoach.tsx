import React, { useState } from 'react';
import {
  DOJO_LESSONS,
  type DojoLesson,
  type TutorialCoachStep,
} from '../dojo/tutorialScenarios';

export interface TutorialCoachProps {
  lesson: DojoLesson;
  step: TutorialCoachStep;
  onReplay: () => void;
  onNextLesson: (nextLesson: DojoLesson) => void;
  onExitToDojo: () => void;
}

/** Weiss-Forge-style live interactive coaching card for Altered Forge's 7-Lesson Dojo */
export const TutorialCoach: React.FC<TutorialCoachProps> = ({
  lesson,
  step,
  onReplay,
  onNextLesson,
  onExitToDojo,
}) => {
  const [minimized, setMinimized] = useState(false);

  const nextLesson = DOJO_LESSONS.find((l) => l.number === lesson.number + 1) ?? null;

  if (minimized) {
    return (
      <div className="af-tut-pill-wrap" data-testid="dojo-coach-pill">
        <button
          type="button"
          className="af-btn af-btn--teal af-btn--tiny af-tut-reopen-btn"
          onClick={() => setMinimized(false)}
        >
          📜 Lesson {lesson.number}/{DOJO_LESSONS.length} ({step.step}/{step.totalSteps}) — Show Guide
        </button>
      </div>
    );
  }

  return (
    <aside
      className={`af-tut-coach ${step.isComplete ? 'is-complete' : ''}`}
      aria-live="polite"
      data-testid="dojo-coach-banner"
      data-tutorial-lesson={lesson.id}
      data-tutorial-step={step.step}
    >
      <div className="af-tut-head">
        <span className="af-tut-badge">
          LESSON {lesson.number}/{DOJO_LESSONS.length} • {step.badge}
        </span>
        <div className="af-tut-controls">
          <button type="button" className="af-tut-mini-btn" onClick={onReplay}>
            ↺ Replay
          </button>
          <button type="button" className="af-tut-mini-btn" onClick={() => setMinimized(true)}>
            Hide
          </button>
          <button type="button" className="af-tut-mini-btn" onClick={onExitToDojo}>
            Dojo
          </button>
        </div>
      </div>

      <h3 className="af-tut-title">{step.title}</h3>
      <p className="af-tut-body">{step.body}</p>

      {step.isComplete && (step.takeaway || lesson.takeaway) && (
        <div className="af-tut-takeaway">
          <strong>Key Takeaway:</strong> {step.takeaway || lesson.takeaway}
        </div>
      )}

      <div className="af-tut-foot">
        {step.isComplete ? (
          <div className="af-tut-complete-actions">
            {nextLesson ? (
              <button
                type="button"
                className="af-btn af-btn--gold af-btn--tiny af-tut-next-btn"
                onClick={() => onNextLesson(nextLesson)}
              >
                Next: Lesson {nextLesson.number} ({nextLesson.title.split('&')[0].trim()}) →
              </button>
            ) : (
              <button
                type="button"
                className="af-btn af-btn--gold af-btn--tiny af-tut-next-btn"
                onClick={onExitToDojo}
              >
                Finish Dojo &amp; Return →
              </button>
            )}
            <button type="button" className="af-tut-mini-btn" onClick={() => setMinimized(true)}>
              Keep Playing
            </button>
          </div>
        ) : (
          <span className="af-tut-action-hint">{step.actionHint}</span>
        )}
        <div className="af-tut-dots" aria-hidden="true">
          {Array.from({ length: step.totalSteps }).map((_, idx) => (
            <span
              key={idx}
              className={`af-tut-dot ${idx + 1 < step.step ? 'is-done' : idx + 1 === step.step ? 'is-now' : ''}`}
            />
          ))}
        </div>
      </div>
    </aside>
  );
};
