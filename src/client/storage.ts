// Altered Forge — Rule 22 Persistence (per-game af-* localStorage keys)
import type { Action, DeckDef, GameState } from '../engine/types';
import { DECK_BY_ID } from '../data/decks.generated';

export const SAVE_KEY = 'af-save';
export const DECKS_KEY = 'af-decks';
export const DOJO_KEY = 'af-dojo';
export const CUP_KEY = 'af-cup';
export const PREFS_KEY = 'af-prefs';

export type AiDifficulty = 'easy' | 'normal' | 'hard';
export type FxSpeed = 'full' | 'quick' | 'instant';

export interface SaveEnvelope {
  version: number;
  savedAt: string;
  setup: {
    seed: number;
    deckIds: [string, string];
    deckNames: [string, string];
    customDecks?: [DeckDef | null, DeckDef | null];
    difficulty: AiDifficulty;
  };
  actions: Action[];
  snapshot: GameState;
}

export interface UserPrefs {
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  fxSpeed: FxSpeed;
  difficulty: AiDifficulty;
}

export const DEFAULT_PREFS: UserPrefs = {
  sfxVolume: 0.75,
  musicVolume: 0.45,
  muted: false,
  fxSpeed: 'full',
  difficulty: 'normal',
};

export interface SaveReadResult {
  envelope: SaveEnvelope | null;
  error: string | null;
}

export function writeSave(env: SaveEnvelope): string | null {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(env));
    return null;
  } catch (e) {
    return `Could not save match (${e instanceof Error ? e.message : 'storage unavailable'}).`;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function readSave(): SaveReadResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return { envelope: null, error: 'Browser storage is unavailable; autosave is disabled.' };
  }
  if (!raw) return { envelope: null, error: null };
  try {
    const parsed = JSON.parse(raw) as SaveEnvelope;
    if (!parsed || parsed.version !== 1 || !parsed.snapshot || !parsed.setup) {
      return { envelope: null, error: 'Saved match data is corrupted or from an incompatible version.' };
    }
    const s = parsed.snapshot;
    if (!s.players || s.players.length !== 2 || !s.regions) {
      return { envelope: null, error: 'Saved match snapshot is missing board state.' };
    }
    // Check that referenced built-in decks still exist (unless customDecks supplied)
    for (let i = 0; i < 2; i++) {
      const id = parsed.setup.deckIds[i];
      if (!parsed.setup.customDecks?.[i] && !DECK_BY_ID[id]) {
        return { envelope: null, error: `Saved match references removed deck "${id}".` };
      }
    }
    if (s.winner !== null) {
      clearSave();
      return { envelope: null, error: null };
    }
    return { envelope: parsed, error: null };
  } catch {
    return { envelope: null, error: 'Saved match could not be parsed (corrupt JSON).' };
  }
}

export function loadPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UserPrefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: UserPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadCustomDecks(): DeckDef[] {
  try {
    const raw = localStorage.getItem(DECKS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveCustomDecks(decks: DeckDef[]): void {
  try {
    localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
  } catch {
    // ignore
  }
}

export function loadDojoProgress(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(DOJO_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function markDojoLessonDone(lessonId: string): Record<string, boolean> {
  const cur = loadDojoProgress();
  cur[lessonId] = true;
  try {
    localStorage.setItem(DOJO_KEY, JSON.stringify(cur));
  } catch {
    // ignore
  }
  return cur;
}
