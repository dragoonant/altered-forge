// Altered Forge — Declarative Card Effect Specs (all 270 cards in pool)
// Audited offline against printed official text by tools/audit-cards.ts.

export type TokenKind = 'brassbug' | 'booda' | 'recruit' | 'maw' | 'dragon_shade' | 'mana_moth';

export type EffectOp =
  | { op: 'DRAW'; count: number; target?: 'self' | 'opp' | 'both' }
  | { op: 'RESUPPLY'; count?: number; exhausted?: boolean; ifControlsToken?: boolean }
  | { op: 'SABOTAGE'; afterRest?: boolean }
  | { op: 'HAND_TO_RESERVE'; optional?: boolean; drawIfDone?: boolean }
  | { op: 'RESERVE_TO_HAND'; otherOnly?: boolean; spellsOnly?: boolean; optional?: boolean }
  | { op: 'RESERVE_DISCARD_DRAW'; optional?: boolean }
  | { op: 'RESERVE_DISCARD_SPELL_BOOST_SELF'; amount: number }
  | { op: 'RESERVE_TO_MANA'; optional?: boolean }
  | { op: 'TOP_DECK_TO_MANA'; target?: 'self' | 'both' }
  | { op: 'BOOST_SELF'; amount: number }
  | { op: 'BOOST_SELF_IF'; cond: 'twoLandmarks' | 'twoPlants' | 'twoInReserve' | 'threeZeros' | 'threeOtherChars' | 'behind'; amount: number; alsoFleeting?: boolean }
  | { op: 'BOOST_SELF_PER'; per: 'allReserves' | 'boostedFriendly' | 'manaOrbs' | 'oppChars' | 'expeditionsInForest' }
  | { op: 'BOOST_TARGET_CHAR'; amount: number; count?: number; upTo?: boolean; optional?: boolean; otherOnly?: boolean; inForest?: boolean; sameExp?: boolean; alsoLoseFleeting?: boolean; alsoWake?: boolean; friendlyOnly?: boolean }
  | { op: 'BOOST_ALL_FRIENDLY'; amount: number; subtype?: string; otherOnly?: boolean }
  | { op: 'SELF_STATUS'; status: 'fleeting' | 'anchored' | 'asleep'; remove?: boolean; optionalPayMana?: number }
  | { op: 'SELF_FLEETING_TO_BOOST_OTHER'; amount: number }
  | { op: 'TARGET_CHAR_STATUS'; status: 'fleeting' | 'anchored' | 'asleep'; remove?: boolean; maxHandCost?: number; optional?: boolean; otherOnly?: boolean; alsoBoost?: number }
  | { op: 'EACH_PLAYER_SLEEP_OWN' }
  | { op: 'SEND_SELF_TO_RESERVE' }
  | { op: 'SEND_TARGET_CHAR_TO_RESERVE'; maxHandCost?: number; maxEveryStat?: number; inForest?: boolean; thenExhaust?: boolean; optional?: boolean }
  | { op: 'KRAKENS_WRATH'; maxCount: number; maxTotalCost: number }
  | { op: 'BOUNCE_TARGET_TO_HAND'; includePerm?: boolean; maxHandCost?: number }
  | { op: 'TOP_DECK_TARGET'; includePerm?: boolean }
  | { op: 'DISCARD_TARGET'; target: 'char' | 'perm' | 'charOrPerm' | 'charOrReserve' | 'statusCharOrPerm'; maxHandCost?: number; upTo?: number }
  | { op: 'TARGET_TO_MANA'; includePerm?: boolean }
  | { op: 'CHOOSE_MODE'; modes: { label: string; ops: EffectOp[] }[] }
  | { op: 'SACRIFICE_OWN_CHAR'; count?: number; optional?: boolean; robotOrPerm?: boolean; sacSelfIfNone?: boolean; thenOps?: EffectOp[] }
  | { op: 'DISCARD_OWN_MANA_THEN'; thenOps: EffectOp[] }
  | { op: 'CREATE_TOKEN'; token: TokenKind; count?: number; where: 'target' | 'same' | 'other' | 'both' | 'hero' | 'companion' | 'behindOrTied' | 'distribute'; payManaOptional?: number; ifBehind?: boolean; afterRest?: boolean }
  | { op: 'READY_EXHAUSTED_RESERVE'; all?: boolean; optional?: boolean; boostSelfIfDone?: number }
  | { op: 'EXHAUST_RESERVE_CARD'; optional?: boolean }
  | { op: 'ADD_COUNTERS_SELF'; count: number }
  | { op: 'PAY_AND_SPEND_COUNTER_FOR_TOKEN'; mana: number; token: TokenKind }
  | { op: 'ACTIVATE_PERM_J'; optional?: boolean }
  | { op: 'TURN_MOD'; mod: 'NEXT_CARD_DISCOUNT' | 'NEXT_PERM_DISCOUNT' | 'NEXT_SPELL_DISCOUNT' | 'NEXT_CHAR_BOOST' | 'NEXT_CHAR_ANCHOR_MAX3' | 'NEXT_CHAR_FOREST_BOOST' | 'NEXT_CHAR_LOSE_FLEETING'; amount: number; scope: 'turn' | 'afternoon' }
  | { op: 'AFTER_YOU' }
  | { op: 'SWITCH_ALL_FRIENDLY_EXPS' }
  | { op: 'OPP_EXP_MOVE_BACK' }
  | { op: 'METAMORPHOSIS' }
  | { op: 'DIE_ROLL_BRANCH'; threshold: number; highOps: EffectOp[]; lowOps: EffectOp[] }
  | { op: 'DIE_ROLL_BOOST_TARGET' }
  | { op: 'DUSK_DRAW_IF_BOOSTS'; minBoosts: number };

export interface CardEffectSpec {
  // Static properties & passives
  fleeting?: boolean;
  cooldown?: boolean;
  seasoned?: boolean;
  gigantic?: boolean;
  eternal?: boolean;
  eternalInForest?: boolean;
  defender?: boolean;
  defenderUnless?: 'twoOtherBureaucrats' | 'eightManaOrbs';
  ignoreDefenderIfBehind?: boolean;
  tough?: number;
  scoutCost?: number;
  minManaOrbsToPlay?: number;
  playExhaustedFromReserve?: boolean;
  reserveLimitBonus?: number;
  exemptFromReserveLimit?: boolean;
  allRegionsForestAdd?: boolean;
  allRegionsWaterOnly?: boolean;
  oppCharsMinCost?: number;
  charactersTough?: number;
  allCharsFromReserveBoost?: number;
  extraDieKeepBest?: boolean;
  resupplyPickTwo?: boolean;
  costDiscountIfThreeZeros?: number;
  optionalReserveDiscardDiscount?: number;
  leaveToManaIfBoosted?: boolean;
  leaveToManaOptional?: boolean;
  exhaustOnEnterReserve?: boolean;

  // Triggered / Spell ops
  onPlay?: EffectOp[];          // {J}
  onHand?: EffectOp[];          // {H}
  onReserve?: EffectOp[];       // {R}
  onSpell?: EffectOp[];         // Spell resolution
  onNoon?: EffectOp[];          // At Noon
  onDusk?: EffectOp[];          // At Dusk
  onFailAdvance?: EffectOp[];   // When my Expedition fails to move forward during Dusk
  onLeave?: EffectOp[];         // When I leave the Expedition zone
  onLeaveIfFleeting?: EffectOp[]; // Haven Seiringar
  onReserveFromExp?: EffectOp[]; // Ouroboros Inkcaster
  onSacrificed?: { notFleeting?: EffectOp[]; fleeting?: EffectOp[] }; // Moonlight Jellyfish
  onGainAsleep?: EffectOp[];    // Ordis Nightwarden
  onFriendlyAnchor?: EffectOp[]; // Cuddly Corgi
  onFriendlyCharJoin?: EffectOp[]; // The Monolith
  onFriendlyRobotJoin?: EffectOp[]; // Brassbug Hive R
  onFriendlySpell?: EffectOp[]; // Kadigiran Mage-Dancer YZ
  onFriendlyDieRoll?: EffectOp[]; // Lakshmi, Kadigiran Mage-Dancer LY
  onOppDrawOrResupply?: EffectOp[]; // Quetzalcoatl
  onFriendlySacrifice?: EffectOp[]; // Maw token

  // Activated abilities
  supportEcho?: EffectOp[];     // {D} from Reserve
  landmarkTap?: {
    manaCost?: number;
    sacrificeChar?: boolean;
    ops: EffectOp[];
  };

  // Hero tag (handled by dedicated Hero rules module)
  heroTag?:
    | 'sierra' | 'treyst' | 'subhash'
    | 'kojo' | 'atsadi' | 'basira'
    | 'nevenka' | 'auraq' | 'fen'
    | 'teija' | 'arjun' | 'rin'
    | 'sigismar' | 'waru' | 'gulrang'
    | 'akesha' | 'lindiwe' | 'afanas';
  vanilla?: boolean;
}

const VANILLA: CardEffectSpec = { vanilla: true };

export const CARD_EFFECTS: Record<string, CardEffectSpec> = {
  // ==================== 18 HEROES ====================
  ALT_CORE_B_AX_01_C: { heroTag: 'sierra' },
  ALT_CORE_B_AX_02_C: { heroTag: 'treyst' },
  ALT_CORE_B_AX_03_C: { heroTag: 'subhash' },
  ALT_CORE_B_BR_01_C: { heroTag: 'kojo' },
  ALT_CORE_B_BR_02_C: { heroTag: 'atsadi' },
  ALT_CORE_B_BR_03_C: { heroTag: 'basira' },
  ALT_CORE_B_LY_01_C: { heroTag: 'nevenka' },
  ALT_CORE_B_LY_02_C: { heroTag: 'auraq' },
  ALT_CORE_B_LY_03_C: { heroTag: 'fen' },
  ALT_CORE_B_MU_01_C: { heroTag: 'teija' },
  ALT_CORE_B_MU_02_C: { heroTag: 'arjun' },
  ALT_CORE_B_MU_03_C: { heroTag: 'rin' },
  ALT_CORE_B_OR_01_C: { heroTag: 'sigismar' },
  ALT_CORE_B_OR_02_C: { heroTag: 'waru' },
  ALT_CORE_B_OR_03_C: { heroTag: 'gulrang' },
  ALT_CORE_B_YZ_01_C: { heroTag: 'akesha' },
  ALT_CORE_B_YZ_02_C: { heroTag: 'lindiwe' },
  ALT_CORE_B_YZ_03_C: { heroTag: 'afanas' },

  // ==================== 6 TOKENS ====================
  ALT_CORE_B_AX_31_C: VANILLA,
  ALT_CORE_B_BR_31_C: VANILLA,
  ALT_CORE_B_OR_31_C: VANILLA,
  ALT_ALIZE_B_NE_02_C: VANILLA,
  ALT_ALIZE_B_YZ_47_C: VANILLA,
  ALT_CORE_B_YZ_31_C: {
    onFriendlySacrifice: [{ op: 'BOOST_SELF', amount: 2 }],
  },

  // ==================== AXIOM (CORE) ====================
  ALT_CORE_B_AX_04_C: { onHand: [{ op: 'HAND_TO_RESERVE', optional: false }] },
  ALT_CORE_B_AX_05_C: { onReserve: [{ op: 'TURN_MOD', mod: 'NEXT_PERM_DISCOUNT', amount: 1, scope: 'afternoon' }] },
  ALT_CORE_B_AX_06_R1: {
    onPlay: [
      { op: 'CREATE_TOKEN', token: 'brassbug', where: 'target', payManaOptional: 2 },
      { op: 'BOOST_ALL_FRIENDLY', amount: 1, subtype: 'Robot' },
    ],
  },
  ALT_CORE_B_AX_07_C: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_PERM_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_AX_07_R1: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_PERM_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_AX_07_R2: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_PERM_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_AX_08_C: { onReserve: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_AX_08_R1: { onReserve: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_AX_09_R1: { onReserve: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_AX_10_C: VANILLA,
  ALT_CORE_B_AX_10_R1: { supportEcho: [{ op: 'ACTIVATE_PERM_J' }] },
  ALT_CORE_B_AX_11_C: VANILLA,
  ALT_CORE_B_AX_12_C: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'twoLandmarks', amount: 1 }] },
  ALT_CORE_B_AX_12_R1: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'twoLandmarks', amount: 2 }] },
  ALT_CORE_B_AX_13_R1: { onReserve: [{ op: 'HAND_TO_RESERVE', optional: true, drawIfDone: true }] },
  ALT_CORE_B_AX_15_C: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_AX_15_R1: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_AX_16_C: { onReserve: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }] },
  ALT_CORE_B_AX_16_R1: { onPlay: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }] },
  ALT_CORE_B_AX_21_C: {
    fleeting: true,
    onSpell: [{ op: 'SACRIFICE_OWN_CHAR', thenOps: [{ op: 'DISCARD_TARGET', target: 'charOrPerm' }] }],
  },
  ALT_CORE_B_AX_21_R2: {
    fleeting: true,
    onSpell: [{ op: 'SACRIFICE_OWN_CHAR', thenOps: [{ op: 'DISCARD_TARGET', target: 'charOrPerm' }] }],
  },
  ALT_CORE_B_AX_23_C: {
    fleeting: true,
    onSpell: [{
      op: 'CHOOSE_MODE',
      modes: [
        { label: 'Send Character (Cost ≤ 4) to Reserve', ops: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxHandCost: 4 }] },
        { label: 'Discard Permanent (Cost ≤ 4)', ops: [{ op: 'DISCARD_TARGET', target: 'perm', maxHandCost: 4 }] },
      ],
    }],
  },
  ALT_CORE_B_AX_24_C: {
    onPlay: [{ op: 'ADD_COUNTERS_SELF', count: 3 }],
    onNoon: [{ op: 'PAY_AND_SPEND_COUNTER_FOR_TOKEN', mana: 1, token: 'brassbug' }],
  },
  ALT_CORE_B_AX_24_R1: {
    onPlay: [{ op: 'ADD_COUNTERS_SELF', count: 3 }],
    onNoon: [{ op: 'PAY_AND_SPEND_COUNTER_FOR_TOKEN', mana: 1, token: 'brassbug' }],
  },
  ALT_CORE_B_AX_25_C: { onNoon: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_AX_27_R1: { landmarkTap: { manaCost: 1, ops: [{ op: 'DRAW', count: 1 }] } },
  ALT_CORE_B_AX_30_C: {
    onPlay: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }],
    onNoon: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }],
  },
  ALT_CORE_B_AX_30_R1: {
    onPlay: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }],
    onNoon: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }],
    onFriendlyRobotJoin: [{ op: 'BOOST_SELF', amount: 1 }], // targets joining robot in engine
  },
  // AXIOM (ALIZE + BISE)
  ALT_ALIZE_B_AX_32_C: { exhaustOnEnterReserve: true, onHand: [{ op: 'SEND_SELF_TO_RESERVE' }] },
  ALT_ALIZE_B_AX_33_R1: { onPlay: [{ op: 'READY_EXHAUSTED_RESERVE', optional: true, boostSelfIfDone: 1 }] },
  ALT_ALIZE_B_AX_35_C: { playExhaustedFromReserve: true },
  ALT_ALIZE_B_AX_38_C: { onPlay: [{ op: 'SACRIFICE_OWN_CHAR', robotOrPerm: true, sacSelfIfNone: true }] },
  ALT_ALIZE_B_AX_40_C: {
    onPlay: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'target' }],
    supportEcho: [{ op: 'ACTIVATE_PERM_J' }],
  },
  ALT_ALIZE_B_AX_41_C: { cooldown: true, onSpell: [{ op: 'RESUPPLY' }] },
  ALT_BISE_B_AX_56_C: { scoutCost: 1, onPlay: [{ op: 'READY_EXHAUSTED_RESERVE', all: true }] },
  ALT_BISE_B_AX_59_C: { fleeting: true, onSpell: [{ op: 'DISCARD_TARGET', target: 'charOrReserve' }] },
  ALT_BISE_B_AX_61_R1: { onPlay: [{ op: 'RESUPPLY' }], reserveLimitBonus: 1 },
  ALT_BISE_B_AX_62_C: { onPlay: [{ op: 'CREATE_TOKEN', token: 'brassbug', where: 'same' }] },

  // ==================== BRAVOS (CORE) ====================
  ALT_CORE_B_BR_04_C: { onReserve: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_BR_04_R1: { onReserve: [{ op: 'BOOST_SELF', amount: 3 }] },
  ALT_CORE_B_BR_04_R2: { onReserve: [{ op: 'CREATE_TOKEN', token: 'recruit', count: 2, where: 'same' }] },
  ALT_CORE_B_BR_05_C: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_BR_05_R1: {
    onReserve: [{ op: 'BOOST_TARGET_CHAR', amount: 1 }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_BR_06_R1: { leaveToManaIfBoosted: true, onReserve: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_BR_07_C: { onPlay: [{ op: 'SELF_STATUS', status: 'fleeting' }] },
  ALT_CORE_B_BR_07_R1: { onPlay: [{ op: 'SELF_STATUS', status: 'fleeting' }] },
  ALT_CORE_B_BR_08_C: VANILLA,
  ALT_CORE_B_BR_09_C: { onReserve: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_BR_10_C: { seasoned: true },
  ALT_CORE_B_BR_11_R1: { onPlay: [{ op: 'BOOST_TARGET_CHAR', amount: 1, count: 2, upTo: true }] },
  ALT_CORE_B_BR_13_C: VANILLA,
  ALT_CORE_B_BR_14_R1: { onPlay: [{ op: 'TARGET_CHAR_STATUS', status: 'fleeting', remove: true, otherOnly: true, optional: true, alsoBoost: 1 }] },
  ALT_CORE_B_BR_15_C: { onHand: [{ op: 'SABOTAGE' }], onReserve: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_BR_15_R1: { onHand: [{ op: 'SABOTAGE' }], onReserve: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_BR_16_C: { seasoned: true, onPlay: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_BR_17_C: VANILLA,
  ALT_CORE_B_BR_17_R1: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_BR_18_C: { onReserve: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_BR_18_R1: { onReserve: [{ op: 'BOOST_SELF', amount: 2 }, { op: 'SELF_STATUS', status: 'fleeting', remove: true }] },
  ALT_CORE_B_BR_19_C: { leaveToManaOptional: true },
  ALT_CORE_B_BR_20_C: { gigantic: true },
  ALT_CORE_B_BR_20_R1: { gigantic: true, seasoned: true, supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 2, scope: 'turn' }] },
  ALT_CORE_B_BR_21_R1: { tough: 2 },
  ALT_CORE_B_BR_22_R1: { tough: 1 },
  ALT_CORE_B_BR_23_R1: { minManaOrbsToPlay: 6 },
  ALT_CORE_B_BR_25_C: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 1, alsoLoseFleeting: true }] },
  ALT_CORE_B_BR_26_C: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 3 }] },
  ALT_CORE_B_BR_26_R1: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 3 }, { op: 'DRAW', count: 1 }] },
  ALT_CORE_B_BR_26_R2: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 3 }] },
  ALT_CORE_B_BR_27_C: { fleeting: true, onSpell: [{ op: 'TOP_DECK_TO_MANA', target: 'self' }] },
  ALT_CORE_B_BR_28_C: { fleeting: true, onSpell: [{ op: 'BOUNCE_TARGET_TO_HAND', includePerm: true, maxHandCost: 4 }] },
  ALT_CORE_B_BR_29_C: { fleeting: true, onSpell: [{ op: 'DISCARD_OWN_MANA_THEN', thenOps: [{ op: 'DISCARD_TARGET', target: 'charOrPerm' }] }] },
  ALT_CORE_B_BR_30_R1: { onPlay: [{ op: 'RESUPPLY' }], allCharsFromReserveBoost: 1 },
  // BRAVOS (ALIZE + BISE)
  ALT_ALIZE_B_BR_32_C: { onHand: [{ op: 'SELF_FLEETING_TO_BOOST_OTHER', amount: 1 }] },
  ALT_ALIZE_B_BR_34_C: { onLeaveIfFleeting: [{ op: 'DRAW', count: 1 }] },
  ALT_BISE_B_BR_50_C: { onPlay: [{ op: 'BOOST_SELF_PER', per: 'boostedFriendly' }] },
  ALT_BISE_B_BR_52_C: { scoutCost: 1, onPlay: [{ op: 'BOOST_TARGET_CHAR', amount: 1 }] },
  ALT_BISE_B_BR_57_C: { scoutCost: 3, onPlay: [{ op: 'RESERVE_TO_MANA', optional: true }] },
  ALT_BISE_B_BR_58_C: { scoutCost: 3, onPlay: [{ op: 'BOUNCE_TARGET_TO_HAND', includePerm: false }], onReserve: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_BISE_B_BR_59_C: { onPlay: [{ op: 'BOOST_SELF_PER', per: 'manaOrbs' }] },

  // ==================== LYRA (CORE) ====================
  ALT_CORE_B_LY_04_C: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CARD_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_LY_05_R1: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'threeZeros', amount: 2 }] },
  ALT_CORE_B_LY_06_C: { onPlay: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'BOOST_SELF', amount: 2 }], lowOps: [{ op: 'BOOST_SELF', amount: 1 }] }] },
  ALT_CORE_B_LY_06_R1: { onPlay: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'BOOST_SELF', amount: 3 }], lowOps: [{ op: 'BOOST_SELF', amount: 1 }] }] },
  ALT_CORE_B_LY_07_C: { supportEcho: [{ op: 'RESERVE_TO_HAND', otherOnly: true }] },
  ALT_CORE_B_LY_08_C: VANILLA,
  ALT_CORE_B_LY_09_C: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_LY_09_R1: {
    onHand: [{ op: 'SABOTAGE' }],
    onReserve: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'SABOTAGE' }], lowOps: [] }],
  },
  ALT_CORE_B_LY_10_R1: {
    onReserveFromExp: [{ op: 'RESERVE_TO_HAND', otherOnly: true, optional: true }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CARD_DISCOUNT', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_LY_11_C: { onHand: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_LY_11_R1: { onPlay: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_LY_12_R1: { supportEcho: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_LY_13_R1: { onPlay: [{ op: 'BOOST_SELF_PER', per: 'allReserves' }] },
  ALT_CORE_B_LY_14_C: { onHand: [{ op: 'TARGET_CHAR_STATUS', status: 'fleeting', optional: true }] },
  ALT_CORE_B_LY_14_R2: { onHand: [{ op: 'TARGET_CHAR_STATUS', status: 'fleeting', optional: true }] },
  ALT_CORE_B_LY_15_C: { onHand: [{ op: 'TARGET_CHAR_STATUS', status: 'asleep', optional: true }] },
  ALT_CORE_B_LY_16_C: VANILLA,
  ALT_CORE_B_LY_16_R1: { supportEcho: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_LY_17_C: { onHand: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'DRAW', count: 1 }], lowOps: [{ op: 'RESUPPLY' }] }] },
  ALT_CORE_B_LY_18_C: { supportEcho: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_CORE_B_LY_19_C: { onPlay: [{ op: 'RESERVE_DISCARD_DRAW', optional: true }] },
  ALT_CORE_B_LY_20_C: { onPlay: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'SELF_STATUS', status: 'anchored' }], lowOps: [{ op: 'BOOST_SELF', amount: 3 }] }] },
  ALT_CORE_B_LY_20_R1: { onPlay: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'SELF_STATUS', status: 'anchored' }], lowOps: [{ op: 'BOOST_SELF', amount: 3 }] }] },
  ALT_CORE_B_LY_23_C: {
    onSpell: [{ op: 'TARGET_CHAR_STATUS', status: 'asleep' }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CARD_DISCOUNT', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_LY_24_C: {
    fleeting: true,
    onSpell: [{
      op: 'CHOOSE_MODE',
      modes: [
        { label: 'Discard Fleeting / Anchored / Asleep Character', ops: [{ op: 'DISCARD_TARGET', target: 'statusCharOrPerm' }] },
        { label: 'Discard Permanent', ops: [{ op: 'DISCARD_TARGET', target: 'perm' }] },
      ],
    }],
  },
  ALT_CORE_B_LY_25_C: { onSpell: [{ op: 'DIE_ROLL_BOOST_TARGET' }] },
  ALT_CORE_B_LY_26_C: { fleeting: true, optionalReserveDiscardDiscount: 2, onSpell: [{ op: 'TOP_DECK_TARGET', includePerm: true }] },
  ALT_CORE_B_LY_26_R1: { fleeting: true, optionalReserveDiscardDiscount: 1, onSpell: [{ op: 'TOP_DECK_TARGET', includePerm: true }] },
  ALT_CORE_B_LY_28_C: { fleeting: true, onSpell: [{ op: 'SWITCH_ALL_FRIENDLY_EXPS' }] },
  ALT_CORE_B_LY_30_R1: { extraDieKeepBest: true },
  ALT_CORE_B_LY_30_R2: { onPlay: [{ op: 'RESUPPLY' }], resupplyPickTwo: true },
  // LYRA (ALIZE + BISE)
  ALT_ALIZE_B_LY_31_R1: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'twoInReserve', amount: 2, alsoFleeting: true }] },
  ALT_ALIZE_B_LY_36_C: { onHand: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'RESUPPLY' }], lowOps: [{ op: 'RESUPPLY', exhausted: true }] }] },
  ALT_ALIZE_B_LY_42_C: { fleeting: true, costDiscountIfThreeZeros: 2, onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', thenExhaust: true }] },
  ALT_BISE_B_LY_51_C: { exemptFromReserveLimit: true },
  ALT_BISE_B_LY_55_C: { onFriendlyDieRoll: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_BISE_B_LY_56_C: { onHand: [{ op: 'DIE_ROLL_BRANCH', threshold: 4, highOps: [{ op: 'SABOTAGE' }], lowOps: [{ op: 'RESUPPLY' }] }] },

  // ==================== MUNA (CORE) ====================
  ALT_CORE_B_MU_04_C: { supportEcho: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_CORE_B_MU_05_C: { onHand: [{ op: 'DRAW', count: 1, target: 'both' }] },
  ALT_CORE_B_MU_06_C: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }] },
  ALT_CORE_B_MU_07_R1: { supportEcho: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_CORE_B_MU_08_C: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }] },
  ALT_CORE_B_MU_08_R1: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }], onNoon: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_MU_10_C: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'twoPlants', amount: 2 }] },
  ALT_CORE_B_MU_10_R1: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'twoPlants', amount: 2 }] },
  ALT_CORE_B_MU_11_C: VANILLA,
  ALT_CORE_B_MU_12_C: { onHand: [{ op: 'DRAW', count: 1, target: 'opp' }] },
  ALT_CORE_B_MU_13_C: { supportEcho: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_CORE_B_MU_14_C: VANILLA,
  ALT_CORE_B_MU_15_R1: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }], onNoon: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_MU_16_R1: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored', optionalPayMana: 1 }], onNoon: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_MU_17_C: { onHand: [{ op: 'TOP_DECK_TO_MANA', target: 'both' }] },
  ALT_CORE_B_MU_18_R1: { onPlay: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored' }] },
  ALT_CORE_B_MU_20_C: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }] },
  ALT_CORE_B_MU_20_R1: { onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }] },
  ALT_CORE_B_MU_21_C: { gigantic: true },
  ALT_CORE_B_MU_22_C: { eternal: true, onPlay: [{ op: 'BOOST_SELF', amount: 4 }], onNoon: [{ op: 'BOOST_SELF', amount: 4 }] },
  ALT_CORE_B_MU_23_R1: { onReserve: [{ op: 'RESUPPLY' }] },
  ALT_CORE_B_MU_25_C: { onSpell: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_CORE_B_MU_25_R1: {
    onSpell: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_MU_26_C: { fleeting: true, onSpell: [{ op: 'TARGET_TO_MANA', includePerm: true }] },
  ALT_CORE_B_MU_27_C: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 1, count: 2, upTo: true }] },
  ALT_CORE_B_MU_27_R1: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 2, count: 2, upTo: true }] },
  ALT_CORE_B_MU_28_C: { onSpell: [{ op: 'TARGET_CHAR_STATUS', status: 'asleep' }] },
  ALT_CORE_B_MU_28_R2: { onSpell: [{ op: 'TARGET_CHAR_STATUS', status: 'asleep' }] },
  ALT_CORE_B_MU_29_R1: { onSpell: [{ op: 'RESUPPLY', count: 2 }] },
  ALT_CORE_B_MU_30_C: { charactersTough: 2 },
  ALT_CORE_B_MU_30_R2: { charactersTough: 2 },
  // MUNA (ALIZE + BISE)
  ALT_ALIZE_B_MU_33_C: { allRegionsForestAdd: true },
  ALT_ALIZE_B_MU_35_C: { onPlay: [{ op: 'BOOST_TARGET_CHAR', amount: 2, otherOnly: true, inForest: true, optional: true }] },
  ALT_ALIZE_B_MU_38_C: { onPlay: [{ op: 'BOOST_SELF_PER', per: 'expeditionsInForest' }] },
  ALT_ALIZE_B_MU_40_C: { eternalInForest: true },
  ALT_ALIZE_B_MU_41_C: {
    cooldown: true,
    onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 1 }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_BOOST', amount: 1, scope: 'turn' }],
  },
  ALT_ALIZE_B_MU_42_C: {
    fleeting: true,
    onSpell: [{
      op: 'CHOOSE_MODE',
      modes: [
        { label: 'Send Character in Forest to Reserve', ops: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', inForest: true }] },
        { label: 'Discard Permanent', ops: [{ op: 'DISCARD_TARGET', target: 'perm' }] },
      ],
    }],
  },
  ALT_ALIZE_B_MU_43_C: { onPlay: [{ op: 'BOOST_TARGET_CHAR', amount: 1, sameExp: true }], allRegionsForestAdd: true },
  ALT_BISE_B_MU_52_C: { onFriendlyAnchor: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_BISE_B_MU_57_R1: { scoutCost: 2, onPlay: [{ op: 'BOOST_ALL_FRIENDLY', amount: 1, subtype: 'Animal' }] },
  ALT_BISE_B_MU_58_C: { scoutCost: 3, onPlay: [{ op: 'TARGET_CHAR_STATUS', status: 'anchored', maxHandCost: 3 }] },
  ALT_BISE_B_MU_61_C: { fleeting: true, onSpell: [{ op: 'DRAW', count: 1 }, { op: 'TOP_DECK_TO_MANA', target: 'both' }] },
  ALT_BISE_B_MU_63_C: { landmarkTap: { ops: [{ op: 'TURN_MOD', mod: 'NEXT_CHAR_FOREST_BOOST', amount: 1, scope: 'turn' }] } },

  // ==================== ORDIS (CORE) ====================
  ALT_CORE_B_OR_04_R1: { supportEcho: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'target' }] },
  ALT_CORE_B_OR_05_C: VANILLA,
  ALT_CORE_B_OR_05_R1: VANILLA,
  ALT_CORE_B_OR_06_C: { onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same' }] },
  ALT_CORE_B_OR_06_R1: { onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'other' }] },
  ALT_CORE_B_OR_07_C: VANILLA,
  ALT_CORE_B_OR_07_R1: { onHand: [{ op: 'RESUPPLY', ifControlsToken: true }] },
  ALT_CORE_B_OR_08_R1: {
    onFailAdvance: [{ op: 'SABOTAGE', afterRest: true }],
    supportEcho: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'target' }],
  },
  ALT_CORE_B_OR_09_C: VANILLA,
  ALT_CORE_B_OR_09_R1: VANILLA,
  ALT_CORE_B_OR_09_R2: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_PERM_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_OR_10_R1: { defenderUnless: 'twoOtherBureaucrats' },
  ALT_CORE_B_OR_13_C: { onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'other' }] },
  ALT_CORE_B_OR_13_R1: { onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'both' }] },
  ALT_CORE_B_OR_14_C: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_OR_14_R1: { onHand: [{ op: 'SABOTAGE' }], onReserve: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same' }] },
  ALT_CORE_B_OR_15_C: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'threeOtherChars', amount: 2 }] },
  ALT_CORE_B_OR_15_R1: { onPlay: [{ op: 'BOOST_SELF_IF', cond: 'threeOtherChars', amount: 3 }] },
  ALT_CORE_B_OR_16_R1: { onFailAdvance: [{ op: 'DRAW', count: 1 }] },
  ALT_CORE_B_OR_17_C: { onLeave: [{ op: 'CREATE_TOKEN', token: 'recruit', count: 1, where: 'both' }] },
  ALT_CORE_B_OR_17_R1: { onLeave: [{ op: 'CREATE_TOKEN', token: 'recruit', count: 2, where: 'both' }] },
  ALT_CORE_B_OR_18_C: { onOppDrawOrResupply: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'target' }] },
  ALT_CORE_B_OR_21_C: { oppCharsMinCost: 2 },
  ALT_CORE_B_OR_22_C: { onFailAdvance: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'target', afterRest: true }] },
  ALT_CORE_B_OR_23_C: { fleeting: true, onSpell: [{ op: 'BOOST_ALL_FRIENDLY', amount: 1 }] },
  ALT_CORE_B_OR_25_C: {
    fleeting: true,
    onSpell: [{
      op: 'CHOOSE_MODE',
      modes: [
        { label: 'Send Character (Cost ≥ 4) to Reserve', ops: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxHandCost: -4 }] }, // negative = minHandCost 4
        { label: 'Discard Permanent (Cost ≥ 4)', ops: [{ op: 'DISCARD_TARGET', target: 'perm', maxHandCost: -4 }] },
      ],
    }],
  },
  ALT_CORE_B_OR_26_C: { onSpell: [{ op: 'CREATE_TOKEN', token: 'recruit', count: 2, where: 'both' }] },
  ALT_CORE_B_OR_26_R1: { onSpell: [{ op: 'CREATE_TOKEN', token: 'recruit', count: 4, where: 'distribute' }] },
  ALT_CORE_B_OR_28_C: { onFriendlyCharJoin: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_OR_30_C: { onNoon: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'companion' }] },
  // ORDIS (ALIZE + BISE)
  ALT_ALIZE_B_OR_34_C: {
    onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same', ifBehind: true }],
    supportEcho: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'target' }],
  },
  ALT_ALIZE_B_OR_35_C: { onPlay: [{ op: 'EXHAUST_RESERVE_CARD', optional: true }] },
  ALT_ALIZE_B_OR_36_C: { onGainAsleep: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_ALIZE_B_OR_38_C: { defender: true, ignoreDefenderIfBehind: true },
  ALT_ALIZE_B_OR_39_C: { defenderUnless: 'eightManaOrbs' },
  ALT_ALIZE_B_OR_40_C: { onSpell: [{ op: 'EACH_PLAYER_SLEEP_OWN' }] },
  ALT_ALIZE_B_OR_41_C: { onPlay: [{ op: 'BOOST_ALL_FRIENDLY', amount: 1, otherOnly: true }] },
  ALT_ALIZE_B_OR_42_C: { fleeting: true, onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxEveryStat: 3 }] },
  ALT_ALIZE_B_OR_44_C: { onSpell: [{ op: 'BOOST_TARGET_CHAR', amount: 1, alsoWake: true }] },
  ALT_ALIZE_B_OR_45_C: { onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same' }] },
  ALT_BISE_B_OR_54_C: { scoutCost: 1, onLeave: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same' }] },
  ALT_BISE_B_OR_62_C: { onNoon: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'behindOrTied' }] },

  // ==================== YZMIR (CORE) ====================
  ALT_CORE_B_YZ_04_C: { supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_SPELL_DISCOUNT', amount: 1, scope: 'turn' }] },
  ALT_CORE_B_YZ_04_R1: {
    onReserve: [{ op: 'TURN_MOD', mod: 'NEXT_SPELL_DISCOUNT', amount: 1, scope: 'afternoon' }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_SPELL_DISCOUNT', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_YZ_05_R1: {
    onSacrificed: {
      notFleeting: [{ op: 'SEND_SELF_TO_RESERVE' }],
      fleeting: [{ op: 'DRAW', count: 1 }],
    },
  },
  ALT_CORE_B_YZ_06_C: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_YZ_06_R1: { onHand: [{ op: 'SABOTAGE' }] },
  ALT_CORE_B_YZ_07_R1: {
    onFriendlySpell: [{ op: 'BOOST_SELF', amount: 1 }],
    onDusk: [{ op: 'DUSK_DRAW_IF_BOOSTS', minBoosts: 3 }],
  },
  ALT_CORE_B_YZ_07_R2: { onFriendlyDieRoll: [{ op: 'BOOST_SELF', amount: 1 }] },
  ALT_CORE_B_YZ_08_C: VANILLA,
  ALT_CORE_B_YZ_09_C: VANILLA,
  ALT_CORE_B_YZ_11_C: { onHand: [{ op: 'DRAW', count: 1 }] },
  ALT_CORE_B_YZ_11_R1: { onHand: [{ op: 'DRAW', count: 1 }] },
  ALT_CORE_B_YZ_12_C: { onHand: [{ op: 'BOOST_SELF', amount: 2 }] },
  ALT_CORE_B_YZ_12_R1: { onHand: [{ op: 'BOOST_SELF', amount: 3 }] },
  ALT_CORE_B_YZ_13_C: { supportEcho: [{ op: 'AFTER_YOU' }] },
  ALT_CORE_B_YZ_13_R1: { supportEcho: [{ op: 'AFTER_YOU' }] },
  ALT_CORE_B_YZ_14_C: {
    onHand: [{ op: 'RESERVE_TO_HAND', spellsOnly: true, optional: true }],
    supportEcho: [{ op: 'TURN_MOD', mod: 'NEXT_SPELL_DISCOUNT', amount: 1, scope: 'turn' }],
  },
  ALT_CORE_B_YZ_15_R1: { onPlay: [{ op: 'SACRIFICE_OWN_CHAR' }] },
  ALT_CORE_B_YZ_16_C: { onHand: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', optional: true }] },
  ALT_CORE_B_YZ_16_R1: { onPlay: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', optional: true }] },
  ALT_CORE_B_YZ_16_R2: { onHand: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', optional: true }] },
  ALT_CORE_B_YZ_17_C: { gigantic: true, allRegionsWaterOnly: true, onPlay: [{ op: 'SACRIFICE_OWN_CHAR', count: 2 }] },
  ALT_CORE_B_YZ_18_C: { onHand: [{ op: 'OPP_EXP_MOVE_BACK' }] },
  ALT_CORE_B_YZ_18_R1: { onHand: [{ op: 'OPP_EXP_MOVE_BACK' }], supportEcho: [{ op: 'DRAW', count: 1 }] },
  ALT_CORE_B_YZ_19_C: { onSpell: [{ op: 'DRAW', count: 1 }] },
  ALT_CORE_B_YZ_20_R1: { fleeting: true, onSpell: [{ op: 'SACRIFICE_OWN_CHAR', thenOps: [{ op: 'DRAW', count: 3 }] }] },
  ALT_CORE_B_YZ_21_C: { onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxHandCost: 3 }] },
  ALT_CORE_B_YZ_21_R1: { onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxHandCost: 5 }] },
  ALT_CORE_B_YZ_21_R2: { onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', maxHandCost: 3 }] },
  ALT_CORE_B_YZ_22_C: { fleeting: true, onSpell: [{ op: 'SABOTAGE' }, { op: 'RESUPPLY' }] },
  ALT_CORE_B_YZ_23_C: { onSpell: [{ op: 'DRAW', count: 2 }] },
  ALT_CORE_B_YZ_24_C: { fleeting: true, onSpell: [{ op: 'DISCARD_TARGET', target: 'charOrPerm' }] },
  ALT_CORE_B_YZ_24_R2: { fleeting: true, onSpell: [{ op: 'DISCARD_TARGET', target: 'charOrPerm' }] },
  ALT_CORE_B_YZ_26_C: { fleeting: true, onSpell: [{ op: 'KRAKENS_WRATH', maxCount: 3, maxTotalCost: 5 }] },
  ALT_CORE_B_YZ_27_R1: { fleeting: true, onSpell: [{ op: 'DISCARD_TARGET', target: 'charOrPerm', upTo: 2 }, { op: 'DRAW', count: 1 }] },
  ALT_CORE_B_YZ_28_C: {
    onPlay: [{ op: 'DRAW', count: 1 }],
    landmarkTap: { sacrificeChar: true, ops: [{ op: 'AFTER_YOU' }] },
  },
  // YZMIR (ALIZE + BISE)
  ALT_ALIZE_B_YZ_33_C: { defender: true, onLeave: [{ op: 'CREATE_TOKEN', token: 'mana_moth', where: 'same' }] },
  ALT_ALIZE_B_YZ_36_C: { onHand: [{ op: 'RESERVE_DISCARD_SPELL_BOOST_SELF', amount: 1 }] },
  ALT_ALIZE_B_YZ_40_C: { cooldown: true, onSpell: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', thenExhaust: true }] },
  ALT_ALIZE_B_YZ_41_C: { cooldown: true, onSpell: [{ op: 'CREATE_TOKEN', token: 'mana_moth', where: 'target' }] },
  ALT_BISE_B_YZ_51_R1: { onHand: [{ op: 'SACRIFICE_OWN_CHAR', optional: true, thenOps: [{ op: 'BOOST_TARGET_CHAR', amount: 2 }] }] },
  ALT_BISE_B_YZ_52_C: { onPlay: [{ op: 'SELF_STATUS', status: 'fleeting' }, { op: 'BOOST_SELF_PER', per: 'oppChars' }] },
  ALT_BISE_B_YZ_54_C: { scoutCost: 4, onHand: [{ op: 'SEND_TARGET_CHAR_TO_RESERVE', optional: true }] },
  ALT_BISE_B_YZ_59_R1: { scoutCost: 2, onHand: [{ op: 'CREATE_TOKEN', token: 'mana_moth', where: 'target' }] },
  ALT_BISE_B_YZ_60_C: { fleeting: true, onSpell: [{ op: 'METAMORPHOSIS' }] },

  // ==================== SHOWCASE UNIQUE CARDS (1 PER FACTION) ====================
  ALT_CORE_B_AX_10_U_001: {
    onPlay: [{ op: 'RESUPPLY' }],
    onReserve: [{ op: 'HAND_TO_RESERVE', optional: true, drawIfDone: true }],
  },
  ALT_CORE_B_BR_21_U_001: {
    tough: 2,
    seasoned: true,
    onReserve: [{ op: 'BOOST_SELF', amount: 2 }],
  },
  ALT_CORE_B_LY_12_U_001: {
    onHand: [{ op: 'RESUPPLY' }],
    onReserve: [
      {
        op: 'DIE_ROLL_BRANCH',
        threshold: 4,
        highOps: [{ op: 'BOOST_SELF', amount: 2 }],
        lowOps: [{ op: 'BOOST_SELF', amount: 1 }],
      },
    ],
  },
  ALT_CORE_B_MU_14_U_001: {
    onPlay: [{ op: 'SELF_STATUS', status: 'anchored' }],
    onHand: [{ op: 'BOOST_TARGET_CHAR', amount: 1 }],
  },
  ALT_CORE_B_OR_16_U_001: {
    onPlay: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'same' }],
    onLeave: [{ op: 'CREATE_TOKEN', token: 'recruit', where: 'both' }],
  },
  ALT_CORE_B_YZ_11_U_001: {
    onHand: [{ op: 'DRAW', count: 1 }],
    onReserve: [{ op: 'SABOTAGE' }],
  },
};

export function getCardEffect(cardId: string): CardEffectSpec {
  if (cardId === 'HIDDEN') return VANILLA;
  const spec = CARD_EFFECTS[cardId];
  if (!spec) throw new Error(`Missing effect spec for cardId: ${cardId}`);
  return spec;
}
