import { expect, type Page } from '@playwright/test';

export const FALLBACK_TEXT = 'Thư được giao riêng cho Anh.';
export const FIXED_DATE = '2026-12-03';

/** Opens the app on the Mini Phoenix scene and waits until the sim and the actors are running. */
export async function openScene(page: Page, query = 'opening=skip', opts: { clock?: boolean; quality?: 'auto' | 'saver' | 'low' | 'medium' | 'high'; phoneMode?: 'on' | 'off' | null; weather?: 'clear' | 'live' | 'seasonal' | 'pick'; intro?: boolean } = {}): Promise<void> {
  // Software GL runs far below 30 fps, so the adaptive quality would keep stepping down while a test runs: tests start with the
  // tier the app used to settle on in this browser (Low) unless they ask for another. The preference is read by the app at start.
  const quality = opts.quality ?? 'low';
  // Playwright's 390 px viewport is also its screen, so the app takes it for a phone and would ask the phone-mode question first:
  // tests answer "Giữ như cũ" up front unless they test phone mode (opts.phoneMode: null leaves the question open).
  const phoneMode = opts.phoneMode === undefined ? 'off' : opts.phoneMode;
  // Weather is clear in every test unless it asks otherwise: a live observation would make the guests depend on the network.
  const weather = opts.weather ?? 'clear';
  await page.addInitScript(([q, pm, w]) => {
    try {
      if (!localStorage.getItem('mini_phoenix_prefs_v1')) localStorage.setItem('mini_phoenix_prefs_v1', JSON.stringify({ quality: q, phoneMode: pm, weatherMode: w }));
    } catch {
      // storage blocked: the app falls back to auto
    }
  }, [quality, phoneMode, weather] as const);
  // The opening establishing shot (north over the ridge, then an ease to the default view) is off in tests unless one asks for it:
  // they all assume the default camera at start.
  await page.goto(`/?${query}&date=${FIXED_DATE}${opts.intro ? '' : '&nointro'}`);
  await page.waitForFunction(() => (window as unknown as { __miniPhoenix?: { stats(): unknown } }).__miniPhoenix?.stats() != null, undefined, { timeout: 120_000 });
  await expect(page.getByTestId('mini-phoenix-canvas')).toBeVisible();
  if (opts.clock !== false) await expect(page.getByText(/Giờ trong quán|Shop time/)).toBeVisible();
}

export const hook = <T>(page: Page, expr: string): Promise<T> => page.evaluate(`(async () => { const m = window.__miniPhoenix; return (${expr}); })()`) as Promise<T>;

export async function fastForward(page: Page, gameSec: number): Promise<void> {
  await page.evaluate((s) => (window as unknown as { __miniPhoenix: { fastForward(n: number): void } }).__miniPhoenix.fastForward(s), gameSec);
}

/** Game seconds are advanced by the main thread, so let a few frames pass for the actors to catch up. */
export const settle = (page: Page, ms = 1500) => page.waitForTimeout(ms);

/**
 * Playwright scrolls the page to reach the role buttons below the scene, which can leave the canvas out of view. The scene pauses
 * drawing and actor updates while it is off screen (by design), so a test that needs the follow camera or a tap on the floor first
 * brings the canvas back, as a person would.
 */
export async function canvasIntoView(page: Page): Promise<void> {
  await page.evaluate(() => document.querySelector('[data-testid="mini-phoenix-canvas"]')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
}
