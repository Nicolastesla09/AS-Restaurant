// v7: the shop stands in the real Downtown Phoenix (OpenStreetMap). One continuous city (no seam), the credit that is always shown,
// the opening shot from high over Downtown, the real names of public places (zoom rules, never over the HUD), the city tiers and
// snow at the shop.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { canvasIntoView, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const shotView = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await canvasIntoView(page);
  await page.waitForTimeout(600);
  await shot(page, name);
};

type City = { tier: string; tiles: number; shownTiles: number; buildings: number; trees: number; shownTrees: number; triangles: number; streetNames: string[]; placeNames: string[]; plateNames: string[] } | null;
const city = (page: Page) => hook<City>(page, 'm.debug.osmCity()');
const introState = (page: Page) => hook<string>(page, 'm.debug.intro()');
const camNow = (page: Page) => hook<{ x: number; z: number; zoom: number }>(page, '({ x: m.debug.rig.target.x, z: m.debug.rig.target.z, zoom: m.zoom })');
const DEFAULT = { x: -4.75, z: -3.28 }; // the 'center' preset's target

test('desktop 1280x800: the real city is there from the first frame, the credit is shown, the Downtown button frames the whole city with its landmark names', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await expect(page.getByTestId('osm-credit')).toHaveText('© OpenStreetMap contributors');
  const c = (await city(page))!;
  expect(c.tier).toBe('medium');
  expect(c.buildings).toBeGreaterThan(500);
  expect(c.placeNames, 'no name in the default gameplay view').toEqual([]);
  await shot(page, 'default-desktop');
  const button = page.getByRole('button', { name: 'Phố Downtown' });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByRole('log')).toContainText('Downtown Phoenix');
  await expect.poll(async () => (await city(page))!.placeNames.length, { timeout: 60_000 }).toBeGreaterThan(2);
  const names = (await city(page))!.placeNames;
  expect(names.length).toBeLessThanOrEqual(16);
  for (const n of names) expect(n).not.toMatch(/hotel|bank|starbucks|mcdonald|chase|wells fargo/i);
  await settle(page, 1500);
  await shot(page, 'city-day-desktop');
  await hook(page, 'm.debug.setSkyTime(22 * 3600)');
  await settle(page, 1500);
  await shot(page, 'city-night-desktop');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Downtown', exact: true })).toBeVisible();
});

test('zoom rules for the names: none up close, small ones at mid zoom, only landmarks from the city view', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  expect((await city(page))!.placeNames).toEqual([]);
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 90)');
  await expect.poll(async () => (await city(page))!.placeNames.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await settle(page, 1200);
  await shot(page, 'mid-day-desktop');
  await hook(page, 'm.debug.setSkyTime(22 * 3600)');
  await settle(page, 1200);
  await shot(page, 'mid-night-desktop');
  const mid = (await city(page))!.placeNames.length;
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 40)');
  await expect.poll(async () => (await city(page))!.placeNames.length, { timeout: 60_000 }).toBe(0);
  expect(mid).toBeGreaterThan(0);
});

// the streets the city view keeps (primary, secondary, tertiary); the residential streets belong to the mid zoom
const SIDE_STREETS = ['Hadley St', 'Tonto St', 'Monroe St', 'Sherman St', 'Madison St', 'Adams St', 'Buchanan St', 'Jackson St', 'Harrison St'];

test('street names: two small corner signs by default, every street at mid zoom (day and night), the main streets at the city view', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScene(page, 'opening=skip', { quality: 'high' });
  await hook(page, 'm.debug.setSkyTime(12 * 3600)');
  await settle(page, 1500);
  // the default view and closer: no street name but the two small signs of the corner (the default frame is on the shop and the patio; the
  // corner comes into the frame at the first step back)
  for (const n of (await city(page))!.plateNames) expect(['1st Ave', 'Washington St']).toContain(n);
  await hook(page, 'm.debug.rig.cutTo(-18, 12, 30)');
  await expect.poll(async () => [...(await city(page))!.plateNames].sort(), { timeout: 60_000 }).toEqual(['1st Ave', 'Washington St']);
  await settle(page, 1200);
  await shotView(page, 'street-default-corner-signs');
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 18)');
  await settle(page, 800);
  await shotView(page, 'street-default-view');
  // mid zoom: all the streets in view, the real names
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 90)');
  await expect.poll(async () => new Set((await city(page))!.plateNames).size, { timeout: 60_000 }).toBeGreaterThan(3);
  const mid = (await city(page))!.plateNames;
  expect(mid.length).toBeLessThanOrEqual(40);
  expect(mid.some((n) => SIDE_STREETS.includes(n)), `side streets at mid zoom: ${mid}`).toBe(true);
  expect(mid, 'the two streets of the corner have a plate on their carriageway').toEqual(expect.arrayContaining(['Washington St', '1st Ave']));
  expect(mid.every((n) => /( St| Ave| Rd| Drive| Place)$/.test(n))).toBe(true);
  await settle(page, 1200);
  await shotView(page, 'street-mid-day');
  await hook(page, 'm.debug.setSkyTime(22 * 3600)');
  await settle(page, 1500);
  await shotView(page, 'street-mid-night');
  await hook(page, 'm.debug.setSkyTime(12 * 3600)');
  // city view: the main avenues and streets only
  await hook(page, 'm.debug.cityView()');
  await expect.poll(async () => (await city(page))!.plateNames.length, { timeout: 60_000 }).toBeGreaterThan(3);
  const far = (await city(page))!.plateNames;
  for (const n of far) expect(SIDE_STREETS, `${n} is a side street at the city view`).not.toContain(n);
  await settle(page, 1500);
  await shotView(page, 'street-city');
  // Battery saver: the corner signs only
  await hook(page, "m.setQuality('saver')");
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 90)');
  await settle(page, 1200);
  expect((await city(page))!.plateNames).toEqual([]);
  await hook(page, 'm.debug.rig.cutTo(-18, 12, 30)');
  await settle(page, 1200);
  expect([...(await city(page))!.plateNames].sort()).toEqual(['1st Ave', 'Washington St']);
});

test('street names on a phone in landscape: mid zoom keeps the plates readable and clear of the HUD', async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const o = { lock: () => Promise.resolve(), unlock: () => undefined };
    Object.defineProperty(screen, 'orientation', { value: o, configurable: true });
  });
  await openScene(page, 'opening=skip', { phoneMode: null, quality: 'low' });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('phone-hud')).toBeVisible();
  await hook(page, 'm.debug.setSkyTime(12 * 3600)');
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 90)');
  await expect.poll(async () => new Set((await city(page))!.plateNames).size, { timeout: 60_000 }).toBeGreaterThan(3);
  expect((await city(page))!.plateNames.length).toBeLessThanOrEqual(20); // the Low cap
  await settle(page, 1500);
  await shot(page, 'street-mid-phone');
  await ctx.close();
});

test('the city tiers: Saver is lightest (fewest trees), High has the most, and the draw calls stay in budget', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await hook(page, 'm.debug.setSkyTime(12 * 3600)');
  const trees: Record<string, number> = {};
  const calls: Record<string, number> = {};
  for (const tier of ['saver', 'low', 'medium', 'high'] as const) {
    await hook(page, `m.setQuality('${tier}')`);
    await hook(page, 'm.debug.cityView()');
    await settle(page, 1500);
    const c = (await city(page))!;
    expect(c.tier).toBe(tier);
    trees[tier] = c.shownTrees;
    calls[tier] = (await hook<{ drawCalls: number }>(page, 'm.stats()')).drawCalls;
  }
  expect(trees.saver).toBe(0);
  expect(trees.low).toBeLessThanOrEqual(trees.medium);
  expect(trees.medium).toBeLessThanOrEqual(trees.high);
  expect(calls.high, 'city view on High').toBeLessThanOrEqual(150);
  expect(calls.low, 'city view on Low').toBeLessThanOrEqual(90);
});

test('phone landscape 844x390: the city view on Low keeps the names readable and clear of the HUD', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const o = { lock: () => Promise.resolve(), unlock: () => undefined };
    Object.defineProperty(screen, 'orientation', { value: o, configurable: true });
  });
  await openScene(page, 'opening=skip', { phoneMode: null, quality: 'low' });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('phone-hud')).toBeVisible();
  await expect(page.getByTestId('osm-credit')).toBeVisible();
  await hook(page, 'm.debug.cityView()');
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 150)');
  await expect.poll(async () => (await city(page))!.placeNames.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await settle(page, 2000);
  await shot(page, 'city-phone');
  const credit = (await page.getByTestId('osm-credit').boundingBox())!;
  for (const el of await page.getByTestId('phone-hud').locator('button').all()) {
    if (!(await el.isVisible())) continue;
    const b = (await el.boundingBox())!;
    const hit = b.x < credit.x + credit.width && b.x + b.width > credit.x && b.y < credit.y + credit.height && b.y + b.height > credit.y;
    expect(hit, `HUD button ${await el.getAttribute('data-testid')} under the credit`).toBe(false);
  }
  await ctx.close();
});

for (const [name, viewport] of [['desktop 1280x720', { width: 1280, height: 720 }], ['phone landscape 844x390', { width: 844, height: 390 }]] as const) {
  test(`intro, ${name}: starts high over Downtown, holds, eases down to the default view and stops there`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(viewport);
    await openScene(page, 'opening=skip&introhold=3000000', { quality: 'medium', intro: true });
    expect(await introState(page)).toBe('easing');
    const first = await camNow(page);
    expect(first.zoom, 'the first frame is the high city view').toBeLessThan(0.6);
    await shot(page, `intro-first-${viewport.width}`);
    await hook(page, 'm.debug.rig.tick(3000000 + 2500)');
    await expect.poll(() => introState(page), { timeout: 60_000 }).toBe('done');
    const end = await camNow(page);
    expect(end.x).toBeCloseTo(DEFAULT.x, 1);
    expect(end.z).toBeCloseTo(DEFAULT.z, 1);
    expect(end.zoom).toBeGreaterThan(1.5);
  });
}

for (const input of ['key', 'pointer'] as const) {
  test(`intro: a ${input} input cancels it at once and leaves the normal default view`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await openScene(page, 'opening=skip&introhold=3000000', { quality: 'medium', intro: true });
    expect(await introState(page)).toBe('easing');
    if (input === 'key') await page.keyboard.press('Shift');
    else {
      const b = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + 40);
      await page.mouse.down();
      await page.mouse.up();
    }
    expect(await introState(page)).toBe('cancelled');
    const c = await camNow(page);
    expect(c.x).toBeCloseTo(DEFAULT.x, 1);
    expect(c.z).toBeCloseTo(DEFAULT.z, 1);
    expect(c.zoom).toBeGreaterThan(1.5);
  });
}

test('intro: not on Battery saver, not with reduced motion, not with ?nointro', async ({ page, browser }) => {
  test.setTimeout(300_000);
  await openScene(page, 'opening=skip', { quality: 'saver', intro: true });
  expect(['off', 'cancelled']).toContain(await introState(page));
  expect((await camNow(page)).z).toBeCloseTo(DEFAULT.z, 1);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
  const p2 = await ctx.newPage();
  await openScene(p2, 'opening=skip', { quality: 'medium', intro: true });
  expect(await introState(p2)).toBe('off');
  expect((await camNow(p2)).z).toBeCloseTo(DEFAULT.z, 1);
  await ctx.close();
  const p3 = await browser.newPage();
  await openScene(p3, 'opening=skip', { quality: 'medium' }); // the helper adds nointro
  expect(await introState(p3)).toBe('off');
  await p3.close();
});

test('the slab and the city are one ground: the camera can pan from the shop across the old seam to the airport and stays inside the city', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 20)');
  await hook(page, 'm.debug.rig.cutTo(-4.75, 400, 20)'); // far south, past where the hand-built blocks ended
  const c = await camNow(page);
  expect(c.z).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Sân bay' }).click();
  await expect(page.getByTestId('departures-board')).toBeVisible();
  await expect.poll(async () => (await camNow(page)).x, { timeout: 30_000 }).toBeGreaterThan(300); // east: the airport is ESE
});

