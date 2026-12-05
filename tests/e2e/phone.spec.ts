// v6 11, M16: phone mode. A30 chooser + landscape on a Galaxy A73, A31 iPhone 17 rotate prompt / CSS rotation with a tap on a
// character, A32 the minimal HUD per view and role (bounding boxes), A33 the role drawer and the live log.
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const A73 = { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true } as const;
const IPHONE = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } as const;
const root = (p: Page) => p.getByTestId('mini-phoenix-root');

const stubLock = (ok: boolean) => () => {
  const o = { lock: () => (ok ? Promise.resolve() : Promise.reject(new DOMException('not supported', 'NotSupportedError'))), unlock: () => undefined };
  Object.defineProperty(screen, 'orientation', { value: o, configurable: true });
};
const stubNoFullscreen = () => {
  Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('denied'));
};

async function phonePage(browser: Browser, profile: typeof A73 | typeof IPHONE, setup: Array<() => void> = []) {
  const ctx = await browser.newContext(profile);
  const page = await ctx.newPage();
  for (const s of setup) await page.addInitScript(s);
  return { ctx, page };
}

async function enterPhone(page: Page) {
  await openScene(page, 'opening=skip', { phoneMode: null });
  await expect(page.getByTestId('phone-chooser')).toBeVisible();
  await page.getByTestId('phone-chooser-yes').click();
}

/** Canvas-local head position of an actor mapped to client coordinates (the root may be rotated 90 degrees). */
async function clientOf(page: Page, id: string) {
  return page.evaluate((who) => {
    const m = (window as unknown as { __miniPhoenix: { activeCamera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } }; debug: { locate(id: string): { x: number; z: number } | null } } }).__miniPhoenix;
    const at = m.debug.locate(who)!;
    const mul = (e: number[], p: number[]) => [0, 1, 2, 3].map((r) => e[r] * p[0] + e[4 + r] * p[1] + e[8 + r] * p[2] + e[12 + r] * p[3]);
    const c = mul(m.activeCamera.projectionMatrix.elements, mul(m.activeCamera.matrixWorldInverse.elements, [at.x, 1.0, at.z, 1]));
    const canvas = document.querySelector('[data-testid="mini-phoenix-canvas"]') as HTMLElement;
    const lx = (c[0] / c[3] * 0.5 + 0.5) * canvas.clientWidth;
    const ly = (-c[1] / c[3] * 0.5 + 0.5) * canvas.clientHeight;
    const r = canvas.getBoundingClientRect();
    const rotated = document.querySelector('[data-testid="mini-phoenix-root"]')!.getAttribute('data-phone') === 'rotated';
    return rotated ? { x: r.right - ly, y: r.top + lx } : { x: r.left + lx, y: r.top + ly };
  }, id);
}

/** Every visible HUD control: >= 44 px hit area, none inside the central 60 % box of the viewport (v6 11.4). */
async function expectMinimalHud(page: Page, allowInCentre: string[] = []) {
  const vp = page.viewportSize()!;
  const centre = { x0: vp.width * 0.2, x1: vp.width * 0.8, y0: vp.height * 0.2, y1: vp.height * 0.8 };
  const items = await page.getByTestId('phone-hud').locator('button, [data-testid="phone-clock"], [data-testid="role-chip"], [data-testid="phone-checklist"]').all();
  expect(items.length).toBeGreaterThan(2);
  for (const el of items) {
    if (!(await el.isVisible())) continue;
    const id = (await el.getAttribute('data-testid')) ?? '';
    if (allowInCentre.some((a) => id.startsWith(a))) continue;
    // a drawer or a dialog may sit in the centre; the HUD clusters may not
    if ((await el.evaluate((n) => n.closest('[data-testid="phone-drawer"], [data-testid="phone-menu"], [data-testid="phone-camera-list"], [data-testid="rotate-prompt"]') !== null))) continue;
    const b = (await el.boundingBox())!;
    const intersects = b.x < centre.x1 && b.x + b.width > centre.x0 && b.y < centre.y1 && b.y + b.height > centre.y0;
    expect(intersects, `${id} at ${JSON.stringify(b)} intersects the central box`).toBe(false);
    if ((await el.evaluate((n) => n.tagName)) === 'BUTTON') {
      expect(b.width, `${id} width`).toBeGreaterThanOrEqual(43.5);
      expect(b.height, `${id} height`).toBeGreaterThanOrEqual(43.5);
    }
  }
}

async function playRole(page: Page, id: 'anh' | 'son') {
  await page.getByTestId('phone-try-role').click();
  await page.getByTestId(`role-pick-${id}`).click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
}

test('A30: A73 landscape, the chooser appears, phone mode locks landscape in full screen on the root', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await expect(root(page)).toHaveAttribute('data-phone', 'landscape');
  expect(await page.evaluate(() => document.fullscreenElement?.getAttribute('data-testid'))).toBe('mini-phoenix-root');
  await expect(page.getByTestId('phone-chooser')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mini_phoenix_prefs_v1') ?? '{}').phoneMode)).toBe('on');
  await settle(page, 800);
  await shot(page, 'phone-a73-landscape-overview');
  await ctx.close();
});

test('the chooser never appears on a desktop viewport; Giả lập điện thoại in Cài đặt turns phone mode on', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page, 'opening=skip', { phoneMode: null });
  await expect(page.getByTestId('phone-chooser')).toHaveCount(0);
  await expect(page.getByTestId('phone-toggle')).toHaveCount(0);
  await page.getByTestId('open-settings').click();
  await page.getByLabel('Giả lập điện thoại').click();
  await expect(root(page)).toHaveAttribute('data-phone', /landscape|portrait|rotated/);
  await page.getByTestId('phone-menu-button').click();
  await page.getByTestId('phone-exit').click();
  await expect(root(page)).toHaveAttribute('data-phone', 'off');
  await ctx.close();
});

test('A31: iPhone 17, fill mode and the rotate prompt; Xoay giúp tôi rotates, a tap on Sơn opens the try-role dialog', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, IPHONE, [stubLock(false), stubNoFullscreen]);
  await enterPhone(page);
  await expect(root(page)).toHaveAttribute('data-fullscreen', 'fill');
  await expect(page.getByTestId('rotate-prompt')).toBeVisible();
  await expect(page.getByTestId('rotate-prompt')).toContainText('Xoay ngang điện thoại để chơi');
  await expect(root(page)).toHaveAttribute('data-phone', 'portrait');
  await shot(page, 'phone-iphone-rotate-prompt');
  await page.getByTestId('rotate-for-me').click();
  await expect(root(page)).toHaveAttribute('data-phone', 'rotated');
  await expect(page.getByTestId('rotate-prompt')).toHaveCount(0);
  // the root is laid out 874 x 402 and turned: its bounding box fills the portrait viewport
  const box = (await root(page).boundingBox())!;
  expect(Math.abs(box.width - 402)).toBeLessThanOrEqual(2);
  expect(Math.abs(box.height - 874)).toBeLessThanOrEqual(2);
  const size = await page.getByTestId('mini-phoenix-canvas').evaluate((n) => [(n as HTMLElement).offsetWidth, (n as HTMLElement).offsetHeight]);
  expect(size[0]).toBeGreaterThan(size[1]);
  await fastForward(page, 600);
  await settle(page, 1500);
  await shot(page, 'phone-iphone-rotated-overview');
  const p = await clientOf(page, 'son');
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('try-role-dialog')).toBeVisible();
  await expect(page.getByTestId('try-role-dialog').getByRole('heading')).toContainText('Sơn');
  await ctx.close();
});

test('A31: Chơi dọc gives the minimal HUD in portrait; turning the phone sideways hides the prompt', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, IPHONE, [stubLock(false), stubNoFullscreen]);
  await enterPhone(page);
  await page.getByTestId('play-upright').click();
  await expect(root(page)).toHaveAttribute('data-phone', 'portrait');
  await expect(page.getByTestId('rotate-prompt')).toHaveCount(0);
  await expect(page.getByTestId('phone-hud')).toHaveAttribute('data-layout', 'portrait');
  await shot(page, 'phone-iphone-portrait-upright');
  await page.setViewportSize({ width: 874, height: 402 });
  await expect(root(page)).toHaveAttribute('data-phone', 'landscape');
  await ctx.close();
});

test('A32: overview and interior view show only the corner clusters', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await expect(page.getByTestId('phone-hud')).toBeVisible();
  await expectMinimalHud(page);
  for (const id of ['phone-menu-button', 'phone-clock', 'phone-try-role', 'phone-camera', 'phone-interior']) await expect(page.getByTestId(id)).toBeVisible();
  // nothing of the normal layout is on screen
  await expect(page.getByTestId('fs-topbar')).toHaveCount(0);
  await expect(page.getByTestId('fs-bottombar')).toHaveCount(0);
  await page.getByTestId('phone-interior').click();
  await expect(page.getByTestId('phone-interior')).toContainText('Ra ngoài');
  await settle(page, 1200);
  await expectMinimalHud(page);
  await shot(page, 'phone-a73-interior');
  await ctx.close();
});

test('A32: the ≡ menu holds everything phone mode hides; the camera button cycles and a long press opens the list', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await page.getByTestId('phone-menu-button').click();
  const menu = page.getByTestId('phone-menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId('phone-exit')).toContainText('Thoát chế độ điện thoại');
  for (const name of ['Nhật ký', 'Cài đặt']) await expect(menu.getByRole('button', { name })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Theo dõi bếp' })).toBeVisible();
  await shot(page, 'phone-a73-menu');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('phone-menu-button')).toBeFocused();
  // tap cycles the camera presets
  await page.getByTestId('phone-camera').click();
  await expect(page.getByTestId('phone-camera')).toHaveAttribute('aria-label', /Theo dõi bếp/);
  // long press = list
  const cam = (await page.getByTestId('phone-camera').boundingBox())!;
  await page.mouse.move(cam.x + 20, cam.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await expect(page.getByTestId('phone-camera-list')).toBeVisible();
  await ctx.close();
});

test('A32 + A33: the cook has a thumb dock and a drawer for the cards; the log stays mounted and live', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await fastForward(page, 600);
  await settle(page, 1000);
  await playRole(page, 'anh');
  await expect(page.getByTestId('phone-open-drawer')).toBeVisible();
  await expect(page.getByTestId('phone-drawer')).toHaveCount(0); // closed by default
  await expectMinimalHud(page, ['phone-toast']);
  for (const id of ['role-exit', 'phone-speed', 'phone-clock']) await expect(page.getByTestId(id)).toBeVisible();
  const log = root(page).getByRole('log');
  await expect(log).toBeAttached();
  await expect(log).toHaveAttribute('aria-live', 'polite');
  await shot(page, 'phone-a73-cook');
  // the drawer: focus moves in, 40 % wide, ✕ closes and focus returns to the opener
  const opener = page.getByTestId('phone-open-drawer');
  await opener.focus();
  await opener.click();
  const drawer = page.getByTestId('phone-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId('role-sheet')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.closest('[data-testid="phone-drawer"]') !== null)).toBe(true);
  const w = (await drawer.boundingBox())!.width;
  expect(w).toBeLessThanOrEqual(915 * 0.48);
  await shot(page, 'phone-a73-cook-drawer');
  await drawer.getByTestId('phone-drawer-close').click();
  await expect(drawer).toHaveCount(0);
  await expect(opener).toBeFocused();
  // Escape closes it too
  await opener.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  // the speed chip: a tap cycles 4 / 8 / 15, a long press pauses
  const chip = page.getByTestId('phone-speed');
  const before = await chip.textContent();
  await chip.click();
  expect(await chip.textContent()).not.toBe(before);
  const b = (await chip.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await expect(chip).toContainText('Tạm dừng');
  await ctx.close();
});

test('A32: cashier, owner, walk-in guest and car guest keep to the corners', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await fastForward(page, 600);
  await settle(page, 1000);
  await playRole(page, 'son');
  await expectMinimalHud(page);
  await shot(page, 'phone-a73-cashier');
  // regression: the cashier's camera used to sit inside the ceiling beam of the indoor menu board (a blank ink-coloured screen);
  // the beam and board are collision proxies now, so the camera stays on the counter side of the board's marker
  const board = (JSON.parse(readFileSync('public/models/spots.json', 'utf8')) as { spots: Record<string, { pos: number[] }> }).spots.SPOT_menu_indoor;
  const cam = await page.evaluate(() => (window as unknown as { __miniPhoenix: { debug: { followState(): { pos: number[] } | null } } }).__miniPhoenix.debug.followState());
  expect(cam!.pos[2]).toBeGreaterThan(board.pos[2] + 0.05);
  await page.getByTestId('role-exit').click();
  await expect(page.getByTestId('phone-try-role')).toBeVisible();
  // the walk-in guest and the car guest are made from the Thử vai list
  for (const [which, name] of [['on_foot', 'walk'], ['drive_thru', 'car']] as const) {
    await page.getByTestId('phone-try-role').click();
    await page.getByTestId(`role-new-${which}`).click();
    await page.getByTestId('try-role-yes').click();
    await expect(page.getByTestId('role-exit')).toBeVisible();
    await settle(page, 1500);
    await expectMinimalHud(page);
    await shot(page, `phone-a73-${name}`);
    await page.getByTestId('role-exit').click();
    await expect(page.getByTestId('phone-try-role')).toBeVisible();
  }
  await ctx.close();
});

test('A32: the owner role (after the swap) keeps to the corners', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await page.getByTestId('phone-try-role').click();
  await page.getByTestId('role-swap-now').click();
  await expect(page.getByTestId('try-role-dialog')).toBeVisible({ timeout: 240_000 });
  await page.getByTestId('try-role-yes').click();
  await expect(page.getByTestId('role-exit')).toBeVisible();
  await expectMinimalHud(page);
  await shot(page, 'phone-a73-owner');
  await page.getByTestId('phone-open-drawer').click();
  await expect(page.getByTestId('table-picker')).toBeVisible();
  await ctx.close();
});

test('diacritics and the English toggle render in the phone dock area', async ({ browser }) => {
  const { ctx, page } = await phonePage(browser, A73, [stubLock(true)]);
  await enterPhone(page);
  await expect(page.getByTestId('phone-try-role')).toContainText('Thử vai');
  await page.getByTestId('phone-menu-button').click();
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByTestId('phone-exit')).toContainText('Leave phone mode');
  await hook(page, 'true');
  await ctx.close();
});
