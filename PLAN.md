# Altered Forge — PLAN

**Game:** Digital **Altered Trading Card Game** (unofficial, non-commercial fan project).
**Primary KB:** `tabletop-kb` (Rules 1–40).
**Deployment Status:** Public GitHub Pages (`https://dragoonant.github.io/altered-forge/`, audio audition `sounds.html`) — target at M8.

## Decisions (Single Source of Truth)

| ID | Date | By | Decision |
|---|---|---|---|
| D1 | 2026-12-26 | owner | Project slug & title: `altered-forge` — **Altered Forge**. |
| D2 | 2026-12-26 | owner | Deck & set scope: **18 decks total** — **6 Official *Beyond the Gates* Starter Decks** (1 per Faction, shipped & verified first) + **12 Competitive Meta Decks** (2 Heroes per Faction across *Beyond the Gates*, *Trial by Frost*, and *Whispers from the Maze*), exposed via *Starter* and *Meta* tabs in Deck Picker plus full Deck Builder. |
| D3 | 2026-12-26 | owner | Presentation concept (Rule 21): **Cartographer's Tumult Atlas** — sunlit walnut/parchment & brass expedition map split by an iridescent Tumult Horizon (`docs/presentation-concept.md`). |
| D4 | 2026-12-26 | owner | Art & audio route: **Gemini 4K 3×3 card sheets** (`gemini-nano-banana-3`, local Flux Studio `FLUX.2 klein` fallback) + **ElevenLabs** multi-take SFX & escalating Day-cycle music (local Audio Studio fallback). |
| D5 | 2026-12-26 | default | Input (Rule 36): touch, mouse, and keyboard all from the first playable (M3). Drag-to-play only (Rule 31), hover / 380 ms tap-and-hold in-place `CardZoom` with Keyword Guide (Rule 32), mobile no-select (Rule 24). |
| D6 | 2026-12-26 | default | IP posture (Rules 3, 18): Mallet posture — real Altered faction/hero/card names; original rules prose & UI copy; zero publisher art/audio in repo; official/community raw JSON & PDFs in gitignored `docs/sources/`. |
| D7 | 2026-12-26 | default | Persistence (Rule 22): per-game `localStorage` keys (`af-save`, `af-decks`, `af-dojo`, `af-cup`, `af-prefs`), plain-JSON snapshot autosave after every accepted action, Continue card on Title, loud corrupt-save recovery. |
| D8 | 2026-12-26 | default | Onboarding & FX (Rules 38–40): real `<img>` playmat backdrop, 7-Lesson Tutorial Dojo (Lesson 1 Card Anatomy & Board Tour + 6 deterministic rigged scenarios), and FIFO Effect Spotlight Queue (3.5–5.2 s word-scaled pace, hover-to-pause, click-anywhere skip, SVG target arrows & reticles, 6.8 s Recap Pills). |

## Cut Order (if a run runs short)
- **Never cut:** Rules fidelity, per-card behavior tests, M3.5 independent read-only rules audit, `data/defects.ts` gate, open-information viewers (Deck/Discard/Reserve), Rule 22 autosave, Rule 24/36 touch play, Rule 40 effect callouts & target arrows, `sim-invariants`.
- **Deferrable:** Title video loops, Rediscovery Cup trophy flourishes, extra music intensity tiers beyond Title/Battle/Tense.

## Milestones
- **M0:** Scaffold, `.gitignore`, authority docs, frozen specs (`00-architecture`, `10-rules-core`, `ENGINE-API`, `presentation-concept`).
- **M1:** Live card database build (`Altered-Community/databases`), 6 Official Starters + 12 Meta Decks (18 decks), card specs, `validate-data`, `audit-cards`, `data/defects.ts`.
- **M2:** Pure plain-JSON engine, per-card Vitest suite, 20-game `sim-invariants` (0 leaks, 0 conservation errors).
- **M3:** First Playable (Cartographer's Tumult Atlas board, drag-to-play, `CardZoom` + Keyword Guide, Rule 40 FX + arrows, `af-save`, touch).
- **M3.5:** Independent read-only rules & card audit + regression tests.
- **M4:** Easy / Normal / Hard AI in Web Worker + mirrored-pair `ai-bench` (Normal vs Random ≥ 95%, Hard vs Easy ≥ 85%).
- **M5:** Bespoke card art (Gemini 4K 3×3 sheets / Flux fallback) + Tumult Atlas playmat (`check-art.mjs`).
- **M6:** Multi-take SFX + escalating Day-cycle music (`sounds.html`, BS.1770 levelled, 3.0 s crossfade Web Audio loops).
- **M7:** 7-Lesson Tutorial Dojo, Deck Builder, 3-Round Rediscovery Cup, Dual-Hangar Deck Picker with 5-axis Matchup Radar.
- **M8:** Full `npm run gate` + multi-viewport Playwright E2E + GitHub Pages deploy + `tabletop-kb/altered-forge.md` living entry.
