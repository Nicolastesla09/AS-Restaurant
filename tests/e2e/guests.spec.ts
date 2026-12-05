// M15: role play of the owner and the two guests (v5 16 rows A12, A13, A14 and the guest part of A15).
// Reduced motion keeps the software renderer cheap; behaviour is driven through the HUD exactly as a player would.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { canvasIntoView, fastForward, hook, openScene, settle } from './helpers.ts';

async function calmPage(browser: Browser) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  await hook(page, "m.setQuality('low')");
  await settle(page, 800);
  return { ctx, page };
}

const command = (page: Page, cmd: unknown) => page.evaluate((c) => (window as unknown as { __miniPhoenix: { command(c: unknown): void } }).__miniPhoenix.command(c), cmd);
const snapshot = <T>(page: Page, expr: string) => hook<T>(page, `(${expr})(m.debug.snapshot)`);

/** Scheduled guests starting a few seconds from now (the ambient shop is too quiet to wait for). */
async function feed(page: Page, list: Array<{ dishId: string; channel: string; at: number }>) {
  await page.evaluate((items) => {
    const m = (window as unknown as { __miniPhoenix: { command(c: unknown): void; debug: { snapshot: { now: number } } } }).__miniPhoenix;
    const now = m.debug.snapshot.now;
    m.command({ type: 'set_inputs', inputs: { scheduledArrivals: items.map((i) => ({ atSec: now + i.at, dishId: i.dishId, channel: i.channel })) } });
  }, list);
}

/** Opens the Thử vai list, picks an entry and says yes (without the full-screen offer). */
async function takeRole(page: Page, testId: string) {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId(testId).click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
}

/** Advance the game and let the page catch up; true as soon as `done` holds. */
async function until(page: Page, done: () => Promise<boolean>, step = 10, tries = 80): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await done()) return true;
    await fastForward(page, step);
    await settle(page, 250);
  }
  return done();
}

/** Taps a table on the plan until `ok` holds: the owner may be busy with an AI job (a brew, a hand-over) for a few seconds first. */
async function tapUntil(page: Page, tableId: string, ok: () => Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 25; i++) {
    await page.getByTestId(`plan-table-${tableId}`).click();
    await settle(page, 300);
    if (await ok()) return true;
    await fastForward(page, 4);
    await settle(page, 200);
  }
  return ok();
}
const tableGuest = (page: Page, id: string) => () => snapshot<string | null>(page, `(s) => s.tables.find((t) => t.id === "${id}").guestId`).then((g) => g !== null);

const visible = (page: Page, id: string) => async () => (await page.getByTestId(id).count()) > 0;

test('A12: the owner seats a guest at a dirty table (refused) and then at a clean one', async ({ browser }) => {
  test.setTimeout(420_000); // software GL: this one drives a lot of frames
  const { ctx, page } = await calmPage(browser);
  // Loan Anh is at the front after a swap
  await command(page, { type: 'rotate_now' });
  expect(await until(page, async () => snapshot(page, '(s) => s.staff.anh.post === "front" && !s.staff.anh.rotating'), 20, 30)).toBe(true);
  await takeRole(page, 'role-pick-anh');
  await expect(page.getByTestId('role-sheet')).toHaveAttribute('data-role', 'owner');
  await expect(page.getByTestId('table-picker')).toBeVisible();
  expect(await page.locator('[data-testid^="plan-table-"]').count()).toBe(11);
  await expect(page.getByRole('group', { name: 'Trong quán' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Ngoài sân' })).toBeVisible();
  await command(page, { type: 'set_inputs', inputs: { eatSec: { base: 60, spread: 0 }, assistAfterSec: 300 } });
  await feed(page, [{ dishId: 'ref-ca-phe-sua-da', channel: 'dine_in', at: 3 }, { dishId: 'ref-ca-phe-sua-da', channel: 'dine_in', at: 100 }]);
  const seatCard = page.locator('[data-testid="role-card"][data-kind="seat"]');
  expect(await until(page, async () => (await seatCard.count()) > 0)).toBe(true);
  await seatCard.first().getByTestId('role-seat-pick').click();
  expect(await tapUntil(page, 'T7', tableGuest(page, 'T7'))).toBe(true);
  // the guest eats for a minute and leaves: the table is dirty
  // (the owner carries the plate herself: Bưng món is one of her cards)
  const serve = page.locator('[data-testid="role-card"][data-kind="service_step"] [data-testid="role-do"]');
  expect(
    await until(
      page,
      async () => {
        if (await serve.count()) await serve.first().click();
        return (await page.getByTestId('plan-table-T7').getAttribute('data-state')) === 'dirty';
      },
      6,
      120
    )
  ).toBe(true);
  // the second party chooses the dirty table: refused with the toast, nothing changes
  expect(await until(page, async () => (await seatCard.count()) > 0, 5, 60)).toBe(true);
  await seatCard.first().getByTestId('role-seat-pick').click();
  expect(await tapUntil(page, 'T7', async () => (await page.getByTestId('role-toast').allInnerTexts()).some((x) => x.includes('Bàn chưa dọn')))).toBe(true);
  expect(await snapshot<string | null>(page, '(s) => s.tables.find((t) => t.id === "T7").guestId')).toBe(null);
  expect(await tapUntil(page, 'T8', tableGuest(page, 'T8'))).toBe(true);
  await expect(page.getByTestId('plan-table-T8')).toHaveAttribute('data-state', /taken|checked/);
  // a dirty table with no party chosen is cleared by a tap on it
  expect(await tapUntil(page, 'T7', async () => (await page.getByTestId('plan-table-T7').getAttribute('data-state')) === 'free')).toBe(true);
  await ctx.close();
});

test('A13: a walk-in guest from the street to the table, a compliment, Ra về and the result card', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  const journalBefore = await page.evaluate(() => (window as unknown as { __story: { journal: { entries: unknown[] } } }).__story.journal.entries.length);
  await command(page, { type: 'set_inputs', inputs: { eatSec: { base: 60, spread: 0 } } });
  await takeRole(page, 'role-new-on_foot');
  await expect(page.getByTestId('role-chip')).toContainText('Bạn · Khách · đi bộ');
  await expect(page.getByTestId('guest-checklist').locator('li')).toHaveCount(6);
  await expect(page.getByTestId('guest-checklist').locator('[data-state="current"]')).toHaveAttribute('data-step', 'order');
  await canvasIntoView(page); // the scene only updates its actors while the canvas is on screen
  await expect.poll(() => hook<string>(page, 'm.following'), { timeout: 30_000 }).toMatch(/^P\d+$/);
  // the menu: one dish, eat in, cash
  await page.locator('[data-dish="ref-ca-phe-sua-da"]').first().click();
  await page.getByTestId('guest-eat-in').click();
  await page.getByTestId('guest-pay-cash').click();
  await expect(page.getByText(/Bạn gọi món/).first()).toBeAttached();
  expect(await until(page, async () => (await page.getByTestId('guest-progress').count()) > 0, 3, 40)).toBe(true);
  await expect(page.getByTestId('guest-progress')).toContainText('Đang nấu · bước');
  // the owner (AI) seats the guest; the HUD says which table
  expect(await until(page, visible(page, 'guest-eating'), 10, 80)).toBe(true);
  await expect(page.getByTestId('guest-checklist').locator('[data-state="current"]')).toHaveAttribute('data-step', 'eat');
  await expect(page.getByTestId('guest-leave')).toBeDisabled();
  await page.getByTestId('guest-praise').click();
  expect(await page.getByTestId('guest-praise-lines').locator('button').count()).toBe(4);
  await page.getByTestId('guest-say-vi').click();
  await expect(page.getByText('Ngon quá!').first()).toBeAttached();
  expect(await until(page, async () => !(await page.getByTestId('guest-leave').isDisabled()), 5, 40)).toBe(true);
  await page.getByTestId('guest-leave').click();
  await expect(page.getByTestId('guest-result')).toBeVisible();
  await expect(page.getByTestId('result-wait')).toContainText('Bạn chờ');
  await expect(page.getByTestId('result-score')).toContainText('Hài lòng');
  expect(await page.evaluate(() => (window as unknown as { __story: { journal: { entries: unknown[] } } }).__story.journal.entries.length)).toBe(journalBefore);
  await page.getByTestId('guest-result-close').click();
  await expect(page.getByTestId('guest-result')).toHaveCount(0);
  expect(await hook<string | null>(page, 'm.following')).toBe(null);
  expect(await hook<boolean>(page, 'm.activeCamera.isOrthographicCamera === true')).toBe(true);
  await ctx.close();
});

test('A14: a car guest drives the lane, orders at the speaker, pays at the window and drives off', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await takeRole(page, 'role-new-drive_thru');
  await expect(page.getByTestId('role-chip')).toContainText('Bạn · Khách · ô tô');
  await expect(page.getByTestId('car-strip').locator('li')).toHaveCount(4);
  let ordered = false;
  let paid = false;
  let drove = 0;
  for (let i = 0; i < 150 && (await page.getByTestId('guest-result').count()) === 0; i++) {
    if (await page.getByTestId('car-board').count()) {
      if (!ordered) {
        await page.locator('[data-dish="ref-ca-phe-sua-da"]').first().click();
        await page.getByTestId('car-order').click();
        ordered = true;
      }
    } else if (await page.getByTestId('car-pay').count()) {
      await page.getByTestId('car-pay-card').click();
      paid = true;
    } else if (await page.getByTestId('car-drive').count()) {
      await page.getByTestId('car-drive').click();
      drove += 1;
    }
    await fastForward(page, 6);
    await settle(page, 200);
  }
  await expect(page.getByTestId('guest-result')).toBeVisible();
  expect(ordered && paid).toBe(true);
  expect(drove).toBe(4);
  await page.getByTestId('guest-result-close').click();
  expect(await hook<string | null>(page, 'm.following')).toBe(null);
  await ctx.close();
});

test('A14: a car at a full lane waits at the entry, shows the lane-full card; Thử lại stays refused and Bỏ đi leaves', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await command(page, { type: 'set_inputs', inputs: { laneCapacity: 1 } });
  await feed(page, [0, 1, 2].map((i) => ({ dishId: 'cn-thit-kho', channel: 'drive_thru', at: 3 + i })));
  await fastForward(page, 6);
  await takeRole(page, 'role-new-drive_thru');
  expect(await until(page, visible(page, 'car-lane-full'), 5, 40)).toBe(true);
  await expect(page.getByTestId('car-lane-full')).toContainText('Làn đầy');
  await page.getByTestId('car-retry').click();
  await expect(page.getByTestId('role-toast')).toBeVisible();
  await expect(page.getByTestId('car-lane-full')).toBeVisible();
  await page.getByTestId('car-giveup').click();
  await expect(page.getByTestId('guest-result')).toBeVisible();
  await expect(page.getByTestId('guest-result')).toContainText('Bạn đã rời quán');
  await ctx.close();
});

test('A15: an idle walk-in guest and an idle car guest are moved on by the AI and the visit ends', async ({ browser }) => {
  const { ctx, page } = await calmPage(browser);
  await command(page, { type: 'set_inputs', inputs: { eatSec: { base: 60, spread: 0 } } });
  await takeRole(page, 'role-new-on_foot');
  await page.getByTestId('role-assist').selectOption('30');
  await expect(page.getByTestId('role-assist-in').first()).toContainText('AI giúp sau');
  expect(await until(page, visible(page, 'guest-result'), 30, 120)).toBe(true);
  await page.getByTestId('guest-result-close').click();
  await takeRole(page, 'role-new-drive_thru');
  await page.getByTestId('role-assist').selectOption('30');
  expect(await until(page, visible(page, 'guest-result'), 30, 120)).toBe(true);
  expect(await snapshot<number>(page, '(s) => s.lane.length')).toBeLessThan(3);
  await ctx.close();
});
