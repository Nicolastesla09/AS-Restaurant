// v5 5.2: full screen on the whole Mini Phoenix root, native and CSS fill fallback, 390 px phone first.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openScene } from './helpers.ts';

const root = (p: Page) => p.getByTestId('mini-phoenix-root');
const box = async (p: Page, id: string) => (await p.getByTestId(id).boundingBox())!;

async function expectFillsViewport(page: Page, id: string, vw = 390, vh = 844) {
  const b = await box(page, id);
  expect(Math.abs(b.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(b.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(b.width - vw)).toBeLessThanOrEqual(2);
  expect(Math.abs(b.height - vh)).toBeLessThanOrEqual(2);
}

test('native: the root is the fullscreen element, the canvas fills the viewport, exit restores', async ({ page }) => {
  await openScene(page);
  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'native');
  expect(await page.evaluate(() => document.fullscreenElement?.getAttribute('data-testid'))).toBe('mini-phoenix-root');
  await expectFillsViewport(page, 'mini-phoenix-canvas');
  await expect(page.getByTestId('fs-topbar')).toBeVisible();
  await expect(page.getByTestId('fs-bottombar')).toBeVisible();
  await page.getByRole('button', { name: 'Thoát toàn màn hình' }).click();
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'off');
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('fallback: a refused Fullscreen API gives the CSS fill mode on a 390 px phone', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('denied'));
  });
  await openScene(page);
  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'fill');
  await expectFillsViewport(page, 'mini-phoenix-root');
  await expectFillsViewport(page, 'mini-phoenix-canvas', 390, 844 - 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.classList.contains('mp-fill-lock'))).toBe(true);
  // controls are at least 44 px
  for (const b of await page.getByTestId('fs-topbar').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  for (const b of await page.getByTestId('fs-bottombar').getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  // the log is inside the root, mounted, and reachable through Nhật ký
  await expect(root(page).getByRole('log')).toBeAttached();
  await page.getByRole('button', { name: 'Nhật ký' }).click();
  await expect(root(page).getByRole('log')).toBeVisible();
  await page.getByRole('button', { name: 'Nhật ký' }).click();
  await expect(root(page).getByRole('log')).toBeAttached();
  // Escape exits fill mode and focus lands on the toggle
  await page.keyboard.press('Escape');
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'off');
  expect(await page.evaluate(() => document.documentElement.classList.contains('mp-fill-lock'))).toBe(false);
  await expect(page.getByTestId('fullscreen-toggle')).toBeFocused();
});

test('fallback: a dialog opened in fill mode is visible above the canvas; Escape closes it first', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('denied'));
  });
  await openScene(page);
  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'fill');
  await page.getByRole('button', { name: 'Thêm' }).click();
  await page.getByRole('button', { name: 'Hòm thư' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== null && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
  expect(await dialog.evaluate((el) => !!el.closest('[data-testid="mini-phoenix-root"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'fill');
  await page.keyboard.press('Escape');
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'off');
});

test('keyboard: F toggles while the canvas has focus', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('denied'));
  });
  await openScene(page);
  await page.getByTestId('mini-phoenix-canvas').locator('canvas').focus();
  await page.keyboard.press('f');
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'fill');
  await page.getByTestId('mini-phoenix-canvas').locator('canvas').focus();
  await page.keyboard.press('F');
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'off');
});

test('English labels and the camera popover in full screen', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('denied'));
  });
  await openScene(page);
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Camera' }).click();
  await expect(page.getByTestId('fs-camera-menu').getByRole('button')).toHaveCount(10); // zoom in/out, recenter, kitchen, lane, go inside, menu, city (M25), airport (M26), downtown (OSM)
});

test('sandboxed iframe without allow=fullscreen falls back to fill', async ({ page }) => {
  // the frame lives on another origin (app.test, routed to the dev server) like a real embed, and has no allow="fullscreen"
  const html = readFileSync('tests/e2e/fixtures/iframe.html', 'utf8').replaceAll('__APP__', 'http://app.test');
  const local = new URL(page.context().browser() ? (test.info().project.use.baseURL ?? 'http://127.0.0.1:4173') : 'http://127.0.0.1:4173');
  await page.route('http://app.test/**', (route) => route.continue({ url: route.request().url().replace('http://app.test', local.origin) }));
  await page.route('**/iframe-host', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('/iframe-host');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByTestId('mini-phoenix-canvas')).toBeVisible({ timeout: 120_000 });
  // a frame this narrow may count as a phone: then it asks the phone-mode question first (the sandboxed frame has no saved answer)
  const chooser = frame.getByTestId('phone-chooser-no');
  if (await chooser.isVisible({ timeout: 3000 }).catch(() => false)) await chooser.click();
  await frame.getByRole('button', { name: 'Toàn màn hình' }).click();
  await expect(frame.getByTestId('mini-phoenix-root')).toHaveAttribute('data-fullscreen', 'fill');
});
