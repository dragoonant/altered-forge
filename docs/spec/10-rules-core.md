# Altered TCG Core Rules Specification (`10-rules-core`)

Stable rule IDs (`AF-R01`..`AF-R25`) mapped to unit and audit tests.

## 1. Deck Construction (`AF-R01`..`AF-R04`)
- `AF-R01` **Deck Size:** Exactly 1 Hero card + at least 39 non-Hero cards (minimum 40 total).
- `AF-R02` **Faction Lock:** Every card in the deck must belong to the Hero's single Faction (`AX`, `BR`, `LY`, `MU`, `OR`, `YZ`).
- `AF-R03` **Copy Limit:** Maximum 3 copies of cards sharing the same English card name (across Common, Rare, and Unique rarities).
- `AF-R04` **Rarity Caps:** Maximum 15 Rare cards and maximum 3 Unique cards per deck.

## 2. Game Setup (`AF-R05`..`AF-R07`)
- `AF-R05` **Adventure Track (8 Regions):** 5 physical cards in a row:
  - Index `0`: **Hero's Region** (Forest + Mountain + Water — all 3 terrains active).
  - Indices `1..6`: **3 Tumult Cards** placed face-down in random order, each contributing **2 regions** (left half and right half) with 1–2 active terrains drawn from the official Tumult pool (each Tumult card has distinct left/right terrain combinations; when either player enters a face-down Tumult card's region, that Tumult card flips face-up immediately for both players).
  - Index `7`: **Companion's Region** (Forest + Mountain + Water — all 3 terrains active).
  - Each player's **Hero Expedition** starts at index `0` (advances rightward `0 → 1 → 2 → 3 → 4 → 5 → 6 → 7`).
  - Each player's **Companion Expedition** starts at index `7` (advances leftward `7 → 6 → 5 → 4 → 3 → 2 → 1 → 0`).
  - *Meeting Condition:* A player's Expeditions **meet** when `heroPos >= companionPos` (i.e. they occupy the same region or have crossed).
- `AF-R06` **Initial Hand & Mana Orbs:** Both players shuffle their 39-card deck, draw 6 cards, and simultaneously/sequentially choose **3 cards** to place face-down ready in their Mana Zone as **Mana Orbs**, keeping the remaining **3 cards** as their starting hand.
- `AF-R07` **First Player:** Randomly chosen on Day 1. On Day 2+, the First Player token passes to the other player during Morning.

## 3. The 5 Phases of a Day (`AF-R08`..`AF-R16`)
- `AF-R08` **Morning — Ready & Draw:** Pass First Player (Day 2+). Both players ready all exhausted Mana Orbs, Heroes, and Permanents. Both players draw 2 cards. (If deck is empty when drawing, shuffle Discard Pile into a new Deck — Altered does not lose on deck-out; reshuffling Discard into Deck is standard).
- `AF-R09` **Morning — Expand:** Starting with First Player, each player may choose 1 card from Hand to place face-down ready into their Mana Zone as a Mana Orb (or decline).
- `AF-R10` **Noon:** All `At Noon` triggers on Heroes, Landmarks, and Characters resolve (First Player orders their simultaneous triggers first, then Opponent).
- `AF-R11` **Afternoon — Alternating Turns:** Starting with First Player, players alternate taking turns until **both players have passed**. On your turn:
  - You may perform any number of **Quick Actions** (Hero exhaust abilities, Landmark exhaust abilities, `{R}` Support abilities from Reserve by discarding that card).
  - You then perform **1 Main Action**: Play a card from Hand (pay Hand Cost), Play a card from Reserve (pay Reserve Cost; Characters/Spells played from Reserve gain **Fleeting**), or **Pass** (once you pass, you cannot act again for the rest of this Afternoon — unless you only used an `After You` effect which passes the turn without locking you out).
  - Once one player has passed, the other player may continue taking turns (playing cards/quick actions) until they also Pass.
- `AF-R12` **Dusk — Progress:** For each Expedition (`hero`, then `companion`):
  - Identify the active terrain icon(s) on the region currently occupied by each player's Expedition marker.
  - Note: Each player may be on a *different* region of the Adventure Track! Each player evaluates their own Expedition against the region their own marker currently stands on (CR 4.2.4: you compare your total in a terrain active in *your* region against your opponent's total in that same terrain in their opposing Expedition — specifically, you advance if for **at least one terrain active in your current region**, your stat total in that Expedition is **strictly greater** than your opponent's stat total in the matching Expedition AND `> 0`!).
  - Characters with **Asleep** contribute 0 to all stats. Characters with **Defender** can still hold back the opponent's comparison, OR cannot advance your Expedition if they are your only stats — specifically per CR: if an Expedition contains only `Defender` characters (or `Defender` prevents advancing), Wait: exact CR rule for `Defender`: "Your Expedition can't move forward during Dusk" while you control a Defender in it!
  - Characters with **Gigantic** count their stats in **both** of your Expeditions simultaneously.
  - When an Expedition advances onto a face-down Tumult card, reveal that Tumult card immediately.
- `AF-R13` **Night — Rest:** All Characters in Expeditions leave play:
  - **Eternal** stays in Expedition.
  - **Anchored** loses Anchored and stays in Expedition.
  - **Asleep** loses Asleep and stays in Expedition.
  - **Fleeting** goes directly to Discard Pile (loses Boosts).
  - Otherwise, goes to owner's **Reserve** (loses Boosts unless **Seasoned**).
  - Tokens leaving an Expedition cease to exist (do not enter Reserve or Discard).
- `AF-R14` **Night — Cleanup (Limits):**
  - **Reserve Limit (2):** If a player has > 2 cards in Reserve, they choose which cards to keep (up to 2) and discard the rest.
  - **Landmark Limit (2):** If a player has > 2 Landmarks in play, they choose which to keep (up to 2) and discard the rest.
- `AF-R15` **Night — Victory & Tiebreaker Check:**
  - If only one player's Expeditions have met (`heroPos >= companionPos`), that player wins immediately.
  - If **both** players' Expeditions met on the same Day: compare total regions crossed (`heroPos + (7 - companionPos)`) — Wait: per Altered CR 4.2.5.d, if both players' expeditions meet on the same Day, compare the sum of regions traversed beyond meeting (i.e. distance crossed); if still tied, the game enters **Tiebreaker (The Arena)**!
- `AF-R16` **Tiebreaker (The Arena):**
  - Replace the track with the single **Arena** region (Forest + Mountain + Water all active; Expeditions can no longer move).
  - At Dusk in the Arena, each player sums **all** Characters across both Expeditions for Forest, Mountain, and Water separately. Whoever wins more of the 3 terrains wins the game! If tied (e.g. 1-1-1 or 0-0), play another full Day in the Arena.

## 4. Core Keywords & Statuses (`AF-R17`..`AF-R25`)
- `AF-R17` **Fleeting:** If this card would go to Reserve (from Expedition, Spell resolution, or effect), send it to Discard instead. Cards played from Reserve gain Fleeting.
- `AF-R18` **Anchored:** During Night Rest, stays in Expedition and loses Anchored.
- `AF-R19` **Asleep:** Contributes 0 stats at Dusk; during Night Rest, stays in Expedition and loses Asleep.
- `AF-R20` **Boost (`+1/+1/+1`):** Adds +1 Forest, +1 Mountain, +1 Water per Boost counter. Lost upon leaving Expedition unless **Seasoned**.
- `AF-R21` **Gigantic:** Considered present in both Hero and Companion Expeditions for Dusk stat totals (leaves once at Night).
- `AF-R22` **Defender:** Prevents your Expedition from advancing during Dusk (still blocks opponent from beating your stat total!).
- `AF-R23` **Tough X:** Opponent must pay X extra Mana when targeting this card with Spells or abilities.
- `AF-R24` **Sabotage / Resupply / After You:**
  - *Sabotage:* Choose and discard a card from opponent's Reserve.
  - *Resupply:* Put the top card of your Deck face-up into your Reserve (reshuffling Discard if Deck empty).
  - *After You:* End your Afternoon turn without passing (you may still act on future turns this Afternoon).
- `AF-R25` **Trial by Frost & Whispers from the Maze Keywords:**
  - *Exhaust (Reserve/Target):* Mark a Reserve card exhausted (cannot be played this Day; readies at Morning) or exhaust a Permanent/Hero.
  - *Scout X:* Passive ability in Hand allowing the card to be played for alternative cost `X`; when played via Scout, it enters play and immediately triggers `[h] Send me to Reserve` (allowing its enter-play triggers to resolve before moving to Reserve).
