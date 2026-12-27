#!/usr/bin/env node
/**
 * Builds labeled 4x4 QC contact sheets of all generated WebP card illustrations
 * so every single generated card can be visually reviewed for text/framing/defects.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const CARDS_DIR = path.join(ROOT, 'public/art/cards');
const OUT_DIR = path.join(ROOT, 'art/audition/qc-sheets');
fs.mkdirSync(OUT_DIR, { recursive: true });

const files = fs
  .readdirSync(CARDS_DIR)
  .filter((f) => f.endsWith('.webp'))
  .sort();

const COLS = 4;
const ROWS = 4;
const PER_SHEET = COLS * ROWS;
const TILE_W = 280;
const TILE_H = 210;
const LABEL_H = 24;
const PAD = 8;
const SHEET_W = COLS * (TILE_W + PAD) + PAD;
const SHEET_H = ROWS * (TILE_H + LABEL_H + PAD) + PAD;

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const totalSheets = Math.ceil(files.length / PER_SHEET);
for (let s = 0; s < totalSheets; s++) {
  const chunk = files.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  const composites = [];

  for (let i = 0; i < chunk.length; i++) {
    const file = chunk[i];
    const slug = file.replace(/\.webp$/, '');
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = PAD + col * (TILE_W + PAD);
    const y = PAD + row * (TILE_H + LABEL_H + PAD);

    const tileBuf = await sharp(path.join(CARDS_DIR, file))
      .resize(TILE_W, TILE_H, { fit: 'cover' })
      .png()
      .toBuffer();

    const labelSvg = Buffer.from(
      `<svg width="${TILE_W}" height="${LABEL_H}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${TILE_W}" height="${LABEL_H}" fill="#14100c"/>
        <text x="6" y="16" font-family="Arial,sans-serif" font-size="12" font-weight="bold" fill="#f2d48c">${escapeXml(slug.slice(0, 36))}</text>
      </svg>`
    );

    composites.push({ input: tileBuf, left: x, top: y });
    composites.push({ input: labelSvg, left: x, top: y + TILE_H });
  }

  const outPath = path.join(OUT_DIR, `qc-sheet-${String(s + 1).padStart(2, '0')}.png`);
  await sharp({
    create: { width: SHEET_W, height: SHEET_H, channels: 4, background: { r: 20, g: 16, b: 12, alpha: 1 } },
  })
    .composite(composites)
    .png({ compressionLevel: 7 })
    .toFile(outPath);
}

console.log(`Built ${totalSheets} labeled 4x4 QC contact sheets for ${files.length} cards in art/audition/qc-sheets/`);
