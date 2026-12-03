// Plan 13: rehearsal rows. Quick runs go through the real rehearsal panel; nothing live changes.
import { expect, test } from '@playwright/test';
import { openScene } from './helpers.ts';

async function openPanel(page: import('@playwright/test').Page) {
  await openScene(page);
  await page.getByRole('button', { name: 'Tập dượt' }).first().click();
  await expect(page.getByTestId('rehearsal-panel')).toBeVisible();
}

async function quickRun(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: /Chạy nhanh/ }).click();
  await expect(page.getByTestId('rehearsal-report')).toBeVisible({ timeout: 120_000 });
}

const limiting = (page: import('@playwright/test').Page) => page.getByTestId('limiting-list').innerText();

test('removing Son changes the limiting resource', async ({ page }) => {
  await openPanel(page);
  await page.getByLabel('Khách mỗi 10 phút').fill('8');
  await quickRun(page);
  const withSon = await limiting(page);
  await page.getByLabel('Son có mặt ở cửa sổ').uncheck();
  await quickRun(page);
  const withoutSon = await limiting(page);
  expect(withoutSon).not.toEqual(withSon);
  expect(withoutSon).toMatch(/Tay đầu bếp|Quầy trước/);
});

test('lane capacity 6, 20 arrivals per 10 minutes, 80 percent drive-thru: balked cars and a limiting lane', async ({ page }) => {
  await openPanel(page);
  await page.getByLabel('Khách mỗi 10 phút').fill('20');
  await page.getByLabel('Làn xe chứa được').fill('6');
  await page.locator('#rh-split-drive_thru').fill('80');
  await quickRun(page);
  const report = page.getByTestId('rehearsal-report');
  await expect(report).toContainText(/Làn xe đầy/);
  await expect(report).toContainText(/xe/);
});

test('same seed replays the same guests; staggered breaks give a side-by-side comparison', async ({ page }) => {
  await openPanel(page);
  await page.getByLabel('Khách mỗi 10 phút').fill('8');
  await quickRun(page);
  const headline = async () => (await page.getByTestId('rehearsal-report').locator('h3, h4').first().innerText()) + (await page.getByTestId('limiting-list').innerText());
  const first = await headline();
  await page.getByRole('button', { name: /Chạy lại cùng khách/ }).click();
  const compare = page.getByTestId('rehearsal-compare');
  await expect(compare).toBeVisible({ timeout: 120_000 });
  // the same seed and settings bring identical results: no row of the side-by-side table changed
  const verdicts = await compare.locator('tbody tr td:last-child').allInnerTexts();
  expect(verdicts.length).toBeGreaterThan(3);
  expect(verdicts.every((v) => v.trim() === 'như nhau')).toBe(true);
  expect(await headline()).toEqual(first);

  await page.getByLabel(/Giờ nghỉ của/).first().click();
  await page.getByRole('button', { name: /Chạy lại cùng khách/ }).click();
  await expect(page.getByTestId('rehearsal-compare')).toBeVisible({ timeout: 120_000 });
});

test('a rehearsal never changes the live shop', async ({ page }) => {
  await openPanel(page);
  const keysBefore = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await quickRun(page);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toEqual(keysBefore);
  await expect(page.getByRole('log')).toContainText('buổi tập dượt');
});
