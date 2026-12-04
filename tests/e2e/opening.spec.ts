// Plan 13: first visit, sound muted, reduced motion on - Anh opens the shop, serves the first guest, ticket #001 appears,
// the mailbox is found, the log narrates each step and nothing animates continuously. Also the mailbox fallback text.
import { expect, test } from '@playwright/test';
import { FALLBACK_TEXT, fastForward, openScene } from './helpers.ts';

test.use({ reducedMotion: 'reduce' });

test('opening flow with reduced motion: open, lift the lid, ticket #001, mailbox fallback, log narrates', async ({ page }) => {
  await openScene(page, 'opening=replay', { clock: false });
  const log = page.getByRole('log');
  await expect(page.getByTestId('opening-panel')).toBeVisible();

  await page.getByRole('button', { name: 'Mở cửa' }).first().click();
  await expect(log).toContainText('Anh mở cửa quán');

  // advance game time until the pot is ready, then lift the lid
  const lift = page.getByRole('button', { name: 'Nhấc nắp niêu' });
  await expect(async () => {
    await fastForward(page, 90);
    await expect(page.getByText('Cơm niêu chín tới rồi').first()).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 120_000, intervals: [500] });
  await lift.click();
  await expect(log).toContainText('Anh nhấc nắp niêu');

  const ticket = page.getByRole('button', { name: /Đơn đầu tiên · #001/ });
  await expect(async () => {
    await fastForward(page, 60);
    await expect(ticket).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 120_000, intervals: [500] });
  await expect(log).toContainText('Sơn đưa món ra cửa sổ');

  // the mailbox: without a private letter the dialog only says it is delivered separately
  await page.getByRole('button', { name: 'Hòm thư' }).click();
  await expect(page.getByRole('dialog')).toContainText(FALLBACK_TEXT);
  await expect(log).toContainText('Bạn mở hòm thư');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // reduced motion: nothing keeps animating by itself (the render loop is demand driven; no CSS animation runs)
  const animating = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().iterations ?? 1) === Infinity).length);
  expect(animating).toBe(0);
});
