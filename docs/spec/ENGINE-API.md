# Altered Forge — Frozen Engine API Contract (`ENGINE-API`)

All UI, AI, Tutorial Dojo, and E2E modules communicate with the engine strictly through this contract.

## 1. Core Identifiers & Enums
- `Seat = 0 | 1` (0 = Player, 1 = Opponent/AI)
- `Faction = 'AX' | 'BR' | 'LY' | 'MU' | 'OR' | 'YZ'`
- `CardType = 'HERO' | 'CHARACTER' | 'SPELL' | 'PERMANENT' | 'TOKEN'`
- `Rarity = 'COMMON' | 'RARE' | 'UNIQUE'`
- `Terrain = 'forest' | 'mountain' | 'water'`
- `ExpeditionKind = 'hero' | 'companion'`
- `Phase = 'SETUP_MANA' | 'MORNING_EXPAND' | 'NOON' | 'AFTERNOON' | 'DUSK' | 'NIGHT' | 'GAME_OVER'`
- `StatusKind = 'fleeting' | 'anchored' | 'asleep'`

## 2. Plain-JSON Card Instance & State (`src/engine/types.ts`)
- `CardInstance`:
  - `uid: string` (unique per instance; refreshed on any move from public zone to hidden Hand/Deck via `refreshHiddenUid`)
  - `cardId: string`
  - `owner: Seat`
  - `boosts: number`
  - `statuses: StatusKind[]`
  - `exhausted: boolean`
  - `counters: number` (landmark/hero counters such as Kelon/Trial/etc.)
  - `isToken?: boolean`
  - `tempForest?: number; tempMountain?: number; tempWater?: number` (cleared at Night)
  - `tempKeywords?: string[]` (cleared at Night)
- `RegionSlot` (8 entries on standard Adventure Track; 1 entry in Tiebreaker Arena):
  - `index: number` (`0..7`)
  - `tumultCardIndex: number | null` (`null` for Hero/Companion starts, `0|1|2` for the 3 Tumult cards)
  - `revealed: boolean`
  - `terrains: Terrain[]`
  - `name: string`
- `PlayerState`:
  - `seat: Seat`
  - `deckId: string`
  - `deckName: string`
  - `faction: Faction`
  - `hero: CardInstance`
  - `deck: CardInstance[]` (top is index 0)
  - `hand: CardInstance[]`
  - `reserve: CardInstance[]`
  - `discard: CardInstance[]`
  - `mana: CardInstance[]` (face-down orbs; `exhausted` tracks spent mana)
  - `landmarks: CardInstance[]`
  - `expeditions: { hero: CardInstance[]; companion: CardInstance[] }`
  - `heroPos: number` (`0..7`, advances `+1`)
  - `companionPos: number` (`0..7`, advances `-1`)
  - `passed: boolean`
  - `usedAfterYouThisDay: boolean`
  - `playedFromReserveThisTurn: boolean`
  - `charactersPlayedThisDay: number`
  - `spellsPlayedThisDay: number`
- `GameState`:
  - `version: number`
  - `seed: number`
  - `rngState: number`
  - `day: number`
  - `phase: Phase`
  - `firstPlayer: Seat`
  - `activeSeat: Seat`
  - `inArena: boolean`
  - `regions: RegionSlot[]`
  - `players: [PlayerState, PlayerState]`
  - `pending: PendingDecision | null`
  - `continuations: ContinuationFrame[]`
  - `nextUid: number`
  - `winner: Seat | null`
  - `winReason: string | null`
  - `log: LogEntry[]`
  - `actionCount: number`

## 3. Actions (`Action`)
- `{ type: 'SETUP_PICK_MANA'; seat: Seat; uids: string[] }` (pick 3 of 6 starting cards as Mana Orbs)
- `{ type: 'EXPAND_MANA'; seat: Seat; uid: string | null }` (place 1 card from Hand as Mana Orb or `null` to skip)
- `{ type: 'PLAY_CARD'; seat: Seat; uid: string; from: 'hand' | 'reserve'; expedition?: ExpeditionKind; useScout?: boolean }`
- `{ type: 'USE_HERO_ABILITY'; seat: Seat }`
- `{ type: 'USE_LANDMARK_ABILITY'; seat: Seat; uid: string }`
- `{ type: 'USE_RESERVE_SUPPORT'; seat: Seat; uid: string }`
- `{ type: 'PASS_TURN'; seat: Seat }`
- `{ type: 'ANSWER_CHOICE'; seat: Seat; choiceIds: string[] }` (visual card/target/expedition/mode/order picker)
- `{ type: 'NIGHT_KEEP'; seat: Seat; kind: 'reserve' | 'landmarks'; keepUids: string[] }`

## 4. Public Engine Functions
- `createGame(setup: GameSetup): GameState`
- `legalActions(state: GameState): Action[]`
- `apply(state: GameState, action: Action): ApplyResult` (`{ ok: boolean; state: GameState; error?: string }`)
- `view(state: GameState, seat: Seat): GameState` (hidden-info projection)
- `query.effectiveStats(state, seat, uid): { forest: number; mountain: number; water: number }`
- `query.effectiveCost(state, seat, uid, from, useScout?): number`
- `query.expeditionTotals(state, seat, exp): { forest: number; mountain: number; water: number; hasDefender: boolean; willAdvance: boolean }`
- `query.whyNot(state, seat, uid, from): string | null`
- `makeTrace(setup, actions)` / `replayTrace(trace)`
