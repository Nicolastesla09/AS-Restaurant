import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { RoleId, StaffId } from '../../src/sim/types.ts';
import { gameMenu, menuDishMix } from '../../src/sim/menu.ts';
import { mergeInputs } from '../../src/sim/scenario.ts';
import { content, contentV6, eventsOf, SEED } from './helpers.ts';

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

/** An idle player guest (v5 A15): the AI chooses, pays and drives for it, and the lane never waits for it for long. */
for (const channel of ['on_foot', 'drive_thru'] as const) {
  test(`assist: an idle ${channel === 'on_foot' ? 'guest_walk' : 'guest_car'} is moved on and the shop still runs to the end`, () => {
    const sim = createSim(content, DEFAULT_SIM_INPUTS, SEED);
    sim.command({ type: 'open_shop' });
    sim.step(600);
    sim.command({ type: 'spawn_player_guest', channel });
    const limit = DEFAULT_SIM_INPUTS.assistAfterSec + 3;
    let stuck = 0;
    let worst = 0;
    let lastKey = '';
    let ended = false;
    for (let i = 0; i < 4 * 3600 && !ended; i++) {
      const snap = sim.snapshot();
      const g = snap.guests.find((x) => x.id === 'P001');
      // how long the guest has waited for its own input (a gate, the menu or the payment)
      const key = g ? `${g.gate ?? ''}|${g.dishChosen}|${g.paid}|${g.carState ?? ''}` : '';
      const waiting = g && (g.gate !== null || (!g.dishChosen && (channel === 'on_foot' || g.carState === 'order_point')) || (g.carState === 'window' && !g.paid));
      stuck = waiting && key === lastKey ? stuck + 1 : waiting ? 1 : 0;
      lastKey = key;
      worst = Math.max(worst, stuck);
      ended = snap.player === null && i > 5;
      sim.step(1);
    }
    assert.ok(ended, 'control ended when the visit was over');
    assert.ok(worst <= limit, `waited ${worst}s for input, limit ${limit}`);
    const assists = eventsOf(sim.eventLog(), 'auto_assist').filter((a) => a.guestId === 'P001');
    assert.ok(assists.length >= (channel === 'on_foot' ? 1 : 4), `assists ${assists.length}`);
    assert.ok(assists.every((a) => ['choose_order', 'pay', 'drive'].includes(a.task)), 'no say, no leave');
    assert.equal(eventsOf(sim.eventLog(), 'guest_said').length, 0);
    sim.command({ type: 'close_shop' });
    let extra = 0;
    while (!sim.isIdle() && extra < 4 * 3600) {
      sim.step(1);
      extra += 1;
    }
    assert.ok(sim.isIdle());
  });
}

// ---------- M18: the same five roles with the whole v6 menu, drinks and the ID check ----------

const V6_INPUTS = mergeInputs(DEFAULT_SIM_INPUTS, { drinks: { enabled: true, addOnScale: 1.5, forgotIdShare: 0.12 }, dishMix: menuDishMix(gameMenu(contentV6.menu)), tables: [{ seats: 4, area: 'patio' }, { seats: 4, area: 'indoor' }, { seats: 2, area: 'patio' }, { seats: 2, area: 'indoor' }] });

function idleV6(target: { kind: 'staff'; id: StaffId } | { kind: 'guest'; channel: 'on_foot' | 'drive_thru' }, ownerAtFront = false) {
  const inputs = { ...V6_INPUTS, rotation: { ...V6_INPUTS.rotation, firstCook: (ownerAtFront ? 'son' : 'anh') as StaffId } };
  const sim = createSim(contentV6, inputs, SEED);
  sim.command({ type: 'open_shop' });
  if (target.kind === 'staff') sim.command({ type: 'take_control', target: { kind: 'staff', id: target.id } });
  else {
    sim.step(600);
    sim.command({ type: 'spawn_player_guest', channel: target.channel });
  }
  sim.step(inputs.arrivalRates.reduce((m, r) => Math.max(m, r.toSec), 0) - sim.now);
  sim.command({ type: 'close_shop' });
  let extra = 0;
  while (!sim.isIdle() && extra < CAP_SEC) {
    sim.step(1);
    extra += 1;
  }
  return { sim, extra };
}

for (const [label, target, ownerAtFront] of [
  ['cook', { kind: 'staff', id: 'anh' }, false],
  ['cashier', { kind: 'staff', id: 'son' }, false],
  ['owner', { kind: 'staff', id: 'anh' }, true],
  ['guest_walk', { kind: 'guest', channel: 'on_foot' }, false],
  ['guest_car', { kind: 'guest', channel: 'drive_thru' }, false],
] as const) {
  test(`assist (v6 menu): an idle ${label} never stalls the shop`, () => {
    const { sim, extra } = idleV6(target, ownerAtFront);
    assert.ok(sim.isIdle(), `idle within the cap (took ${extra}s after closing)`);
    const log = sim.eventLog();
    const arrived = eventsOf(log, 'guest_arrived').length;
    const done = eventsOf(log, 'guest_finished').length + eventsOf(log, 'guest_abandoned').length + eventsOf(log, 'car_balked').length + eventsOf(log, 'order_stocked_out').length;
    assert.ok(done >= arrived, 'every AI guest finished, abandoned, balked or was stocked out');
    assert.equal(sim.snapshot().tickets.length, 0, 'no ticket (and no drink add-on) left open');
    assert.ok(eventsOf(log, 'order_placed').some((p) => p.drinkId), 'drink add-ons were part of the run');
    assert.ok(eventsOf(log, 'auto_assist').length > 0, 'the AI helped at least once');
  });
}
