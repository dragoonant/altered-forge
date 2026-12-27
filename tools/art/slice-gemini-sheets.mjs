#!/usr/bin/env node
/**
 * Auto-slicer & manifest wirer for Altered Forge Gemini 4K 3x3 card sheets + 2K playmat.
 * Slices every sheet into 480x360 WebP cards, encodes playmat WebP, and updates src/data/artManifest.ts with ?v= hashes.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = process.cwd();
const PLAN_PATH = path.join(ROOT, 'art', 'audition', 'gemini', 'sheets-plan.json');
const MASTERS_DIR = path.join(ROOT, 'art', 'masters');
const CARDS_OUT = path.join(ROOT, 'public', 'art', 'cards');
const PLAYMAT_MASTER = path.join(ROOT, 'art', 'masters', 'tumult-atlas-playmat.png');
const PLAYMAT_OUT = path.join(ROOT, 'public', 'art', 'playmat', 'tumult-atlas.webp');

fs.mkdirSync(MASTERS_DIR, { recursive: true });
fs.mkdirSync(CARDS_OUT, { recursive: true });
fs.mkdirSync(path.dirname(PLAYMAT_OUT), { recursive: true });

function findDividerBand(means, searchStart, searchEnd, fallbackCenter) {
  let minVal = Infinity;
  let minIdx = fallbackCenter;
  for (let i = searchStart; i <= searchEnd; i++) {
    if (means[i] < minVal) {
      minVal = means[i];
      minIdx = i;
    }
  }
  if (minVal < 40) {
    let lo = minIdx;
    let hi = minIdx;
    while (lo > Math.max(searchStart, minIdx - 14) && means[lo - 1] < 40) lo--;
    while (hi < Math.min(searchEnd, minIdx + 14) && means[hi + 1] < 40) hi++;
    return { lo, hi, found: true };
  }
  return { lo: fallbackCenter - 2, hi: fallbackCenter + 2, found: false };
}

function findOuterTrim(means, fromStart, maxScan) {
  const n = means.length;
  if (fromStart) {
    let i = 0;
    while (i < maxScan && means[i] < 28) i++;
    return i;
  }
  let i = n - 1;
  while (i > n - 1 - maxScan && means[i] < 28) i--;
  return i + 1;
}

async function detectGridBounds(filePath) {
  const { data, info } = await sharp(filePath).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const colMeans = new Float64Array(W);
  const rowMeans = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    let rSum = 0;
    const off = y * W;
    for (let x = 0; x < W; x++) {
      const v = data[off + x];
      rSum += v;
      colMeans[x] += v;
    }
    rowMeans[y] = rSum / W;
  }
  for (let x = 0; x < W; x++) colMeans[x] /= H;

  const x0 = findOuterTrim(colMeans, true, Math.floor(W * 0.03));
  const x3 = findOuterTrim(colMeans, false, Math.floor(W * 0.03));
  const y0 = findOuterTrim(rowMeans, true, Math.floor(H * 0.03));
  const y3 = findOuterTrim(rowMeans, false, Math.floor(H * 0.03));
  const effW = x3 - x0;
  const effH = y3 - y0;

  const v1 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.29), x0 + Math.floor(effW * 0.375), x0 + Math.round(effW / 3));
  const v2 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.625), x0 + Math.floor(effW * 0.71), x0 + Math.round((effW * 2) / 3));
  const h1 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.29), y0 + Math.floor(effH * 0.375), y0 + Math.round(effH / 3));
  const h2 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.625), y0 + Math.floor(effH * 0.71), y0 + Math.round((effH * 2) / 3));

  const inset = Math.max(8, Math.round(W * 0.006));
  const colRanges = [
    [x0 + inset, v1.lo - inset],
    [v1.hi + inset, v2.lo - inset],
    [v2.hi + inset, x3 - inset],
  ];
  const rowRanges = [
    [y0 + inset, h1.lo - inset],
    [h1.hi + inset, h2.lo - inset],
    [h2.hi + inset, y3 - inset],
  ];
  return { W, H, colRanges, rowRanges, exact: v1.found && v2.found && h1.found && h2.found };
}

function sha8(filePath) {
  return crypto.createHash('sha1').update(fs.readFileSync(filePath)).digest('hex').slice(0, 8);
}

async function main() {
  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
  let sliced = 0;

  // Encode playmat if present
  let playmatUrl = './art/playmat/tumult-atlas.svg';
  if (fs.existsSync(PLAYMAT_MASTER) && fs.statSync(PLAYMAT_MASTER).size > 50_000) {
    const meta = await sharp(PLAYMAT_MASTER).metadata();
    const cropH = Math.floor((meta.height || 1080) * 0.96);
    await sharp(PLAYMAT_MASTER)
      .extract({ left: 0, top: 0, width: meta.width || 1920, height: cropH })
      .resize(1440, 810, { fit: 'cover', position: 'centre' })
      .webp({ quality: 84 })
      .toFile(PLAYMAT_OUT);
    playmatUrl = `./art/playmat/tumult-atlas.webp?v=${sha8(PLAYMAT_OUT)}`;
    console.log(`[PLAYMAT] encoded ${PLAYMAT_OUT} (${(fs.statSync(PLAYMAT_OUT).size / 1024).toFixed(1)} KB)`);
  }

  for (const sh of plan.sheets) {
    const sheetPath = path.join(ROOT, sh.file);
    if (!fs.existsSync(sheetPath)) continue;
    const { W, H, colRanges, rowRanges, exact } = await detectGridBounds(sheetPath);
    console.log(`[${sh.id}] ${W}x${H} dividers=${exact ? 'EXACT' : 'FALLBACK'}`);
    const buf = fs.readFileSync(sheetPath);
    for (let idx = 0; idx < sh.cards.length; idx++) {
      const card = sh.cards[idx];
      const r = Math.floor(idx / 3);
      const c = idx % 3;
      const [left, right] = colRanges[c];
      const [top, bottom] = rowRanges[r];
      const width = right - left;
      const height = bottom - top;
      const cropH = Math.floor(height * 0.95); // crop bottom 5% against signatures
      const cellBuf = await sharp(buf).extract({ left, top, width, height: cropH }).png().toBuffer();
      fs.writeFileSync(path.join(MASTERS_DIR, `${card.slug}.png`), cellBuf);
      await sharp(cellBuf)
        .resize(480, 360, { fit: 'cover', position: 'centre' })
        .webp({ quality: 82 })
        .toFile(path.join(CARDS_OUT, `${card.slug}.webp`));
      sliced++;
    }
  }

  // Wire all existing WebP cards into src/data/artManifest.ts
  const cardsMap = {};
  for (const f of fs.readdirSync(CARDS_OUT).sort()) {
    if (!f.endsWith('.webp')) continue;
    const slug = f.replace(/\.webp$/, '');
    cardsMap[slug] = `./art/cards/${f}?v=${sha8(path.join(CARDS_OUT, f))}`;
  }

  const manifestTs = `// Auto-updated by tools/art/slice-gemini-sheets.mjs
export interface ArtManifest {
  playmat: string;
  cards: Record<string, string>;
}

export const ART_MANIFEST: ArtManifest = ${JSON.stringify({ playmat: playmatUrl, cards: cardsMap }, null, 2)};

export function cardArtSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getCardArtUrl(cardId: string, cardName?: string): string | null {
  if (ART_MANIFEST.cards[cardId]) return ART_MANIFEST.cards[cardId];
  if (cardName) {
    const slug = cardArtSlug(cardName);
    if (ART_MANIFEST.cards[slug]) return ART_MANIFEST.cards[slug];
  }
  return null;
}
`;
  fs.writeFileSync(path.join(ROOT, 'src', 'data', 'artManifest.ts'), manifestTs, 'utf8');
  console.log(`Sliced ${sliced} cards; wired ${Object.keys(cardsMap).length} WebP cards + playmat into src/data/artManifest.ts.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
