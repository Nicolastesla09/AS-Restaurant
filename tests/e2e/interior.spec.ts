// M12: the inside of the restaurant (Vào trong quán): enter and leave, what is hidden, the draw-call budget, reduced motion.
import { expect, test, type Page } from '@playwright/test';
import { hook, openScene, settle } from './helpers.ts';

type Stats = { drawCalls: number; view: string; trianglesColour: number; triangles: number };
const stats = (p: Page) => hook<Stats>(p, 'm.stats()');

const arrived = (p: Page) => p.waitForFunction(() => (window as unknown as { __miniPhoenix: { debug: { views: { transitioning: boolean } } } }).__miniPhoenix.debug.views.transitioning === false, undefined, { timeout: 120_000 });

async function drawCalls(page: Page, tier: 'low' | 'medium' | 'high'): Promise<number> {
  await hook(page, `m.setQuality('${tier}')`);
  await settle(page, 1800);
  return (await stats(page)).drawCalls;
}

test('Vào trong quán enters the room, hides the roof, and Ra ngoài goes back', async ({ page }) => {
  await openScene(page);
  const btn = page.getByTestId('camera-interior');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveText(/Ra ngoài/);
  await arrived(page);
  expect(await hook<string>(page, 'm.view')).toBe('interior');
  expect(await hook<boolean>(page, "m.activeCamera.isPerspectiveCamera === true")).toBe(true);
  // the roof and the front wall are hidden
  expect(await hook<boolean>(page, "m.debug.loaded.markers.cutaway.every((n) => n.visible === false)")).toBe(true);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await arrived(page);
  expect(await hook<string>(page, 'm.view')).toBe('overview');
  expect(await hook<boolean>(page, "m.activeCamera.isOrthographicCamera === true")).toBe(true);
  expect(await hook<boolean>(page, "m.debug.loaded.markers.cutaway.every((n) => n.visible === true)")).toBe(true);
});

test('the I key toggles the interior view when the canvas has focus', async ({ page }) => {
  await openScene(page);
  await page.getByTestId('mini-phoenix-canvas').focus();
  await page.keyboard.press('i');
  await arrived(page);
  expect(await hook<string>(page, 'm.view')).toBe('interior');
  await page.keyboard.press('I');
  await arrived(page);
  expect(await hook<string>(page, 'm.view')).toBe('overview');
});

test('draw calls inside are no more than in the overview on every quality tier, and Low stays under 120', async ({ page }) => {
  await openScene(page);
  for (const tier of ['low', 'medium', 'high'] as const) {
    await hook(page, "m.setView('overview')");
    await arrived(page);
    const over = await drawCalls(page, tier);
    await hook(page, "m.setView('interior')");
    await arrived(page);
    const inside = await drawCalls(page, tier);
    expect(inside, `${tier}: interior ${inside} vs overview ${over}`).toBeLessThanOrEqual(over);
    if (tier === 'low') expect(inside).toBeLessThanOrEqual(120);
  }
});

test('reduced motion: the view is a cut, with no transition frames', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  await hook(page, "m.setView('interior')");
  // no waiting: the very next read already shows the final view
  expect(await hook<string>(page, 'm.view')).toBe('interior');
  expect(await hook<boolean>(page, 'm.activeCamera.isPerspectiveCamera === true')).toBe(true);
  expect(await hook<boolean>(page, "m.debug.loaded.markers.cutaway.every((n) => n.visible === false)")).toBe(true);
  await ctx.close();
});
