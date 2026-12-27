import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-hd', width: 1280, height: 720 },
  { name: 'desktop-fhd', width: 1920, height: 1080 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone-portrait', width: 390, height: 844 },
  { name: 'phone-landscape', width: 844, height: 390 },
];

test.describe('Altered Forge E2E — Layout, Rules 22/24/31/32/36/38/39/40 & Live Sweep', () => {
  test('Title screen fits zero-clipping across 5 viewports with zero console errors or native tooltips', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.getByTestId('title-screen')).toBeVisible();
      await expect(page.getByTestId('mode-play-btn')).toBeVisible();

      const metrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        titleAttrs: document.querySelectorAll('[title]').length,
        svgTitles: document.querySelectorAll('svg title').length,
        userSelect: getComputedStyle(document.body).userSelect,
      }));
      expect(metrics.scrollW, `${vp.name} horizontal overflow`).toBeLessThanOrEqual(metrics.clientW + 2);
      expect(metrics.titleAttrs, `${vp.name} Rule 8 native title=`).toBe(0);
      expect(metrics.svgTitles, `${vp.name} Rule 8 SVG <title>`).toBe(0);
      expect(metrics.userSelect, `${vp.name} Rule 24 userSelect`).toBe('none');
    }
    expect(errors).toEqual([]);
  });

  test('Rule 22 autosave persists across reload and flags corrupt saves loudly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-play-btn').click();
    await expect(page.getByTestId('deck-picker-screen')).toBeVisible();
    await page.getByTestId('launch-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Complete 3-of-6 Setup Mana pick
    await expect(page.getByTestId('choice-modal')).toBeVisible();
    const pickerCards = page.locator('.af-picker-grid .af-card');
    await pickerCards.nth(0).click();
    await pickerCards.nth(1).click();
    await pickerCards.nth(2).click();
    await page.getByTestId('confirm-setup-mana').click();

    // Verify af-save written and Continue works after reload
    const savedRaw = await page.evaluate(() => localStorage.getItem('af-save'));
    expect(savedRaw).toBeTruthy();

    await page.reload();
    await expect(page.getByTestId('continue-banner')).toBeVisible();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Verify real <img> playmat loaded cleanly (Rule 39)
    const playmatLoaded = await page.evaluate(() => {
      const img = document.querySelector('.af-playmat-img') as HTMLImageElement | null;
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    expect(playmatLoaded).toBe(true);

    // Corrupt save triggers loud recovery banner
    await page.evaluate(() => localStorage.setItem('af-save', '{bad-json'));
    await page.reload();
    await expect(page.getByTestId('corrupt-save-banner')).toBeVisible();
  });

  test('Rule 24/31/32/36 phone touch play, no text selection, click-never-plays & Tutorial Dojo', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();

    // Rule 24: triple-click leaves selection empty
    await page.locator('.af-title-wordmark').click({ clickCount: 3 });
    const sel = await page.evaluate(() => window.getSelection()?.toString() || '');
    expect(sel).toBe('');

    // Open Tutorial Dojo (Rule 38) via touch tap and verify Lesson 1 Anatomy
    await page.getByTestId('mode-dojo-btn').tap();
    await expect(page.getByTestId('tutorial-dojo-screen')).toBeVisible();
    await page.getByTestId('dojo-lesson-1-anatomy').tap();
    await expect(page.getByTestId('card-anatomy-lesson')).toBeVisible();

    // Open Lesson 2 live scenario & verify zero horizontal overflow on portrait phone
    await page.locator('.af-screen-topbar button').first().tap();
    await page.getByTestId('dojo-lesson-2-afternoon').tap();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await expect(page.getByTestId('dojo-coach-banner')).toBeVisible();

    const phoneFit = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(phoneFit.sw).toBeLessThanOrEqual(phoneFit.cw + 2);

    // Rule 31: Tapping a hand card must NOT play it (hand count stays same!)
    const handBefore = await page.locator('.af-hand-tray .af-card').count();
    await page.locator('.af-hand-tray .af-card').first().tap();
    const handAfter = await page.locator('.af-hand-tray .af-card').count();
    expect(handAfter).toBe(handBefore);

    await context.close();
  });

  test('Guided TutorialCoach walkthrough, real drag-to-play, hover CardZoom, and Rule 40 FX skip', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-dojo-btn').click();
    await page.getByTestId('dojo-lesson-2-afternoon').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await expect(page.getByTestId('dojo-coach-banner')).toHaveAttribute('data-tutorial-step', '1');

    // Hover a hand card -> CardZoom opens cleanly
    const card = page.locator('.af-hand-tray .af-card').first();
    await card.hover();
    await expect(page.locator('.af-zoom-card')).toBeVisible();

    // Real pointer drag-to-play Haven Warrior into Hero Expedition (Rule 31)
    const lane = page.locator('[data-fx-anchor="exp-0-hero"]');
    const cb = await card.boundingBox();
    const lb = await lane.boundingBox();
    expect(cb && lb).toBeTruthy();
    await page.mouse.move(cb!.x + cb!.width / 2, cb!.y + cb!.height / 2);
    await page.mouse.down();
    await page.mouse.move(lb!.x + lb!.width / 2, lb!.y + lb!.height / 2, { steps: 10 });
    await page.mouse.up();

    // Rule 40 spotlight appears and click-anywhere skips it
    const fx = page.getByTestId('fx-spotlight');
    if (await fx.isVisible({ timeout: 1500 }).catch(() => false)) {
      await fx.click();
    }

    // Coach advances automatically to Step 2 ("Click Pass Afternoon")
    await expect(page.getByTestId('dojo-coach-banner')).toHaveAttribute('data-tutorial-step', '2');
    await page.getByTestId('pass-turn-btn').click();

    // Dismiss any Dusk/Advance spotlight if visible, then verify Lesson 2 completion + Key Takeaway!
    for (let i = 0; i < 4; i++) {
      if (await fx.isVisible({ timeout: 500 }).catch(() => false)) {
        await fx.click();
      }
    }
    await expect(page.locator('.af-tut-takeaway')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.af-tut-next-btn')).toBeVisible();
  });

  test('Deck Builder, Rediscovery Cup, and sounds.html render cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-builder-btn').click();
    await expect(page.getByTestId('deck-builder-screen')).toBeVisible();
    await page.locator('.af-screen-topbar button').first().click();

    await page.getByTestId('mode-cup-btn').click();
    await expect(page.getByTestId('cup-screen')).toBeVisible();

    await page.goto('/sounds.html');
    await expect(page.locator('.af-sounds-title')).toBeVisible();
  });

  test('Live ?auto&fast AI-vs-AI sweep completes full games across all 18 decks with zero errors', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 720 });

    // 9 distinct pairings covering ALL 18 decks (6 Official Starters + 12 Competitive Meta Decks)
    const pairs = [
      ['starter-ax-sierra', 'starter-br-kojo'],
      ['starter-ly-nevenka', 'starter-mu-teija'],
      ['starter-or-sigismar', 'starter-yz-akesha'],
      ['meta-ax-treyst', 'meta-ax-subhash'],
      ['meta-br-basira', 'meta-br-atsadi'],
      ['meta-ly-fen', 'meta-ly-auraq'],
      ['meta-mu-rin', 'meta-mu-arjun'],
      ['meta-or-waru', 'meta-or-gulrang'],
      ['meta-yz-afanas', 'meta-yz-lindiwe'],
    ];

    for (const [d0, d1] of pairs) {
      await page.goto(`/?auto&fast&d0=${d0}&d1=${d1}&seed=777`);
      await expect(page.getByTestId('game-over-modal')).toBeVisible({ timeout: 30_000 });
    }
    expect(errors).toEqual([]);
  });
});
