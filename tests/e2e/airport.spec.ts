// v6.1 9, M26: the departures board, the fly card, the bonus takeoff, and the sim staying out of it (A68).
import { expect, test } from '@playwright/test';
import { hook, openScene } from './helpers.ts';

test('A68: the board lists at most six flights, the fly card opens, a plane rolls and the command log does not change', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  const before = await hook<number>(page, '(await m.requestCommandLog()).length');
  await page.getByRole('button', { name: 'Sân bay' }).click();
  const board = page.getByTestId('departures-board');
  await expect(board).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  const rows = await page.getByTestId('departure-row').count();
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThanOrEqual(6);
  await expect(board).toContainText('Khởi hành');
  await expect(board).not.toContainText(/airlines?|airways/i);
  await page.getByTestId('fly-vn').first().click();
  await expect(page.getByTestId('fly-card')).toContainText('Chuyến bay về Việt Nam đã cất cánh');
  expect(await hook<number>(page, '(await m.requestCommandLog()).length')).toBe(before);
  await expect(page.getByText('Chuyến bay về Việt Nam vừa cất cánh').first()).toBeAttached();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(board).toContainText('Departures');
});

test('A68: a plane rolls down the runway after the bonus takeoff', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await hook(page, 'm.bonusTakeoff()');
  await expect.poll(() => hook<number>(page, "m.debug.scene.getObjectByName('city_planes').count"), { timeout: 30_000 }).toBeGreaterThan(0);
});

test('A68: with reduced motion the takeoff is one frozen plane, not a moving one', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await hook(page, 'm.bonusTakeoff()');
  const pos = () => hook<number[]>(page, "Array.from(m.debug.scene.getObjectByName('city_planes').instanceMatrix.array.slice(12, 15))");
  await expect.poll(() => hook<number>(page, "m.debug.scene.getObjectByName('city_planes').count"), { timeout: 30_000 }).toBe(1);
  const a = await pos();
  await page.waitForTimeout(1500);
  expect(await pos()).toEqual(a);
});
