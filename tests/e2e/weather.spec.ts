// v6.1 7, M23: the weather chip and panel, the modes and what they send to the sim, the offline fallback and the phone chip.
import { expect, test, type Page } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const OPEN_METEO = '**/api.open-meteo.com/**';
const forecast = (tempF: number, code: number) => ({
  current: { temperature_2m: tempF, relative_humidity_2m: 12, wind_speed_10m: 6, weather_code: code },
  daily: { time: ['2026-12-03', '2026-12-04', '2026-12-05'], temperature_2m_max: [tempF + 4, tempF, tempF], temperature_2m_min: [tempF - 18, tempF - 18, tempF - 18], precipitation_probability_max: [0, 0, 0], weather_code: [code, code, code] },
});
const weatherCommands = (page: Page) =>
  hook<{ cmd: { type: string; weather?: { kind: string; id?: string; season?: string } } }[]>(page, 'await m.requestCommandLog()').then((log) => log.map((e) => e.cmd).filter((c) => c.type === 'set_weather'));

test('A62: live mode sends one live observation; the chip reads the state and the source in Vietnamese and English', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route(OPEN_METEO, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(forecast(108, 0)) }));
  await openScene(page, 'opening=skip', { weather: 'live' });
  const chip = page.getByTestId('weather-chip');
  await expect.poll(async () => (await weatherCommands(page)).length, { timeout: 120_000 }).toBe(1);
  await fastForward(page, 400); // the change ramps over five game minutes
  await expect(chip).toHaveAttribute('data-weather', 'hot', { timeout: 120_000 });
  await expect(chip).toHaveAttribute('aria-label', /Thời tiết: Nắng gắt, 42 độ C, Thật/);
  await expect(chip).toContainText('Nắng gắt');
  const cmds = await weatherCommands(page);
  expect(cmds.length).toBe(1);
  expect(cmds[0].weather?.kind).toBe('live');
});

test('A62: each panel mode sends one set_weather and the pick changes the chip', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route(OPEN_METEO, (r) => r.abort());
  await openScene(page, 'opening=skip', { weather: 'clear' });
  await page.getByTestId('weather-chip').click();
  const panel = page.getByTestId('weather-panel');
  await expect(panel).toBeVisible();
  await page.getByTestId('weather-mode').selectOption('pick');
  await page.getByTestId('weather-pick').selectOption('monsoon');
  await fastForward(page, 120);
  await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-weather', 'monsoon', { timeout: 60_000 });
  await expect(page.getByTestId('weather-effects')).toContainText('Hiên ngoài tạm đóng');
  await page.getByTestId('weather-mode').selectOption('seasonal');
  await settle(page, 500);
  const cmds = await weatherCommands(page);
  expect(cmds.map((c) => c.weather?.kind)).toEqual(['fixed', 'fixed', 'seasonal']); // the first is the pick's default (clear), then the monsoon
  expect(cmds[1].weather?.id).toBe('monsoon');
  await page.getByTestId('weather-unit').selectOption('F');
  await expect(page.getByTestId('weather-chip')).toContainText('°F');
});

test('A62: no weather data leaves clear, shows the fallback line and raises no error', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(OPEN_METEO, (r) => r.abort());
  await openScene(page, 'opening=skip', { weather: 'live' });
  await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-weather', 'clear');
  await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-badge', 'fallback');
  await page.getByTestId('weather-chip').click();
  await expect(page.getByTestId('weather-fallback')).toContainText('Không lấy được thời tiết');
  expect((await weatherCommands(page)).length).toBe(0);
  expect(errors).toEqual([]);
});

test('A62: phone landscape shows the icon and the temperature beside the clock, and the panel opens as a sheet', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.route(OPEN_METEO, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(forecast(61, 3)) }));
  await openScene(page, 'opening=skip', { weather: 'live', phoneMode: null, clock: false });
  await page.getByTestId('phone-chooser-yes').click();
  const chip = page.getByTestId('phone-weather');
  await expect(chip).toBeVisible({ timeout: 120_000 });
  const box = (await chip.boundingBox())!;
  // nothing inside the central 60 % of the view
  expect(box.y + box.height).toBeLessThan(390 * 0.2);
  await chip.tap();
  await expect(page.getByTestId('weather-panel')).toBeVisible();
  await ctx.close();
});
