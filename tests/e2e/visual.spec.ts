// Plan 13: default camera, noon, mid-rush: the reviewer can find Anh, Son, both burners, the window, the lane, the patio
// and the mailbox without zooming. Fixed seed (the default scenario seed), game time 12:00, "Về giữa" preset, 2 percent tolerance.
import { expect, test } from '@playwright/test';
import { fastForward, hook, openScene } from './helpers.ts';

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]] as const) {
  test(`mid-rush at noon, centre preset (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openScene(page, 'opening=skip');
    // software GL is slow, so the adaptive quality would keep walking down while this test runs: pin the tier the baselines were taken on
    await hook(page, "m.setQuality('low')");
    // the same preset as the "Về giữa" button, without clicking it: the click scrolls the page to the camera bar, which leaves the
    // canvas partly off screen on a phone, pauses the draw loop and makes the actors' state depend on the layout below the canvas
    await hook(page, "m.setPreset('center')");
    // The shop opens at 11:00. Advance in small steps so the actors see every arrival, then freeze the sim at noon.
    for (let i = 0; i < 8; i++) {
      await fastForward(page, 450);
      await page.waitForTimeout(1500);
    }
    await page.evaluate(() => {
      const m = (window as unknown as { __miniPhoenix: { setSpeed(n: number): void; debug: { setSkyTime(s: number | null): void; advanceActors(s: number): void } } }).__miniPhoenix;
      m.setSpeed(0);
      m.debug.setSkyTime(12 * 3600);
      m.debug.advanceActors(90); // everyone reaches their spot, so the picture does not depend on frame rate
    });
    // speech bubbles are timed by the wall clock; hide them so the snapshot is stable (the name tags stay)
    await page.addStyleTag({ content: '.mp-bubble { display: none !important; }' });
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('mini-phoenix-canvas')).toHaveScreenshot(`noon-${name}.png`, { maxDiffPixelRatio: 0.02 });
  });
}
