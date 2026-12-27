// Deterministic Mulberry32 PRNG and Official Tumult Adventure Track builder
import type { RegionSlot, Terrain } from './types';

export function nextRand(rngState: number): [number, number] {
  let t = (rngState + 0x6d2b79f5) >>> 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [val, nextState];
}

export function randInt(rngState: number, maxExclusive: number): [number, number] {
  const [r, next] = nextRand(rngState);
  return [Math.floor(r * maxExclusive), next];
}

export function shuffleDeterministic<T>(items: T[], rngState: number): [T[], number] {
  const arr = [...items];
  let s = rngState >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    let idx: number;
    [idx, s] = randInt(s, i + 1);
    const tmp = arr[i];
    arr[i] = arr[idx];
    arr[idx] = tmp;
  }
  return [arr, s];
}

// Official Altered Tumult cards: 3 double-region Tumult cards placed between Hero's Region (0) and Companion's Region (7).
// Each Tumult card has two distinct terrain regions (indices 1-2, 3-4, 5-6).
const TUMULT_POOL: { nameA: string; terrainsA: Terrain[]; nameB: string; terrainsB: Terrain[] }[] = [
  { nameA: 'Whispering Canopy', terrainsA: ['forest', 'water'], nameB: 'Shattered Crags', terrainsB: ['mountain'] },
  { nameA: 'Cais Adarra Ridge', terrainsA: ['mountain', 'water'], nameB: 'Verdant Glade', terrainsB: ['forest'] },
  { nameA: 'Sunken Causeway', terrainsA: ['forest', 'mountain'], nameB: 'Mistshore Basin', terrainsB: ['water'] },
  { nameA: 'Gilded Timberland', terrainsA: ['forest'], nameB: 'Stormbreak Cliffs', terrainsB: ['mountain', 'water'] },
  { nameA: 'Amber Highlands', terrainsA: ['mountain'], nameB: 'Tidepool Grove', terrainsB: ['forest', 'water'] },
  { nameA: 'Azure Crossing', terrainsA: ['water'], nameB: 'Ironroot Pass', terrainsB: ['forest', 'mountain'] },
];

export function buildAdventureRegions(
  rngState: number,
  fixedIndices?: [number, number, number]
): [RegionSlot[], number] {
  let s = rngState >>> 0;
  let picks: number[];
  if (fixedIndices) {
    picks = [...fixedIndices];
  } else {
    let shuffled: number[];
    [shuffled, s] = shuffleDeterministic([0, 1, 2, 3, 4, 5], s);
    picks = shuffled.slice(0, 3);
  }

  const regions: RegionSlot[] = [
    {
      index: 0,
      tumultCardIndex: null,
      revealed: true,
      terrains: ['forest', 'mountain', 'water'],
      name: "Hero's Region",
    },
  ];

  for (let ti = 0; ti < 3; ti++) {
    const card = TUMULT_POOL[picks[ti] % TUMULT_POOL.length];
    let flip = 0;
    if (!fixedIndices) [flip, s] = randInt(s, 2);
    const first = flip === 0 ? { n: card.nameA, t: card.terrainsA } : { n: card.nameB, t: card.terrainsB };
    const second = flip === 0 ? { n: card.nameB, t: card.terrainsB } : { n: card.nameA, t: card.terrainsA };
    regions.push({
      index: 1 + ti * 2,
      tumultCardIndex: ti,
      revealed: false,
      terrains: [...first.t],
      name: first.n,
    });
    regions.push({
      index: 2 + ti * 2,
      tumultCardIndex: ti,
      revealed: false,
      terrains: [...second.t],
      name: second.n,
    });
  }

  regions.push({
    index: 7,
    tumultCardIndex: null,
    revealed: true,
    terrains: ['forest', 'mountain', 'water'],
    name: "Companion's Region",
  });

  return [regions, s];
}
