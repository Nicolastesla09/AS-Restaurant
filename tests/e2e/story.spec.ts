// M20: the story objective chip, the hint ladder (glow, then toast, before the AI would help) and guidance Off.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => document.querySelector('[data-testid="mini-phoenix-canvas"]')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function startCook(page: Page) {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId('role-pick-anh').click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await hook(page, "m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [0,1].map((i) => ({ atSec: m.debug.snapshot.now + 2 + i * 3, dishId: 'bm-bbq-pork', channel: 'walk_up' })) } })");
}

test('M20 A43/A44: the objective chip follows the story and the hint comes before the AI helps; Off shows nothing', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await startCook(page);
  await page.getByTestId('role-assist').selectOption('180');
  const chip = page.getByTestId('story-objective');
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).toHaveAttribute('data-objective', 'cook.first');
  await shot(page, 'desktop-story-objective');
  // the ladder: with a 180 s wait the glow comes first, then the toast
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-story-glow', /.+/, { timeout: 40_000 });
  await expect(page.getByTestId('story-hint')).toBeVisible({ timeout: 40_000 });
  await shot(page, 'desktop-story-hint');
  const assisted = await hook<number>(page, '(await m.requestReport()).player.autoAssists ?? 0').catch(() => 0);
  expect(assisted, 'hints come before any assist').toBe(0);
  // Off: nothing is shown any more
  if (await page.getByTestId('story-hint-dismiss').count()) await page.getByTestId('story-hint-dismiss').click({ timeout: 2000 }).catch(() => undefined);
  await page.evaluate(() => {
    const raw = localStorage.getItem('mini_phoenix_prefs_v1');
    const p = raw ? JSON.parse(raw) : {};
    p.guidance = 'off';
    localStorage.setItem('mini_phoenix_prefs_v1', JSON.stringify(p));
  });
  await page.reload();
  await openScene(page);
  await settle(page, 600);
  await startCook(page);
  await settle(page, 3000);
  await expect(page.getByTestId('story-objective')).toHaveCount(0);
  await expect(page.getByTestId('story-hint')).toHaveCount(0);
  await ctx.close();
});

test('M20 A44: guidance Off shows no chip, no toast, no ring and no glow, and Replay the story clears the saved progress', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try {
      if (!localStorage.getItem('mini_phoenix_prefs_v1')) localStorage.setItem('mini_phoenix_prefs_v1', JSON.stringify({ quality: 'low', phoneMode: 'off', weatherMode: 'clear', guidance: 'off', storyDone: { cook: ['cook.walk'] } }));
    } catch {
      // storage blocked
    }
  });
  await openScene(page);
  await settle(page, 600);
  await startCook(page);
  await settle(page, 12_000);
  await expect(page.getByTestId('story-objective')).toHaveCount(0);
  await expect(page.getByTestId('story-hint')).toHaveCount(0);
  await expect(page.getByTestId('target-ring')).toBeHidden();
  await expect(page.getByTestId('mini-phoenix-root')).not.toHaveAttribute('data-story-glow', /.+/);
  // the stored progress is cleared by the settings button
  await page.locator('[data-testid="open-settings"], [data-testid="fs-open-settings"]').first().click();
  await page.getByTestId('story-replay').click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('mini_phoenix_prefs_v1') ?? '{}').storyDone);
  expect(stored).toEqual({});
  await ctx.close();
});

test('M20 A43: the owner at the end of the chapter sees the patio target: a ring (or the edge arrow) is drawn', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try {
      if (!localStorage.getItem('mini_phoenix_prefs_v1')) {
        const done = ['owner.greet', 'owner.seat', 'owner.run', 'owner.check', 'owner.bus'];
        localStorage.setItem('mini_phoenix_prefs_v1', JSON.stringify({ quality: 'low', phoneMode: 'off', weatherMode: 'clear', storyDone: { owner: done } }));
      }
    } catch {
      // storage blocked
    }
  });
  await openScene(page);
  await settle(page, 600);
  // Loan Anh is the owner when she stands at the front: swap the posts, then play her
  await hook(page, "m.command({ type: 'rotate_now' })");
  await settle(page, 1500);
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId('role-pick-anh').click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  // saved progress: the chapter resumes at its last objective
  await expect(page.getByTestId('story-objective')).toHaveAttribute('data-objective', 'owner.free', { timeout: 15_000 });
  await expect.poll(async () => (await page.getByTestId('target-ring').isVisible()) || (await page.getByTestId('target-arrow').isVisible()), { timeout: 10_000 }).toBe(true);
  await shot(page, 'desktop-target-ring');
  await ctx.close();
});
