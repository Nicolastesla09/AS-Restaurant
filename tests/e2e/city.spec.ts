// v6.1 8, M25: the City preset, the store cards in both languages, and the camera reaching each block.
import { expect, test } from '@playwright/test';
import { hook, openScene } from './helpers.ts';

test('A67: the City button opens four fictional store cards and moves the camera east; Show on the map reaches the pub in the west', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await page.getByRole('button', { name: 'Thành phố' }).click();
  const panel = page.getByTestId('store-panel');
  await expect(panel).toBeVisible();
  for (const id of ['jewelry', 'phones', 'cinema', 'pub']) await expect(page.getByTestId(`store-card-${id}`)).toBeVisible();
  await expect(page.getByTestId('store-card-phones')).toContainText('Hộp Sáng');
  await expect.poll(() => hook<number>(page, 'm.debug.rig.target.x'), { timeout: 30_000 }).toBeGreaterThan(60);
  await page.getByTestId('store-show-pub').click();
  await expect.poll(() => hook<number>(page, 'm.debug.rig.target.x'), { timeout: 30_000 }).toBeLessThan(-60);
  expect(await panel.innerText()).not.toMatch(/apple|iphone/i);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByTestId('store-card-phones')).toContainText('Bright Box');
  await expect(page.getByTestId('store-card-cinema')).toContainText('Night Star Cinema');
});
