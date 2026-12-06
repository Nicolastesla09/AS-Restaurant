// M15 performance pass (v5 12, A23): draw calls of the overview, the interior and the follow view on every quality tier with a
// busy shop (30 guests and 12 cars), and the HUD render rate. Frame rate itself is a manual check (software GL says nothing
// about a phone GPU); the numbers are printed so the milestone report can quote them.
import { expect, test } from '@playwright/test';
import { fastForward, hook, openScene, settle } from './helpers.ts';

const BUDGET = {
  overview: { saver: 140, low: 140, medium: 145, high: 145 },
  interior: { saver: 120, low: 120, medium: 135, high: 140 },
  follow: { saver: 130, low: 130, medium: 140, high: 150 },
} as const;

test('draw-call budgets per view and tier with 30 guests and 12 cars; the HUD re-renders at most 10 times a second', async ({ browser }) => {
  test.setTimeout(600_000);
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await openScene(page);
  await hook(page, "m.setQuality('low')");
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // 30 on foot / dine-in guests and 12 cars inside about two game minutes
  await page.evaluate(() => {
    const m = (window as unknown as { __miniPhoenix: { command(c: unknown): void; debug: { snapshot: { now: number } } } }).__miniPhoenix;
    const now = m.debug.snapshot.now;
    const list = [] as unknown[];
    for (let i = 0; i < 30; i++) list.push({ atSec: now + 3 + i * 4, dishId: i % 2 ? 'bm-bbq-pork' : 'cn-thit-kho', channel: i % 3 === 0 ? 'walk_up' : 'dine_in' });
    for (let i = 0; i < 12; i++) list.push({ atSec: now + 4 + i * 8, dishId: 'ref-ca-phe-sua-da', channel: 'drive_thru' });
    m.command({ type: 'set_inputs', inputs: { scheduledArrivals: list.sort((a, b) => (a as { atSec: number }).atSec - (b as { atSec: number }).atSec), laneCapacity: 12 } });
  });
  await fastForward(page, 140);
  await settle(page, 3000);
  const seen = await hook<{ guests: number; lane: number }>(page, '({ guests: m.debug.snapshot.guests.length, lane: m.debug.snapshot.lane.length })');
  console.log('BUSY', JSON.stringify(seen));
  const rows: string[] = [];
  const calls = async (tier: string) => {
    await hook(page, `m.setQuality('${tier}')`);
    await settle(page, 5000);
    return hook<number>(page, 'm.stats().drawCalls');
  };
  for (const tier of ['saver', 'low', 'medium', 'high'] as const) {
    await hook(page, "m.setView('overview')");
    const over = await calls(tier);
    await hook(page, "m.setView('interior')");
    const inside = await calls(tier);
    await hook(page, "m.setView('overview')");
    await hook(page, "m.follow('anh')");
    const follow = await calls(tier);
    await hook(page, 'm.endFollow()');
    rows.push(`${tier}: overview ${over}, interior ${inside}, follow ${follow}`);
    expect(over, `${tier} overview`).toBeLessThanOrEqual(BUDGET.overview[tier]);
    expect(inside, `${tier} interior`).toBeLessThanOrEqual(BUDGET.interior[tier]);
    expect(follow, `${tier} follow`).toBeLessThanOrEqual(BUDGET.follow[tier]);
  }
  console.log('DRAWCALLS\n' + rows.join('\n'));
  // HUD commits per second while playing the cook: DOM mutation batches of the whole app
  await hook(page, "m.setQuality('low')");
  await page.locator('[data-testid="open-role-panel"]').click();
  await page.getByTestId('role-pick-anh').click();
  await page.getByTestId('try-role-fullscreen').uncheck();
  await page.getByTestId('try-role-yes').click();
  await settle(page, 1500);
  const perSec = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let batches = 0;
        const ob = new MutationObserver(() => {
          batches += 1;
        });
        ob.observe(document.querySelector('main') ?? document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        setTimeout(() => {
          ob.disconnect();
          resolve(batches / 5);
        }, 5000);
      })
  );
  console.log('HUD_MUTATION_BATCHES_PER_SEC', perSec);
  expect(perSec).toBeLessThanOrEqual(10);
  await ctx.close();
});

test('Battery saver is in Cài đặt and wins over auto; auto steps down when the frames are slow; the sim runs in the Worker', async ({ browser }) => {
  test.setTimeout(300_000);
  // full motion: with reduced motion the scene is only drawn when something changes, and idle frames say nothing about speed
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await openScene(page);
  // a Worker, not the main thread, in a normal browser
  expect(await hook<string>(page, 'm.stats().simThread')).toBe('worker');
  // the select offers the Battery saver (Vietnamese text)
  await page.getByTestId('open-settings').click();
  const select = page.getByTestId('pref-quality');
  await expect(select.locator('option')).toHaveText(['Tự động', 'Tiết kiệm pin', 'Thấp', 'Vừa', 'Cao']);
  await select.selectOption('saver');
  await expect.poll(() => hook<string>(page, 'm.stats().tier')).toBe('saver');
  const saver = await hook<{ post: boolean | undefined; cap: number; dots: number }>(
    page,
    '({ post: m.debug.post?.enabled, cap: m.qualitySettings.fpsCap, dots: m.debug.labels().filter((l) => l.dot).length })'
  );
  expect(saver.post).toBe(false); // no composer on the bottom tier
  expect(saver.cap).toBe(30);
  expect(saver.dots).toBe(0); // and no dot labels
  // an explicit choice wins: it stays Medium however slow software GL is
  await select.selectOption('medium');
  await page.waitForTimeout(12_000);
  expect(await hook<string>(page, 'm.stats().tier')).toBe('medium');
  // auto watches the frame time: software GL is far below 30 fps, so it has to step down on its own
  await select.selectOption('auto');
  await expect.poll(() => hook<string>(page, 'm.stats().tier'), { timeout: 150_000, intervals: [1000] }).not.toBe('medium');
  await ctx.close();
});
