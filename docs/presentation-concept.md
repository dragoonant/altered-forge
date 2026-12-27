# Presentation Concept — Cartographer's Tumult Atlas (Rule 21)

## One-Line Concept
An illuminated Asgartha explorer's map table carved from warm aged walnut, vellum parchment, and compass-rose brass, split horizontally by a living **Tumult Horizon** where Hero and Companion expeditions race across shifting Forest, Mountain, and Water biomes.

## Must NOT Look Like (Enforced by `tools/check-look.mjs`)
- **Weiss Forge:** No ivory/obsidian Dual-Stage theater proscenium, no `Cormorant Garamond` serif, no `.wf-` classes or `#d4af37` velvet-curtain theater styling.
- **Gundam Forge:** No chamfered cockpit cyan/gold cel mecha frames, no `Chakra Petch`, no `.gf-` classes or radar target reticles.
- **Poke Forge:** No midnight-navy electric-cyan Championship Stadium, no `.pf-` classes, no holographic stadium jumbotron bars.
- **Xross Forge / Lorecannae / Magitek Wars:** No neon esports broadcast scoreboard, no purple gold-filigree storybook dialog, no pixel/8-bit borders or bitmap fonts (Rule 29).

## Visual Language & Tokens
- **Surface Palette:**
  - Deep Walnut Table Edge: `#1d140d` / `#2a1d13`
  - Warm Illuminated Vellum Panel: `#f3ead8` (overlays/tooltips) & `#2d2117` (dark oiled leather recessed trays)
  - Antique Compass Brass Accent: `#c99846` / `#e8c170`
  - Iridescent Tumult Rift Accent: `#5eead4` (aurora teal) ↔ `#a78bfa` (ethereal violet)
- **Three Biome Terrain Tokens:**
  - **Forest (`V`):** Emerald Moss `#2d9b5f` / `#6ee7a0`
  - **Mountain (`M`):** Terracotta Ochre `#d97736` / `#fbbf77`
  - **Water (`O`):** Cerulean Tide `#2b82c9` / `#7dd3fc`
- **Six Faction Emblems & Accents:**
  - **Axiom:** Copper-Rust Brass `#b86b3a`
  - **Bravos:** Ember Crimson `#d9483b`
  - **Lyra:** Carnival Magenta-Rose `#c84b8c`
  - **Muna:** Verdant Sage `#3b9e62`
  - **Ordis:** Heraldic Cobalt `#3b74c9`
  - **Yzmir:** Arcane Amethyst `#8b5cf6`
- **Typography:**
  - Display / Headings / Day Sundial: `'Cinzel', Georgia, serif` (bundled/Google font with clean serif fallback)
  - Body / Card Text / Numbers: `'Plus Jakarta Sans', 'Segoe UI', sans-serif` with `font-variant-numeric: tabular-nums`
- **Signature Board Features:**
  - Full-bleed generated **Tumult Atlas** woven explorer's map playmat rendered via real `<img>` element (Rule 39).
  - Central horizontal **8-Region Adventure Track** (`Hero Start` + 3 double-region `Tumult Cards` + `Companion Start`) with animated marching Hero & Companion brass expedition banners and glowing **Convergence** star.
  - Sculpted **Day Phase Sundial** (`Morning / Noon / Afternoon / Dusk / Night`) on the right margin with metallic Pass / Expand controls.
  - Glowing crystalline **Mana Orb** constellation tray that pulses exact mana cost when dragging a card.
  - Open-information face-up **Reserve Bay** with crisp `{R}` Support quick-action medallions.
  - Custom SVG **Asgartha Compass-Rose** card backs for the opponent's hand (`FOE HAND`).
