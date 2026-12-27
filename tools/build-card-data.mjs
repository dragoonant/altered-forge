import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SOURCES = path.join(ROOT, 'docs', 'sources');

function loadSet(name) {
  const raw = JSON.parse(fs.readFileSync(path.join(SOURCES, `${name}_EN.json`), 'utf8'));
  return raw;
}

const rawAll = [...loadSet('CORE'), ...loadSet('ALIZE'), ...loadSet('BISE')];
const byId = new Map();
for (const c of rawAll) {
  if (!byId.has(c.reference)) byId.set(c.reference, c);
}

function parseIntClean(v) {
  if (v === undefined || v === null || v === '') return 0;
  const s = String(v).replace(/#/g, '').trim();
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? 0 : n;
}

function cleanText(s) {
  if (!s) return '';
  return String(s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

// 18 Playable Decks: 6 Official Beyond the Gates Starters + 12 Competitive Meta Decks
const DECKS = [
  // ==================== 6 OFFICIAL STARTER DECKS ====================
  {
    id: 'starter-ax-sierra',
    name: 'Sierra & Oddball — Foundry Starter',
    shortName: 'Sierra Starter',
    category: 'starter',
    faction: 'AX',
    heroId: 'ALT_CORE_B_AX_01_C',
    tagline: 'Official Beyond the Gates Axiom starter: Landmarks, Kelon engines, and Brassbug swarms.',
    cards: [
      ['ALT_CORE_B_AX_04_C', 3], ['ALT_CORE_B_AX_08_C', 3], ['ALT_CORE_B_AX_11_C', 3], ['ALT_CORE_B_AX_16_C', 3],
      ['ALT_CORE_B_AX_07_C', 2], ['ALT_CORE_B_AX_07_R1', 1],
      ['ALT_CORE_B_AX_10_C', 2], ['ALT_CORE_B_AX_10_R1', 1],
      ['ALT_CORE_B_AX_12_C', 2], ['ALT_CORE_B_AX_12_R1', 1],
      ['ALT_CORE_B_AX_15_C', 2], ['ALT_CORE_B_AX_15_R1', 1],
      ['ALT_CORE_B_OR_09_R2', 1],
      ['ALT_CORE_B_AX_23_C', 3],
      ['ALT_CORE_B_AX_24_C', 3], ['ALT_CORE_B_AX_25_C', 3],
      ['ALT_CORE_B_AX_30_C', 2], ['ALT_CORE_B_AX_30_R1', 1],
      ['ALT_CORE_B_AX_27_R1', 1], ['ALT_CORE_B_LY_30_R2', 1],
    ],
  },
  {
    id: 'starter-br-kojo',
    name: 'Kojo & Booda — Haven Starter',
    shortName: 'Kojo Starter',
    category: 'starter',
    faction: 'BR',
    heroId: 'ALT_CORE_B_BR_01_C',
    tagline: 'Official Beyond the Gates Bravos starter: Companion Booda tokens, heavy stats, and Boost pressure.',
    cards: [
      ['ALT_CORE_B_BR_05_C', 3], ['ALT_CORE_B_BR_08_C', 3], ['ALT_CORE_B_BR_09_C', 3],
      ['ALT_CORE_B_BR_13_C', 3], ['ALT_CORE_B_BR_15_C', 3], ['ALT_CORE_B_BR_20_C', 3],
      ['ALT_CORE_B_BR_04_C', 2], ['ALT_CORE_B_BR_04_R1', 1],
      ['ALT_CORE_B_BR_07_C', 2], ['ALT_CORE_B_BR_07_R1', 1],
      ['ALT_CORE_B_BR_17_C', 2], ['ALT_CORE_B_BR_17_R1', 1],
      ['ALT_CORE_B_BR_18_C', 2], ['ALT_CORE_B_BR_18_R1', 1],
      ['ALT_CORE_B_BR_22_R1', 1], ['ALT_CORE_B_MU_30_R2', 1], ['ALT_CORE_B_YZ_16_R2', 1],
      ['ALT_CORE_B_BR_28_C', 3], ['ALT_CORE_B_BR_26_C', 2], ['ALT_CORE_B_BR_26_R1', 1],
    ],
  },
  {
    id: 'starter-ly-nevenka',
    name: 'Nevenka & Blotch — Ouroboros Starter',
    shortName: 'Nevenka Starter',
    category: 'starter',
    faction: 'LY',
    heroId: 'ALT_CORE_B_LY_01_C',
    tagline: 'Official Beyond the Gates Lyra starter: Dice rolling, wild boosts, and unpredictable carnival flair.',
    cards: [
      ['ALT_CORE_B_LY_08_C', 3], ['ALT_CORE_B_LY_07_C', 3], ['ALT_CORE_B_LY_14_C', 3],
      ['ALT_CORE_B_LY_16_C', 3], ['ALT_CORE_B_LY_17_C', 3], ['ALT_CORE_B_LY_18_C', 3],
      ['ALT_CORE_B_LY_06_C', 2], ['ALT_CORE_B_LY_06_R1', 1],
      ['ALT_CORE_B_LY_11_C', 2], ['ALT_CORE_B_LY_11_R1', 1],
      ['ALT_CORE_B_LY_09_C', 2], ['ALT_CORE_B_LY_09_R1', 1],
      ['ALT_CORE_B_LY_20_C', 2], ['ALT_CORE_B_LY_20_R1', 1],
      ['ALT_CORE_B_YZ_07_R2', 1],
      ['ALT_CORE_B_LY_25_C', 3], ['ALT_CORE_B_LY_26_C', 2], ['ALT_CORE_B_LY_26_R1', 1],
      ['ALT_CORE_B_YZ_21_R2', 1], ['ALT_CORE_B_LY_30_R1', 1],
    ],
  },
  {
    id: 'starter-mu-teija',
    name: 'Teija & Nauraa — Spindle Starter',
    shortName: 'Teija Starter',
    category: 'starter',
    faction: 'MU',
    heroId: 'ALT_CORE_B_MU_01_C',
    tagline: 'Official Beyond the Gates Muna starter: Anchored Plants, steady Boosts, and Forest dominance.',
    cards: [
      ['ALT_CORE_B_MU_05_C', 3], ['ALT_CORE_B_MU_06_C', 3], ['ALT_CORE_B_MU_11_C', 3],
      ['ALT_CORE_B_MU_12_C', 3], ['ALT_CORE_B_MU_13_C', 3], ['ALT_CORE_B_MU_14_C', 3],
      ['ALT_CORE_B_MU_08_C', 2], ['ALT_CORE_B_MU_08_R1', 1],
      ['ALT_CORE_B_MU_10_C', 2], ['ALT_CORE_B_MU_10_R1', 1],
      ['ALT_CORE_B_MU_20_C', 2], ['ALT_CORE_B_MU_20_R1', 1],
      ['ALT_CORE_B_MU_18_R1', 1], ['ALT_CORE_B_LY_14_R2', 1], ['ALT_CORE_B_BR_26_R2', 1],
      ['ALT_CORE_B_MU_25_C', 2], ['ALT_CORE_B_MU_25_R1', 1],
      ['ALT_CORE_B_MU_27_C', 2], ['ALT_CORE_B_MU_27_R1', 1],
      ['ALT_CORE_B_MU_28_C', 3],
    ],
  },
  {
    id: 'starter-or-sigismar',
    name: 'Sigismar & Wingspan — Monolith Starter',
    shortName: 'Sigismar Starter',
    category: 'starter',
    faction: 'OR',
    heroId: 'ALT_CORE_B_OR_01_C',
    tagline: 'Official Beyond the Gates Ordis starter: Relentless Ordis Recruit tokens and Legion buffs.',
    cards: [
      ['ALT_CORE_B_OR_05_C', 2], ['ALT_CORE_B_OR_05_R1', 1],
      ['ALT_CORE_B_OR_06_C', 3],
      ['ALT_CORE_B_OR_07_C', 2], ['ALT_CORE_B_OR_07_R1', 1],
      ['ALT_CORE_B_OR_09_C', 3], ['ALT_CORE_B_OR_13_C', 3],
      ['ALT_CORE_B_OR_14_C', 2], ['ALT_CORE_B_OR_14_R1', 1],
      ['ALT_CORE_B_OR_15_C', 2], ['ALT_CORE_B_OR_15_R1', 1],
      ['ALT_CORE_B_OR_17_C', 2], ['ALT_CORE_B_OR_17_R1', 1],
      ['ALT_CORE_B_AX_07_R2', 1], ['ALT_CORE_B_BR_04_R2', 1],
      ['ALT_CORE_B_OR_28_C', 3], ['ALT_CORE_B_OR_30_C', 3],
      ['ALT_CORE_B_OR_23_C', 3], ['ALT_CORE_B_OR_25_C', 3], ['ALT_CORE_B_OR_26_R1', 1],
    ],
  },
  {
    id: 'starter-yz-akesha',
    name: 'Akesha & Taru — Kadigir Starter',
    shortName: 'Akesha Starter',
    category: 'starter',
    faction: 'YZ',
    heroId: 'ALT_CORE_B_YZ_01_C',
    tagline: 'Official Beyond the Gates Yzmir starter: After You mindgames, Spell removal, and Reserve tempo.',
    cards: [
      ['ALT_CORE_B_YZ_04_C', 3], ['ALT_CORE_B_YZ_08_C', 3], ['ALT_CORE_B_YZ_09_C', 3],
      ['ALT_CORE_B_YZ_11_C', 2], ['ALT_CORE_B_YZ_11_R1', 1],
      ['ALT_CORE_B_YZ_12_C', 2], ['ALT_CORE_B_YZ_12_R1', 1],
      ['ALT_CORE_B_YZ_13_C', 2], ['ALT_CORE_B_YZ_13_R1', 1],
      ['ALT_CORE_B_YZ_16_C', 2], ['ALT_CORE_B_YZ_16_R1', 1],
      ['ALT_CORE_B_YZ_18_C', 2], ['ALT_CORE_B_YZ_18_R1', 1],
      ['ALT_CORE_B_YZ_06_R1', 1], ['ALT_CORE_B_MU_28_R2', 1],
      ['ALT_CORE_B_YZ_21_C', 3], ['ALT_CORE_B_YZ_22_C', 3], ['ALT_CORE_B_YZ_24_C', 3],
      ['ALT_CORE_B_YZ_26_C', 3], ['ALT_CORE_B_YZ_27_R1', 1],
    ],
  },

  // ==================== 12 COMPETITIVE META DECKS (CORE + ALIZE + BISE) ====================
  {
    id: 'meta-ax-treyst',
    name: 'Treyst & Rossum — Scrap Reserve Engine',
    shortName: 'Treyst Scrap',
    category: 'meta',
    faction: 'AX',
    heroId: 'ALT_CORE_B_AX_02_C',
    tagline: 'Cycle Reserve fast with Kelon Elemental, Frozen Delivery, and Icarus to unlock Treyst card draw.',
    cards: [
      ['ALT_CORE_B_AX_04_C', 3], ['ALT_CORE_B_AX_08_R1', 3], ['ALT_CORE_B_AX_07_C', 3],
      ['ALT_CORE_B_AX_13_R1', 3], ['ALT_CORE_B_AX_11_C', 3], ['ALT_CORE_B_AX_15_R1', 3],
      ['ALT_ALIZE_B_AX_32_C', 3], ['ALT_ALIZE_B_AX_33_R1', 3], ['ALT_ALIZE_B_AX_35_C', 2],
      ['ALT_BISE_B_AX_56_C', 3], ['ALT_ALIZE_B_AX_41_C', 3], ['ALT_BISE_B_AX_61_R1', 2],
      ['ALT_BISE_B_AX_59_C', 2], ['ALT_CORE_B_AX_23_C', 3],
    ],
  },
  {
    id: 'meta-ax-subhash',
    name: 'Subhash & Marmo — Brassbug Foundry',
    shortName: 'Subhash Mechs',
    category: 'meta',
    faction: 'AX',
    heroId: 'ALT_CORE_B_AX_03_C',
    tagline: 'Fuel Noon Brassbugs and Ogun Robot buffs with Brassbug Hub, Bug-Out Bag, and Gibil.',
    cards: [
      ['ALT_CORE_B_AX_04_C', 3], ['ALT_CORE_B_AX_05_C', 3], ['ALT_CORE_B_AX_06_R1', 3],
      ['ALT_CORE_B_AX_07_C', 3], ['ALT_CORE_B_AX_09_R1', 2], ['ALT_CORE_B_AX_12_R1', 3],
      ['ALT_CORE_B_AX_16_R1', 3], ['ALT_ALIZE_B_AX_38_C', 3], ['ALT_ALIZE_B_AX_40_C', 2],
      ['ALT_CORE_B_AX_24_R1', 3], ['ALT_CORE_B_AX_30_C', 2], ['ALT_BISE_B_AX_62_C', 3],
      ['ALT_CORE_B_AX_21_C', 3], ['ALT_CORE_B_AX_23_C', 3],
    ],
  },
  {
    id: 'meta-br-basira',
    name: 'Basira & Kaizaimon — Boost Blitz',
    shortName: 'Basira Boosts',
    category: 'meta',
    faction: 'BR',
    heroId: 'ALT_CORE_B_BR_03_C',
    tagline: 'Chain double boosts with Chiron, Talarian Skater Scout, Spirit Wielder, and Haven Bastion.',
    cards: [
      ['ALT_CORE_B_BR_05_R1', 3], ['ALT_CORE_B_BR_04_C', 3], ['ALT_CORE_B_BR_10_C', 3],
      ['ALT_CORE_B_BR_11_R1', 3], ['ALT_CORE_B_BR_14_R1', 3], ['ALT_CORE_B_BR_15_R1', 3],
      ['ALT_CORE_B_BR_16_C', 3], ['ALT_ALIZE_B_BR_32_C', 3], ['ALT_ALIZE_B_BR_34_C', 3],
      ['ALT_BISE_B_BR_50_C', 3], ['ALT_BISE_B_BR_52_C', 3],
      ['ALT_CORE_B_BR_25_C', 2], ['ALT_CORE_B_BR_26_C', 2], ['ALT_CORE_B_BR_30_R1', 2],
    ],
  },
  {
    id: 'meta-br-atsadi',
    name: 'Atsadi & Surge — Heroic Ramp',
    shortName: 'Atsadi Ramp',
    category: 'meta',
    faction: 'BR',
    heroId: 'ALT_CORE_B_BR_02_C',
    tagline: 'Ramp Mana Orbs with Jinns and Mana Channeling, then chain giant draws off Shenlong, Atlas, and Hydra.',
    cards: [
      ['ALT_CORE_B_BR_06_R1', 3], ['ALT_CORE_B_BR_08_C', 3], ['ALT_CORE_B_BR_13_C', 3],
      ['ALT_CORE_B_BR_19_C', 3], ['ALT_CORE_B_BR_20_R1', 3], ['ALT_CORE_B_BR_21_R1', 3],
      ['ALT_CORE_B_BR_22_R1', 3], ['ALT_CORE_B_BR_23_R1', 3], ['ALT_BISE_B_BR_57_C', 3],
      ['ALT_BISE_B_BR_58_C', 2], ['ALT_BISE_B_BR_59_C', 2],
      ['ALT_CORE_B_BR_27_C', 3], ['ALT_CORE_B_BR_28_C', 2], ['ALT_CORE_B_BR_29_C', 3],
    ],
  },
  {
    id: 'meta-ly-fen',
    name: 'Fen & Crowbar — Resupply Turbo',
    shortName: 'Fen Resupply',
    category: 'meta',
    faction: 'LY',
    heroId: 'ALT_CORE_B_LY_03_C',
    tagline: 'Overload Reserve every Noon for massive Anansi payoffs, Magpeng Hoarder, and endless Reserve value.',
    cards: [
      ['ALT_CORE_B_LY_04_C', 3], ['ALT_CORE_B_LY_07_C', 3], ['ALT_CORE_B_LY_10_R1', 3],
      ['ALT_CORE_B_LY_11_R1', 3], ['ALT_CORE_B_LY_13_R1', 3], ['ALT_CORE_B_LY_15_C', 3],
      ['ALT_CORE_B_LY_19_C', 2], ['ALT_ALIZE_B_LY_31_R1', 3], ['ALT_ALIZE_B_LY_36_C', 3],
      ['ALT_BISE_B_LY_51_C', 3], ['ALT_BISE_B_LY_56_C', 2],
      ['ALT_CORE_B_LY_23_C', 3], ['ALT_CORE_B_LY_24_C', 2], ['ALT_CORE_B_YZ_21_R2', 3],
    ],
  },
  {
    id: 'meta-ly-auraq',
    name: 'Auraq & Kibble — Zero-Stat Showtime',
    shortName: 'Auraq Showtime',
    category: 'meta',
    faction: 'LY',
    heroId: 'ALT_CORE_B_LY_02_C',
    tagline: 'Stack Performance counters with 0-stat stars like Trickster, Navigator, and Hatter to play free bombs.',
    cards: [
      ['ALT_CORE_B_LY_05_R1', 3], ['ALT_CORE_B_LY_06_R1', 3], ['ALT_CORE_B_LY_08_C', 3],
      ['ALT_CORE_B_LY_09_C', 3], ['ALT_CORE_B_LY_12_R1', 3], ['ALT_CORE_B_LY_16_R1', 3],
      ['ALT_CORE_B_LY_17_C', 3], ['ALT_CORE_B_LY_18_C', 3], ['ALT_CORE_B_LY_20_R1', 3],
      ['ALT_BISE_B_LY_55_C', 3], ['ALT_ALIZE_B_LY_42_C', 3],
      ['ALT_CORE_B_LY_25_C', 3], ['ALT_CORE_B_LY_28_C', 3],
    ],
  },
  {
    id: 'meta-mu-rin',
    name: 'Rin & Orchid — Forest Anchor Midrange',
    shortName: 'Rin Forest',
    category: 'meta',
    faction: 'MU',
    heroId: 'ALT_CORE_B_MU_03_C',
    tagline: 'Draw cards on every Forest advance using Persephone, Saskia, Leshy, Arawn Scout, and Magic Beans.',
    cards: [
      ['ALT_CORE_B_MU_06_C', 3], ['ALT_CORE_B_MU_07_R1', 3], ['ALT_CORE_B_MU_08_R1', 3],
      ['ALT_CORE_B_MU_10_R1', 3], ['ALT_CORE_B_MU_13_C', 3], ['ALT_ALIZE_B_MU_33_C', 3],
      ['ALT_ALIZE_B_MU_35_C', 3], ['ALT_ALIZE_B_MU_38_C', 3], ['ALT_ALIZE_B_MU_40_C', 2],
      ['ALT_BISE_B_MU_57_R1', 2], ['ALT_ALIZE_B_MU_41_C', 3], ['ALT_ALIZE_B_MU_42_C', 3],
      ['ALT_ALIZE_B_MU_43_C', 3], ['ALT_BISE_B_MU_63_C', 2],
    ],
  },
  {
    id: 'meta-mu-arjun',
    name: 'Arjun & Spike — Anchored Ramp Grove',
    shortName: 'Arjun Anchors',
    category: 'meta',
    faction: 'MU',
    heroId: 'ALT_CORE_B_MU_02_C',
    tagline: 'Anchor value engines like Dracaena, Aloe Vera, and Cuddly Corgi while ramping into Hydracaena.',
    cards: [
      ['ALT_CORE_B_MU_04_C', 3], ['ALT_CORE_B_MU_08_C', 3], ['ALT_CORE_B_MU_15_R1', 3],
      ['ALT_CORE_B_MU_16_R1', 3], ['ALT_CORE_B_MU_17_C', 3], ['ALT_CORE_B_MU_18_R1', 2],
      ['ALT_CORE_B_MU_21_C', 2], ['ALT_CORE_B_MU_22_C', 2], ['ALT_CORE_B_MU_23_R1', 3],
      ['ALT_BISE_B_MU_52_C', 3], ['ALT_BISE_B_MU_58_C', 2],
      ['ALT_CORE_B_MU_26_C', 3], ['ALT_CORE_B_MU_29_R1', 3], ['ALT_BISE_B_MU_61_C', 2],
      ['ALT_CORE_B_MU_30_C', 2],
    ],
  },
  {
    id: 'meta-or-waru',
    name: 'Waru & Mack — Bureaucrat Sleep Control',
    shortName: 'Waru Bureaucrats',
    category: 'meta',
    faction: 'OR',
    heroId: 'ALT_CORE_B_OR_02_C',
    tagline: 'Put Bureaucrats Asleep so they stick across Days, taxing foes with Robin Hood and triggering Dusk draws.',
    cards: [
      ['ALT_CORE_B_OR_08_R1', 3], ['ALT_CORE_B_OR_09_R1', 3], ['ALT_CORE_B_OR_10_R1', 3],
      ['ALT_CORE_B_OR_16_R1', 3], ['ALT_CORE_B_OR_18_C', 3], ['ALT_CORE_B_OR_21_C', 3],
      ['ALT_CORE_B_OR_22_C', 3], ['ALT_ALIZE_B_OR_35_C', 3], ['ALT_ALIZE_B_OR_36_C', 3],
      ['ALT_ALIZE_B_OR_40_C', 3], ['ALT_ALIZE_B_OR_42_C', 3], ['ALT_ALIZE_B_OR_44_C', 3],
      ['ALT_CORE_B_YZ_24_R2', 3],
    ],
  },
  {
    id: 'meta-or-gulrang',
    name: 'Gulrang & Tocsin — Bastion Token Wall',
    shortName: 'Gulrang Bastion',
    category: 'meta',
    faction: 'OR',
    heroId: 'ALT_CORE_B_OR_03_C',
    tagline: 'Hold the line with boosted Defender tokens until 8 Mana Orbs unleash an unstoppable Legion wave.',
    cards: [
      ['ALT_CORE_B_OR_04_R1', 3], ['ALT_CORE_B_OR_06_R1', 3], ['ALT_CORE_B_OR_13_R1', 3],
      ['ALT_CORE_B_OR_15_R1', 3], ['ALT_CORE_B_OR_17_R1', 2], ['ALT_ALIZE_B_OR_34_C', 3],
      ['ALT_ALIZE_B_OR_38_C', 3], ['ALT_ALIZE_B_OR_39_C', 2], ['ALT_ALIZE_B_OR_41_C', 3],
      ['ALT_BISE_B_OR_54_C', 3], ['ALT_ALIZE_B_OR_45_C', 2], ['ALT_BISE_B_OR_62_C', 2],
      ['ALT_CORE_B_OR_23_C', 3], ['ALT_CORE_B_OR_26_C', 2], ['ALT_CORE_B_OR_30_C', 2],
    ],
  },
  {
    id: 'meta-yz-afanas',
    name: 'Afanas & Senka — Spell Boost Tempo',
    shortName: 'Afanas Spells',
    category: 'meta',
    faction: 'YZ',
    heroId: 'ALT_CORE_B_YZ_03_C',
    tagline: 'Every Spell boosts your Expeditions alongside Mage-Dancer, Mothbreeder, Freeze, and Metamorphosis.',
    cards: [
      ['ALT_CORE_B_YZ_04_R1', 3], ['ALT_CORE_B_YZ_07_R1', 3], ['ALT_CORE_B_YZ_11_R1', 3],
      ['ALT_CORE_B_YZ_14_C', 3], ['ALT_ALIZE_B_YZ_36_C', 3], ['ALT_BISE_B_YZ_54_C', 2],
      ['ALT_BISE_B_YZ_59_R1', 3],
      ['ALT_CORE_B_YZ_19_C', 3], ['ALT_CORE_B_YZ_21_R1', 3], ['ALT_CORE_B_YZ_22_C', 3],
      ['ALT_CORE_B_YZ_23_C', 2], ['ALT_CORE_B_YZ_24_C', 2], ['ALT_ALIZE_B_YZ_40_C', 3],
      ['ALT_ALIZE_B_YZ_41_C', 3],
    ],
  },
  {
    id: 'meta-yz-lindiwe',
    name: 'Lindiwe & Maw — Sacrifice Ritual',
    shortName: 'Lindiwe Maw',
    category: 'meta',
    faction: 'YZ',
    heroId: 'ALT_CORE_B_YZ_02_C',
    tagline: 'Feed Maw to colossal stats by sacrificing Moonlight Jellyfish, Chrysalis, and Gift of Self.',
    cards: [
      ['ALT_CORE_B_YZ_05_R1', 3], ['ALT_CORE_B_YZ_06_C', 3], ['ALT_CORE_B_YZ_08_C', 3],
      ['ALT_CORE_B_YZ_11_C', 3], ['ALT_CORE_B_YZ_15_R1', 3], ['ALT_CORE_B_YZ_17_C', 2],
      ['ALT_ALIZE_B_YZ_33_C', 3], ['ALT_BISE_B_YZ_51_R1', 3], ['ALT_BISE_B_YZ_52_C', 2],
      ['ALT_CORE_B_YZ_20_R1', 3], ['ALT_CORE_B_AX_21_R2', 3], ['ALT_ALIZE_B_YZ_41_C', 3],
      ['ALT_CORE_B_YZ_28_C', 3], ['ALT_BISE_B_YZ_60_C', 2],
    ],
  },
];

// Validate all 18 decks strictly before emitting
const usedIds = new Set();
const TOKEN_IDS = [
  'ALT_CORE_B_AX_31_C',   // Brassbug 2/2/2
  'ALT_CORE_B_BR_31_C',   // Booda 2/2/2
  'ALT_CORE_B_OR_31_C',   // Ordis Recruit 1/1/1
  'ALT_CORE_B_YZ_31_C',   // Maw 0/0/0
  'ALT_ALIZE_B_NE_02_C',  // Dragon Shade 5/5/5
  'ALT_ALIZE_B_YZ_47_C',  // Mana Moth 2/2/2
];
for (const tid of TOKEN_IDS) usedIds.add(tid);

for (const d of DECKS) {
  const hero = byId.get(d.heroId);
  if (!hero) throw new Error(`Missing hero ${d.heroId} in ${d.id}`);
  if (hero.mainFaction.reference !== d.faction) {
    throw new Error(`Hero faction mismatch in ${d.id}`);
  }
  usedIds.add(d.heroId);

  let total = 0;
  let rares = 0;
  const byName = new Map();
  for (const [cid, qty] of d.cards) {
    const c = byId.get(cid);
    if (!c) throw new Error(`Missing card ${cid} in ${d.id}`);
    if (c.mainFaction.reference !== d.faction) {
      throw new Error(`Faction mismatch: ${cid} (${c.mainFaction.reference}) in ${d.id} (${d.faction})`);
    }
    total += qty;
    if (c.rarity.reference === 'RARE') rares += qty;
    byName.set(c.name, (byName.get(c.name) || 0) + qty);
    usedIds.add(cid);
  }
  if (total !== 39) throw new Error(`Deck ${d.id} has ${total} non-hero cards (expected 39)`);
  if (rares > 15) throw new Error(`Deck ${d.id} has ${rares} Rares (max 15)`);
  for (const [nm, cnt] of byName.entries()) {
    if (cnt > 3) throw new Error(`Deck ${d.id} has ${cnt} copies of ${nm} (max 3)`);
  }
  console.log(`OK ${d.id.padEnd(22)} | ${d.faction} | 39+1 | rares=${rares.toString().padStart(2)} | uniqueSlots=${d.cards.length}`);
}

const cardDefs = [];
for (const id of [...usedIds].sort()) {
  const c = byId.get(id);
  const rawType = c.cardType.reference;
  let cardType = rawType;
  if (rawType === 'PERMANENT' || rawType === 'LANDMARK_PERMANENT') cardType = 'LANDMARK';
  else if (rawType === 'EXPEDITION_PERMANENT') cardType = 'EXPEDITION_PERMANENT';

  const mainEffect = cleanText(c.elements?.MAIN_EFFECT || '');
  const echoEffect = cleanText(c.elements?.ECHO_EFFECT || '');
  cardDefs.push({
    id: c.reference,
    name: c.name,
    set: c.cardSet.reference,
    faction: c.mainFaction.reference,
    type: cardType,
    rarity: c.rarity.reference,
    subtypes: (c.cardSubTypes || []).map(s => s.name),
    handCost: parseIntClean(c.elements?.MAIN_COST),
    reserveCost: parseIntClean(c.elements?.RECALL_COST),
    forest: parseIntClean(c.elements?.FOREST_POWER),
    mountain: parseIntClean(c.elements?.MOUNTAIN_POWER),
    water: parseIntClean(c.elements?.OCEAN_POWER),
    mainEffect,
    echoEffect,
  });
}

console.log(`\nTotal unique card IDs in pool: ${cardDefs.length} (including 18 Heroes + 6 Tokens)`);

fs.mkdirSync(path.join(ROOT, 'src', 'data'), { recursive: true });

const cardsTs = `// Auto-generated by tools/build-card-data.mjs from official Altered EN JSON sets (CORE, ALIZE, BISE)
import type { CardDef } from '../engine/types';

export const CARDS: CardDef[] = ${JSON.stringify(cardDefs, null, 2)};

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  CARDS.map((c) => [c.id, c])
);
`;

const decksTs = `// Auto-generated by tools/build-card-data.mjs
import type { DeckDef } from '../engine/types';

export const DECKS: DeckDef[] = ${JSON.stringify(DECKS, null, 2)};

export const DECK_BY_ID: Record<string, DeckDef> = Object.fromEntries(
  DECKS.map((d) => [d.id, d])
);
`;

fs.writeFileSync(path.join(ROOT, 'src', 'data', 'cards.generated.ts'), cardsTs, 'utf8');
fs.writeFileSync(path.join(ROOT, 'src', 'data', 'decks.generated.ts'), decksTs, 'utf8');

// Also write a human-readable list of all unique card IDs & texts into docs/sources/pool_cards.txt for effect authoring
const poolLines = cardDefs.map(c =>
  `${c.id} | ${c.faction} | ${c.type} | ${c.rarity[0]} | ${c.name} | ${c.handCost}/${c.reserveCost} | ${c.forest}/${c.mountain}/${c.water} | ${c.subtypes.join(',')} | ${c.mainEffect}${c.echoEffect ? ' || ECHO: ' + c.echoEffect : ''}`
);
fs.writeFileSync(path.join(SOURCES, 'pool_cards.txt'), poolLines.join('\n'), 'utf8');
console.log('Wrote src/data/cards.generated.ts, src/data/decks.generated.ts, docs/sources/pool_cards.txt');
