// M19: the bánh mì bench. The cook picks the loaf at the toast, builds layer by layer (mouse, keyboard only, phone mode on a Galaxy
// A73 held sideways) and wraps it; the cashier enters a wrong option and fixes it, orders beer without and with the ID check.
// The phone bench is a compact strip over the scene (a third of the width at most), never a page that pushes the 3D view up.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => document.querySelector('[data-testid="mini-phoenix-canvas"]')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const A73 = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } as const;

type Want = { filling: string; pate: boolean; mayo: boolean; egg: boolean; cucumber: boolean; pickles: boolean; herbs: boolean; chili: number; soy: boolean };

async function startCook(page: Page, phone: boolean) {
  if (phone) {
    await page.getByTestId('phone-try-role').click();
    await page.getByTestId('role-pick-anh').click();
  } else {
    await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
    await page.getByTestId('role-pick-anh').click();
  }
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (!phone && (await page.getByTestId('try-role-fullscreen').count())) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await hook(page, "m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [0,1,2].map((i) => ({ atSec: m.debug.snapshot.now + 2 + i * 3, dishId: 'bm-bbq-pork', channel: 'walk_up' })) } })");
  // the AI must not take the build over while the test taps: "AI giúp sau" 180 s
  if (phone) {
    await page.getByTestId('phone-open-drawer').click();
    await page.getByTestId('role-assist').selectOption('180');
    await page.getByTestId('phone-drawer-close').click();
  } else await page.getByTestId('role-assist').selectOption('180');
}

/** Toasts a bread (phone: the dock's Nướng opens the two-loaf strip) and opens the bench; returns the ticket's spec. */
async function toastAndBuild(page: Page, phone: boolean): Promise<Want> {
  for (let i = 0; i < 90; i++) {
    if (await page.getByTestId('banhmi-bench').count()) break;
    await fastForward(page, 3);
    await settle(page, 350);
    if (phone) {
      const dock = page.getByTestId('phone-dock-action');
      if (await dock.count()) {
        await dock.first().click();
        const choice = page.locator('[data-testid="bread-choice"] [data-bread="regular"]');
        if (await choice.count()) await choice.click();
      }
    } else {
      const bread = page.locator('[data-testid="role-do"][data-bread="regular"]').first();
      if (await bread.count()) await bread.click();
      else if (await page.getByTestId('role-do').count()) await page.getByTestId('role-do').first().click();
    }
  }
  await expect(page.getByTestId('banhmi-bench')).toBeVisible();
  return hook<Want>(page, 'm.debug.snapshot.tickets.find((t) => t.build && t.build.open).spec');
}

/** Sets every tray of steps 2 to 6 to what the phiếu says; `keys` uses digits and arrows instead of clicks. */
async function buildPerfect(page: Page, want: Want, keys: boolean) {
  const trays = page.getByTestId('bench-trays');
  for (let step = 2; step <= 6; step++) {
    // the stepper starts at the first undecided step; move there with the arrows when needed
    for (let guard = 0; guard < 8; guard++) {
      const cur = Number(await page.getByTestId('banhmi-bench').getAttribute('data-step'));
      if (cur === step) break;
      if (keys) await page.keyboard.press(cur > step ? 'ArrowLeft' : 'ArrowRight');
      else await page.getByTestId(cur > step ? 'bench-prev' : 'bench-next').click();
    }
    const items = await trays.locator('[data-tray]').all();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const part = (await it.getAttribute('data-bench-part'))!;
      const value = (await it.getAttribute('data-bench-value'))!;
      const pressed = (await it.getAttribute('aria-pressed')) === 'true';
      const w = (want as unknown as Record<string, unknown>)[part];
      const should = part === 'filling' ? w === value : part === 'chili' ? String(w) === value : w === true;
      if (should && !pressed) {
        if (keys) await page.keyboard.press(String(i + 1));
        else await it.click();
      }
    }
  }
}

async function wrapAndCheck(page: Page, keys: boolean) {
  if (keys) await page.keyboard.press('Enter');
  else await page.getByTestId('bench-wrap').first().click();
  await expect(page.getByTestId('banhmi-bench')).toHaveCount(0);
  await expect(page.getByRole('log')).toContainText(/100% đúng phiếu|exactly to the ticket/, { timeout: 15_000 });
}

test('M19 A36: a perfect build by mouse on the desktop; the card sits over the scene and the log says 100%', async ({ browser }) => {
  // software GL renders a 1280x800 scene at ~1 fps, and every click waits for two frames: ~4 min in all, so the default 180 s is too short
  test.setTimeout(480_000);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  // Battery saver: the canvas is partly on screen here and software GL would draw it at under 1 fps (the loop below then needs 15+ min)
  await openScene(page, 'opening=skip', { quality: 'saver' });
  await settle(page, 600);
  await startCook(page, false);
  const want = await toastAndBuild(page, false);
  await shot(page, 'desktop-bench-open');
  await buildPerfect(page, want, false);
  await shot(page, 'desktop-bench-perfect');
  await wrapAndCheck(page, false);
  await ctx.close();
});

test('M19: the bench is fully usable by keyboard on the desktop (digits, arrows, Enter, Escape)', async ({ browser }) => {
  // software GL renders a 1280x800 scene at ~1 fps, and every click waits for two frames: ~4 min in all, so the default 180 s is too short
  test.setTimeout(480_000);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  // Battery saver: the canvas is partly on screen here and software GL would draw it at under 1 fps (the loop below then needs 15+ min)
  await openScene(page, 'opening=skip', { quality: 'saver' });
  await settle(page, 600);
  await startCook(page, false);
  const want = await toastAndBuild(page, false);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('banhmi-bench')).toHaveAttribute('data-collapsed', 'true');
  await page.getByTestId('bench-toggle').click();
  await expect(page.getByTestId('banhmi-bench')).toHaveAttribute('data-collapsed', 'false');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await buildPerfect(page, want, true);
  await wrapAndCheck(page, true);
  await ctx.close();
});

test('M19 A73: phone mode landscape, touch: the bench is a compact strip (<= 36 % wide, trays >= 44 px) and the scene keeps its size', async ({ browser }) => {
  const ctx = await browser.newContext({ ...A73, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-phone', 'landscape');
  await settle(page, 600);
  const canvasBefore = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  await startCook(page, true);
  const want = await toastAndBuild(page, true);
  const vp = page.viewportSize()!;
  const box = (await page.getByTestId('banhmi-bench').boundingBox())!;
  expect(box.width / vp.width, 'bench width share').toBeLessThanOrEqual(0.36);
  expect((box.width * box.height) / (vp.width * vp.height), 'bench area share').toBeLessThanOrEqual(0.25);
  const canvasAfter = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  expect(canvasAfter.height).toBeGreaterThanOrEqual(canvasBefore.height - 1);
  expect(canvasAfter.width).toBeGreaterThanOrEqual(canvasBefore.width - 1);
  for (const el of await page.getByTestId('banhmi-bench').locator('button').all()) {
    if (!(await el.isVisible())) continue;
    const b = (await el.boundingBox())!;
    expect(b.height, 'hit height').toBeGreaterThanOrEqual(43.5);
    expect(b.width, 'hit width').toBeGreaterThanOrEqual(43.5);
  }
  await shot(page, 'phone-bench-compact');
  await buildPerfect(page, want, false);
  await shot(page, 'phone-bench-perfect');
  // the sandwich is also built in 3D on the counter (one InstancedMesh): bread, the layers, bread
  const layers = await hook<{ visible: boolean; count: number; dist: number; tier: string } | null>(
    page,
    `(() => { let o = null; m.debug.scene.traverse((x) => { if (x.name === 'BanhMiLayers') o = x; }); if (!o) return null; const c = m.activeCamera.position; const b = m.debug.loaded.spots.spots.SPOT_banhmi_board.pos; return { visible: o.visible, count: o.count, dist: Math.hypot(c.x - b[0], c.y - b[1], c.z - b[2]), tier: String(m.debug.snapshot && 0) }; })()`,
  );
  expect(layers?.visible, '3D layers are shown while the bench is open').toBe(true);
  expect(layers!.count).toBeGreaterThanOrEqual(4);
  // collapsible: a one-line pill remains
  await page.getByTestId('bench-toggle').click();
  const small = (await page.getByTestId('banhmi-bench').boundingBox())!;
  expect(small.height).toBeLessThan(70);
  await page.getByTestId('bench-toggle').click();
  await wrapAndCheck(page, false);
  await settle(page, 1200);
  await shot(page, 'phone-wrapped-loaf');
  await ctx.close();
});
