// v7 fix: weather picks must visibly work in real use. No forcing hooks: the player picks through the weather panel, real time passes and the
// picture (pixels of the canvas) is compared before and after. The pick shows within seconds before the shop opens (frozen clock) and
// while it runs, on Saver too, and the live fallback tells the player plainly what happened.
import { expect, test, type Page } from '@playwright/test';
import { openScene } from './helpers.ts';

const OPEN_METEO = '**/api.open-meteo.com/**';

/** Mean red, green and blue of the left `frac` of the canvas (the floating panel sits on the right). */
async function colour(page: Page, frac = 0.45): Promise<{ r: number; g: number; b: number }> {
  const buf = await page.getByTestId('mini-phoenix-canvas').screenshot();
  return page.evaluate(
    async ([b64, f]) => {
      const bin = atob(b64 as string);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const cv = document.createElement('canvas');
      cv.width = Math.floor(bmp.width * (f as number));
      cv.height = bmp.height;
      const ctx = cv.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let r = 0, g = 0, b = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      return { r: r / n, g: g / n, b: b / n };
    },
    [buf.toString('base64'), frac] as const
  );
}
const luma = (c: { r: number; g: number; b: number }) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;

async function pick(page: Page, id: string) {
  await page.getByTestId('weather-chip').click();
  await page.getByTestId('weather-mode').selectOption('pick');
  await page.getByTestId('weather-pick').selectOption(id);
}

async function prepare(page: Page, opts: { quality?: 'saver' | 'low' | 'medium'; open: boolean }) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(OPEN_METEO, (r) => r.abort());
  await openScene(page, opts.open ? 'opening=skip' : 'x=1', { quality: opts.quality ?? 'low', weather: 'clear' });
  await page.getByTestId('mini-phoenix-canvas').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
}

for (const open of [false, true]) {
  test(`snow picked in the panel ${open ? 'during play' : 'before the shop opens'}: chip, white ground and flakes within 8 s of real time`, async ({ page }) => {
    test.setTimeout(240_000);
    await prepare(page, { open });
    const before = await colour(page);
    await pick(page, 'snow');
    await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-weather', 'snow');
    await expect(page.getByTestId('weather-chip')).toContainText(/-1 °C/); // the picked temperature at once, whatever the clock does
    await expect(page.getByTestId('weather-chip')).not.toContainText(/29 °C/);
    await expect.poll(async () => (await colour(page)).b - before.b, { timeout: 8000, intervals: [1000] }).toBeGreaterThan(25);
  });
}

test('snow on Saver: no flakes, but the ground and the sky still change within seconds', async ({ page }) => {
  test.setTimeout(240_000);
  await prepare(page, { quality: 'saver', open: true });
  const before = await colour(page);
  await pick(page, 'snow');
  await expect.poll(async () => (await colour(page)).b - before.b, { timeout: 8000, intervals: [1000] }).toBeGreaterThan(20);
});

for (const [id, dark] of [['monsoon', 12], ['dust', 10]] as const) {
  test(`${id} picked during play darkens the picture within 8 s`, async ({ page }) => {
    test.setTimeout(240_000);
    await prepare(page, { open: true });
    const before = await colour(page);
    await pick(page, id);
    await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-weather', id);
    await expect.poll(async () => luma(before) - luma(await colour(page)), { timeout: 8000, intervals: [1000] }).toBeGreaterThan(dark);
  });
}

test('reduced motion: a pick is a cut (the final look on the next frames)', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await prepare(page, { open: true });
  const before = await colour(page);
  await pick(page, 'snow');
  await expect.poll(async () => (await colour(page)).b - before.b, { timeout: 8000, intervals: [1000] }).toBeGreaterThan(25);
  await ctx.close();
});

test('live weather that cannot be fetched says so plainly and offers the pick list right there', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(OPEN_METEO, (r) => r.abort());
  await openScene(page, 'opening=skip', { weather: 'live' });
  await expect(page.getByTestId('weather-chip')).toContainText('Không có thời tiết thật');
  await page.getByTestId('weather-chip').click();
  const fb = page.getByTestId('weather-fallback');
  await expect(fb).toContainText('Không lấy được thời tiết thật ở đây — chọn hiệu ứng bên dưới');
  await fb.getByTestId('weather-quick-snow').click();
  await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-weather', 'snow');
  await expect(page.getByTestId('weather-chip')).toContainText('Chọn');
});
