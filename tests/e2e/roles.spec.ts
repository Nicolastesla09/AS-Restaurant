// M14: role play of the staff (v5 16 rows A9, A10, A11, A19): the dialog by tap and by list, keyboard only, the cook's crisp
// claypot, the cashier's wrong dish then the right one, leaving restores the overview and the speed, reduced motion cuts.
// SwiftShader makes animated camera moves very slow, so these run with reduced motion except the one that checks a move starts.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

async function calmPage(browser: Browser) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  await hook(page, "m.setQuality('low')"); // software GL: keep frames cheap
  await settle(page, 800);
  return { ctx, page };
}

/** Screen position (CSS px, relative to the canvas) of the head of an actor, from the active camera's matrices. */
async function screenOf(page: Page, id: string): Promise<{ x: number; y: number }> {
  return page.evaluate((who) => {
    const m = (window as unknown as { __miniPhoenix: { activeCamera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } }; debug: { locate(id: string): { x: number; z: number } | null } } }).__miniPhoenix;
    const at = m.debug.locate(who)!;
    const v = [at.x, 1.0, at.z, 1];
    const mul = (e: number[], p: number[]) => [0, 1, 2, 3].map((r) => e[r] * p[0] + e[4 + r] * p[1] + e[8 + r] * p[2] + e[12 + r] * p[3]);
    const c = mul(m.activeCamera.projectionMatrix.elements, mul(m.activeCamera.matrixWorldInverse.elements, v));
    const canvas = document.querySelector('[data-testid="mini-phoenix-canvas"]')!.getBoundingClientRect();
    return { x: (c[0] / c[3] * 0.5 + 0.5) * canvas.width, y: (-c[1] / c[3] * 0.5 + 0.5) * canvas.height };
  }, id);
}

/** Walk-in guests for the next seconds (the ambient shop is too quiet for a test that waits for a claypot). */
async function feed(page: Page, dishId: string, count: number) {
  await page.evaluate(
    ([dish, n]) => {
      const m = (window as unknown as { __miniPhoenix: { command(c: unknown): void; debug: { snapshot: { now: number } } } }).__miniPhoenix;
      const now = m.debug.snapshot.now;
      m.command({ type: 'set_inputs', inputs: { scheduledArrivals: Array.from({ length: Number(n) }, (_, i) => ({ atSec: now + 3 + i * 4, dishId: dish, channel: 'walk_up' })) } });
    },
    [dishId, count] as const
  );
}

async function openDialogByList(page: Page, id: string, fullscreen = false) {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId(`role-pick-${id}`).click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  if (!fullscreen) await page.getByTestId('try-role-fullscreen').uncheck(); // the phone default is full screen
}

test('A9: tapping a character opens the dialog; keyboard only: Tab stays inside, Escape = Không, Enter = Thử vai', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await fastForward(page, 600);
  await settle(page, 1500);
  // tap Son in the scene
  const p = await screenOf(page, 'son');
  await page.getByTestId('mini-phoenix-canvas').click({ position: p });
  const dialog = page.getByTestId('try-role-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Bạn có muốn thử vai này không?');
  await expect(dialog).toContainText('Would you like to try this role?');
  await expect(dialog.getByRole('heading')).toContainText('Sơn · Thu ngân');
  await expect(dialog.locator('[lang="en"]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // keyboard only through the list
  await page.getByTestId('open-role-panel').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('role-pick-son').focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('[data-testid="try-role-dialog"]')!.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid)).toBe('role-pick-son');
  await page.getByTestId('role-pick-son').click();
  await expect(page.locator('[data-testid="try-role-yes"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('role-exit')).toBeVisible();
  await expect(page.getByTestId('role-chip')).toContainText('Bạn · Sơn · Thu ngân');
  await ctx.close();
});

test('exit restores the overview, the speed and the camera; Escape exits too', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await openDialogByList(page, 'anh');
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
  expect(await hook<boolean>(page, 'm.activeCamera.isPerspectiveCamera === true')).toBe(true);
  expect(await hook<string>(page, 'm.following')).toBe('anh');
  await expect(page.locator('[data-testid="role-speed"] [aria-pressed="true"]')).toHaveText('×4'); // the story default (v6 6.4: guidance on = 4×; Off or Only-when-stuck = 8×)
  await page.getByTestId('role-exit').click();
  await expect(page.getByTestId('role-exit')).toHaveCount(0);
  expect(await hook<boolean>(page, 'm.activeCamera.isOrthographicCamera === true')).toBe(true);
  expect(await hook<string | null>(page, 'm.following')).toBe(null);
  await expect(page.getByTestId('mini-phoenix-root').locator('select').first()).toHaveValue('15');
  // Escape
  await openDialogByList(page, 'son');
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('role-exit')).toHaveCount(0);
  await ctx.close();
});

test('A10/A19: the cook lifts a claypot lid inside the grace: "Cháy giòn!", and reduced motion cuts', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await openDialogByList(page, 'anh');
  await page.getByTestId('try-role-yes').click();
  // reduced motion: the follow camera is on at once (a cut) and uses a zone camera, nothing animates
  expect(await hook<string>(page, 'm.debug.views.followPhase')).toBe('on');
  expect(await hook<string>(page, 'm.debug.followState().zone')).toMatch(/kitchen|front|floor|patio|lane/);
  // (a label that was just created may still be finishing its 0.01 ms reduced-motion transition: nothing keeps running)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), { timeout: 5000 }).toBe(0);
  await feed(page, 'cn-thit-kho', 2);
  let crisp = false;
  for (let i = 0; i < 150 && !crisp; i++) {
    const urgent = page.locator('[data-testid="role-card"][data-urgent="true"] [data-testid="role-do"]');
    if (await urgent.count()) {
      await urgent.first().click();
      await expect(page.getByTestId('role-toast')).toContainText('Cháy giòn!');
      crisp = true;
      break;
    }
    const first = page.locator('[data-testid="role-card"][data-kind="cook_step"] [data-testid="role-do"]').first();
    if (await first.count()) await first.click();
    await fastForward(page, 25);
    await settle(page, 300);
  }
  expect(crisp, 'a crisp claypot was lifted in time').toBe(true);
  await expect(page.locator('#log-drawer, [aria-label]').getByText('Cháy giòn!').first()).toBeAttached();
  await ctx.close();
});

test('A11: the cashier picks a wrong dish, the guest corrects, then the right dish places the order', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await openDialogByList(page, 'son');
  await page.getByTestId('try-role-yes').click();
  await feed(page, 'fav-goi-cuon', 2);
  let done = false;
  for (let i = 0; i < 60 && !done; i++) {
    const greet = page.getByTestId('role-greet-vi').first();
    if (await greet.count()) {
      await greet.click();
      await fastForward(page, 4);
      await settle(page, 500);
      await expect(page.getByTestId('role-guest-says').first()).toContainText('Gỏi Cuốn');
      await page.locator('[data-dish="bm-bbq-pork"]').first().click();
      await page.getByTestId('role-pay-cash').first().click();
      await expect(page.getByTestId('role-toast')).toContainText('Khách không gọi món đó');
      await fastForward(page, 10);
      await settle(page, 500);
      await page.locator('[data-dish="fav-goi-cuon"]').first().click();
      await page.getByTestId('role-pay-cash').first().click();
      await expect(page.getByText(/Bạn nhận đơn/).first()).toBeAttached();
      done = true;
    } else {
      await fastForward(page, 15);
      await settle(page, 300);
    }
  }
  expect(done, 'greeted and ordered').toBe(true);
  await fastForward(page, 20);
  await expect.poll(() => hook<number>(page, 'm.debug.snapshot.tickets.length')).toBeGreaterThan(0);
  await ctx.close();
});

test('with motion on, taking a role starts a follow transition (not finished yet)', async ({ page }) => {
  await openScene(page);
  await hook(page, "m.setQuality('low')");
  await openDialogByList(page, 'anh');
  await page.getByTestId('try-role-yes').click();
  expect(await hook<string>(page, 'm.debug.views.followPhase')).toBe('in');
});

test('A17: role play inside a rehearsal stays in that session; ending it releases control and leaves the story alone', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  const journalBefore = await page.evaluate(() => (window as unknown as { __story: { journal: { entries: unknown[] } } }).__story.journal.entries.length);
  const storageBefore = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.includes('prefs')).sort()));
  await page.getByRole('button', { name: 'Tập dượt' }).first().click();
  await page.getByRole('button', { name: /Bắt đầu tập dượt/ }).click();
  await expect.poll(() => hook<string>(page, 'm.activeSession')).toBe('rehearsal');
  await openDialogByList(page, 'son');
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
  await expect.poll(() => hook<boolean>(page, 'm.debug.snapshot?.player != null')).toBe(true);
  await page.getByRole('button', { name: /Kết thúc tập dượt/ }).click();
  // control is released with the session; the camera is back in the overview
  await expect(page.getByTestId('role-exit')).toHaveCount(0);
  expect(await hook<string>(page, 'm.activeSession')).toBe('story');
  expect(await hook<boolean>(page, 'm.activeCamera.isOrthographicCamera === true')).toBe(true);
  await expect.poll(() => hook<boolean>(page, 'm.debug.snapshot?.player == null')).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __story: { journal: { entries: unknown[] } } }).__story.journal.entries.length)).toBe(journalBefore);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.includes('prefs')).sort()))).toEqual(storageBefore);
  await ctx.close();
});
