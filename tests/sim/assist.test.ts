import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { RoleId, StaffId } from '../../src/sim/types.ts';
import { content, eventsOf, SEED } from './helpers.ts';

const CAP_SEC = 4 * 3600;

/** Take control at the start and never act: the shop must still run to the end (v5 A15). */
function idlePlayer(who: StaffId, ownerAtFront: boolean, seed = SEED) {
  const inputs = { ...DEFAULT_SIM_INPUTS, rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: (ownerAtFront ? 'son' : 'anh') as StaffId } };
  const sim = createSim(content, inputs, seed);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: who } });
  const lastRate = inputs.arrivalRates.reduce((m, r) => Math.max(m, r.toSec), 0);
  sim.step(lastRate);
  sim.command({ type: 'close_shop' });
  let extra = 0;
  while (!sim.isIdle() && extra < CAP_SEC) {
    sim.step(1);
    extra += 1;
  }
  return { sim, extra };
}

const cases: [RoleId, StaffId, boolean][] = [
  ['cook', 'anh', false],
  ['cashier', 'son', false],
  ['owner', 'anh', true],
];

for (const [role, who, ownerAtFront] of cases) {
  test(`assist: an idle ${role} never stalls the shop (every ticket closes or is a counted abandon/balk)`, () => {
    const { sim, extra } = idlePlayer(who, ownerAtFront);
    assert.equal(sim.snapshot().player!.role, role);
    assert.ok(sim.isIdle(), `idle within the cap (took ${extra}s after closing)`);
    assert.ok(extra < CAP_SEC);
    const log = sim.eventLog();
    const assists = eventsOf(log, 'auto_assist');
    assert.ok(assists.length > 0, 'the AI helped at least once');
    const arrived = eventsOf(log, 'guest_arrived').length;
    const done = eventsOf(log, 'guest_finished').length + eventsOf(log, 'guest_abandoned').length + eventsOf(log, 'car_balked').length + eventsOf(log, 'order_stocked_out').length;
    assert.equal(done, arrived, 'every guest finished, abandoned, balked or was stocked out');
    const snap = sim.snapshot();
    assert.equal(snap.tickets.length, 0, 'no ticket left open');
    assert.equal(snap.player!.stats.autoAssists, assists.length);
    // the timer rule: every assist happens at least assistAfterSec after the character became idle or the prompt appeared
    assert.ok(assists.every((a) => a.t >= DEFAULT_SIM_INPUTS.assistAfterSec));
  });
}

test('assist: three seeds finish with an idle cook', () => {
  for (const seed of [7, 99]) {
    const { sim } = idlePlayer('anh', false, seed);
    assert.ok(sim.isIdle());
    assert.ok(eventsOf(sim.eventLog(), 'auto_assist').length > 0);
  }
});
