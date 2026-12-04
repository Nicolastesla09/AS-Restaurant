import assert from 'node:assert/strict';
import test from 'node:test';
import { createLane, DEFAULT_LANE_CONFIG, type LaneModel, type LaneNotice } from '../../src/sim/lane.ts';

const cfg = { approachSec: 2, enterSec: 1, stepUpSec: 1, creepSec: 1, exitSec: 1 };

function advance(lane: LaneModel, from: number, to: number): LaneNotice[] {
  const out: LaneNotice[] = [];
  for (let t = from; t <= to; t++) out.push(...lane.tick(t));
  return out;
}

test('default capacity is six queued plus one at the window', () => {
  assert.equal(DEFAULT_LANE_CONFIG.capacity, 6);
  const lane = createLane();
  assert.equal(lane.isFull(), false);
});

test('a car walks through every state in order', () => {
  const lane = createLane(cfg);
  const car = lane.spawn('C1', 'G1', 0);
  assert.equal(car.state, 'approach');
  const seen: string[] = [];
  const watch = (n: LaneNotice[]) => n.forEach((x) => seen.push(`${x.kind}:${x.car.state}`));

  watch(advance(lane, 1, 2));
  assert.equal(car.state, 'enter_lane');
  watch(advance(lane, 3, 3));
  assert.equal(car.state, 'queue');
  watch(advance(lane, 4, 4));
  assert.equal(car.state, 'order_point');
  advance(lane, 5, 8);
  assert.equal(car.state, 'order_point', 'waits at the order point until the order is taken');
  assert.equal(lane.markOrdered('C1'), true);
  watch(advance(lane, 9, 9));
  assert.equal(car.state, 'creep');
  advance(lane, 10, 14);
  assert.equal(car.state, 'creep', 'waits in the creep zone until the ticket is ready');
  assert.equal(lane.markReady('C1'), true);
  watch(advance(lane, 15, 15));
  assert.equal(car.state, 'window');
  assert.equal(lane.markHandedOff('C1'), true);
  watch(advance(lane, 16, 16));
  assert.equal(car.state, 'exit');
  watch(advance(lane, 17, 18));
  assert.equal(lane.cars.length, 0, 'despawned cars are removed');
  assert.ok(seen.includes('entered:enter_lane'));
  assert.ok(seen.includes('state:despawned'));
});

test('marking out of order is ignored', () => {
  const lane = createLane(cfg);
  lane.spawn('C1', 'G1', 0);
  assert.equal(lane.markOrdered('C1'), false, 'not at the order point yet');
  assert.equal(lane.markHandedOff('C1'), false, 'not at the window yet');
  assert.equal(lane.markOrdered('nope'), false);
  assert.equal(lane.markHandedOff('nope'), false);
  assert.equal(lane.markReady('nope'), false);
  assert.equal(lane.get('nope'), undefined);
});

test('only one car at the order point and one at the window; nobody passes', () => {
  const lane = createLane(cfg);
  lane.spawn('A', 'G1', 0);
  lane.spawn('B', 'G2', 0);
  advance(lane, 1, 6);
  assert.equal(lane.carInState('order_point')?.id, 'A');
  assert.equal(lane.get('B')?.state, 'queue');
  lane.markOrdered('A');
  advance(lane, 7, 8);
  assert.equal(lane.get('A')?.state, 'creep');
  assert.equal(lane.get('B')?.state, 'order_point');
  lane.markOrdered('B');
  lane.markReady('B');
  advance(lane, 9, 12);
  // B is ready first and is waved to the window while A still creeps.
  assert.equal(lane.get('B')?.state, 'window');
  assert.equal(lane.get('A')?.state, 'creep');
  lane.markReady('A');
  advance(lane, 13, 14);
  assert.equal(lane.get('A')?.state, 'creep', 'window is taken');
  lane.markHandedOff('B');
  advance(lane, 15, 16);
  assert.equal(lane.carInState('window')?.id, 'A');
});

test('lane is full at capacity + 1 and extra cars balk', () => {
  const lane = createLane({ ...cfg, capacity: 2 });
  for (let i = 0; i < 5; i++) lane.spawn(`C${i}`, `G${i}`, 0);
  const notices = advance(lane, 1, 2);
  const entered = notices.filter((n) => n.kind === 'entered').length;
  const balked = notices.filter((n) => n.kind === 'balked').length;
  assert.equal(entered, 3, '2 queued + 1 at the window');
  assert.equal(balked, 2);
  assert.equal(lane.occupancy(), 3);
  assert.equal(lane.isFull(), true);
  assert.equal(lane.cars.length, 3, 'balked cars are not kept');
});

test('only the last car is last, and a car can leave early', () => {
  const lane = createLane(cfg);
  lane.spawn('A', 'G1', 0);
  advance(lane, 1, 1);
  lane.spawn('B', 'G2', 2);
  advance(lane, 2, 5);
  assert.deepEqual(lane.order(), ['A', 'B']);
  assert.equal(lane.isLast('A'), false);
  assert.equal(lane.isLast('B'), true);
  assert.equal(lane.isLast('nope'), false);
  const notices = lane.leave('B', 6);
  assert.equal(notices.length, 1);
  assert.equal(lane.get('B')?.state, 'exit');
  assert.deepEqual(lane.leave('B', 7), [], 'already leaving');
  assert.deepEqual(lane.leave('nope', 7), []);
  assert.equal(lane.isLast('A'), true);
  advance(lane, 7, 8);
  assert.equal(lane.get('B'), undefined);
});

test('markReady is rejected for cars that are leaving; capacity can change at runtime', () => {
  const lane = createLane(cfg);
  lane.spawn('A', 'G1', 0);
  advance(lane, 1, 2);
  lane.leave('A', 3);
  assert.equal(lane.markReady('A'), false);
  lane.setCapacity(3.9);
  assert.equal(lane.config.capacity, 3);
  lane.setCapacity(0);
  assert.equal(lane.config.capacity, 1);
});

test('manual car: waits at four gates for drive, one waiting notice per gate, never balks at a full lane', () => {
  const lane = createLane({ ...cfg, capacity: 1 });
  const car = lane.spawn('PC1', 'P1', 0, true);
  assert.equal(car.manual, true);
  assert.equal(lane.drive('C-none'), false, 'unknown car');
  const waits = (n: LaneNotice[]) => n.filter((x) => x.kind === 'waiting').map((x) => x.car.state);
  assert.deepEqual(waits(advance(lane, 1, 10)), ['approach'], 'one notice however long it waits');
  assert.equal(car.state, 'approach');
  assert.equal(lane.drive('PC1'), true);
  assert.equal(lane.drive('PC1'), false, 'already given for this gate');
  advance(lane, 11, 11);
  assert.equal(car.state, 'enter_lane');
  assert.equal(car.go, false, 'the permission is used up');
  advance(lane, 12, 12);
  assert.equal(car.state, 'queue');
  assert.deepEqual(waits(advance(lane, 13, 15)), ['queue']);
  assert.equal(car.state, 'queue');
  assert.equal(lane.drive('PC1'), true);
  advance(lane, 16, 16);
  assert.equal(car.state, 'order_point');
  assert.equal(lane.drive('PC1'), false, 'the order point is not a gate');
  lane.markOrdered('PC1');
  advance(lane, 21, 21);
  assert.equal(car.state, 'creep');
  lane.markReady('PC1');
  assert.deepEqual(waits(advance(lane, 22, 30)), ['creep']);
  assert.equal(lane.drive('PC1'), true);
  advance(lane, 31, 31);
  assert.equal(car.state, 'window');
  lane.markHandedOff('PC1');
  assert.deepEqual(waits(advance(lane, 32, 40)), ['window']);
  assert.equal(car.state, 'window', 'leaves only after drive');
  assert.equal(lane.drive('PC1'), true);
  advance(lane, 41, 41);
  assert.equal(car.state, 'exit');
});

test('manual car at a full lane holds at the entry (no balk), drive is refused until there is room', () => {
  const lane = createLane({ ...cfg, capacity: 1 });
  lane.spawn('C1', 'G1', 0);
  lane.spawn('C2', 'G2', 0);
  advance(lane, 1, 3);
  assert.equal(lane.isFull(), true);
  const manual = lane.spawn('PC1', 'P1', 3, true);
  advance(lane, 4, 20);
  assert.equal(manual.state, 'approach', 'never balks');
  assert.equal(lane.drive('PC1'), false, 'full');
  lane.setManual('PC1', false);
  assert.equal(manual.manual, false);
  const out = advance(lane, 21, 22);
  assert.ok(out.some((n) => n.kind === 'balked' && n.car.id === 'PC1'), 'a car handed back to the AI balks like any other');
  lane.setManual('nope', true);
});

test('setManual on a lane car gives it to the player at its current gate', () => {
  const lane = createLane(cfg);
  const car = lane.spawn('C1', 'G1', 0);
  advance(lane, 1, 3);
  assert.equal(car.state, 'queue');
  lane.setManual('C1', true);
  const n = advance(lane, 5, 8);
  assert.deepEqual(n.filter((x) => x.kind === 'waiting').map((x) => x.car.state), ['queue']);
});
