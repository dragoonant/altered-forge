#!/usr/bin/env node
/**
 * Local FLUX.2 klein Card & Playmat Art Generator for Altered Forge.
 * Calls EVILAEGIS local Flux Studio (http://127.0.0.1:7880) — free, Apache-2.0, ~6.5s/card on RTX 5080.
 *
 * Flags:
 *   --playmat-only     Generate only the 2MP 16:9 Cartographer's Tumult Atlas playmat
 *   --sample N         Generate playmat + N representative sample cards (different types/factions)
 *   --only slug1,slug2 Regenerate specific card slugs (re-rolls with --seed-offset)
 *   --seed-offset N    Add N to deterministic card seeds (for QC re-rolls)
 *   --force            Overwrite existing masters
 *   --wire-only        Skip generation, just encode/crop/hash existing masters into public/art + artManifest.ts
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const PLAN_PATH = path.join(ROOT, 'art/audition/gemini/sheets-plan.json');
const MASTERS_DIR = path.join(ROOT, 'art/masters/cards');
const PLAYMAT_MASTER = path.join(ROOT, 'art/masters/tumult-atlas-playmat.png');
const OUT_CARDS_DIR = path.join(ROOT, 'public/art/cards');
const OUT_PLAYMAT = path.join(ROOT, 'public/art/playmat/tumult-atlas.webp');
const MANIFEST_TS = path.join(ROOT, 'src/data/artManifest.ts');

const STUDIO_URL = process.env.FLUX_STUDIO_URL || 'http://127.0.0.1:7880';

const STYLE_PREFIX =
  'Full-bleed borderless digital fantasy painting filling 100 percent of the canvas to all four edges with zero white margins, luminous modern European graphic novel ink linework with rich painterly watercolor-and-gouache lighting, warm golden sunlight and iridescent teal accents, painterly depth, completely wordless and untitled: ';

const PLAYMAT_PROMPT =
  'Top-down overhead view of a luxury explorer tabletop playmat filling 100 percent of the frame edge-to-edge, deep oiled walnut wood and dark saddle leather texture with subtle inlaid antique brass astrolabe arcs and compass geometry, bisected horizontally across the exact middle by a glowing iridescent teal-emerald and soft amethyst aurora mist horizon ribbon, gentle forest emerald glow on the left edge and warm mountain amber glow on the right edge, rich calm dark corners for card contrast, flat even tabletop surface, completely wordless and untitled, full-bleed.';

function hashSeed(str, offset = 0) {
  const h = crypto.createHash('sha256').update(`altered-forge:${str}`).digest();
  return ((h.readUInt32BE(0) + offset * 7919) % 2147483000) + 1;
}

function contentHash8(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function apiJson(urlPath, opts) {
  const res = await fetch(`${STUDIO_URL}${urlPath}`, opts);
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`Flux Studio ${urlPath} HTTP ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

async function generateOneFlux({ prompt, aspect, megapixels, seed }) {
  const created = await apiJson('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'klein',
      prompt,
      aspect,
      megapixels,
      batch: 1,
      seed,
    }),
  });
  const id = created.id;
  if (!id) throw new Error(`No job id returned: ${JSON.stringify(created)}`);

  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    await sleep(1200);
    const job = await apiJson(`/api/jobs/${id}`);
    if (job.status === 'done') {
      const imgName = job.images?.[0];
      if (!imgName) throw new Error(`Job ${id} done with no images`);
      const imgRes = await fetch(`${STUDIO_URL}/files/${id}/${encodeURIComponent(imgName)}`);
      if (!imgRes.ok) throw new Error(`Failed downloading /files/${id}/${imgName}: HTTP ${imgRes.status}`);
      return Buffer.from(await imgRes.arrayBuffer());
    }
    if (job.status === 'failed' || job.status === 'cancelled') {
      throw new Error(`Job ${id} ${job.status}: ${job.error || 'unknown error'}`);
    }
  }
  throw new Error(`Job ${id} timed out after 240s`);
}

async function encodeCardWebp(masterPath, outPath) {
  const meta = await sharp(masterPath).metadata();
  const w = meta.width || 1024;
  const h = meta.height || 768;
  // Trim 3% left/right/top & 5% bottom to strip any occasional edge border/artifact before resizing to 480x360 WebP
  const padX = Math.round(w * 0.03);
  const padTop = Math.round(h * 0.03);
  const cropW = Math.max(100, w - padX * 2);
  const cropH = Math.max(100, Math.round(h * 0.92));
  await sharp(masterPath)
    .extract({ left: padX, top: padTop, width: cropW, height: cropH })
    .resize(480, 360, { fit: 'cover', position: 'attention' })
    .webp({ quality: 84, effort: 5 })
    .toFile(outPath);
}

async function encodePlaymatWebp(masterPath, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(masterPath)
    .resize(1920, 1080, { fit: 'cover', position: 'center' })
    .webp({ quality: 86, effort: 5 })
    .toFile(outPath);
}

function wireManifest(plan) {
  let playmatUrl = './art/playmat/tumult-atlas.svg';
  if (fs.existsSync(OUT_PLAYMAT)) {
    const h = contentHash8(fs.readFileSync(OUT_PLAYMAT));
    playmatUrl = `./art/playmat/tumult-atlas.webp?v=${h}`;
  }

  const cardArt = {};
  for (const sheet of plan.sheets) {
    for (const c of sheet.cards) {
      const wp = path.join(OUT_CARDS_DIR, `${c.slug}.webp`);
      if (!fs.existsSync(wp)) continue;
      const h = contentHash8(fs.readFileSync(wp));
      const url = `./art/cards/${c.slug}.webp?v=${h}`;
      for (const id of c.cardIds) {
        cardArt[id] = url;
      }
    }
  }

  const entries = Object.entries(cardArt)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, url]) => `  ${JSON.stringify(id)}: ${JSON.stringify(url)},`)
    .join('\n');

  const ts = `// Altered Forge — Art Manifest (auto-wired with content hashes by M5 pipeline)
// Every asset path is relative (./art/...) so GitHub Pages subpath hosting works seamlessly.

export interface ArtManifest {
  playmat: string;
  cardArt: Record<string, string>;
}

export const ART_MANIFEST: ArtManifest = {
  playmat: ${JSON.stringify(playmatUrl)},
  cardArt: {
${entries}
  },
};

export function getCardArtUrl(cardId: string, _cardName?: string): string | null {
  return ART_MANIFEST.cardArt[cardId] ?? null;
}
`;
  fs.writeFileSync(MANIFEST_TS, ts, 'utf8');
  return { playmatUrl, wiredCount: Object.keys(cardArt).length };
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const wireOnly = args.includes('--wire-only');
  const playmatOnly = args.includes('--playmat-only');
  const sampleIdx = args.indexOf('--sample');
  const sampleCount = sampleIdx >= 0 ? Number(args[sampleIdx + 1] || 3) : 0;
  const onlyIdx = args.indexOf('--only');
  const onlySet = onlyIdx >= 0 ? new Set((args[onlyIdx + 1] || '').split(',').filter(Boolean)) : null;
  const seedOffIdx = args.indexOf('--seed-offset');
  const seedOffset = seedOffIdx >= 0 ? Number(args[seedOffIdx + 1] || 0) : 0;

  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
  const allCards = plan.sheets.flatMap((s) => s.cards);
  fs.mkdirSync(MASTERS_DIR, { recursive: true });
  fs.mkdirSync(OUT_CARDS_DIR, { recursive: true });

  if (!wireOnly) {
    // Keep model resident in VRAM for fast batch throughput (~6.5s/card warm)
    await apiJson('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ freeAfter: false }),
    });

    // 1. Playmat (2MP 16:9)
    if (!onlySet && (force || !fs.existsSync(PLAYMAT_MASTER))) {
      const t0 = Date.now();
      console.log('[PLAYMAT] Generating 2MP 16:9 Cartographer Tumult Atlas playmat via FLUX.2 klein...');
      const buf = await generateOneFlux({
        prompt: PLAYMAT_PROMPT,
        aspect: '16:9',
        megapixels: 2,
        seed: hashSeed('tumult-atlas-playmat', seedOffset),
      });
      fs.mkdirSync(path.dirname(PLAYMAT_MASTER), { recursive: true });
      fs.writeFileSync(PLAYMAT_MASTER, buf);
      await encodePlaymatWebp(PLAYMAT_MASTER, OUT_PLAYMAT);
      console.log(`[PLAYMAT OK] ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path.relative(ROOT, OUT_PLAYMAT)}`);
    } else if (fs.existsSync(PLAYMAT_MASTER) && !fs.existsSync(OUT_PLAYMAT)) {
      await encodePlaymatWebp(PLAYMAT_MASTER, OUT_PLAYMAT);
    }

    if (!playmatOnly) {
      let targets = allCards;
      if (onlySet) {
        targets = allCards.filter((c) => onlySet.has(c.slug));
      } else if (sampleCount > 0) {
        // Pick diverse sample across Heroes, Characters, Spells, Landmarks
        const picked = [];
        const step = Math.max(1, Math.floor(allCards.length / sampleCount));
        for (let i = 0; i < allCards.length && picked.length < sampleCount; i += step) {
          picked.push(allCards[i]);
        }
        targets = picked;
      }

      let done = 0;
      let cached = 0;
      const tBatch = Date.now();
      for (const c of targets) {
        const masterPath = path.join(MASTERS_DIR, `${c.slug}.png`);
        const webpPath = path.join(OUT_CARDS_DIR, `${c.slug}.webp`);
        if (!force && fs.existsSync(masterPath) && fs.statSync(masterPath).size > 50_000) {
          if (!fs.existsSync(webpPath)) await encodeCardWebp(masterPath, webpPath);
          cached++;
          done++;
          continue;
        }
        const t0 = Date.now();
        let lastErr = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const buf = await generateOneFlux({
              prompt: `${STYLE_PREFIX}${c.subject}.`,
              aspect: '4:3',
              megapixels: 1,
              seed: hashSeed(c.slug, seedOffset + (attempt - 1)),
            });
            fs.writeFileSync(masterPath, buf);
            await encodeCardWebp(masterPath, webpPath);
            done++;
            console.log(
              `[${done}/${targets.length}] ${c.slug} OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`
            );
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            console.error(`[${c.slug}] attempt ${attempt} error: ${err.message}`);
            await sleep(3000 * attempt);
          }
        }
        if (lastErr) {
          console.error(`[FAIL] ${c.slug}: ${lastErr.message}`);
        }
        // Wire manifest incrementally every 15 cards so partial progress is immediately live
        if (done % 15 === 0) wireManifest(plan);
      }
      console.log(
        `Batch finished: ${done}/${targets.length} (${cached} cached) in ${((Date.now() - tBatch) / 1000).toFixed(1)}s.`
      );
    }
  } else {
    if (fs.existsSync(PLAYMAT_MASTER)) await encodePlaymatWebp(PLAYMAT_MASTER, OUT_PLAYMAT);
    for (const c of allCards) {
      const mp = path.join(MASTERS_DIR, `${c.slug}.png`);
      const wp = path.join(OUT_CARDS_DIR, `${c.slug}.webp`);
      if (fs.existsSync(mp)) await encodeCardWebp(mp, wp);
    }
  }

  const res = wireManifest(plan);
  console.log(`Wired ${res.wiredCount}/270 card IDs + playmat (${res.playmatUrl}) into src/data/artManifest.ts.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
