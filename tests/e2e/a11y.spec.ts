// M22 accessibility sweep (v6 13): the keyboard path of the new v6 UI and what a screen reader hears through the activity log.
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import { fastForward, hook, openScene, settle } from './helpers.ts';

async function playLoanAnh(page: Page) {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId('role-pick-anh').click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
}

test('M22 a11y: the objective and the H hint reach the activity log; M reaches the moment card and a keyboard reply works', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await playLoanAnh(page);
  await hook(page, "m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [0,1].map((i) => ({ atSec: m.debug.snapshot.now + 2 + i * 3, dishId: 'bm-bbq-pork', channel: 'walk_up' })) } })");
  const log = page.getByRole('log').first();
  await expect(log).toContainText(/Mục tiêu: /, { timeout: 15_000 });
  // H repeats the hint (the chip may need a moment to settle after the first line)
  await expect
    .poll(async () => {
      await page.keyboard.press('h');
      return (await log.innerText()).includes('Gợi ý: ');
    }, { timeout: 20_000 })
    .toBe(true);
  // a moment waits for the keyboard: M moves focus into the card, Enter answers, focus goes back
  const moments = structuredClone(DEFAULT_SIM_INPUTS.couple.moments);
  Object.assign(moments.rest, { busyShare: 0, backlogMax: 99, cooldownSec: 0, busyStretchSec: 120 });
  await hook(page, `m.command({ type: 'set_inputs', inputs: { couple: { moments: ${JSON.stringify(moments)}, minGapSec: 0 } } })`);
  const card = page.getByTestId('moment-card');
  for (let i = 0; i < 60 && !(await page.getByTestId('moment-reply').count()); i++) {
    await fastForward(page, 30);
    await settle(page, 400);
  }
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('role', 'group');
  await page.keyboard.press('m');
  await expect(page.getByTestId('moment-reply').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('rest-status')).toBeVisible();
  await expect(log).toContainText(/Sơn: “|Loan Anh: “/);
  await ctx.close();
});

test('M22 a11y: Đi tới… is a labelled group that closes with Escape without leaving the role, and the scene ring is hidden from screen readers', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await playLoanAnh(page);
  await settle(page, 800);
  await page.keyboard.press('g');
  await expect(page.getByRole('group', { name: /Đi tới đâu|Where to/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('places-list')).toHaveCount(0);
  await expect(page.getByTestId('role-sheet')).toBeVisible();
  await expect(page.getByTestId('places-open')).toBeFocused();
  for (const id of ['target-ring', 'target-arrow']) {
    const hidden = await page.getByTestId(id).evaluateAll((els) => els.every((e) => e.getAttribute('aria-hidden') === 'true'));
    expect(hidden).toBe(true);
  }
  await ctx.close();
});
