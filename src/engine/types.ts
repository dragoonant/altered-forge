// Altered Forge — Core Engine Types (100% Plain JSON — Rule 22)

export type Seat = 0 | 1;
export type Faction = 'AX' | 'BR' | 'LY' | 'MU' | 'OR' | 'YZ' | 'NE';
export type PlayableFaction = 'AX' | 'BR' | 'LY' | 'MU' | 'OR' | 'YZ';
export type CardType = 'HERO' | 'CHARACTER' | 'SPELL' | 'LANDMARK' | 'EXPEDITION_PERMANENT' | 'TOKEN';
export type Rarity = 'COMMON' | 'RARE' | 'UNIQUE';
export type Terrain = 'forest' | 'mountain' | 'water';
export type ExpeditionKind = 'hero' | 'companion';
export type StatusKind = 'fleeting' | 'anchored' | 'asleep';
export type Phase =
  | 'SETUP_MANA'
  | 'MORNING_EXPAND'
  | 'NOON'
  | 'AFTERNOON'
  | 'DUSK'
  | 'NIGHT'
  | 'GAME_OVER';

export interface CardDef {
  id: string;
  name: string;
  set: string;
  faction: Faction;
  type: CardType;
  rarity: Rarity;
  subtypes: string[];
  handCost: number;
  reserveCost: number;
  forest: number;
  mountain: number;
  water: number;
  mainEffect: string;
  echoEffect: string;
}

export interface DeckDef {
  id: string;
  name: string;
  shortName: string;
  category: 'starter' | 'meta' | 'custom';
  faction: PlayableFaction;
  heroId: string;
  tagline: string;
  cards: [string, number][];
}

export interface CardInstance {
  uid: string;
  cardId: string;
  owner: Seat;
  boosts: number;
  statuses: StatusKind[];
  exhausted: boolean;
  counters: number; // Kelon / Scrap / Heroism / Performance counters
  isToken?: boolean;
  /** For Expedition Permanents, which expedition they are attached to */
  attachedExpedition?: ExpeditionKind;
  /** Hidden marker for masking in view() */
  hidden?: boolean;
}

export interface RegionSlot {
  index: number; // 0..7 on normal track, 0 in Arena
  tumultCardIndex: number | null; // null for Hero(0) / Companion(7) start, 0..2 for 3 tumult cards
  revealed: boolean;
  terrains: Terrain[];
  name: string;
}

export interface TurnMod {
  kind:
    | 'NEXT_CARD_DISCOUNT'
    | 'NEXT_PERM_DISCOUNT'
    | 'NEXT_SPELL_DISCOUNT'
    | 'NEXT_CHAR_BOOST'
    | 'NEXT_CHAR_ANCHOR_MAX3'
    | 'NEXT_CHAR_FOREST_BOOST'
    | 'NEXT_CHAR_LOSE_FLEETING';
  amount: number;
  scope: 'turn' | 'afternoon';
}

export interface PlayerState {
  seat: Seat;
  deckId: string;
  deckName: string;
  faction: PlayableFaction;
  hero: CardInstance;
  deck: CardInstance[];
  hand: CardInstance[];
  reserve: CardInstance[];
  discard: CardInstance[];
  mana: CardInstance[];
  landmarks: CardInstance[]; // holds LANDMARK and EXPEDITION_PERMANENT (shared limit of 2 at Night)
  expeditions: {
    hero: CardInstance[];
    companion: CardInstance[];
  };
  heroPos: number; // 0 -> 7
  companionPos: number; // 7 -> 0
  passed: boolean;
  expandedThisMorning: boolean;
  charactersPlayedThisAfternoon: number;
  spellsPlayedThisDay: number;
  turnMods: TurnMod[];
}

export type ChoiceKind =
  | 'TARGET_CHAR'
  | 'TARGET_PERM'
  | 'TARGET_CHAR_OR_PERM'
  | 'TARGET_RESERVE'
  | 'TARGET_EXPEDITION'
  | 'HAND_CARD'
  | 'MANA_ORB'
  | 'MODE'
  | 'YES_NO'
  | 'DIE_DROP'
  | 'RESUPPLY_PICK'
  | 'MULTI_TARGET_CHAR';

export interface ChoiceOption {
  id: string;
  label: string;
  detail?: string;
  cardUid?: string;
  cardId?: string;
  seat?: Seat;
  expedition?: ExpeditionKind;
  zone?: string;
  tax?: number;
}

export interface PendingDecision {
  id: string;
  seat: Seat;
  kind: ChoiceKind;
  title: string;
  prompt: string;
  sourceCardId?: string;
  sourceUid?: string;
  min: number;
  max: number;
  maxTotalHandCost?: number; // for Kraken's Wrath
  options: ChoiceOption[];
  declineLabel?: string;
  confirmLabel?: string;
  /** Continuation context executed when ANSWER_CHOICE arrives */
  resume: ContinuationFrame;
}

export interface ContinuationFrame {
  op: string;
  seat: Seat;
  sourceUid?: string;
  sourceCardId?: string;
  expedition?: ExpeditionKind;
  data?: Record<string, unknown>;
}

export type LogEventType =
  | 'GAME_START'
  | 'SETUP_MANA'
  | 'DAY_START'
  | 'MORNING_DRAW'
  | 'EXPAND_MANA'
  | 'PHASE_CHANGE'
  | 'PLAY_CARD'
  | 'HERO_ABILITY'
  | 'LANDMARK_ABILITY'
  | 'RESERVE_SUPPORT'
  | 'TRIGGER'
  | 'BOOST'
  | 'STATUS'
  | 'TOKEN'
  | 'SABOTAGE'
  | 'RESUPPLY'
  | 'DRAW'
  | 'DISCARD'
  | 'MOVE_CARD'
  | 'DIE_ROLL'
  | 'PASS'
  | 'AFTER_YOU'
  | 'DUSK_COMPARE'
  | 'ADVANCE'
  | 'RETREAT_EXP'
  | 'TUMULT_REVEAL'
  | 'NIGHT_REST'
  | 'NIGHT_CLEANUP'
  | 'ARENA_START'
  | 'GAME_OVER';

export interface LogEntry {
  id: number;
  day: number;
  phase: Phase;
  seat: Seat;
  type: LogEventType;
  headline: string;
  detail: string;
  sourceCardId?: string;
  sourceUid?: string;
  sourceZone?: string;
  sourceExpedition?: ExpeditionKind;
  targetCardId?: string;
  targetUid?: string;
  targetSeat?: Seat;
  targetZone?: string;
  targetExpedition?: ExpeditionKind;
  value?: number;
}

export interface GameSetup {
  seed: number;
  decks: [DeckDef, DeckDef];
  firstPlayer?: Seat;
  /** Optional deterministic Tumult ordering for Tutorial Dojo */
  tumultIndices?: [number, number, number];
}

export interface GameState {
  version: number;
  seed: number;
  rngState: number;
  day: number;
  phase: Phase;
  firstPlayer: Seat;
  activeSeat: Seat;
  inArena: boolean;
  regions: RegionSlot[];
  players: [PlayerState, PlayerState];
  pending: PendingDecision | null;
  continuations: ContinuationFrame[];
  /** Deferred after-Rest triggers queued during Dusk (Monolith Legate, Thoth) */
  afterRestQueue: ContinuationFrame[];
  nextUid: number;
  nextLogId: number;
  winner: Seat | null;
  winReason: string | null;
  log: LogEntry[];
  actionCount: number;
  /** Tracks which seat still needs to do setup mana pick */
  setupDone: [boolean, boolean];
  /** Tracks whether last Dusk advance happened due to forest/etc. */
  duskDoneForDay: boolean;
  /** Tracks which expeditions advanced during the current Day's Dusk (for Gear Rest) */
  advancedThisDusk?: { 0: { hero: boolean; companion: boolean }; 1: { hero: boolean; companion: boolean } };
}

export type Action =
  | { type: 'SETUP_PICK_MANA'; seat: Seat; uids: string[] }
  | { type: 'EXPAND_MANA'; seat: Seat; uid: string | null }
  | {
      type: 'PLAY_CARD';
      seat: Seat;
      uid: string;
      from: 'hand' | 'reserve';
      expedition?: ExpeditionKind;
      useScout?: boolean;
      discardReserveForDiscountUid?: string; // Paint Prison optional cost reduction
    }
  | { type: 'USE_HERO_ABILITY'; seat: Seat }
  | { type: 'USE_LANDMARK_ABILITY'; seat: Seat; uid: string }
  | { type: 'USE_RESERVE_SUPPORT'; seat: Seat; uid: string }
  | { type: 'PASS_TURN'; seat: Seat }
  | { type: 'ANSWER_CHOICE'; seat: Seat; choiceIds: string[] }
  | { type: 'NIGHT_KEEP'; seat: Seat; kind: 'reserve' | 'landmarks'; keepUids: string[] };

export interface ApplyResult {
  ok: boolean;
  state: GameState;
  error?: string;
}

export interface ReplayTrace {
  version: number;
  setup: {
    seed: number;
    deckIds: [string, string];
    customDecks?: [DeckDef | null, DeckDef | null];
    firstPlayer?: Seat;
  };
  actions: Action[];
}
