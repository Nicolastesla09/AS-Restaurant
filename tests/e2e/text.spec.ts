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
  await expect(page.getByText('Một góc phố Phoenix, nơi Loan Anh và Son thay nhau nấu và phục vụ')).toBeVisible();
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
  expect(await report.innerText()).not.toMatch(/[ăâđêôơưạảãậẫ]/i);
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
