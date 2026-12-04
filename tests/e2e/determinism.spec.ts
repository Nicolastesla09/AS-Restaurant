// Plan 13: the same seed three times gives identical event logs, here in the browser bundle (the node suite checks it too).
import { expect, test } from '@playwright/test';
import { openScene } from './helpers.ts';

test('same seed, three runs, identical event logs', async ({ page }) => {
  await openScene(page);
  const logs = await page.evaluate(async () => {
    const { createSim } = await import('/src/sim/engine.ts');
    const { DEFAULT_SIM_INPUTS } = await import('/src/sim/scenario.ts');
    const { recipesContent, dialogueContent, guestsContent, staffContent, banhMiContent, menuContent } = await import('/src/content/index.ts');
    const out: string[] = [];
    for (let i = 0; i < 3; i++) {
      const sim = createSim({ recipes: recipesContent, dialogue: dialogueContent, guests: guestsContent, banhmi: banhMiContent, menu: menuContent, staff: staffContent }, DEFAULT_SIM_INPUTS, 4242);
      sim.command({ type: 'open_shop' });
      sim.step(1800);
      out.push(JSON.stringify(sim.drainEvents()));
    }
    return out;
  });
  expect(logs[0].length).toBeGreaterThan(100);
  expect(logs[1]).toEqual(logs[0]);
  expect(logs[2]).toEqual(logs[0]);
});
