// A47 (v6 7.3): tap to move in the sim. Hold, call back, the cost of the way back, assist while wandering, not_walkable, queued
// move, an arriving guest staying outside until the floor zone, the take-away recall. Pure sim, no browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim, type Sim } from '../../src/sim/engine.ts';
import { adjacent, allowedZones, checkTarget, returnSecFor, roundPoint, zoneDistance, zoneOfSlot } from '../../src/sim/roam.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { RoamTarget, ScheduledArrival, SimEvent, StaffId, WalkZone } from '../../src/sim/types.ts';
import { content, eventsOf, scripted, SEED } from './helpers.ts';

const to = (zone: WalkZone, x = 0, z = 0): RoamTarget => ({ zone, x, z });
const move = (sim: Sim, target: RoamTarget) => sim.command({ type: 'player', action: { kind: 'move_to', target } });

function shop(arrivals: ScheduledArrival[], who: StaffId, patch = {}) {
  const sim = createSim(content, scripted(arrivals, { rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' }, ...patch }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: who } });
  return sim;
}
const types = (sim: Sim) => sim.eventLog().map((e) => e.type);
const rejects = (sim: Sim) => eventsOf(sim.eventLog(), 'player_action_rejected').map((e) => e.reason);

test('zones: adjacency, distance and the return seconds of v6 7.3', () => {
  assert.ok(adjacent('kitchen', 'front') && adjacent('front', 'floor') && adjacent('floor', 'patio') && adjacent('floor', 'street') && adjacent('patio', 'street'));
  assert.ok(!adjacent('kitchen', 'floor') && !adjacent('kitchen', 'street'));
  assert.equal(zoneDistance('floor', 'floor'), 'same');
  assert.equal(zoneDistance('kitchen', 'patio'), 'far');
  const r = DEFAULT_SIM_INPUTS.roam;
  assert.deepEqual([returnSecFor('front', 'front', r), returnSecFor('kitchen', 'front', r), returnSecFor('kitchen', 'patio', r)], [0, 4, 10]);
});

test('allowed zones per role; the car never walks; points are finite and rounded to 0.05 m', () => {
  // free movement: every walking role may go to every zone
  for (const role of ['cook', 'cashier', 'owner', 'guest_walk'] as const) assert.deepEqual([...allowedZones(role)], ['kitchen', 'front', 'floor', 'patio', 'street']);
  assert.deepEqual([...allowedZones('guest_car')], []);
  assert.equal(checkTarget('cook', to('street')), null);
  assert.equal(checkTarget('guest_walk', to('kitchen')), null);
  assert.equal(checkTarget('guest_car', to('floor')), 'not_walkable');
  assert.equal(checkTarget('cook', { zone: 'moon' as never, x: 0, z: 0 }), 'not_walkable');
  assert.equal(checkTarget('owner', { zone: 'floor', x: Number.NaN, z: 0 }), 'not_walkable');
  assert.equal(checkTarget('owner', to('patio')), null);
  assert.equal(roundPoint(1.234), 1.25);
  assert.equal(roundPoint(-0.02), -0);
});

test('slots map to zones: stations to kitchen or front, tables by area, the door to the floor', () => {
  assert.equal(zoneOfSlot('SPOT_banhmi_board'), 'kitchen');
  assert.equal(zoneOfSlot('SPOT_oven'), 'kitchen');
  assert.equal(zoneOfSlot('SPOT_counter_staff'), 'front');
  assert.equal(zoneOfSlot('SPOT_bar'), 'front');
  assert.equal(zoneOfSlot('SPOT_table_3', (n) => (n > 8 ? 'patio' : 'indoor')), 'floor');
  assert.equal(zoneOfSlot('SPOT_table_9', (n) => (n > 8 ? 'patio' : 'indoor')), 'patio');
  assert.equal(zoneOfSlot('SPOT_way_door_in'), 'floor');
  assert.equal(zoneOfSlot('SPOT_nothing_here'), null);
});

test('A47: a move starts roaming (player_moved) and never touches idleSince', () => {
  const sim = shop([], 'anh');
  sim.step(3);
  const before = sim.snapshot().player!.idleSince;
  move(sim, to('floor', 2, -4));
  sim.step(1);
  const snap = sim.snapshot();
  assert.deepEqual(snap.staff.anh.roam, to('floor', 2, -4));
  assert.equal(snap.player!.idleSince, before);
  assert.equal(eventsOf(sim.eventLog(), 'player_moved').length, 1);
  assert.equal(sim.report().player!.moves, 1);
});

test('v7 fix: a played staff member may walk out to the street (free movement), a made-up zone is still refused', () => {
  const sim = shop([], 'anh');
  move(sim, to('street', 30, 29));
  assert.deepEqual(rejects(sim), []);
  assert.deepEqual(sim.snapshot().staff.anh.roam, to('street', 30, 29));
  move(sim, { zone: 'moon' as never, x: 0, z: 0 });
  assert.deepEqual(rejects(sim), ['not_walkable']);
});

test('A47: a held out-of-scope task waits at most holdSec, then the person is called back and does it', () => {
  // the cook plays; a walk-up order at the counter is out of the cook's scope (the other person is the cashier but is on a break)
  const sim = createSim(content, scripted([{ atSec: 10, dishId: 'bm-bbq-pork', channel: 'walk_up' }], { rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' }, crossCover: true }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'start_break', staff: 'son', durationSec: 600 });
  sim.step(1);
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'anh' } });
  move(sim, to('floor', 1, -3));
  sim.step(12);
  const mid = sim.snapshot();
  assert.deepEqual(mid.staff.anh.roam, to('floor', 1, -3), 'still roaming: the task is held');
  assert.equal(mid.guests.length, 1);
  sim.step(25);
  const log = sim.eventLog();
  const ended = eventsOf(log, 'roam_ended');
  assert.equal(ended.length, 1);
  assert.equal(ended[0].reason, 'work');
  // the held task began waiting at ~10; the call back comes holdSec (20) later, not before
  assert.ok(ended[0].t >= 10 + DEFAULT_SIM_INPUTS.roam.holdSec - 1 && ended[0].t <= 10 + DEFAULT_SIM_INPUTS.roam.holdSec + 3, `called back at ${ended[0].t}`);
  const started = eventsOf(log, 'step_started').filter((e) => e.staff === 'anh' && e.t >= ended[0].t);
  assert.ok(started.length > 0, 'the AI task started right after the call back');
});

test('A47: the way back costs returnSec by zone on the first task (same 0, near 4, far 10)', () => {
  const run = (_zone: WalkZone) => {
    const sim = shop([{ atSec: 5, dishId: 'cn-thit-kho', channel: 'walk_up' }], 'anh', { crossCover: false });
    sim.command({ type: 'release_control' });
    sim.command({ type: 'take_control', target: { kind: 'staff', id: 'son' } });
    sim.step(1);
    return sim;
  };
  void run;
  // son (cashier) walks to a zone, then takes the order himself: the hands time of take_order grows with the distance
  const hands = (zone: WalkZone) => {
    const sim = shop([{ atSec: 4, dishId: 'bm-bbq-pork', channel: 'walk_up' }], 'son');
    sim.step(8);
    move(sim, to(zone, 1, -3));
    sim.step(2);
    const g = sim.snapshot().guests[0];
    const before = sim.snapshot().now;
    sim.command({ type: 'player', action: { kind: 'greet', guestId: g.id, lang: 'vi' } });
    sim.step(1);
    void before;
    return { roamEnded: eventsOf(sim.eventLog(), 'roam_ended').map((e) => e.reason), busy: sim.snapshot().staff.son.busy, sim };
  };
  const front = hands('front');
  assert.deepEqual(front.roamEnded, ['player'], 'a work action ends roaming');
  const patio = hands('patio');
  assert.deepEqual(patio.roamEnded, ['player']);
  // the greeting job (5 s) is longer by the way back: front -> front 0, patio -> front 10
  const jobEnd = (sim: Sim) => {
    let n = 0;
    while (sim.snapshot().staff.son.busy && n < 60) {
      sim.step(1);
      n += 1;
    }
    return n;
  };
  const a = jobEnd(front.sim);
  const b = jobEnd(patio.sim);
  assert.ok(b - a >= 9 && b - a <= 11, `patio is about 10 s slower than the same zone (${a} vs ${b})`);
});

test('A47: assist still fires while wandering (a cook who only moves never stalls)', () => {
  const sim = shop([{ atSec: 5, dishId: 'bm-bbq-pork', channel: 'walk_up' }, { atSec: 8, dishId: 'cn-thit-kho', channel: 'walk_up' }], 'anh');
  for (let i = 0; i < 40; i++) {
    move(sim, to(i % 2 ? 'floor' : 'patio', i % 3, -3));
    sim.step(10);
  }
  const log = sim.eventLog();
  assert.ok(eventsOf(log, 'auto_assist').length > 0, 'the AI helped while the cook only walked');
  assert.ok(sim.report().player!.moves >= 30, 'moves are counted (some were queued while the cook was busy)');
});

test('A47: a move while busy is queued and starts when the job ends', () => {
  const sim = shop([{ atSec: 4, dishId: 'cn-thit-kho', channel: 'walk_up' }], 'son');
  sim.step(6);
  const g = sim.snapshot().guests[0];
  sim.command({ type: 'player', action: { kind: 'greet', guestId: g.id, lang: 'vi' } });
  assert.ok(sim.snapshot().staff.son.busy);
  move(sim, to('floor', 2, -2));
  assert.equal(sim.snapshot().staff.son.roam, null, 'not roaming yet');
  assert.equal(eventsOf(sim.eventLog(), 'player_moved').length, 0);
  sim.step(8);
  assert.deepEqual(sim.snapshot().staff.son.roam, to('floor', 2, -2));
  assert.equal(eventsOf(sim.eventLog(), 'player_moved').length, 1);
});

test('A47: an open build refuses a move with busy', () => {
  const sim = shop([{ atSec: 3, dishId: 'bm-bbq-pork', channel: 'walk_up' }], 'anh');
  for (let i = 0; i < 300 && !sim.snapshot().tickets.some((t) => t.build?.open); i++) {
    for (const p of sim.snapshot().player!.prompts) {
      if (p.kind === 'cook_step' && p.ticketId) sim.command({ type: 'player', action: { kind: 'cook_step', ticketId: p.ticketId } });
      if (p.kind === 'build_start' && p.ticketId) sim.command({ type: 'player', action: { kind: 'build_start', ticketId: p.ticketId } });
    }
    sim.step(2);
  }
  assert.ok(sim.snapshot().tickets.some((t) => t.build?.open), 'a build is open');
  move(sim, to('floor'));
  assert.ok(rejects(sim).includes('busy'));
});

test('A47: an arriving walk-in guest stays outside until the floor zone, then joins after returnSec.near', () => {
  const sim = createSim(content, scripted([], { roam: { ...DEFAULT_SIM_INPUTS.roam, arriveHoldSec: 120 }, rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' } }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  sim.step(5);
  assert.equal(sim.snapshot().guests[0].phase, 'arriving');
  move(sim, to('street', 0, 2));
  sim.step(20);
  assert.equal(sim.snapshot().guests[0].phase, 'arriving', 'wandering on the street keeps the guest outside');
  assert.deepEqual(sim.snapshot().guests[0].roam, to('street', 0, 2));
  move(sim, to('floor', 0.5, -3));
  sim.step(2);
  assert.equal(sim.snapshot().guests[0].phase, 'arriving', 'not yet: 4 s');
  sim.step(4);
  assert.equal(sim.snapshot().guests[0].phase, 'waiting_order');
  assert.ok(eventsOf(sim.eventLog(), 'roam_ended').some((e) => e.reason === 'phase'));
});

test('A47: a guest in the line cannot move (not_ready), a car cannot move (wrong_role)', () => {
  const sim = createSim(content, scripted([], { rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' } }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  sim.step(2);
  assert.equal(sim.snapshot().guests[0].phase, 'waiting_order');
  move(sim, to('floor'));
  assert.deepEqual(rejects(sim), ['not_ready']);
  sim.command({ type: 'spawn_player_guest', channel: 'drive_thru' });
  sim.step(1);
  move(sim, to('floor'));
  assert.deepEqual(rejects(sim), ['not_ready', 'wrong_role']);
});

test('A47: an idle roaming guest outside is walked in after assistAfterSec (auto_assist enter)', () => {
  const sim = createSim(content, scripted([], { roam: { ...DEFAULT_SIM_INPUTS.roam, arriveHoldSec: 600 }, assistAfterSec: 30, rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' } }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  sim.step(2);
  move(sim, to('street', 0, 2));
  sim.step(25);
  assert.equal(sim.snapshot().guests[0].phase, 'arriving');
  sim.step(10);
  assert.equal(sim.snapshot().guests[0].phase, 'waiting_order');
  assert.ok(eventsOf(sim.eventLog(), 'auto_assist').some((e) => e.task === 'enter'));
});

test('A47: a take-away guest who roams while waiting for the bag is recalled holdSec after it is ready, and the hand-off waits', () => {
  const sim = createSim(content, scripted([], { rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'off' } }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
  sim.step(1);
  const id = sim.snapshot().guests[0].id;
  // walk to the head of the line and order take-away
  for (let i = 0; i < 40 && sim.snapshot().guests[0].phase !== 'waiting_food'; i++) {
    sim.command({ type: 'player', action: { kind: 'choose_order', dishId: 'bm-bbq-pork', dineIn: false, payment: 'cash' } });
    sim.step(2);
  }
  assert.equal(sim.snapshot().guests.find((g) => g.id === id)?.phase, 'waiting_food');
  move(sim, to('patio', -8, 9));
  assert.deepEqual(sim.snapshot().guests.find((g) => g.id === id)!.roam, to('patio', -8, 9));
  sim.step(900);
  const log = sim.eventLog();
  const recall = eventsOf(log, 'roam_ended').find((e) => e.reason === 'phase');
  assert.ok(recall, 'recalled');
  const handed = eventsOf(log, 'handed_off').find((e) => e.guestId === id);
  if (handed) assert.ok(handed.t >= recall.t, 'the bag is handed over only after the recall');
});

test('replay: the same commands give the same log, with moves in the script', () => {
  const run = () => {
    const sim = shop([{ atSec: 5, dishId: 'bm-bbq-pork', channel: 'walk_up' }], 'anh');
    for (let i = 0; i < 12; i++) {
      move(sim, to(i % 2 ? 'floor' : 'patio', 1 + i * 0.05, -3));
      sim.step(15);
    }
    return JSON.stringify(sim.eventLog() as SimEvent[]);
  };
  assert.equal(run(), run());
});

test('a player who only sends move_to every 10 game-s never stalls any role (assist and the call back keep the shop running)', () => {
  const cases: Array<[StaffId, boolean]> = [['anh', false], ['son', false], ['anh', true]];
  for (const [who, ownerAtFront] of cases) {
    const inputs = { ...DEFAULT_SIM_INPUTS, rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: (ownerAtFront ? 'son' : 'anh') as StaffId } };
    const sim = createSim(content, inputs, SEED);
    sim.command({ type: 'open_shop' });
    sim.command({ type: 'take_control', target: { kind: 'staff', id: who } });
    const lastRate = inputs.arrivalRates.reduce((m, r) => Math.max(m, r.toSec), 0);
    for (let t = 0; t < lastRate; t += 10) {
      move(sim, to(t % 20 ? 'floor' : 'patio', (t % 7) * 0.5, -3));
      sim.step(10);
    }
    sim.command({ type: 'close_shop' });
    let extra = 0;
    while (!sim.isIdle() && extra < 4 * 3600) {
      move(sim, to(extra % 20 ? 'floor' : 'patio', 1, -3));
      sim.step(10);
      extra += 10;
    }
    assert.ok(sim.isIdle(), `${who} wanders and the shop still finishes`);
    assert.equal(sim.snapshot().tickets.length, 0);
    assert.ok(types(sim).includes('player_moved'));
  }
});
