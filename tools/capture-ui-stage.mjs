#!/usr/bin/env node
/**
 * Captures visual UI stage screenshots (Title, Deck Picker, Desktop Battle, Portrait Phone Battle)
 * into a target directory so the owner can review look & feel at each major milestone.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const stage = process.argv[2] || 'stage1';
const outDir = process.argv[3] || path.join(ROOT, 'art/audition/ui-stages');
fs.mkdirSync(outDir, { recursive: true });

async function waitForServer(url, ms = 20000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

const srv = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', '4182', '--strictPort'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});
srv.stderr.on('data', (d) => process.stderr.write(d));

try {
  const baseUrl = 'http://127.0.0.1:4182/';
  await waitForServer(baseUrl);
  const browser = await chromium.launch();

  // 1. Desktop 1280x720 screenshots
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `${stage}-title.png`) });

  // Deck Picker
  await page.getByTestId('mode-play-btn').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, `${stage}-deck-picker.png`) });

  // Battle Arena via Tutorial Lesson 2 (clean active Afternoon board with cards in hand!) + drag a card onto Hero Expedition!
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByTestId('mode-dojo-btn').click();
  await page.getByRole('button', { name: /Afternoon Play/i }).click();
  await page.waitForSelector('[data-testid="battle-arena"]');
  await page.waitForTimeout(350);

  // Drag first hand card into Hero Expedition so the board shows BOTH a live deployed Character & Hand!
  const card = page.locator('.af-hand-tray .af-card').first();
  const lane = page.locator('[data-fx-anchor="exp-0-hero"]');
  const cb = await card.boundingBox();
  const lb = await lane.boundingBox();
  if (cb && lb) {
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    // Dismiss spotlight overlay if visible so user sees the clean board
    const fx = page.locator('[data-testid="fx-spotlight"]');
    if (await fx.isVisible()) {
      await fx.click();
      await page.waitForTimeout(200);
    }
  }
  await page.screenshot({ path: path.join(outDir, `${stage}-battle-desktop.png`) });

  // Also capture CardZoom hover & Deck Builder for Stage 2+ showcase
  await page.locator('.af-hand-tray .af-card').first().hover();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, `${stage}-card-zoom.png`) });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByTestId('mode-builder-btn').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, `${stage}-deck-builder.png`) });
  await ctx.close();

  // 2. Portrait Phone 390x844
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const phonePage = await phoneCtx.newPage();
  await phonePage.goto(baseUrl, { waitUntil: 'networkidle' });
  await phonePage.getByTestId('mode-dojo-btn').click();
  await phonePage.getByRole('button', { name: /Afternoon Play/i }).click();
  await phonePage.waitForSelector('[data-testid="battle-arena"]');
  await phonePage.waitForTimeout(350);
  await phonePage.screenshot({ path: path.join(outDir, `${stage}-battle-phone.png`) });
  await phoneCtx.close();

  await browser.close();
  console.log(`Captured 4 UI screenshots for ${stage} in ${outDir}`);
} finally {
  srv.kill();
}
