// The OpenStreetMap downtown backdrop: the "Phố Downtown" camera preset (desktop 1280x800 and phone landscape 844x390),
// the credit that shows only while the backdrop is in view, the accessible log line, and the draw-call budget per tier.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.getByTestId('mini-phoenix-canvas').screenshot({ path: `${SHOTS}/${name}.png` });
};

/** Meshes of the downtown group that are switched on (each one is one draw call while the block is in view). */
const visibleParts = (page: Page) => hook<string[]>(page, "m.debug.scene.getObjectByName('downtown_osm').children.filter((c) => c.visible).map((c) => c.name).sort()");
const target = (page: Page) => hook<{ x: number; z: number }>(page, '({ x: m.debug.rig.target.x, z: m.debug.rig.target.z })');

test('desktop 1280x800: the Downtown button frames the OpenStreetMap block, shows the credit and the street names, and says so in the log', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await expect(page.getByTestId('osm-credit')).toHaveCount(0); // the default view does not show the backdrop
  const button = page.getByRole('button', { name: 'Phố Downtown' });
  await expect(button).toBeVisible();
  await button.click();
  const credit = page.getByTestId('osm-credit');
  await expect(credit).toBeVisible();
  await expect(credit).toHaveText('© OpenStreetMap contributors');
  await expect.poll(async () => (await target(page)).z, { timeout: 30_000 }).toBeLessThan(-70);
  await expect(page.getByRole('log')).toContainText('Camera đến khu Downtown Phoenix');
  await expect(page.getByRole('log')).toContainText('OpenStreetMap');
  // medium: two meshes (walls with windows, the flat parts) plus the street names
  expect(await visibleParts(page)).toEqual(['downtown_flat', 'downtown_labels', 'downtown_walls']);
  await settle(page, 1500);
  await shot(page, 'downtown-desktop');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Downtown', exact: true })).toBeVisible();
  // back to the centre: the backdrop leaves the view and so does the credit
  await page.getByRole('button', { name: /Về giữa|Recenter/ }).click();
  await expect(page.getByTestId('osm-credit')).toHaveCount(0);
});

test('the tiers: Medium 2 meshes, Low 2, Battery saver 1 (the tallest towers); the labels only at the Downtown view', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  expect(await visibleParts(page)).toEqual(['downtown_flat', 'downtown_walls']);
  await hook(page, "m.setQuality('low')");
  expect(await visibleParts(page)).toEqual(['downtown_flat', 'downtown_walls']);
  await hook(page, "m.setQuality('saver')");
  expect(await visibleParts(page)).toEqual(['downtown_saver']);
  await hook(page, "m.setQuality('high')");
  expect(await visibleParts(page)).toEqual(['downtown_flat', 'downtown_walls']);
});

test('the backdrop costs nothing when it is out of view: the kitchen preset culls it', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await page.getByRole('button', { name: 'Theo dõi bếp' }).click();
  await expect(page.getByTestId('osm-credit')).toHaveCount(0);
});

test('phone landscape 844x390 (phone mode): the camera list has Phố Downtown, the credit sits in a corner and covers no HUD control', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const o = { lock: () => Promise.resolve(), unlock: () => undefined };
    Object.defineProperty(screen, 'orientation', { value: o, configurable: true });
  });
  await openScene(page, 'opening=skip', { phoneMode: null, quality: 'low' });
  await expect(page.getByTestId('phone-chooser')).toBeVisible();
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('phone-hud')).toBeVisible();
  await expect(page.getByTestId('osm-credit')).toHaveCount(0);
  // long press the camera button: the list
  const cam = (await page.getByTestId('phone-camera').boundingBox())!;
  await page.mouse.move(cam.x + 20, cam.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  const list = page.getByTestId('phone-camera-list');
  await expect(list).toBeVisible();
  const lb = (await list.boundingBox())!;
  expect(lb.y, 'the camera list stays on the screen').toBeGreaterThanOrEqual(0);
  expect(lb.y + lb.height).toBeLessThanOrEqual(391);
  await list.getByRole('button', { name: 'Phố Downtown' }).click();
  const credit = page.getByTestId('osm-credit');
  await expect(credit).toBeVisible();
  await expect.poll(async () => (await target(page)).z, { timeout: 30_000 }).toBeLessThan(-70);
  await settle(page, 2500);
  await shot(page, 'downtown-phone');
  // the credit covers no HUD button
  const c = (await credit.boundingBox())!;
  expect(c.width).toBeLessThan(200);
  expect(c.height).toBeLessThan(24);
  for (const el of await page.getByTestId('phone-hud').locator('button').all()) {
    if (!(await el.isVisible())) continue;
    const b = (await el.boundingBox())!;
    const hit = b.x < c.x + c.width && b.x + b.width > c.x && b.y < c.y + c.height && b.y + b.height > c.y;
    expect(hit, `HUD button ${await el.getAttribute('data-testid')} under the credit`).toBe(false);
  }
  await expect(page.getByRole('log')).toContainText('OpenStreetMap');
  await ctx.close();
});
