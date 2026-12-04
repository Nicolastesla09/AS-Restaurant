// M12: the inside of the restaurant (Vào trong quán): enter and leave, what is hidden, the draw-call budget, reduced motion.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

type Stats = { drawCalls: number; view: string; trianglesColour: number; triangles: number };
const stats = (p: Page) => hook<Stats>(p, 'm.stats()');

async function drawCalls(page: Page, tier: 'low' | 'medium' | 'high'): Promise<number> {
  await hook(page, `m.setQuality('${tier}')`);
  await settle(page, 6000);
  return (await stats(page)).drawCalls;
}

// SwiftShader compiles every shader the first time it is drawn, which stretches an animated transition to minutes, so the
// behaviour tests run with reduced motion (the view is a cut). One test below checks that motion mode starts a transition.
async function calmPage(browser: Browser) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  return { ctx, page };
}

test('Vào trong quán enters the room, hides the roof, and Ra ngoài goes back', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  const btn = page.getByTestId('camera-interior');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveText(/Ra ngoài/);
  expect(await hook<string>(page, 'm.view')).toBe('interior');
  expect(await hook<boolean>(page, 'm.activeCamera.isPerspectiveCamera === true')).toBe(true);
  // the roof and the front wall are hidden
  expect(await hook<boolean>(page, 'm.debug.loaded.markers.cutaway.every((n) => n.visible === false)')).toBe(true);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(await hook<string>(page, 'm.view')).toBe('overview');
  expect(await hook<boolean>(page, 'm.activeCamera.isOrthographicCamera === true')).toBe(true);
  expect(await hook<boolean>(page, 'm.debug.loaded.markers.cutaway.every((n) => n.visible === true)')).toBe(true);
  await ctx.close();
});

test('with motion on, entering starts a matched-pose transition that is not finished yet', async ({ page }) => {
  await openScene(page);
  await hook(page, "m.setView('interior')");
  expect(await hook<boolean>(page, 'm.debug.views.transitioning')).toBe(true);
  expect(await hook<string>(page, 'm.view')).toBe('interior');
});

test('the I key toggles the interior view when the canvas has focus', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await page.getByTestId('mini-phoenix-canvas').locator('canvas').focus();
  await page.keyboard.press('i');
  expect(await hook<string>(page, 'm.view')).toBe('interior');
  await page.keyboard.press('I');
  expect(await hook<string>(page, 'm.view')).toBe('overview');
  await ctx.close();
});

test('draw calls inside are no more than in the overview on every quality tier, and Low stays under 120', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  for (const tier of ['low', 'medium', 'high'] as const) {
    await hook(page, "m.setView('overview')");
    const over = await drawCalls(page, tier);
    await hook(page, "m.setView('interior')");
    const inside = await drawCalls(page, tier);
    expect(inside, `${tier}: interior ${inside} vs overview ${over}`).toBeLessThanOrEqual(over);
    if (tier === 'low') expect(inside).toBeLessThanOrEqual(120);
  }
  await ctx.close();
});

test('M13: after 30 game minutes an indoor table is used and the log has a seating line', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  let indoor = false;
  for (let i = 0; i < 6 && !indoor; i++) {
    await fastForward(page, 600);
    await settle(page, 1500);
    indoor = await hook<boolean>(page, "(m.debug.snapshot?.tables ?? []).some((t) => t.area === 'indoor' && t.guestId !== null)");
  }
  expect(indoor, 'a guest sits at an indoor table').toBe(true);
  expect(await hook<number>(page, '(m.debug.snapshot?.tables ?? []).length')).toBe(11);
  await expect(page.getByRole('log').first()).toContainText(/ngồi bàn \d+ \(trong quán\)|sat at table \d+ \(indoors\)/, { timeout: 30_000 });
  await ctx.close();
});

test('M13: the read-only Thực đơn panel opens from the camera bar and closes with Escape', async ({ page }) => {
  await openScene(page);
  await page.getByRole('button', { name: 'Thực đơn' }).first().click();
  await expect(page.getByTestId('menu-panel')).toBeVisible();
  await expect(page.getByTestId('menu-panel')).toContainText('$');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-panel')).toBeHidden();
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
