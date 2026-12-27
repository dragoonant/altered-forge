# Altered Forge — Architecture Contract (`00-architecture`)

1. **Pure Deterministic Engine (`src/engine/`):**
   - `GameState` is 100% plain JSON (no classes, functions, `Map`, or `Set`).
   - All randomness goes through seeded Mulberry32 PRNG stored in `state.rngState`.
   - `legalActions(state)` is **never empty** unless `state.winner !== null`.
   - `apply(state, action)` returns a fresh immutable `GameState` and never throws on illegal actions (returns `{ ok: false, error, state }` or rejects cleanly via `applyAction`).
   - One pending decision at a time (`state.pending`), with a serializable `continuation` stack so nested prompts never overwrite each other.
   - `view(state, seat)` projects hidden information: masks opponent hand cards, both deck orders, face-down Tumult cards, and opponent `pending.continuation`. Every return from a public zone to a hidden zone mints a fresh `uid` (`refreshHiddenUid()`).
   - `query.*` owns **every** displayed number (effective Forest/Mountain/Water stats, effective Hand/Reserve cost, Expedition totals, playable reasons `whyNot`). The UI never calculates rules math.

2. **Structured Log & Rule 40 Presentation Director:**
   - Every state change emits typed `LogEntry` items carrying `sourceCardId`, `targetCardId`, `seat`, `targetSeat`, `sourceZone`, `targetZone`, `expedition`, `detail`.
   - `BattleFxLayer` consumes fresh log entries sequentially through a FIFO spotlight queue with word-scaled duration (3.5–5.2 s), hover-to-pause, click/tap-anywhere skip, animated SVG source→target arrows anchored to `data-fx-anchor`, and 6.8 s Recap Pills.
   - The AI turn driver pauses while the FX queue is actively displaying spotlights (unless `?fast` is set).

3. **Storage & Saves (Rule 22):**
   - Per-game `localStorage` keys prefixed `af-`: `af-save`, `af-decks`, `af-dojo`, `af-cup`, `af-prefs`.
   - Autosave writes `{ version, savedAt, setup, seed, actions, snapshot }` on game start and after every accepted action; Continue restores `snapshot` directly without replaying animations.
