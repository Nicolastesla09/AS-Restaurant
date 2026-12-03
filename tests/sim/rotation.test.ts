import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim, runScenario } from '../../src/sim/engine.ts';
import { createRotation, isReserved, requestCommand, updateRotation, type RotationContext } from '../../src/sim/rotation.ts';
import { DEFAULT_SIM_INPUTS, mergeInputs } from '../../src/sim/scenario.ts';
import type { Channel, RotationPolicy, ScheduledArrival, SimEvent, SimInputs } from '../../src/sim/types.ts';
import { content, eventsOf, scripted, SEED } from './helpers.ts';

const CLAYPOT = 'cn-thit-kho';
const ROLLS = 'fav-goi-cuon';
const at = (atSec: number, dishId: string, channel: Channel = 'walk_up'): ScheduledArrival => ({ atSec, dishId, channel });

const rot = (patch: Partial<RotationPolicy> = {}): Partial<SimInputs> => ({ rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'interval', ...patch } });
const sonSlower: Partial<SimInputs> = {
  staffProfiles: { anh: { skill: { kitchen: 1, front: 1 }, owner: true }, son: { skill: { kitchen: 1.15, front: 1 }, owner: false } },
};
const rotationEvents = (log: readonly SimEvent[]) => log.filter((e) => e.type.startsWith('rotation_') || e.type === 'staff_rotated');

/** Open an idle shop, run `sec` seconds. */
function idleShop(patch: Partial<SimInputs>, sec: number) {
  const sim = createSim(content, scripted([], { breaks: [], ...patch }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(sec);
  return sim;
}

test('interval: a swap is requested every everySec after opening and completes after walk + hand-over', () => {
  const sim = idleShop(rot({ everySec: 900 }), 2000);
  const ev = rotationEvents(sim.eventLog());
  const requested = eventsOf(sim.eventLog(), 'rotation_requested');
  const rotated = eventsOf(sim.eventLog(), 'staff_rotated');
  assert.deepEqual(requested.map((e) => e.t), [900, 1830]);
  assert.deepEqual(rotated.map((e) => e.t), [930, 1860]);
  
  assert.equal(requested[0].reason, 'interval');
  assert.deepEqual(rotated[0].posts, { anh: 'front', son: 'kitchen' });
  assert.deepEqual(rotated[1].posts, { anh: 'kitchen', son: 'front' });
  assert.equal(ev.length, 4);
});

test('mode off never swaps; rotate_now still does', () => {
  const off = idleShop({}, 4000);
  assert.equal(rotationEvents(off.eventLog()).length, 0);
  off.command({ type: 'rotate_now' });
  off.step(60);
  const log = off.eventLog();
  assert.equal(eventsOf(log, 'rotation_requested')[0].reason, 'command');
  assert.equal(eventsOf(log, 'staff_rotated').length, 1);
});

test('both people are busy for exactly walkSec + handoffSec, meet at the hand-over spot, and posts change afterwards', () => {
  const sim = idleShop(rot({ everySec: 600, walkSec: 20, handoffSec: 10 }), 610);
  const mid = sim.snapshot();
  assert.equal(mid.staff.anh.rotating, true);
  assert.equal(mid.staff.son.rotating, true);
  assert.equal(mid.staff.anh.at, 'SPOT_handoff');
  assert.equal(mid.staff.anh.task, 'rotate');
  assert.equal(mid.rotation.pending, true);
  sim.step(25);
  const after = sim.snapshot();
  const rotated = eventsOf(sim.eventLog(), 'staff_rotated')[0];
  assert.equal(rotated.t - eventsOf(sim.eventLog(), 'rotation_requested')[0].t, 30);
  assert.equal(after.staff.anh.post, 'front');
  assert.equal(after.staff.anh.role, 'owner');
  assert.equal(after.staff.son.role, 'cook');
  assert.equal(after.staff.anh.at, 'SPOT_counter_staff');
  assert.equal(after.staff.son.at, 'SPOT_stove');
  assert.equal(after.rotation.count, 1);
  assert.equal(after.staff.anh.rotating, false);
});

test('the front role depends on the person: Son at the front is the cashier', () => {
  const sim = createSim(content, scripted([], { ...rot(), rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: 'son' } }), SEED);
  const s = sim.snapshot();
  assert.equal(s.staff.son.post, 'kitchen');
  assert.equal(s.staff.son.role, 'cook');
  assert.equal(s.staff.anh.role, 'owner');
  assert.equal(s.staff.anh.at, 'SPOT_counter_staff');
});

test('a second rotate_now while a swap is requested or running is a no-op', () => {
  const sim = idleShop({}, 10);
  sim.command({ type: 'rotate_now' });
  sim.step(5);
  sim.command({ type: 'rotate_now' });
  sim.step(60);
  assert.equal(eventsOf(sim.eventLog(), 'rotation_requested').length, 1);
  assert.equal(eventsOf(sim.eventLog(), 'staff_rotated').length, 1);
});

test('no swap while either person is on a break: skipped with a reschedule', () => {
  const sim = idleShop(rot({ everySec: 900 }) && { ...rot({ everySec: 900 }), breaks: [{ staff: 'son', startSec: 600, durationSec: 600 }] }, 1500);
  const log = sim.eventLog();
  assert.equal(eventsOf(log, 'rotation_requested')[0].t, 900);
  const skipped = eventsOf(log, 'rotation_skipped');
  assert.equal(skipped[0].reason, 'break');
  assert.equal(skipped[0].t, 900);
  assert.equal(eventsOf(log, 'staff_rotated').filter((e) => e.t < 1700).length, 0);
  assert.equal(sim.snapshot().rotation.nextAtSec, 900 + 900);
  assert.equal(sim.report().rotation.skipped, 1);
});

test('no swap when Son is absent; a command is skipped as absent', () => {
  const sim = idleShop({ ...rot({ everySec: 300 }), sonPresent: false }, 1000);
  assert.equal(rotationEvents(sim.eventLog()).length, 0);
  sim.command({ type: 'rotate_now' });
  sim.step(5);
  assert.deepEqual(eventsOf(sim.eventLog(), 'rotation_skipped').map((e) => e.reason), ['absent']);
  assert.equal(sim.snapshot().staff.anh.post, 'kitchen');
});

test('a swap requested while the shop closes is skipped as closed and nothing stays reserved', () => {
  // Loan Anh is rolling for three minutes, so the swap due at 100 s has to wait for her
  const sim = createSim(content, scripted([at(0, ROLLS)], { ...rot({ everySec: 100 }), patienceEnabled: false }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(101);
  assert.equal(sim.snapshot().rotation.pending, true);
  assert.equal(sim.snapshot().staff.anh.reserved, true);
  sim.command({ type: 'close_shop' });
  sim.step(3);
  assert.deepEqual(eventsOf(sim.eventLog(), 'rotation_skipped').map((e) => e.reason), ['closed']);
  assert.equal(sim.snapshot().staff.anh.reserved, false);
});

test('queue: a backed-up kitchen swaps early, only after minStint and only when the other person is the faster cook', () => {
  const arrivals = Array.from({ length: 10 }, (_, i) => at(i * 5, ROLLS));
  const policy = { mode: 'interval_or_queue' as const, everySec: 7200, queueThreshold: 3, minStintSec: 60 };
  const requests = (patch: Partial<RotationPolicy>) => {
    const sim = createSim(content, scripted(arrivals, { ...sonSlower, rotation: { ...DEFAULT_SIM_INPUTS.rotation, ...policy, ...patch }, patienceEnabled: false }), SEED);
    sim.command({ type: 'open_shop' });
    sim.step(900);
    return eventsOf(sim.eventLog(), 'rotation_requested');
  };
  // Son cooks (slower); Loan Anh at the front is faster, so an early swap is wanted.
  const q = requests({ firstCook: 'son' });
  assert.ok(q.length > 0 && q[0].reason === 'queue', 'early swap requested');
  assert.ok(q[0].t >= 60 && q[0].t < 7200);
  // Loan Anh already cooks and is the faster one: no early swap.
  assert.equal(requests({ firstCook: 'anh' }).length, 0);
  // minStint longer than the run: no early swap either.
  assert.equal(requests({ firstCook: 'son', minStintSec: 3600 }).length, 0);
  // interval mode never swaps early
  assert.equal(requests({ firstCook: 'son', mode: 'interval' }).length, 0);
});

test('nobody starts a task while reserved for a swap', () => {
  const arrivals = Array.from({ length: 6 }, (_, i) => at(i * 8, ROLLS));
  const sim = createSim(content, scripted(arrivals, { patienceEnabled: false, ...rot({ everySec: 99999, walkSec: 100 }) }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(40);
  sim.command({ type: 'rotate_now' });
  sim.step(600);
  const log = sim.eventLog();
  const from = eventsOf(log, 'rotation_requested')[0].t;
  const to = eventsOf(log, 'staff_rotated')[0].t;
  const started = eventsOf(log, 'step_started').filter((e) => e.staff !== null && e.t >= from && e.t < to);
  assert.deepEqual(started, [], 'no hands work between the request and the hand-over');
  assert.ok(to - from >= 110);
  // the cost is reported as the limiting resource "rotation"
  assert.ok(sim.report().limiting.some((l) => l.resource === 'rotation'));
});

test('deferral: a due swap waits for a burner step that is about to need hands, at most maxDeferSec', () => {
  const base = createSim(content, scripted([at(0, CLAYPOT)], { patienceEnabled: false }), SEED);
  base.command({ type: 'open_shop' });
  base.step(900);
  const cookDone = eventsOf(base.eventLog(), 'step_finished').find((e) => e.step === 'cook')!.t;
  const run = (maxDeferSec: number) => {
    const sim = createSim(content, scripted([at(0, CLAYPOT)], { patienceEnabled: false, ...rot({ everySec: 99999, maxDeferSec }) }), SEED);
    sim.command({ type: 'open_shop' });
    sim.step(cookDone - 20);
    sim.command({ type: 'rotate_now' });
    sim.step(400);
    return sim.eventLog();
  };
  const log = run(120);
  const deferred = eventsOf(log, 'rotation_deferred');
  assert.equal(deferred.length, 1);
  const crisp = eventsOf(log, 'step_started').find((e) => e.step === 'crisp')!;
  assert.ok(crisp.t - cookDone <= 1, 'the crisp step is not delayed by the swap');
  const rotated = eventsOf(log, 'staff_rotated')[0];
  assert.ok(rotated.t > crisp.t, 'the swap happens after the burner step was taken');
  // with a tiny cap the swap goes ahead and the crisp step waits for the new cook
  const capped = run(3);
  const rot2 = eventsOf(capped, 'staff_rotated')[0];
  const crisp2 = eventsOf(capped, 'step_started').find((e) => e.step === 'crisp')!;
  assert.ok(crisp2.t >= rot2.t, 'the crisp step waited for the swap');
});

test('Son in the kitchen cooks slower: hands time is multiplied by his kitchen skill, rounded up', () => {
  const sim = createSim(content, scripted([at(0, ROLLS)], { ...sonSlower, rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: 'son' }, patienceEnabled: false }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(300);
  const roll = eventsOf(sim.eventLog(), 'step_started').find((e) => e.step === 'roll')!;
  assert.equal(roll.staff, 'son');
  assert.equal(roll.handsSec, Math.ceil(180 * 1.15));
});

test('determinism with rotation on: three runs give the same event log byte for byte', () => {
  const inputs = mergeInputs(DEFAULT_SIM_INPUTS, { ...rot({ mode: 'interval_or_queue', everySec: 1200 }) as Partial<SimInputs>, ...sonSlower });
  const logs = [0, 1, 2].map(() => JSON.stringify(runScenario(content, inputs, SEED).eventLog()));
  assert.equal(logs[0], logs[1]);
  assert.equal(logs[1], logs[2]);
  assert.ok(logs[0].includes('staff_rotated'));
});

test('the report counts swaps, hand-over time and post time', () => {
  const inputs = mergeInputs(DEFAULT_SIM_INPUTS, { ...rot({ everySec: 1800 }) as Partial<SimInputs>, ...sonSlower });
  const r = runScenario(content, inputs, SEED).report();
  assert.equal(r.rotation.count, 3);
  assert.equal(r.rotation.handoffSec, 90);
  assert.ok(r.staffPostSec.anh.kitchen > 0 && r.staffPostSec.anh.front > 0);
  assert.ok(r.postUtilization.kitchen > 0 && r.postUtilization.front > 0);
});

test('rotation state machine (pure): reservation, absent and defer', () => {
  const ctx = (patch: Partial<RotationContext> = {}): RotationContext => ({
    now: 100,
    open: true,
    policy: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'interval', everySec: 50 },
    staff: {
      anh: { present: true, onBreak: false, busyUntil: 0, post: 'kitchen' },
      son: { present: true, onBreak: false, busyUntil: 0, post: 'front' },
    },
    kitchenSkill: { anh: 1, son: 1 },
    kitchenBacklog: 0,
    continuationDueIn: null,
    ...patch,
  });
  let s = createRotation();
  assert.equal(isReserved(s), false);
  const first = updateRotation(s, ctx());
  assert.equal(first.request, undefined);
  s = first.state;
  assert.equal(s.nextAtSec, 150);
  const busyAnh = { anh: { present: true, onBreak: false, busyUntil: 200, post: 'kitchen' as const }, son: { present: true, onBreak: false, busyUntil: 0, post: 'front' as const } };
  const asked = updateRotation(s, ctx({ now: 150, staff: busyAnh }));
  assert.equal(asked.request, 'interval');
  s = asked.state;
  assert.equal(s.phase, 'requested');
  assert.equal(isReserved(s), true);
  assert.equal(asked.start, undefined, 'waits for the busy person');
  assert.equal(updateRotation(s, ctx({ now: 201 })).start?.endsAt, 231);
  // a burner step that needs hands within walk + hand-over defers once and frees the people to work
  const deferred = updateRotation(s, ctx({ now: 201, continuationDueIn: 10 }));
  assert.equal(deferred.defer?.untilSec, 201 + 120);
  assert.equal(isReserved(deferred.state), false);
  assert.equal(updateRotation(deferred.state, ctx({ now: 202, continuationDueIn: 9 })).defer, undefined, 'announced only once');
  assert.equal(requestCommand({ ...createRotation(), phase: 'swapping' }).commandPending, false);
});
