// M19: the bánh mì bench in the cook's sheet: pick the loaf at the toast, build layer by layer, wrap it. Phone landscape + desktop.
import { expect, test, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;

async function driveBench(page: Page, shot: string) {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId('role-pick-anh').click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await hook(page, "m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [0,1,2].map((i) => ({ atSec: m.debug.snapshot.now + 2 + i * 3, dishId: 'bm-bbq-pork', channel: 'walk_up' })) } })");
  await page.getByTestId('role-assist').selectOption('180'); // the AI must not take the build over while the test taps
  let seen = false;
  for (let i = 0; i < 80 && !seen; i++) {
    await fastForward(page, 3);
    await settle(page, 400);
    if (await page.getByTestId('banhmi-bench').count()) {
      seen = true;
      break;
    }
    const bread = page.locator('[data-testid="role-do"][data-bread="regular"]').first();
    if (await bread.count()) await bread.click();
    else {
      const plain = page.getByTestId('role-do').first();
      if (await plain.count()) await plain.click();
    }
  }
  expect(seen).toBe(true);
  await page.locator('[data-bench-part="pate"]').first().click();
  await page.locator('[data-bench-part="filling"]').first().click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${shot}.png` });
  await page.getByTestId('bench-wrap').click();
  await expect(page.getByTestId('banhmi-bench')).toHaveCount(0);
}

test('M19: the bánh mì bench on a phone in landscape', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 844, height: 390 }, hasTouch: true });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await driveBench(page, 'phone-bench');
  await ctx.close();
});

test('M19: the bánh mì bench on the desktop', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await driveBench(page, 'desktop-bench');
  await ctx.close();
});
