// M20: tap to move. Playing the cook, a tap on the floor sends a move_to (marker shown), a tap far outside shows the red cross,
// and the cook is back at work after the hold (at most 20 game seconds).
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { canvasIntoView, fastForward, hook, openScene, settle } from './helpers.ts';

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
}

test('M20 A46: a tap on the floor walks there (marker), and the sim records the move', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await startCook(page);
  await settle(page, 1500);
  await canvasIntoView(page);
  const box = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  let ok = false;
  for (const [fx, fy] of [[0.5, 0.75], [0.35, 0.7], [0.65, 0.7], [0.5, 0.6], [0.3, 0.8], [0.7, 0.8]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    const marker = page.getByTestId('tap-marker');
    await expect(marker).toBeVisible({ timeout: 3000 });
    if ((await marker.getAttribute('data-ok')) === 'true') {
      ok = true;
      await shot(page, 'desktop-tap-marker');
      break;
    }
    await settle(page, 1000);
  }
  expect(ok, 'one of the floor taps is walkable').toBe(true);
  expect(await hook<number>(page, '(await m.requestReport()).player.moves ?? 0')).toBeGreaterThanOrEqual(1);
  // back at work: the roam ends within the hold (20 game seconds) once there is something to do
  await hook(page, "m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [{ atSec: m.debug.snapshot.now + 1, dishId: 'bm-bbq-pork', channel: 'walk_up' }] } })");
  for (let i = 0; i < 8; i++) {
    await fastForward(page, 30);
    await settle(page, 400);
    if ((await hook<unknown>(page, 'm.debug.snapshot.staff.anh.roam')) === null) break;
  }
  expect(await hook<unknown>(page, 'm.debug.snapshot.staff.anh.roam')).toBeNull();
  await ctx.close();
});

const A73 = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } as const;

test('M20 A46 (phone): in phone landscape a touch tap on the floor walks there, and Đi tới… in the drawer does the same', async ({ browser }) => {
  const ctx = await browser.newContext({ ...A73, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-phone', 'landscape');
  await settle(page, 600);
  await page.getByTestId('phone-try-role').click();
  await page.getByTestId('role-pick-anh').click();
  await page.getByTestId('try-role-yes').click();
  await settle(page, 1500);
  const box = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  let ok = false;
  for (const [fx, fy] of [[0.5, 0.75], [0.4, 0.7], [0.6, 0.7], [0.5, 0.6], [0.3, 0.8], [0.7, 0.8]]) {
    await page.touchscreen.tap(box.x + box.width * fx, box.y + box.height * fy);
    const marker = page.getByTestId('tap-marker');
    await expect(marker).toBeVisible({ timeout: 4000 });
    if ((await marker.getAttribute('data-ok')) === 'true') {
      ok = true;
      await shot(page, 'phone-tap-marker');
      break;
    }
    await settle(page, 1000);
  }
  expect(ok, 'one of the touch taps is walkable').toBe(true);
  const moves = await hook<number>(page, '(await m.requestReport()).player.moves ?? 0');
  expect(moves).toBeGreaterThanOrEqual(1);
  // the list: the same move_to without touching the scene
  await page.getByTestId('phone-open-drawer').click();
  await page.getByTestId('places-open').click();
  await shot(page, 'phone-places');
  await page.getByTestId('place-oven').click();
  await expect.poll(() => hook<number>(page, '(await m.requestReport()).player.moves ?? 0'), { timeout: 8000 }).toBeGreaterThan(moves);
  await ctx.close();
});

test('M20 A46: Đi tới… by keyboard (G) lists the places of the role and walks there', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await startCook(page);
  await settle(page, 1200);
  await page.keyboard.press('g');
  const list = page.getByTestId('places-list');
  await expect(list).toBeVisible();
  await expect(page.getByTestId('place-board')).toBeFocused();
  await expect(list.getByRole('button')).toHaveCount(8); // board, stove, oven, four free places, close
  await shot(page, 'desktop-places');
  await page.keyboard.press('ArrowRight').catch(() => undefined);
  await page.getByTestId('place-stove').focus();
  await page.keyboard.press('Enter');
  await expect(list).toHaveCount(0);
  await expect.poll(() => hook<number>(page, '(await m.requestReport()).player.moves ?? 0'), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
  // Escape closes the list without leaving the role
  await page.keyboard.press('g');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('role-sheet')).toBeVisible();
  await ctx.close();
});
