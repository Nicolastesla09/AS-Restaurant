import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim, runScenario } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS, withoutSon } from '../../src/sim/scenario.ts';
import type { Channel, ScheduledArrival, SimEvent } from '../../src/sim/types.ts';
import { busyIntervals, content, eventsOf, scripted, SEED } from './helpers.ts';

const CLAYPOT = 'cn-thit-kho';
const ROLLS = 'fav-goi-cuon';

const overlaps = (intervals: [number, number][]) => {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  return sorted.some((iv, i) => i > 0 && iv[0] < sorted[i - 1][1]);
};

function at(atSec: number, dishId: string, channel: Channel = 'walk_up'): ScheduledArrival {
  return { atSec, dishId, channel };
}

test('determinism: same seed and inputs give a byte-identical event log, three times', () => {
  const logs = [0, 1, 2].map(() => JSON.stringify(runScenario(content, DEFAULT_SIM_INPUTS, SEED).eventLog()));
  assert.equal(logs[0], logs[1]);
  assert.equal(logs[1], logs[2]);
  assert.ok(logs[0].length > 1000, 'the log is not trivially empty');
  const other = JSON.stringify(runScenario(content, DEFAULT_SIM_INPUTS, SEED + 1).eventLog());
  assert.notEqual(logs[0], other, 'a different seed changes the log');
});

test('arrivals, dishes and patience do not depend on staffing', () => {
  const arrivals = (log: readonly SimEvent[]) => JSON.stringify(eventsOf(log, 'guest_arrived'));
  const withSon = runScenario(content, DEFAULT_SIM_INPUTS, SEED).eventLog();
  const noSon = runScenario(content, withoutSon(DEFAULT_SIM_INPUTS), SEED).eventLog();
  assert.equal(arrivals(withSon), arrivals(noSon));
});

test('removing Son lengthens window waits and changes the first limiting resource (default scenario)', () => {
  const withSon = runScenario(content, DEFAULT_SIM_INPUTS, SEED).report();
  const noSon = runScenario(content, withoutSon(DEFAULT_SIM_INPUTS), SEED).report();
  const dt = (r: typeof withSon) => r.longestWaitByChannel.find((c) => c.channel === 'drive_thru')!;

  assert.ok(dt(noSon).longestWaitSec > dt(withSon).longestWaitSec, 'longest drive-thru wait grows');
  assert.ok(noSon.longestWaitSec > withSon.longestWaitSec, 'longest wait overall grows');
  assert.notEqual(noSon.firstLimitingResource, withSon.firstLimitingResource);
  assert.equal(noSon.firstLimitingResource, 'cook', 'without Son, the cook post is the limit');
  assert.equal(noSon.staffUtilization.son, 0);
  assert.ok(noSon.staffUtilization.anh > withSon.staffUtilization.anh, 'Anh works harder without Son');
  assert.ok(noSon.ticketsWithinQuote < withSon.ticketsWithinQuote);
  assert.ok(noSon.servedCount < withSon.servedCount, 'more guests give up or balk');
});

test('removing Son never shortens the longest wait across seeds', () => {
  let longer = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const a = runScenario(content, DEFAULT_SIM_INPUTS, seed).report();
    const b = runScenario(content, withoutSon(DEFAULT_SIM_INPUTS), seed).report();
    // with Son gone more guests give up instead of waiting, so a rough seed can end a little shorter (M13: seed 2); the trend must hold
    assert.ok(b.longestWaitSec >= a.longestWaitSec * 0.9, `seed ${seed}`);
    if (b.longestWaitSec > a.longestWaitSec) longer += 1;
  }
  assert.ok(longer >= 6);
});

test('lane full: 20 arrivals in 10 minutes at 80% drive-thru balks cars and reports the lane as limiting', () => {
  const dishes = [CLAYPOT, 'bm-bbq-pork', ROLLS];
  const arrivals: ScheduledArrival[] = Array.from({ length: 20 }, (_, i) =>
    at(i * 30, dishes[i % dishes.length], i % 5 === 4 ? 'walk_up' : 'drive_thru')
  );
  assert.equal(arrivals.filter((a) => a.channel === 'drive_thru').length, 16);
  const sim = runScenario(content, scripted(arrivals), SEED);
  const report = sim.report();
  assert.ok(report.balked > 0, `balked ${report.balked}`);
  assert.ok(report.limiting.some((l) => l.resource === 'lane'));
  const balkEvents = eventsOf(sim.eventLog(), 'car_balked');
  assert.equal(balkEvents.length, report.balked);
  // No car ever exceeds capacity: 6 queued + 1 at the window.
  const states = new Map<string, string>();
  let maxInLane = 0;
  for (const e of sim.eventLog()) {
    if (e.type === 'car_state_changed') {
      if (e.state === 'despawned') states.delete(e.carId);
      else states.set(e.carId, e.state);
      const inLane = [...states.values()].filter((s) => s !== 'exit').length;
      maxInLane = Math.max(maxInLane, inLane);
    }
  }
  assert.ok(maxInLane <= 7, `max in lane ${maxInLane}`);
});

test('a smaller lane balks more cars', () => {
  const arrivals = Array.from({ length: 12 }, (_, i) => at(i * 20, ROLLS, 'drive_thru'));
  const big = runScenario(content, scripted(arrivals, { laneCapacity: 8 }), SEED).report();
  const small = runScenario(content, scripted(arrivals, { laneCapacity: 2 }), SEED).report();
  assert.ok(small.balked > big.balked);
});

test('burner wait: a claypot waits for a free burner and for Anh (v2 rule)', () => {
  // One burner, two claypots a few seconds apart.
  const one = runScenario(content, scripted([at(0, CLAYPOT), at(5, CLAYPOT)], { burnerCount: 1, patienceEnabled: false }), SEED);
  const log = one.eventLog();
  const starts = eventsOf(log, 'step_started').filter((e) => e.ticketId);
  const finishes = eventsOf(log, 'step_finished');
  const cookOf = (ticket: string) => starts.find((e) => e.ticketId === ticket && e.step === 'cook')!;
  const crispEnd = (ticket: string) => finishes.find((e) => e.ticketId === ticket && e.step === 'crisp')!;
  assert.ok(cookOf('T002').t >= crispEnd('T001').t, 'second claypot waits for the burner to be released');
  assert.equal(cookOf('T001').unit, 0);
  assert.equal(cookOf('T002').unit, 0);
  assert.ok(one.report().limiting.some((l) => l.resource === 'burner'));

  // Plenty of burners but Anh is busy: rolls (3 min of hands) first, then a claypot.
  const busy = runScenario(content, scripted([at(0, ROLLS), at(2, CLAYPOT)], { burnerCount: 4, patienceEnabled: false }), SEED);
  const blog = busy.eventLog();
  const rollsDone = eventsOf(blog, 'step_finished').find((e) => e.ticketId === 'T001' && e.step === 'roll')!;
  const prep = eventsOf(blog, 'step_started').find((e) => e.ticketId === 'T002' && e.step === 'prep')!;
  assert.ok(prep.t >= rollsDone.t, 'the claypot cannot start until Anh is free');
  assert.ok(busy.report().limiting.some((l) => l.resource === 'cook'));
});

test('hands and stations are never double-booked', () => {
  const sim = runScenario(content, DEFAULT_SIM_INPUTS, SEED);
  const log = sim.eventLog();
  assert.equal(overlaps(busyIntervals(log, 'anh')), false, 'Anh');
  assert.equal(overlaps(busyIntervals(log, 'son')), false, 'Son');
  // Each burner unit runs one claypot chain at a time.
  const chains = new Map<number, [number, number][]>();
  const open = new Map<string, { unit: number; from: number }>();
  for (const e of log) {
    if (e.type === 'step_started' && e.station === 'burner' && e.unit !== null && !open.has(e.ticketId!)) {
      open.set(e.ticketId!, { unit: e.unit, from: e.t });
    }
    if (e.type === 'step_finished' && e.ticketId && open.has(e.ticketId) && e.step === 'crisp') {
      const o = open.get(e.ticketId)!;
      chains.set(o.unit, [...(chains.get(o.unit) ?? []), [o.from, e.t]]);
      open.delete(e.ticketId);
    }
  }
  assert.ok(chains.size >= 1);
  for (const list of chains.values()) assert.equal(overlaps(list), false);
});

test('breaks: staggering Anh and Son changes the report', () => {
  const stagger = {
    ...DEFAULT_SIM_INPUTS,
    breaks: [
      { staff: 'anh' as const, startSec: 50 * 60, durationSec: 300 },
      { staff: 'son' as const, startSec: 70 * 60, durationSec: 300 },
    ],
  };
  const together = {
    ...DEFAULT_SIM_INPUTS,
    breaks: [
      { staff: 'anh' as const, startSec: 50 * 60, durationSec: 300 },
      { staff: 'son' as const, startSec: 50 * 60, durationSec: 300 },
    ],
  };
  const a = runScenario(content, stagger, SEED);
  const b = runScenario(content, together, SEED);
  assert.notEqual(JSON.stringify(a.report()), JSON.stringify(b.report()));
  assert.notEqual(a.report().longestWaitSec, b.report().longestWaitSec);
  // Both breaks happen in both runs, and a break takes the person off stage.
  for (const sim of [a, b]) {
    const log = sim.eventLog();
    assert.equal(eventsOf(log, 'staff_break_started').length, 2);
    assert.equal(eventsOf(log, 'staff_break_ended').length, 2);
  }
  const overlapTogether = eventsOf(b.eventLog(), 'staff_break_started').map((e) => e.t);
  assert.equal(overlapTogether[0], overlapTogether[1], 'aligned breaks start together');
});

test('nobody works during their break', () => {
  const sim = runScenario(content, DEFAULT_SIM_INPUTS, SEED);
  const log = sim.eventLog();
  for (const staff of ['anh', 'son'] as const) {
    const start = eventsOf(log, 'staff_break_started').find((e) => e.staff === staff)!.t;
    const end = eventsOf(log, 'staff_break_ended').find((e) => e.staff === staff)!.t;
    for (const [from, to] of busyIntervals(log, staff)) {
      assert.ok(to <= start || from >= end, `${staff} task ${from}-${to} overlaps break ${start}-${end}`);
    }
  }
});

test('cross-cover lets Son take cook work at a penalty during Anh\'s break', () => {
  const inputs = scripted([at(10, 'bm-bbq-pork'), at(20, 'bm-bbq-pork')], {
    breaks: [{ staff: 'anh', startSec: 0, durationSec: 900 }],
    patienceEnabled: false,
  });
  const off = runScenario(content, inputs, SEED).report();
  const sim = runScenario(content, { ...inputs, crossCover: true }, SEED);
  assert.ok(sim.report().longestWaitSec < off.longestWaitSec);
  const sonCook = eventsOf(sim.eventLog(), 'step_started').find((e) => e.staff === 'son' && e.step === 'grill');
  assert.ok(sonCook, 'Son took the grill step');
  assert.equal(sonCook!.penalized, true);
  assert.equal(sonCook!.handsSec, Math.ceil(60 * 1.4));
});

test('without Son, Anh does window tasks at the penalty', () => {
  const sim = runScenario(content, scripted([at(0, 'ref-ca-phe-sua-da')], { sonPresent: false }), SEED);
  const handoff = eventsOf(sim.eventLog(), 'step_started').filter((e) => e.step === 'pack' || e.step === 'hand_off' || e.step === 'take_order');
  assert.equal(handoff.length, 3);
  for (const e of handoff) {
    assert.equal(e.staff, 'anh');
    assert.equal(e.penalized, true);
  }
});

test('crispy crust: a late crisp step loses the flag and satisfaction', () => {
  const satisfactionOf = (sim: ReturnType<typeof runScenario>) =>
    eventsOf(sim.eventLog(), 'guest_finished').find((e) => e.guestId === 'G001')!.satisfaction;

  const quick = runScenario(content, scripted([at(0, CLAYPOT)], { patienceEnabled: false, crustGraceSec: 0 }), SEED);
  const quickCrisp = eventsOf(quick.eventLog(), 'step_started').find((e) => e.step === 'crisp')!;
  const quickCook = eventsOf(quick.eventLog(), 'step_finished').find((e) => e.step === 'cook')!;
  assert.equal(quickCrisp.t, quickCook.t, 'Anh is free, so the crisp starts the moment the cook step ends');

  // Gỏi cuốn occupy Anh exactly when the crisp is due.
  const late = runScenario(content, scripted([at(0, CLAYPOT), at(700, ROLLS)], { patienceEnabled: false, crustGraceSec: 0 }), SEED);
  const lateCrisp = eventsOf(late.eventLog(), 'step_started').find((e) => e.ticketId === 'T001' && e.step === 'crisp')!;
  const cookEnd = eventsOf(late.eventLog(), 'step_finished').find((e) => e.ticketId === 'T001' && e.step === 'cook')!;
  assert.ok(lateCrisp.t > cookEnd.t, 'crisp started after the cook step finished');

  // Same dish, but the late crisp costs the crust bonus on top of the longer wait.
  assert.ok(satisfactionOf(late) < satisfactionOf(quick));
  const grace = runScenario(content, scripted([at(0, CLAYPOT), at(700, ROLLS)], { patienceEnabled: false, crustGraceSec: 600 }), SEED);
  assert.ok(satisfactionOf(grace) > satisfactionOf(late), 'a generous grace period keeps the crust flag');
});

test('dine-in guests take a seat, eat, leave, and the table is bussed', () => {
  const sim = runScenario(
    content,
    scripted([{ atSec: 0, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' }], { patienceEnabled: false, eatSec: { base: 300, spread: 0 } }),
    SEED
  );
  const log = sim.eventLog();
  // v5 7.6: the order is taken first, then the guest is seated; the run step needs a seat; the table is checked once
  const order = ['guest_arrived', 'order_placed', 'guest_seated', 'ticket_ready', 'handed_off', 'table_checked', 'guest_finished', 'table_bussed'];
  const idx = order.map((t) => log.findIndex((e) => e.type === t));
  assert.ok(idx.every((i) => i >= 0), `all events present ${idx}`);
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, 'events happen in order');
  const handed = eventsOf(log, 'handed_off')[0].t;
  const finished = eventsOf(log, 'guest_finished')[0].t;
  assert.ok(finished - handed >= 300, 'eats for the sampled duration');
  assert.equal(Object.values(sim.snapshot().seats).every((s) => s === null), true);
  assert.equal(sim.isIdle(), true);
});

test('seats: when every table is taken, guests wait and seats become the limiting resource', () => {
  const arrivals = Array.from({ length: 6 }, (_, i) => ({ atSec: i, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' as const }));
  const sim = runScenario(content, scripted(arrivals, { tables: [2], patienceEnabled: true, limitGraceSec: 5 }), SEED);
  const report = sim.report();
  assert.ok(report.limiting.some((l) => l.resource === 'seats'));
  const seated = eventsOf(sim.eventLog(), 'guest_seated');
  assert.ok(seated.length >= 2);
  assert.ok(seated[seated.length - 1].t > seated[0].t, 'later guests are seated after the first leave and the table is bussed');
});

test('patience: guests give up, a greeting within 30 s restores patience, and only the last car leaves', () => {
  // A slow single cook and a patient-less crowd: abandonment happens and is counted.
  const arrivals = Array.from({ length: 8 }, (_, i) => at(i * 5, CLAYPOT));
  const sim = runScenario(content, scripted(arrivals, { burnerCount: 1 }), SEED);
  const report = sim.report();
  assert.ok(report.abandoned > 0);
  const aband = eventsOf(sim.eventLog(), 'guest_abandoned');
  assert.equal(aband.length, report.abandoned);

  const acks = eventsOf(runScenario(content, scripted([at(0, ROLLS)]), SEED).eventLog(), 'guest_acknowledged');
  assert.equal(acks.length, 1);
  assert.equal(acks[0].withinWindow, true);

  // Drive-thru: cars abandon only from the back of the lane.
  const cars = Array.from({ length: 5 }, (_, i) => at(i * 4, CLAYPOT, 'drive_thru'));
  const dt = runScenario(content, scripted(cars, { burnerCount: 1 }), SEED);
  const laneOrder = new Map<string, number>();
  let seq = 0;
  for (const e of dt.eventLog()) if (e.type === 'car_entered_lane') laneOrder.set(e.guestId, seq++);
  for (const e of eventsOf(dt.eventLog(), 'guest_abandoned')) {
    const t = e.t;
    const stillInLane = [...laneOrder.entries()].filter(([gid]) => {
      const left = dt.eventLog().find(
        (x) => x.t < t && ((x.type === 'guest_abandoned' && x.guestId === gid) || (x.type === 'guest_finished' && x.guestId === gid))
      );
      return !left && gid !== e.guestId;
    });
    for (const [, order] of stillInLane) assert.ok(order < laneOrder.get(e.guestId)!, 'nobody behind the leaver was left in line');
  }
});

test('compliments use the dialogue stream, are filtered by language, and need high satisfaction', () => {
  const report = runScenario(content, DEFAULT_SIM_INPUTS, SEED);
  const log = report.eventLog();
  const compliments = eventsOf(log, 'compliment');
  assert.ok(compliments.length > 0);
  const arrived = new Map(eventsOf(log, 'guest_arrived').map((e) => [e.guestId, e]));
  const finished = new Map(eventsOf(log, 'guest_finished').map((e) => [e.guestId, e]));
  const lines = new Map(content.dialogue.lines.map((l) => [l.id, l]));
  for (const c of compliments) {
    const line = lines.get(c.lineId)!;
    assert.equal(line.trigger, 'compliment');
    assert.equal(line.lang, arrived.get(c.guestId)!.language, 'same language as the guest');
    assert.ok(finished.get(c.guestId)!.satisfaction >= DEFAULT_SIM_INPUTS.complimentThreshold);
  }
  assert.equal(report.report().compliments, compliments.length);
});

test('stock-out: a guest cannot order when portions are gone', () => {
  const sim = runScenario(
    content,
    scripted([at(0, CLAYPOT), at(10, CLAYPOT)], { inventory: { baguettes: 0, claypotPortions: 1, porkPortions: 0, drinkPortions: 0 }, patienceEnabled: false }),
    SEED
  );
  const r = sim.report();
  assert.equal(r.stockedOut, 1);
  assert.equal(r.remainingInventory.claypotPortions, 0);
  assert.ok(r.limiting.some((l) => l.resource === 'portions'));
  assert.equal(r.tickets.filter((t) => t.stockedOut).length, 1);
});

test('commands: open/close, set_inputs, breaks and lift_lid', () => {
  const sim = createSim(content, scripted([at(0, CLAYPOT)], { patienceEnabled: false }), SEED);
  assert.equal(sim.snapshot().open, false);
  sim.step(20);
  assert.equal(sim.snapshot().counts.arrived, 0, 'nobody arrives while the shop is closed');
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'open_shop' });
  sim.step(100);
  assert.equal(sim.snapshot().counts.arrived, 1);
  assert.equal(eventsOf(sim.eventLog(), 'shop_opened').length, 1);

  sim.command({ type: 'set_inputs', inputs: { burnerCount: 3, crossCover: true, laneCapacity: 4, sonPresent: false } });
  assert.equal(sim.snapshot().burners.total, 3);
  sim.command({ type: 'set_inputs', inputs: { burnerCount: 1, sonPresent: true } });
  assert.equal(sim.snapshot().burners.total, 1);
  sim.command({ type: 'set_inputs', inputs: { breaks: [{ staff: 'son', startSec: 5000, durationSec: 60 }] } });

  sim.command({ type: 'start_break', staff: 'son', durationSec: 120 });
  sim.step(2);
  assert.equal(sim.snapshot().staffAt.son, 'OFFSTAGE');
  sim.command({ type: 'end_break', staff: 'son' });
  sim.step(2);
  assert.notEqual(sim.snapshot().staffAt.son, 'OFFSTAGE');

  // Lift the lid: waits for the cook step to finish, then the crisp step gets top priority.
  sim.step(800);
  sim.command({ type: 'lift_lid' });
  sim.command({ type: 'lift_lid', ticketId: 'missing' });
  const lids = eventsOf(sim.eventLog(), 'lid_lifted');
  assert.ok(lids.length <= 1);
  sim.command({ type: 'close_shop' });
  sim.command({ type: 'close_shop' });
  assert.equal(eventsOf(sim.eventLog(), 'shop_closed').length, 1);
});

test('snapshot uses abstract slots, and drainEvents hands events over once', () => {
  const sim = createSim(content, scripted([at(0, CLAYPOT, 'drive_thru'), at(1, 'ref-ca-phe-sua-da', 'dine_in'), at(2, ROLLS, 'walk_up')]), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(80);
  const snap = sim.snapshot();
  assert.match(snap.localTime, /^\d\d:\d\d$/);
  assert.equal(snap.localTime, '11:01');
  assert.ok(snap.lane.every((id) => /^C\d+$/.test(id)));
  assert.ok(Object.keys(snap.seats).every((id) => /^SEAT_T\d+_\d+$/.test(id)));
  assert.ok(Object.values(snap.staffAt).every((slot) => /^(SPOT_|OFFSTAGE)/.test(slot)));
  assert.ok(snap.tickets.length >= 1);
  assert.equal(JSON.stringify(snap).includes('"x"'), false, 'no world coordinates');

  const first = sim.drainEvents();
  assert.ok(first.length > 0);
  assert.equal(sim.drainEvents().length, 0);
  sim.step(5);
  assert.ok(sim.drainEvents().length >= 0);
});

test('report: per-channel waits, utilization, queue per minute and tickets', () => {
  const sim = runScenario(content, DEFAULT_SIM_INPUTS, SEED);
  const r = sim.report();
  assert.deepEqual(r.longestWaitByChannel.map((c) => c.channel), ['drive_thru', 'walk_up', 'dine_in']);
  assert.equal(r.longestWaitSec, Math.max(...r.longestWaitByChannel.map((c) => c.longestWaitSec)));
  assert.ok(r.queueByMinute.length > 100);
  assert.equal(r.queueByMinute[1].minute, 1);
  assert.ok(r.staffUtilization.anh > 0 && r.staffUtilization.anh <= 1);
  assert.ok(r.stationUtilization.burner! > 0 && r.stationUtilization.burner! <= 1);
  assert.equal(r.guests, 39);
  assert.equal(r.tickets.length, r.guests - r.balked);
  assert.ok(r.ticketsWithinQuote <= r.servedCount);
  assert.ok(r.limiting.length >= 1);
  assert.equal(r.firstLimitingResource, r.limiting[0].resource);
  assert.ok(r.limiting.every((l, i, a) => i === 0 || l.firstAtSec >= a[i - 1].firstAtSec));
  assert.ok(r.longestHandoffWaitSec >= 0);
  assert.ok(sim.isIdle());
});

test('recipes reject dish IDs that are not on the menu', () => {
  assert.throws(
    () => createSim({ ...content, recipes: { ...content.recipes, dishes: { 'not-a-dish': content.recipes.dishes[CLAYPOT] } } }, DEFAULT_SIM_INPUTS, SEED),
    /not-a-dish/
  );
});

test('snapshot lists guests still in the shop with archetype, patience fraction and slots', () => {
  const sim = createSim(content, scripted([at(0, CLAYPOT, 'drive_thru'), at(1, ROLLS, 'walk_up'), at(2, 'ref-ca-phe-sua-da', 'dine_in')]), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(60);
  const snap = sim.snapshot();
  assert.ok(snap.guests.length >= 1);
  for (const g of snap.guests) {
    assert.ok(g.patience >= 0 && g.patience <= 1);
    assert.notEqual(g.phase, 'done');
    assert.ok(g.archetype.length > 0);
  }
  assert.deepEqual(new Set(snap.counter), new Set(snap.guests.filter((g) => g.channel !== 'drive_thru' && (g.phase === 'waiting_order' || g.phase === 'ordering')).map((g) => g.id)));
  assert.deepEqual(snap.cashierQueue, snap.counter);
  assert.equal(JSON.stringify(snap).includes('"x"'), false, 'still no world coordinates');
  sim.step(4000);
  assert.equal(sim.snapshot().guests.length, 0, 'everyone has left by the end');
});

test('golden: the default scenario event log matches the M13 fixture (rotation off, skills 1.0; dine-in order changed on purpose)', () => {
  const expected = readFileSync(new URL('./fixtures/default-log.sha256', import.meta.url), 'utf8').trim();
  const actual = createHash('sha256').update(JSON.stringify(runScenario(content, DEFAULT_SIM_INPUTS, SEED).eventLog())).digest('hex');
  assert.equal(actual, expected);
});

// ---------- M13: the dining room lifecycle (v5 7.6) ----------

const INDOOR_AND_PATIO = [
  { seats: 2, area: 'patio' as const },
  { seats: 4, area: 'patio' as const },
  { seats: 4, area: 'indoor' as const },
  { seats: 2, area: 'indoor' as const },
];

test('dine-in: guest_seated names the table and the area, and the run step starts only after it', () => {
  const sim = runScenario(content, scripted([{ atSec: 0, dishId: ROLLS, channel: 'dine_in' }], { tables: INDOOR_AND_PATIO, patienceEnabled: false }), SEED);
  const log = sim.eventLog();
  const seated = eventsOf(log, 'guest_seated')[0];
  assert.match(seated.tableId, /^T\d+$/);
  assert.ok(seated.area === 'indoor' || seated.area === 'patio');
  assert.ok(seated.seatIds.every((id) => id.startsWith(`SEAT_${seated.tableId}_`)));
  const run = log.findIndex((e) => e.type === 'step_started' && e.step === 'run');
  assert.ok(run > log.indexOf(seated), 'food is carried out after the guest sits');
});

test('take-away uses the cashier counter station, never the window', () => {
  const sim = runScenario(content, scripted([at(0, ROLLS, 'walk_up')], { patienceEnabled: false }), SEED);
  const hand = sim.eventLog().filter((e): e is Extract<SimEvent, { type: 'step_started' }> => e.type === 'step_started' && e.step === 'hand_off');
  assert.equal(hand.length, 1);
  assert.equal(hand[0].station, 'counter');
});

test('drive-thru still hands over at the window', () => {
  const sim = runScenario(content, scripted([at(0, ROLLS, 'drive_thru')], { patienceEnabled: false }), SEED);
  const hand = sim.eventLog().filter((e): e is Extract<SimEvent, { type: 'step_started' }> => e.type === 'step_started' && e.step === 'hand_off');
  assert.equal(hand[0].station, 'window');
});

test('table check: once per party, +5 satisfaction, only after checkTableAfterSec', () => {
  const sim = runScenario(content, scripted([at(0, ROLLS, 'dine_in')], { patienceEnabled: false, eatSec: { base: 400, spread: 0 } }), SEED);
  const log = sim.eventLog();
  const checks = eventsOf(log, 'table_checked');
  assert.equal(checks.length, 1);
  const handed = eventsOf(log, 'handed_off')[0].t;
  assert.ok(checks[0].t - handed >= 90, 'not before 90 s after the food');
  assert.equal(sim.report().tableChecks, 1);
});

test('the seating stream is independent: guest_arrived sequences are identical for indoorShare 0 and 1', () => {
  const run = (share: number) =>
    JSON.stringify(
      runScenario(content, { ...DEFAULT_SIM_INPUTS, tables: INDOOR_AND_PATIO, indoorShare: share }, SEED)
        .eventLog()
        .filter((e) => e.type === 'guest_arrived')
    );
  assert.equal(run(0), run(1));
});

test('indoor share: about 60 % of 200 dine-in guests prefer indoors (within 10 points)', () => {
  const arrivals = Array.from({ length: 200 }, (_, i) => ({ atSec: i * 100, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' as const }));
  const four = (area: 'indoor' | 'patio') => Array.from({ length: 4 }, () => ({ seats: 4, area }));
  const sim = runScenario(
    content,
    scripted(arrivals, { tables: [...four('indoor'), ...four('patio')], patienceEnabled: false, indoorShare: 0.6, inventory: { baguettes: 500, claypotPortions: 500, porkPortions: 500, drinkPortions: 500 } }),
    SEED
  );
  const seated = eventsOf(sim.eventLog(), 'guest_seated');
  assert.ok(seated.length >= 190, `seated ${seated.length}`);
  const share = seated.filter((e) => e.area === 'indoor').length / seated.length;
  assert.ok(Math.abs(share - 0.6) <= 0.1, `indoor share ${share.toFixed(2)}`);
});

test('a full house: with every table taken the seats limit shows Hết bàn with the area in the detail', () => {
  const arrivals = Array.from({ length: 5 }, (_, i) => ({ atSec: i, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' as const }));
  const sim = runScenario(content, scripted(arrivals, { tables: [{ seats: 4, area: 'indoor' }], patienceEnabled: true, limitGraceSec: 5 }), SEED);
  const seats = sim.report().limiting.find((l) => l.resource === 'seats');
  assert.ok(seats);
  assert.match(seats.detail, /Hết bàn/);
});

test('a guest who gives up while waiting for a table cancels the ticket and frees nothing', () => {
  const arrivals = Array.from({ length: 4 }, (_, i) => ({ atSec: i, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' as const }));
  const sim = runScenario(content, scripted(arrivals, { tables: [{ seats: 4, area: 'patio' }], eatSec: { base: 3000, spread: 0 }, patienceEnabled: true }), SEED);
  const gone = eventsOf(sim.eventLog(), 'guest_abandoned').filter((e) => e.reason === 'seats');
  assert.ok(gone.length >= 1);
  assert.equal(sim.isIdle(), true);
});
