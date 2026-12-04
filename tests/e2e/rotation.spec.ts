// v5 5.3: the story shop swaps posts about an hour into the day; labels, log and clock bar follow.
import { expect, test } from '@playwright/test';
import { fastForward, openScene, settle } from './helpers.ts';

test('the two swap posts in the story shop: labels, log line and roles list change', async ({ page }) => {
  await openScene(page);
  const roles = page.getByTestId('staff-roles');
  await expect(roles).toContainText('Loan Anh · Đầu bếp');
  await expect(roles).toContainText('Sơn · Thu ngân');
  await expect(page.getByTestId('swap-at')).toContainText('Đổi ca lúc');
  // over the heads outside role play: the name alone, no role
  await expect(page.locator('.mp-nametag[data-actor="anh"]')).toHaveText('Loan Anh');
  await expect(page.locator('.mp-nametag[data-actor="son"]')).toHaveText('Sơn');
  await expect(page.locator('.mp-nametag[data-actor="anh"][data-owner="true"] svg')).toHaveCount(1);
  // advance in short steps and look at the log right when the swap happens (the log keeps only the latest lines)
  await fastForward(page, 55 * 60);
  const log = page.getByRole('log').first();
  await expect(async () => {
    await fastForward(page, 30);
    await expect(log).toContainText('Đổi ca: ', { timeout: 1000 });
  }).toPass({ timeout: 150_000, intervals: [300] });
  await settle(page, 2500);
  await expect(roles).toContainText('Loan Anh · Chủ quán');
  await expect(roles).toContainText('Sơn · Đầu bếp');
  await expect(page.locator('.mp-nametag[data-actor="son"]')).toHaveText('Sơn');
  await expect(page.locator('.mp-nametag[data-actor="anh"]')).toHaveText('Loan Anh');
});

test('English labels use the English role words', async ({ page }) => {
  await openScene(page);
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByTestId('staff-roles')).toContainText('Loan Anh · Cook');
});
