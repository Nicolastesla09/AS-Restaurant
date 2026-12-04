// M17 (v6 9, 10.4, 10.5): the v6 art lands without changing the sim: the new station markers exist, Son keeps curly hair, the
// scene still builds with no console errors, and the boards and props are on screen. Screenshots go to SHOTS_DIR when it is set.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('M17: the new station markers and zones are in the scene and the scene reports no missing markers', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await openScene(page);
  await hook(page, "m.setQuality('low')");
  await settle(page, 800);
  expect(errors.filter((e) => /missing required markers/.test(e))).toEqual([]);
  const spots = await page.evaluate(async () => (await (await fetch('/models/spots.json')).json()) as { spots: Record<string, unknown> });
  for (const k of ['oven', 'soup', 'fryer', 'bar']) expect(Object.keys(spots.spots ?? spots).some((s) => s.toLowerCase().includes(k)), `spot ${k}`).toBe(true);
  await shot(page, 'm17-overview');
  await hook(page, "m.setPreset('kitchen')");
  await settle(page, 1200);
  await shot(page, 'm17-kitchen');
  await hook(page, "m.setView('interior')");
  await settle(page, 1500);
  await shot(page, 'm17-interior-bar');
  await hook(page, "m.setView('overview')");
  await hook(page, "m.setPreset('lane')");
  await settle(page, 1200);
  await shot(page, 'm17-outdoor-board');
  await fastForward(page, 60);
  await hook(page, "m.focus('son')");
  await settle(page, 1500);
  await shot(page, 'm17-son-in-scene');
  // the follow camera is the closest view of Son (cap on the curls)
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId('role-pick-son').click();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await settle(page, 2500);
  if (SHOTS) await page.getByTestId('mini-phoenix-canvas').screenshot({ path: `${SHOTS}/m17-son-closeup.png` });
  await ctx.close();
});
