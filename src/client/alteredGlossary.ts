// Altered Forge — Keyword, Icon & Trigger Glossary (for automatic CardZoom pop-out — Rules 32 & 38)
import type { CardDef, CardInstance } from '../engine/types';

export interface GlossaryItem {
  term: string;
  badge: string;
  desc: string;
}

const GLOSSARY_DB: Record<string, GlossaryItem> = {
  FLEETING: {
    term: 'Fleeting',
    badge: 'STATUS',
    desc: 'If this card would go to Reserve (at Night or after resolving), discard it instead. Cards played from Reserve gain Fleeting.',
  },
  ANCHORED: {
    term: 'Anchored',
    badge: 'STATUS',
    desc: 'During Night Rest, this Character stays in its Expedition and loses Anchored instead of moving to Reserve.',
  },
  ASLEEP: {
    term: 'Asleep',
    badge: 'STATUS',
    desc: 'Contributes 0 Forest, 0 Mountain, and 0 Water during Dusk. During Night Rest, stays in its Expedition and loses Asleep.',
  },
  BOOST: {
    term: 'Boost (+1/+1/+1)',
    badge: 'COUNTER',
    desc: 'Each Boost counter adds +1 Forest, +1 Mountain, and +1 Water. Boosts are removed when leaving the Expedition unless Seasoned.',
  },
  SEASONED: {
    term: 'Seasoned',
    badge: 'KEYWORD',
    desc: 'Keeps its Boost counters when moving from an Expedition to Reserve.',
  },
  GIGANTIC: {
    term: 'Gigantic',
    badge: 'KEYWORD',
    desc: 'Counts its Forest, Mountain, and Water stats in BOTH your Hero and Companion Expeditions simultaneously during Dusk.',
  },
  DEFENDER: {
    term: 'Defender',
    badge: 'KEYWORD',
    desc: 'Your Expedition containing this Character cannot advance forward during Dusk (it still blocks your opponent from beating your stats).',
  },
  ETERNAL: {
    term: 'Eternal',
    badge: 'KEYWORD',
    desc: 'Does not go to Reserve during Night Rest — stays on the Expedition permanently.',
  },
  TOUGH: {
    term: 'Tough X',
    badge: 'KEYWORD',
    desc: 'Opponents must pay X extra ready Mana whenever they target this card with Spells or abilities.',
  },
  SABOTAGE: {
    term: 'Sabotage',
    badge: 'ACTION',
    desc: 'Choose and discard up to 1 card from a player’s Reserve.',
  },
  RESUPPLY: {
    term: 'Resupply',
    badge: 'ACTION',
    desc: 'Put the top card of your Deck face-up into your Reserve.',
  },
  EXHAUSTED_RESUPPLY: {
    term: 'Exhausted Resupply',
    badge: 'ACTION',
    desc: 'Put the top card of your Deck into your Reserve, then Exhaust it (cannot be played or used for Support this Day).',
  },
  AFTER_YOU: {
    term: 'After You',
    badge: 'ACTION',
    desc: 'Ends your Afternoon turn as if you played a card, without locking you out — you may still act later this Day.',
  },
  COOLDOWN: {
    term: 'Cooldown',
    badge: 'KEYWORD',
    desc: 'After this Spell resolves and moves to Reserve, Exhaust it so it cannot be cast again until next Morning.',
  },
  SCOUT: {
    term: 'Scout X',
    badge: 'KEYWORD',
    desc: 'You may play this card from Hand for its cheaper Scout cost X; after its enter-play triggers resolve, it immediately moves to Reserve.',
  },
  TRIG_H: {
    term: '{H} From Hand',
    badge: 'TRIGGER',
    desc: 'Triggers only when this card is played from your Hand.',
  },
  TRIG_R: {
    term: '{R} From Reserve',
    badge: 'TRIGGER',
    desc: 'Triggers only when this card is played from your Reserve.',
  },
  TRIG_J: {
    term: '{J} Enters Play',
    badge: 'TRIGGER',
    desc: 'Triggers whenever this card is played from anywhere (Hand, Reserve, or effect).',
  },
  TRIG_D: {
    term: '{D} Reserve Support',
    badge: 'QUICK ACTION',
    desc: 'While this card is ready in your Reserve, discard it as a Quick Action on your Afternoon turn to resolve this effect.',
  },
  TRIG_T: {
    term: '{T} Exhaust',
    badge: 'QUICK ACTION',
    desc: 'Exhaust (tap) this Hero or Permanent as a Quick Action. Readies again each Morning.',
  },
};

export function collectGlossaryForCard(def: CardDef, inst?: CardInstance): GlossaryItem[] {
  const keys = new Set<string>();
  const text = `${def.mainEffect} ${def.echoEffect}`;

  if (inst?.statuses.includes('fleeting') || /\[\[Fleeting\]\]/i.test(text)) keys.add('FLEETING');
  if (inst?.statuses.includes('anchored') || /\[\[Anchored\]\]/i.test(text)) keys.add('ANCHORED');
  if (inst?.statuses.includes('asleep') || /\[\[Asleep\]\]/i.test(text)) keys.add('ASLEEP');
  if ((inst?.boosts ?? 0) > 0 || /boost/i.test(text)) keys.add('BOOST');
  if (/\[Seasoned\]/i.test(text)) keys.add('SEASONED');
  if (/\[Gigantic\]/i.test(text)) keys.add('GIGANTIC');
  if (/\[Defender\]/i.test(text)) keys.add('DEFENDER');
  if (/\[Eternal\]/i.test(text)) keys.add('ETERNAL');
  if (/\[Tough/i.test(text)) keys.add('TOUGH');
  if (/\[Sabotage\]/i.test(text)) keys.add('SABOTAGE');
  if (/\[Exhausted Resupply\]/i.test(text)) keys.add('EXHAUSTED_RESUPPLY');
  else if (/\[Resupply\]/i.test(text)) keys.add('RESUPPLY');
  if (/\[After You\]/i.test(text)) keys.add('AFTER_YOU');
  if (/\[Cooldown\]/i.test(text)) keys.add('COOLDOWN');
  if (/\[Scout\]/i.test(text)) keys.add('SCOUT');
  if (/\{H\}/.test(def.mainEffect)) keys.add('TRIG_H');
  if (/\{R\}/.test(def.mainEffect)) keys.add('TRIG_R');
  if (/\{J\}/.test(def.mainEffect)) keys.add('TRIG_J');
  if (/\{D\}/.test(def.echoEffect)) keys.add('TRIG_D');
  if (/\{T\}/.test(text)) keys.add('TRIG_T');

  return [...keys].map((k) => GLOSSARY_DB[k]).filter(Boolean);
}

/** Format Altered markup symbols into readable Unicode glyphs for card faces & logs */
export function formatAlteredText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/#/g, '')
    .replace(/\[\[(\w+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\{H\}/g, '✋ Hand:')
    .replace(/\{R\}/g, '◈ Reserve:')
    .replace(/\{J\}/g, '✦ Play:')
    .replace(/\{D\}/g, '◈ Support (Discard from Reserve):')
    .replace(/\{T\}/g, '⟳')
    .replace(/\{I\}/g, '◈ In Reserve:')
    .replace(/\{V\}/g, '🌲Forest')
    .replace(/\{M\}/g, '⛰Mountain')
    .replace(/\{O\}/g, '🌊Water')
    .replace(/\{(\d+|X)\}/g, '($1)')
    .replace(/\s*\([^)]*A boost is a \+1\/\+1\/\+1[^)]*\)/g, '')
    .replace(/\s*\(During Rest,[^)]*\)/g, '')
    .replace(/\s*\(During Dusk, ignore[^)]*\)/g, '')
    .replace(/\s*\(If (?:I|it) would be sent to Reserve[^)]*\)/g, '')
    .replace(/\s*\(Send me to Discard instead of Reserve[^)]*\)/g, '')
    .replace(/\s*\(Discard me from Reserve to do this\.\)/g, '')
    .replace(/\s*\(Put the top card of your deck in Reserve\.?\)/g, '')
    .replace(/\s*\(Discard up to one target card from a Reserve\.?\)/g, '')
    .replace(/\s*\(Exhausted cards can't be played[^)]*\)/g, '')
    .replace(/\s*\(Cards in Reserve are not controlled\.?\)/g, '')
    .replace(/\s*\(Opponents must pay[^)]*\)/g, '')
    .replace(/\s*\(My Expedition can't move forward[^)]*\)/g, '')
    .replace(/\s*\(I am considered present in each[^)]*\)/g, '')
    .replace(/\s*\(I keep my boosts when I go to Reserve\.?\)/g, '')
    .replace(/\s*\(If I go to Reserve after my effect resolves[^)]*\)/g, '')
    .replace(/\s*\(You may play me from hand for[^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
