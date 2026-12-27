import { chooseAiAction, type Difficulty } from './decider';
import type { GameState, Seat } from '../engine/types';

interface WorkerReq {
  id: number;
  state: GameState;
  seat: Seat;
  difficulty: Difficulty;
}

self.onmessage = (e: MessageEvent<WorkerReq>) => {
  const { id, state, seat, difficulty } = e.data;
  try {
    const action = chooseAiAction(state, seat, difficulty, id);
    self.postMessage({ id, ok: true, action });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
