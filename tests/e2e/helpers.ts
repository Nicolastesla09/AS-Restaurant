import { expect, type Page } from '@playwright/test';

export const FALLBACK_TEXT = 'Thư được giao riêng cho Anh.';
export const FIXED_DATE = '2026-12-03';

/** Opens the app on the Mini Phoenix scene and waits until the sim and the actors are running. */
export async function openScene(page: Page, query = 'opening=skip', opts: { clock?: boolean } = {}): Promise<void> {
  await page.goto(`/?${query}&date=${FIXED_DATE}`);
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
