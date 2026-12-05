// M21: Loan Anh & Sơn moments and the end of the day. A moment shows as a bubble and a log line in the story shop; the played
// person answers on the card; at closing they hug, kiss on the cheek, the lights go off, they walk home and the day-end card
// offers a new day (A56). Everything is also available without motion (four cuts) and in phone landscape.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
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

async function playLoanAnh(page: Page, phone: boolean) {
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
}

/** The rest moment becomes easy to trigger: a short busy stretch and no limit on the backlog (the numbers are the only thing changed). */
async function easyRest(page: Page) {
  const moments = structuredClone(DEFAULT_SIM_INPUTS.couple.moments);
  Object.assign(moments.rest, { busyShare: 0, backlogMax: 99, cooldownSec: 0, busyStretchSec: 120 });
  await hook(page, `m.command({ type: 'set_inputs', inputs: { couple: { moments: ${JSON.stringify(moments)}, minGapSec: 0 } } })`);
}

/** Closes the shop and runs game time until the closing beat starts (or the played person's card is up). */
async function closeAndWait(page: Page, until: () => Promise<boolean>) {
  await hook(page, "m.command({ type: 'close_shop' })");
  for (let i = 0; i < 60; i++) {
    await fastForward(page, 120);
    await settle(page, 400);
    if (await until()) return;
  }
  throw new Error('the closing moment never came');
}

const phase = (page: Page) => hook<string>(page, 'm.closingState().phase');

test('M21 A49: the story shop shows a couple bubble and its log line', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  let seen = false;
  for (let i = 0; i < 40 && !seen; i++) {
    await fastForward(page, 60);
    await settle(page, 500);
    seen = (await page.locator('.mp-bubble[data-kind="couple"]').count()) > 0;
  }
  expect(seen, 'a couple bubble appears within 40 game minutes').toBe(true);
  await shot(page, 'desktop-couple-bubble');
  await expect(page.getByRole('log').first()).toContainText(/(Sơn|Loan Anh): “/);
  await ctx.close();
});

test('M21 A50: playing Loan Anh, Sơn offers a rest; accepting with a reply starts the breather and the status shows', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await playLoanAnh(page, false);
  await page.getByTestId('role-assist').selectOption('30');
  await easyRest(page);
  const card = page.getByTestId('moment-card');
  for (let i = 0; i < 40 && !(await card.count()); i++) {
    await fastForward(page, 30);
    await settle(page, 400);
  }
  await expect(card).toBeVisible();
  await expect(page.getByTestId('moment-speech')).toBeVisible();
  await shot(page, 'desktop-moment-card');
  expect(await hook<string>(page, 'm.debug.snapshot.couple.open.kind')).toBe('rest');
  await page.getByTestId('moment-reply').first().click();
  await expect(page.getByTestId('rest-status')).toBeVisible();
  expect(await hook<unknown>(page, 'm.debug.snapshot.couple.rest')).not.toBeNull();
  await shot(page, 'desktop-rest-status');
  // the counter runs down and the breather ends by itself
  await fastForward(page, 200);
  await settle(page, 800);
  await expect(page.getByTestId('rest-status')).toHaveCount(0);
  await ctx.close();
});

test('M21 A50 (phone): the moment is a small chip above the dock, never more than 46 % of the width', async ({ browser }) => {
  const ctx = await browser.newContext({ ...A73, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-phone', 'landscape');
  await settle(page, 600);
  await playLoanAnh(page, true);
  await easyRest(page);
  const card = page.getByTestId('moment-card');
  for (let i = 0; i < 40 && !(await card.count()); i++) {
    await fastForward(page, 30);
    await settle(page, 400);
  }
  await expect(card).toBeVisible();
  const vp = page.viewportSize()!;
  const box = (await card.boundingBox())!;
  expect(box.width / vp.width).toBeLessThanOrEqual(0.46);
  expect(box.height / vp.height, 'a chip, not a panel').toBeLessThanOrEqual(0.4);
  expect(box.x).toBeLessThan(vp.width / 2);
  await shot(page, 'phone-moment-chip');
  await page.getByTestId('moment-reply').first().tap();
  await expect(page.getByTestId('rest-status')).toBeVisible();
  await ctx.close();
});

test('M21 A56: nobody played, normal motion: hug, cheek kiss, lights off, walk, porch light, the day-end card within 20 s of beat time', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await closeAndWait(page, async () => (await phase(page)) !== 'off');
  // the phases entered are recorded by the beat itself (sampling at 1 fps would miss the short ones)
  type St = { phase: string; total: number; minLights: number; porch: boolean; reduced: boolean; seen: string[] };
  let st = await hook<St>(page, 'm.closingState()');
  for (let i = 0; i < 400 && st.phase !== 'card'; i++) {
    expect(st.total).toBeLessThanOrEqual(20.6);
    await hook(page, 'm.debug.advanceClosing(0.5)');
    st = await hook<St>(page, 'm.closingState()');
  }
  const seen = st.seen;
  const lastLights = st.minLights;
  expect(seen).toEqual(expect.arrayContaining(['gather', 'talk', 'hug', 'kiss', 'lights', 'walk', 'fade', 'card']));
  expect(seen.indexOf('hug')).toBeLessThan(seen.indexOf('kiss'));
  expect(seen.indexOf('kiss')).toBeLessThan(seen.indexOf('walk'));
  expect(lastLights, 'the shop glow is off').toBeLessThanOrEqual(0.01);
  expect(await hook<boolean>(page, 'm.closingState().porch'), 'the porch light is on').toBe(true);
  await expect(page.getByTestId('day-end-card')).toBeVisible();
  await shot(page, 'desktop-day-end-card');
  await expect(page.getByRole('log').first()).toContainText(/ôm|hug/i);
  // a new day starts the shop again
  await page.getByTestId('day-end-new').click();
  await expect(page.getByTestId('day-end-card')).toHaveCount(0);
  expect(await phase(page)).toBe('off');
  await ctx.close();
});

test('M21 A56: Skip goes straight to the card', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await closeAndWait(page, async () => (await phase(page)) !== 'off');
  await page.getByTestId('closing-skip').click();
  await expect(page.getByTestId('day-end-card')).toBeVisible();
  await page.getByTestId('day-end-stay').click();
  await expect(page.getByTestId('day-end-card')).toHaveCount(0);
  await ctx.close();
});

test('M21 A56: reduced motion is four cuts: hug, cheek kiss, dark exterior, lit porch; no easing and no fade animation', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await closeAndWait(page, async () => (await phase(page)) !== 'off');
  expect(await hook<boolean>(page, 'm.closingState().reduced')).toBe(true);
  for (let i = 0; i < 200 && (await phase(page)) !== 'card'; i++) {
    expect(await hook<boolean>(page, 'm.debug.views.transitioning'), 'no camera easing').toBe(false);
    expect(await page.locator('.mp-closing-fade').count(), 'no fade animation class').toBe(0);
    await hook(page, 'm.debug.advanceClosing(0.5)');
  }
  const seen = await hook<string[]>(page, 'm.closingState().seen');
  expect(seen).toEqual(expect.arrayContaining(['hug', 'kiss', 'lights', 'porch', 'card']));
  expect(seen).not.toContain('walk');
  expect(seen).not.toContain('fade');
  await shot(page, 'desktop-closing-reduced-card');
  await expect(page.getByTestId('day-end-card')).toBeVisible();
  await ctx.close();
});

test('M21 A56: played Loan Anh: the closing card waits; Ở lại thêm chút closes it; Về nhà finishes the beat', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await settle(page, 600);
  await playLoanAnh(page, false);
  await closeAndWait(page, async () => (await page.getByTestId('moment-closing-yes').count()) > 0);
  await expect(page.getByTestId('moment-countdown')).toHaveCount(0);
  await shot(page, 'desktop-closing-card');
  expect(await phase(page), 'nothing happens without the tap').toBe('off');
  await fastForward(page, 120);
  await settle(page, 500);
  expect(await phase(page)).toBe('off');
  await page.getByTestId('moment-closing-no').click();
  await expect(page.getByTestId('moment-closing-yes')).toHaveCount(0);
  await expect(page.getByTestId('moment-go-home')).toBeVisible();
  await page.getByTestId('moment-go-home').click();
  await expect.poll(() => phase(page), { timeout: 20_000 }).not.toBe('off');
  for (let i = 0; i < 200 && (await phase(page)) !== 'card'; i++) await hook(page, 'm.debug.advanceClosing(0.5)');
  await expect(page.getByTestId('day-end-card')).toBeVisible();
  await ctx.close();
});

test('M21 A56 (phone): the closing in landscape: the skip link and the day-end card fit and stay tappable', async ({ browser }) => {
  const ctx = await browser.newContext({ ...A73, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-phone', 'landscape');
  await settle(page, 600);
  await closeAndWait(page, async () => (await phase(page)) !== 'off');
  await expect(page.getByTestId('closing-skip')).toBeVisible();
  await shot(page, 'phone-closing');
  await page.getByTestId('closing-skip').tap();
  const card = page.getByTestId('day-end-card');
  await expect(card).toBeVisible();
  const vp = page.viewportSize()!;
  const box = (await card.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  expect(box.width).toBeLessThanOrEqual(vp.width);
  await shot(page, 'phone-day-end-card');
  await ctx.close();
});
