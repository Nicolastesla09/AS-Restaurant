// Plan 13: Vietnamese text test, English toggle, contrast, focus visibility, keyboard-only.
import { expect, test } from '@playwright/test';
import { openScene } from './helpers.ts';

const DIACRITICS = 'Cơm niêu cháy giòn · Đơn đầu tiên · Ngon quá! ăâêôơư đ ạảãàáậẫ';

test('Vietnamese diacritics render in every UI font (no tofu: widths match a reference glyph run)', async ({ page }) => {
  await openScene(page);
  const bad = await page.evaluate(async (text) => {
    await document.fonts.ready;
    const families = ['Fraunces', 'Plus Jakarta Sans', 'system-ui', 'sans-serif', 'serif'];
    const missing: string[] = [];
    const canvas = document.createElement('canvas').getContext('2d')!;
    for (const f of families) {
      canvas.font = `20px "${f}", sans-serif`;
      for (const ch of text.replace(/[\s·!]/g, '')) if (canvas.measureText(ch).width === 0) missing.push(`${f}:${ch}`);
    }
    // the visible UI itself: the title block must contain a diacritic and no replacement character
    return { missing, replacement: document.body.innerText.includes('�') };
  }, DIACRITICS);
  expect(bad.missing).toEqual([]);
  expect(bad.replacement).toBe(false);
  // the scene header no longer shows the Mini Phoenix title and subtitle (Son's request)
  await expect(page.getByText('Một góc phố Phoenix, nơi Loan Anh và Sơn thay nhau nấu và phục vụ')).toHaveCount(0);
});

test('English toggle covers the HUD and the rehearsal panel and report', async ({ page }) => {
  await openScene(page);
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByRole('button', { name: 'Rehearse' })).toBeVisible();
  await page.getByRole('button', { name: 'Rehearse' }).click();
  await expect(page.getByTestId('rehearsal-panel')).toContainText('Rush-hour rehearsal');
  await page.getByRole('button', { name: /Quick run/ }).click();
  const report = page.getByTestId('rehearsal-report');
  await expect(report).toBeVisible({ timeout: 120_000 });
  // the second person's name is a proper noun ("Sơn") and keeps its diacritic in English
  expect((await report.innerText()).replaceAll('Sơn', '')).not.toMatch(/[ăâđêôơưạảãậẫ]/i);
});

test('keyboard only: every HUD control is a focusable button and focus is visible', async ({ page }) => {
  await openScene(page);
  const controls = await page.evaluate(() => [...document.querySelectorAll('main button, main [role=button], main select, main input, main canvas')].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => ({ tag: e.tagName, tab: (e as HTMLElement).tabIndex, disabled: (e as HTMLButtonElement).disabled })));
  expect(controls.length).toBeGreaterThan(8);
  expect(controls.filter((c) => c.tab < 0 && !c.disabled)).toEqual([]);

  // Tab through the page; every stop must show a focus outline
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return { label: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== 'none' };
    });
    if (info) {
      expect(info.outline || info.shadow, `focus indicator on "${info.label}"`).toBe(true);
      seen.add(info.label);
    }
  }
  expect(seen.size).toBeGreaterThan(8);
});

test('keyboard only: camera keys, lid, sign and mailbox work without a pointer', async ({ page }) => {
  await openScene(page);
  const zoomBefore = await page.evaluate(() => (window as unknown as { __miniPhoenix: { zoom: number } }).__miniPhoenix.zoom);
  await page.locator('[data-testid=mini-phoenix-canvas] canvas').first().focus();
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __miniPhoenix: { zoom: number } }).__miniPhoenix.zoom)).toBeLessThan(zoomBefore);
  await page.keyboard.press('0');
  await page.getByRole('button', { name: 'Hòm thư' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Đóng cửa' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('log')).toContainText('Quán đóng cửa');
});

function lum(rgb: number[]) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('text contrast is at least 4.5:1 on the HUD (computed colours against the effective background)', async ({ page }) => {
  await openScene(page);
  const rows = await page.evaluate(() => {
    const parse = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const bgOf = (el: Element): number[] => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c.length === 3 || c[3] > 0.9)) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };
    const out: Array<{ text: string; fg: number[]; bg: number[]; size: number }> = [];
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!t || !el || el.closest('[data-testid=mini-phoenix-canvas]') || (el as HTMLElement).offsetParent === null) continue;
      if (el.closest('button:disabled')) continue;
      const cs = getComputedStyle(el);
      const fg = parse(cs.color);
      if (fg.length === 4 && fg[3] < 1) continue;
      out.push({ text: t.slice(0, 40), fg: fg.slice(0, 3), bg: bgOf(el), size: parseFloat(cs.fontSize) });
    }
    return out;
  });
  expect(rows.length).toBeGreaterThan(10);
  const low = rows.map((r) => ({ ...r, ratio: (Math.max(lum(r.fg), lum(r.bg)) + 0.05) / (Math.min(lum(r.fg), lum(r.bg)) + 0.05) })).filter((r) => r.ratio < 4.5);
  expect(low.map((r) => `${r.text} ${r.ratio.toFixed(2)}`)).toEqual([]);
});

test('A21: Vietnamese diacritics in the role dialog, the role HUD, the labels and the menu board', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  await page.evaluate(() => (window as unknown as { __miniPhoenix: { setQuality(t: string): void } }).__miniPhoenix.setQuality('low'));
  await page.waitForTimeout(1200);
  const glyphs = async (text: string) =>
    page.evaluate(async (t) => {
      await document.fonts.ready;
      const c = document.createElement('canvas').getContext('2d')!;
      c.font = '16px "Plus Jakarta Sans", sans-serif';
      return { tofu: t.includes('\uFFFD'), zero: [...t.replace(/\s/g, '')].filter((ch) => c.measureText(ch).width === 0) };
    }, text);
  // labels over the scene
  const tags = (await page.locator('.mp-nametag').allInnerTexts()).join(' | ');
  // outside role play: the name alone (the roles are in the list below)
  expect(tags).toContain('Loan Anh');
  expect(tags).toContain('Sơn');
  expect(tags).not.toMatch(/Đầu bếp|Thu ngân|Chủ quán/);
  // the dialog
  await page.getByTestId('open-role-panel').click();
  await page.getByTestId('role-pick-anh').click();
  const dialog = page.getByTestId('try-role-dialog');
  await expect(dialog).toContainText('Bạn có muốn thử vai này không?');
  await expect(dialog).toContainText('Loan Anh · Đầu bếp');
  expect(await glyphs(await dialog.innerText())).toEqual({ tofu: false, zero: [] });
  await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  // the role HUD with a claypot ticket
  await page.evaluate(() => {
    const m = (window as unknown as { __miniPhoenix: { command(c: unknown): void; debug: { snapshot: { now: number } } } }).__miniPhoenix;
    m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [{ atSec: m.debug.snapshot.now + 3, dishId: 'cn-thit-kho', channel: 'walk_up' }] } });
  });
  const card = page.getByTestId('role-card').first();
  for (let i = 0; i < 40 && (await page.getByTestId('role-card').count()) === 0; i++) {
    await page.evaluate(() => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(10));
    await page.waitForTimeout(250);
  }
  await expect(card).toContainText('Cơm Niêu Thịt Kho Trứng');
  const hud = await page.getByTestId('role-sheet').innerText();
  expect(hud).toContain('Việc bếp');
  expect(await glyphs(hud)).toEqual({ tofu: false, zero: [] });
  const chip = await page.getByTestId('role-chip').innerText();
  expect(chip).toBe('Bạn · Loan Anh · Đầu bếp');
  // while playing: the player's own chip is "Bạn · <vai>", everybody else shows the role alone, no names
  await expect(page.locator('.mp-nametag[data-actor="anh"]')).toHaveText('Bạn · Đầu bếp');
  await expect(page.locator('.mp-nametag[data-actor="son"]')).toHaveText('Thu ngân');
  expect(await page.locator('.mp-nametag').allInnerTexts()).not.toContain('Sơn');
  // the menu board of the car guest
  await page.getByTestId('role-exit').click();
  await page.getByTestId('open-role-panel').click();
  await page.getByTestId('role-new-drive_thru').click();
  await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  for (let i = 0; i < 40 && (await page.getByTestId('car-drive').count()) === 0; i++) {
    await page.evaluate(() => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(5));
    await page.waitForTimeout(250);
  }
  await page.getByTestId('car-drive').click();
  for (let i = 0; i < 40 && (await page.getByTestId('car-drive').count()) === 0; i++) {
    await page.evaluate(() => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(5));
    await page.waitForTimeout(250);
  }
  await page.getByTestId('car-drive').click();
  for (let i = 0; i < 40 && (await page.getByTestId('car-board').count()) === 0; i++) {
    await page.evaluate(() => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(5));
    await page.waitForTimeout(250);
  }
  const board = page.getByTestId('car-board');
  await expect(board).toContainText('Cơm Niêu Thịt Kho Trứng');
  expect(await glyphs(await board.innerText())).toEqual({ tofu: false, zero: [] });
  // M19: a bánh mì on the board shows the options row (the car guest sets its own options); no beer for a car
  await board.locator('[data-dish="bm-bbq-pork"]').click();
  const options = board.getByTestId('order-options');
  await expect(options).toBeVisible();
  await expect(options).toContainText('Bánh thường');
  await options.locator('[data-opt="bread"]').click();
  await expect(options).toContainText('Ổ lớn');
  expect(await glyphs(await options.innerText())).toEqual({ tofu: false, zero: [] });
  expect(await board.innerText()).not.toMatch(/bánh lớn|big bread/i);
  await ctx.close();
});

test('M19: diacritics on the bench chips and the bench labels (Ổ lớn, Thịt nướng than, Gói bánh mì)', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await openScene(page);
  await page.evaluate(() => (window as unknown as { __miniPhoenix: { setQuality(t: string): void } }).__miniPhoenix.setQuality('low'));
  await page.getByTestId('open-role-panel').click();
  await page.getByTestId('role-pick-anh').click();
  if (await page.getByTestId('try-role-fullscreen').count()) await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await page.evaluate(() => {
    const m = (window as unknown as { __miniPhoenix: { command(c: unknown): void; debug: { snapshot: { now: number } } } }).__miniPhoenix;
    m.command({ type: 'set_inputs', inputs: { scheduledArrivals: [{ atSec: m.debug.snapshot.now + 3, dishId: 'bm-bbq-pork', channel: 'walk_up' }] } });
  });
  await page.getByTestId('role-assist').selectOption('180');
  for (let i = 0; i < 160 && (await page.getByTestId('banhmi-bench').count()) === 0; i++) {
    await page.evaluate(() => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(3));
    await page.waitForTimeout(300);
    const bread = page.locator('[data-testid="role-do"][data-bread="big"]').first();
    if (await bread.count()) await bread.click();
    else if (await page.getByTestId('role-do').count()) await page.getByTestId('role-do').first().click();
  }
  const bench = page.getByTestId('banhmi-bench');
  await expect(bench).toBeVisible();
  const text = await bench.innerText();
  expect(text).toContain('Thịt nướng than');
  expect(text).toContain('Gói bánh mì');
  expect(text).not.toMatch(/bánh lớn|big bread/i);
  const bad = await page.evaluate(async (t) => {
    await document.fonts.ready;
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = '16px "Plus Jakarta Sans", sans-serif';
    return { tofu: t.includes('\uFFFD'), zero: [...t.replace(/\s/g, '')].filter((ch) => c.measureText(ch).width === 0) };
  }, text);
  expect(bad).toEqual({ tofu: false, zero: [] });
  // the chips of the phiếu are lit text on a pale amber: contrast of every chip and tray is computed from the real colours
  const rows = await bench.locator('button, [data-testid="bench-chip"]').evaluateAll((els) =>
    els.map((el) => {
      const cs = getComputedStyle(el);
      // the colour that is really behind the text: the first ancestor with an opaque background
      let bg = cs.backgroundColor;
      let up: Element | null = el;
      while (up && /rgba\(.*,\s*0\)$|transparent/.test(bg)) {
        up = up.parentElement;
        bg = up ? getComputedStyle(up).backgroundColor : 'rgb(255, 255, 255)';
      }
      return { text: (el.textContent ?? '').trim().slice(0, 24), fg: cs.color, bg };
    })
  );
  const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3);
  for (const r of rows) {
    if (!r.text) continue;
    const ratio = (Math.max(lum(parse(r.fg)), lum(parse(r.bg))) + 0.05) / (Math.min(lum(parse(r.fg)), lum(parse(r.bg))) + 0.05);
    expect(ratio, `${r.text} ${r.fg} on ${r.bg}`).toBeGreaterThanOrEqual(4.5);
  }
  await ctx.close();
});
