# Altered Forge — Ship Handoff

## Morning Summary
- **Live URL:** https://dragoonant.github.io/altered-forge/ (Sound audition page: https://dragoonant.github.io/altered-forge/sounds.html)
- **GitHub Repo:** https://github.com/dragoonant/altered-forge (`main` + `gh-pages`)
- **What Shipped:** Full M0–M8 digital **Altered TCG** (**Altered Forge**) in the bespoke **Cartographer's Tumult Atlas** aesthetic — **18 playable mono-faction decks covering all 18 Core Heroes across all 6 Factions** (6 Official *Beyond the Gates* Starters + 12 Competitive Meta Decks across `CORE`, `ALIZE`, `BISE`; 270 unique card IDs, 0 defects), pure deterministic Altered CR 5.0 engine (8-Region Adventure Track, Tumult reveals, Tiebreaker Arena, Reserve & Fleeting, Scout, Support, Gigantic, Defender, Anchored, Asleep, Eternal, additive Tough X, Gear Permanents), Easy/Normal/Hard Web Worker AI, **7-Lesson Guided Tutorial Dojo** (Card Anatomy + Board Tour + 6 live scenarios with Weiss-Forge-style floating `TutorialCoach`, step dots, pulsing highlights & `Key Takeaway`), **39+1 Deck Builder**, **3-Round Rediscovery Cup**, **213 bespoke painted `FLUX.2 klein` WebP card illustrations + 2K painted playmat** (271/271 manifest assets verified + visually audited across 14 4×4 contact sheets), and **36 ElevenLabs audio files** (31 multi-take SFX + 5 Day-cycle orchestral music tracks).
- **Verification Numbers:**
  - `npm run gate`: **8/8 PASS** (`typecheck`, `vitest` 28/28, `validate-data` 270 cards / 18 decks / 0 defects, `audit-cards` 270/270 0 FAILs, `sim-invariants` 20/20 avg 7.3 days / 0 leaks / 0 conservation errors, `check-look` 34 source files clean, `check-art` 271/271 assets verified on disk, `build` clean).
  - `npm run ai:bench -- 20`: **Normal vs Random 19W–1L (95.0%)**, **Hard vs Easy 17W–3L (85.0%)**, **Hard vs Normal 11W–5L (68.8%)**, `capped=0`.
  - `npm run e2e`: **6/6 Playwright E2E PASS** across 5 viewports (`1280×720`, `1920×1080`, `1024×768`, `390×844`, `844×390`), Rule 22 `af-save` reload + corrupt-save recovery, Rule 24/31/32/36 phone touch + no-select + click-never-plays, Guided `TutorialCoach` walkthrough with real drag-to-play + hover `CardZoom` + Rule 40 spotlight skip, Deck Builder + Rediscovery Cup + `sounds.html`, and live `?auto&fast` AI-vs-AI sweep across **all 18 decks** (9 pairings, zero errors).
- **Honest Verification Notes:**
  - **Audio is not verified by ear** — please audition all 31 SFX takes and 5 Day-cycle tracks on `sounds.html` and let us know if any need re-rolling.
  - **Gameplay & UI are not yet play-verified by the owner** — automated gates, visual contact sheets, and Playwright E2E passed cleanly, and local GPU studios (`flux-studio` & `ComfyUI`) were stopped cleanly afterward (Rule 17).
  - **Title background videos** were deferred (Gemini API hit its monthly spend cap `HTTP 429`; per `PLAN.md` Cut Order, static painted 2K playmat takes precedence cleanly with zero stall).

## Local Commands
```powershell
npm.cmd run dev          # Local Vite dev server
npm.cmd run gate         # All 8 verification gates
npm.cmd run ai:bench -- 20 # Mirrored-pair AI benchmark
npm.cmd run e2e          # Full 6-test Playwright E2E suite (incl. all 18 decks)
```
