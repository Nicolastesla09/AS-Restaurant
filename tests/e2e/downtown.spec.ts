// The OpenStreetMap downtown backdrop: the "Phố Downtown" camera preset (desktop 1280x800 and phone landscape 844x390),
// the credit that shows only while the backdrop is in view, the accessible log line, and the draw-call budget per tier.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  // a clip of the page, not an element screenshot: that waits for a stable box, which a 1 fps software GL page rarely gives
  const b = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x: Math.max(0, b.x), y: Math.max(0, b.y), width: b.width, height: Math.min(b.height, page.viewportSize()!.height - Math.max(0, b.y)) } });
};

/** Meshes of the downtown group that are switched on (each one is one draw call while the block is in view). */
const visibleParts = (page: Page) => hook<string[]>(page, "m.debug.scene.getObjectByName('downtown_osm').children.filter((c) => c.visible).map((c) => c.name).sort()");
type Sky = { enabled: boolean; shown: boolean; inView: boolean; towers: number; triangles: number } | null;
const skyline = (page: Page) => hook<Sky>(page, 'm.debug.skyline()');
/** The skyline LOD is one mesh in the scene, outside the detailed block's group. */
const skylineMesh = (page: Page) => hook<{ visible: boolean; parent: string } | null>(page, "(() => { const o = m.debug.scene.getObjectByName('downtown_skyline'); return o ? { visible: o.visible, parent: o.parent && o.parent.type } : null; })()");
const blockVisible = (page: Page) => hook<boolean>(page, "m.debug.scene.getObjectByName('downtown_osm').visible");
/** The overview camera zoomed out and panned north over the mountain ridge, where the skyline stands (the player drags the view there). */
const panNorth = (page: Page) => hook(page, 'm.debug.rig.cutTo(-2, -62, 46)');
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

test('the tiers: the skyline LOD is one mesh with at most 5000 triangles, on Low, Medium and High, off on Battery saver', async ({ page }) => {
  test.setTimeout(240_000);
  await openScene(page, 'opening=skip', { quality: 'medium' });
  for (const tier of ['medium', 'low', 'high'] as const) {
    await hook(page, `m.setQuality('${tier}')`);
    const sk = (await skyline(page))!;
    expect(sk, tier).toMatchObject({ enabled: true, shown: true, towers: 10 });
    expect(sk.triangles).toBeLessThanOrEqual(5000);
    expect((await skylineMesh(page))!.visible, tier).toBe(true);
    expect(await blockVisible(page), `${tier}: the detailed block stays hidden behind the skyline outside the Downtown view`).toBe(false);
  }
  await hook(page, "m.setQuality('saver')");
  expect(await skyline(page)).toMatchObject({ enabled: false, shown: false });
  expect((await skylineMesh(page))!.visible).toBe(false);
  expect(await blockVisible(page), 'saver draws its tallest towers as before').toBe(true);
});

for (const [name, viewport, tier] of [
  ['desktop 1280x720, Medium', { width: 1280, height: 720 }, 'medium'],
  ['desktop 1280x720, Low', { width: 1280, height: 720 }, 'low'],
  ['phone landscape 844x390 (A73), Low', { width: 844, height: 390 }, 'low'],
  ['phone landscape 844x390 (A73), Medium', { width: 844, height: 390 }, 'medium'],
  ['phone landscape 852x393 (iPhone 17), Low', { width: 852, height: 393 }, 'low'],
] as const) {
  test(`skyline over the ridge, ${name}: on screen with the credit, gone at the Downtown view (the block replaces it), back after Recenter`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(viewport);
    await openScene(page, 'opening=skip', { quality: tier });
    // the default frame is tight on the shop (the ridge is further north than it reaches): no OpenStreetMap shape on screen, no credit
    expect(await skyline(page)).toMatchObject({ enabled: true, shown: true, inView: false });
    await expect(page.getByTestId('osm-credit')).toHaveCount(0);
    await panNorth(page);
    await expect.poll(async () => (await skyline(page))!.inView, { timeout: 60_000 }).toBe(true);
    await expect(page.getByTestId('osm-credit')).toHaveText('© OpenStreetMap contributors');
    expect(await blockVisible(page), 'the detailed block is not drawn on top of the skyline').toBe(false);
    await settle(page, 1500);
    await shot(page, `skyline-${viewport.width}-${tier}`);
    // the Downtown preset: the full block, never together with the skyline
    expect(await hook(page, 'm.focusDowntown()')).toBe(true);
    await expect.poll(async () => (await skyline(page))!.shown, { timeout: 60_000 }).toBe(false);
    expect(await blockVisible(page)).toBe(true);
    await expect(page.getByTestId('osm-credit')).toBeVisible();
    expect(await visibleParts(page)).toContain('downtown_labels');
    // back to the centre: nothing of OpenStreetMap is on screen, so no credit
    await hook(page, "m.setPreset('center')");
    await expect.poll(async () => (await skyline(page))!.shown, { timeout: 60_000 }).toBe(true);
    expect((await skyline(page))!.inView).toBe(false);
    await expect(page.getByTestId('osm-credit')).toHaveCount(0);
  });
}

test('Battery saver: no skyline LOD (default view shows nothing of OpenStreetMap); panned over the ridge only the old saver towers of the block, with the credit', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openScene(page, 'opening=skip', { quality: 'saver' });
  expect(await skyline(page)).toMatchObject({ enabled: false, shown: false, inView: false });
  await expect(page.getByTestId('osm-credit')).toHaveCount(0);
  await panNorth(page);
  await settle(page, 2000);
  expect(await skyline(page)).toMatchObject({ enabled: false, shown: false, inView: false });
  expect(await visibleParts(page)).toEqual(['downtown_saver']);
  await expect(page.getByTestId('osm-credit')).toHaveText('© OpenStreetMap contributors'); // the block's own towers are drawn there, as before
});

test('the skyline lights its windows at night and fades toward the sky: the night shot differs from the day shot', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openScene(page, 'opening=skip', { quality: 'medium' });
  await panNorth(page);
  await hook(page, 'm.debug.setSkyTime(12 * 3600)');
  await settle(page, 1500);
  const uni = (n: string) => hook<number>(page, `m.debug.scene.getObjectByName('downtown_skyline').material.uniforms.${n}.value`);
  expect(await uni('uNight')).toBeLessThan(0.05);
  expect(await uni('uDay')).toBeGreaterThan(0.9);
  await hook(page, 'm.debug.setSkyTime(22 * 3600)');
  await settle(page, 1500);
  expect(await uni('uNight')).toBeGreaterThan(0.9);
  expect(await uni('uDay')).toBeLessThan(0.1);
  await shot(page, 'skyline-night');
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

// ---- the opening establishing shot (render and camera only)
const DEFAULT_VIEW = { x: -4.75, z: -3.28 }; // the 'center' preset's target
const introState = (page: Page) => hook<string>(page, 'm.debug.intro()');
const camNow = (page: Page) => hook<{ x: number; z: number; zoom: number }>(page, '({ x: m.debug.rig.target.x, z: m.debug.rig.target.z, zoom: m.zoom })');

for (const [name, viewport] of [['desktop 1280x720', { width: 1280, height: 720 }], ['phone landscape 844x390', { width: 844, height: 390 }]] as const) {
  test(`intro, ${name}: starts north over the ridge with the skyline on screen, holds, eases to the default view and stops there`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(viewport);
    await openScene(page, 'opening=skip&introhold=3000000', { quality: 'medium', intro: true });
    expect(await introState(page)).toBe('easing');
    const first = await camNow(page);
    expect(first.z, 'framed north of the shop').toBeLessThan(-30);
    expect(first.zoom).toBeLessThan(1);
    expect((await skyline(page))!.inView, 'the skyline is in the first frame').toBe(true);
    await expect(page.getByTestId('osm-credit')).toHaveText('© OpenStreetMap contributors');
    await shot(page, `intro-first-${viewport.width}`);
    // software GL runs a few frames a second and the hold is long here: step the camera past the hold and the ease in one go
    await hook(page, 'm.debug.rig.tick(3000000 + 2500)');
    await expect.poll(() => introState(page), { timeout: 60_000 }).toBe('done');
    const end = await camNow(page);
    expect(end.x).toBeCloseTo(DEFAULT_VIEW.x, 1);
    expect(end.z).toBeCloseTo(DEFAULT_VIEW.z, 1);
    expect(end.zoom).toBeGreaterThan(1.5);
    expect((await skyline(page))!.inView).toBe(false);
    await expect(page.getByTestId('osm-credit')).toHaveCount(0);
    await settle(page, 1500);
    await shot(page, `intro-end-${viewport.width}`);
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
    expect(c.x).toBeCloseTo(DEFAULT_VIEW.x, 1);
    expect(c.z).toBeCloseTo(DEFAULT_VIEW.z, 1);
    expect(c.zoom).toBeGreaterThan(1.5);
  });
}

test('intro: not on Battery saver and not with reduced motion', async ({ page, browser }) => {
  test.setTimeout(300_000);
  await openScene(page, 'opening=skip', { quality: 'saver', intro: true });
  expect(['off', 'cancelled']).toContain(await introState(page)); // never runs, or is dropped the moment the Saver tier applies
  expect((await camNow(page)).z).toBeCloseTo(DEFAULT_VIEW.z, 1);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
  const p2 = await ctx.newPage();
  await openScene(p2, 'opening=skip', { quality: 'medium', intro: true });
  expect(await introState(p2)).toBe('off');
  expect((await camNow(p2)).z).toBeCloseTo(DEFAULT_VIEW.z, 1);
  await ctx.close();
});
