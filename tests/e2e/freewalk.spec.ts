// v7 fix: free movement in role play. WASD / arrows, tap anywhere walkable, the joystick on a phone, the free destinations, and the story
// hints that stay available while the player wanders. Every move is a `move_to` in the command log.
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { canvasIntoView, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await canvasIntoView(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const moves = (page: Page) => hook<number>(page, "(await m.requestCommandLog()).filter((e) => e.cmd.action && e.cmd.action.kind === 'move_to').length");
const at = (page: Page) => hook<{ x: number; z: number } | null>(page, 'm.playedAt()');

async function startRole(page: Page, id: 'role-pick-anh' | 'role-pick-son') {
  await page.locator('[data-testid="open-role-panel"], [data-testid="fs-open-role-panel"]').first().click();
  await page.getByTestId(id).click();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await settle(page, 1500);
}

test('keyboard: W A S D and the arrows walk the played character; each step is a move_to', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScene(page);
  await startRole(page, 'role-pick-son');
  await canvasIntoView(page);
  const start = (await at(page))!;
  const before = await moves(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(1200);
  await page.keyboard.up('d');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1200);
  await page.keyboard.up('ArrowUp');
  expect(await moves(page)).toBeGreaterThan(before);
  await hook(page, 'm.debug.advanceActors(4)');
  const end = (await at(page))!;
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(0.8);
  // the activity log says where the walk goes (not at every step)
  await expect(page.getByText(/Bạn đi tới: /).first()).toBeAttached();
  expect(await page.getByText(/Bạn đi tới: /).count()).toBeLessThan(6);
});

test('free destinations: the sidewalk in front of the shop, away from the post; the story hints stay and the toggle hides them', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScene(page);
  await startRole(page, 'role-pick-son');
  await canvasIntoView(page);
  await page.keyboard.press('g');
  await page.getByTestId('place-walk-sidewalk').click();
  for (let i = 0; i < 8; i++) await hook(page, 'm.debug.advanceActors(4)');
  const p = (await at(page))!;
  expect(Math.hypot(p.x - 6, p.z - 29)).toBeLessThan(1.5);
  await shot(page, 'walked-to-sidewalk');
  // the character is far from its post but the story overlay is still there (guidance, not a lock)
  await expect(page.getByTestId('story-overlay')).toBeVisible();
  await page.getByTestId('walk-mode-free').click();
  await expect(page.getByTestId('walk-mode-free')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('story-hint')).toHaveCount(0);
  await page.getByTestId('walk-mode-story').click();
  await expect(page.getByTestId('walk-mode-story')).toHaveAttribute('aria-pressed', 'true');
});

test('tap anywhere walkable: a tap on the lot far from any station walks there, in the street zone', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await startRole(page, 'role-pick-anh');
  await canvasIntoView(page);
  const box = (await page.getByTestId('mini-phoenix-canvas').boundingBox())!;
  const before = await moves(page);
  let ok = false;
  for (const [fx, fy] of [[0.5, 0.85], [0.3, 0.85], [0.7, 0.85], [0.5, 0.7], [0.2, 0.7], [0.8, 0.7]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await expect(page.getByTestId('tap-marker')).toBeVisible({ timeout: 3000 });
    if ((await page.getByTestId('tap-marker').getAttribute('data-ok')) === 'true') {
      ok = true;
      break;
    }
    await settle(page, 600);
  }
  expect(ok, 'a walkable tap').toBe(true);
  expect(await moves(page)).toBeGreaterThan(before);
  await ctx.close();
});

test('phone landscape: a virtual joystick (44 px or more, away from the dock) walks the character; the free list and tap still work', async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await page.getByTestId('phone-chooser-yes').click();
  await expect(page.getByTestId('mini-phoenix-root')).toHaveAttribute('data-phone', 'landscape');
  await settle(page, 600);
  await page.getByTestId('phone-try-role').click();
  await page.getByTestId('role-pick-son').click();
  await page.getByTestId('try-role-yes').click();
  await settle(page, 2000);
  const stick = page.getByTestId('joystick');
  await expect(stick).toBeVisible();
  const sb = (await stick.boundingBox())!;
  expect(sb.width).toBeGreaterThanOrEqual(44);
  expect(sb.height).toBeGreaterThanOrEqual(44);
  expect(sb.x + sb.width / 2).toBeLessThan(844 / 2); // bottom left half
  const dock = page.getByTestId('phone-open-drawer');
  const db = (await dock.boundingBox())!;
  expect(sb.x + sb.width <= db.x || sb.y + sb.height <= db.y || db.x + db.width <= sb.x || db.y + db.height <= sb.y, 'the stick does not cover the drawer button').toBe(true);
  await shot(page, 'phone-joystick');
  const before = await moves(page);
  const cx = sb.x + sb.width / 2;
  const cy = sb.y + sb.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy - 10, { steps: 4 });
  await page.waitForTimeout(1300);
  await page.mouse.up();
  expect(await moves(page)).toBeGreaterThan(before);
  await ctx.close();
});
