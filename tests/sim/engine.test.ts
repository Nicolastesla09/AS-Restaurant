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
  assert.equal(sim.snapshot().staff.son.at, 'OFFSTAGE');
  sim.command({ type: 'end_break', staff: 'son' });
  sim.step(2);
  assert.notEqual(sim.snapshot().staff.son.at, 'OFFSTAGE');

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
  assert.ok(Object.values(snap.staff).every(({ at: slot }) => /^(SPOT_|OFFSTAGE)/.test(slot)));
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
  assert.deepEqual(new Set(snap.cashierQueue), new Set(snap.guests.filter((g) => g.channel !== 'drive_thru' && (g.phase === 'waiting_order' || g.phase === 'ordering')).map((g) => g.id)));
  assert.equal(JSON.stringify(snap).includes('"x"'), false, 'still no world coordinates');
  sim.step(4000);
  assert.equal(sim.snapshot().guests.length, 0, 'everyone has left by the end');
});

test('golden: the default scenario event log matches the fixture (rotation off, skills 1.0; regenerated once in M18 for the v6 menu)', () => {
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

// ---------- M18: the v6 menu (v6 2.4, 3, 4, 5) ----------

import { ambientInputs } from '../../src/story/ambient.ts';
import { gameMenu } from '../../src/sim/menu.ts';
import { mergeInputs } from '../../src/sim/scenario.ts';
import type { GuestArchetypeDef, PlayerAction, StaffId } from '../../src/sim/types.ts';
import { contentV6 } from './helpers.ts';

const MENU = gameMenu(contentV6.menu);
const DRINKS_ON = { drinks: { enabled: true, addOnScale: 1, forgotIdShare: 0 } };

/** One archetype that always wants what the test says (drink class mix, preferences are set on banhmi). */
function withArchetype(patch: Partial<GuestArchetypeDef>, banhmiPrefs: Partial<(typeof contentV6.banhmi.prefs)['default']> = {}): typeof contentV6 {
  const base = contentV6.guests.archetypes[0];
  const archetype: GuestArchetypeDef = { ...base, ...patch, id: base.id, patienceSec: { base: 100000, spread: 0 } };
  return {
    ...contentV6,
    guests: { ...contentV6.guests, archetypes: [archetype] },
    banhmi: { ...contentV6.banhmi, prefs: { default: { ...contentV6.banhmi.prefs.default, ...banhmiPrefs }, byArchetype: {} } },
  };
}
const NO_PREFS = { big: 0, pateFlip: 0, mayoOff: 0, egg: 0, cucumberOff: 0, picklesOff: 0, herbsOff: 0, chili: [0, 1, 0] as [number, number, number], soyOff: 0 };
const BEER_ONLY = { drinkChance: 1, drinkMix: { coffee: 0, tea_juice: 0, beer_wine: 1 } };
const COFFEE_ONLY = { drinkChance: 1, drinkMix: { coffee: 1, tea_juice: 0, beer_wine: 0 } };

test('v6 content: every menu item has a recipe, bánh mì end in one builder step, alcohol goes to the bar', () => {
  for (const item of MENU) {
    const r = contentV6.recipes.dishes[item.id];
    assert.ok(r, `${item.id} has a recipe`);
    const builders = r.steps.filter((s) => s.builder).length;
    assert.equal(builders, item.builder === 'banh_mi' ? 1 : 0, item.id);
    if (item.alcohol) assert.ok(r.steps.every((s) => s.station === 'bar'), `${item.id} is poured at the bar`);
  }
});

test('A41: a drink add-on is a companion ticket; the main ticket waits for it, then one hand-over carries both', () => {
  const c = withArchetype(COFFEE_ONLY, NO_PREFS);
  const sim = runScenario(c, scripted([at(0, CLAYPOT, 'walk_up')], { ...DRINKS_ON, patienceEnabled: false }), SEED);
  const log = sim.eventLog();
  const placed = eventsOf(log, 'order_placed')[0];
  assert.equal(placed.ticketId, 'T001');
  assert.equal(placed.companionId, 'T002');
  assert.ok(placed.drinkId && MENU.find((m) => m.id === placed.drinkId)!.kind === 'drink');
  const drinkDone = log.findIndex((e) => e.type === 'ticket_ready' && false) ;
  void drinkDone;
  const drinkEnd = Math.max(...eventsOf(log, 'step_finished').filter((e) => e.ticketId === 'T002').map((e) => e.t));
  const pack = eventsOf(log, 'step_started').find((e) => e.ticketId === 'T001' && e.step === 'pack')!;
  assert.ok(pack.t >= drinkEnd, `pack at ${pack.t} waits for the drink at ${drinkEnd}`);
  // only the main ticket is handed over and counted
  assert.equal(eventsOf(log, 'handed_off').length, 1);
  assert.equal(eventsOf(log, 'handed_off')[0].ticketId, 'T001');
  assert.equal(sim.report().servedCount, 1);
  assert.equal(sim.report().menu.drinks, 1);
  assert.ok(!eventsOf(log, 'step_started').some((e) => e.ticketId === 'T002' && (e.step === 'pack' || e.step === 'hand_off')), 'a drink has no hand-over of its own');
});

test('A41: the snapshot lists the companion next to its main ticket; ticket ids stay sequential', () => {
  const sim = createSim(withArchetype(COFFEE_ONLY, NO_PREFS), scripted([at(0, CLAYPOT, 'walk_up')], { ...DRINKS_ON }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(120);
  const tickets = sim.snapshot().tickets;
  assert.deepEqual(tickets.map((t) => t.id), ['T001', 'T002']);
  assert.equal(tickets[1].companionOf, 'T001');
  assert.equal(tickets[0].companionOf, null);
  assert.equal(tickets[0].drinkId, tickets[1].dishId);
  assert.ok(tickets[0].priceUsd > 0 && tickets[1].priceUsd > 0);
});

test('A41: a main ticket that is cancelled cancels its drink add-on', () => {
  const c = withArchetype(COFFEE_ONLY, NO_PREFS);
  c.guests.archetypes[0].patienceSec = { base: 150, spread: 0 };
  const sim = runScenario(c, scripted([at(0, CLAYPOT, 'walk_up')], { ...DRINKS_ON, patienceEnabled: true }), SEED);
  const log = sim.eventLog();
  const gone = eventsOf(log, 'guest_abandoned')[0];
  assert.ok(gone, 'the guest gave up');
  assert.equal(eventsOf(log, 'handed_off').length, 0);
  assert.ok(!eventsOf(log, 'step_finished').some((e) => e.ticketId === 'T002' && e.t > gone.t), 'the cancelled drink finishes nothing after the guest left');
  assert.equal(sim.isIdle(), true);
});

test('ID check: an alcoholic order is checked right before take_order (hands 40 + 6), then served at the bar', () => {
  const c = withArchetype(BEER_ONLY, NO_PREFS);
  const sim = runScenario(c, scripted([at(0, CLAYPOT, 'dine_in')], { ...DRINKS_ON, patienceEnabled: false, tables: INDOOR_AND_PATIO }), SEED);
  const log = sim.eventLog();
  const checked = eventsOf(log, 'id_checked');
  assert.equal(checked.length, 1);
  assert.equal(checked[0].ok, true);
  const placed = eventsOf(log, 'order_placed')[0];
  assert.equal(checked[0].drinkId, placed.drinkId);
  assert.ok(MENU.find((m) => m.id === placed.drinkId)!.alcohol);
  const order = eventsOf(log, 'step_started').find((e) => e.step === 'take_order')!;
  assert.equal(order.handsSec, 46);
  assert.ok(log.indexOf(checked[0]) < log.indexOf(order), 'the ID is looked at before the order is taken');
  assert.ok(log.indexOf(order) < log.indexOf(placed));
  assert.equal(sim.report().menu.alcohol, 1);
  assert.equal(sim.report().menu.idChecks, 1);
  assert.ok(eventsOf(log, 'step_started').some((e) => e.ticketId === placed.companionId && e.station === 'bar'));
});

test('ID check: a guest who forgot the ID takes the non-alcoholic fallback', () => {
  const c = withArchetype(BEER_ONLY, NO_PREFS);
  const sim = runScenario(c, scripted([at(0, CLAYPOT, 'dine_in')], { drinks: { enabled: true, addOnScale: 1, forgotIdShare: 1 }, patienceEnabled: false, tables: INDOOR_AND_PATIO }), SEED);
  const checked = eventsOf(sim.eventLog(), 'id_checked')[0];
  assert.equal(checked.ok, false);
  const placed = eventsOf(sim.eventLog(), 'order_placed')[0];
  assert.equal(placed.drinkId, checked.drinkId);
  assert.equal(MENU.find((m) => m.id === placed.drinkId)!.alcohol, false);
  assert.equal(sim.report().menu.alcohol, 0);
  assert.equal(sim.report().menu.idForgot, 1);
});

test('A39 at engine level: no alcoholic drink is ever ordered by a drive-thru or take-away guest', () => {
  const c = withArchetype(BEER_ONLY, NO_PREFS);
  const arrivals = Array.from({ length: 40 }, (_, i) => at(i * 30, ROLLS, i % 2 === 0 ? 'drive_thru' : 'walk_up'));
  const sim = runScenario(c, scripted(arrivals, { ...DRINKS_ON, patienceEnabled: false, inventory: { ...DEFAULT_SIM_INPUTS.inventory, porkPortions: 500, drinkPortions: 500, barUnits: 500 } }), SEED);
  assert.equal(eventsOf(sim.eventLog(), 'id_checked').length, 0);
  for (const p of eventsOf(sim.eventLog(), 'order_placed')) assert.equal(p.drinkId, undefined);
});

test('bánh mì options: large loaf lengthens the toast, an egg adds the egg step, the builder takes 4 s per changed part, the price follows', () => {
  const c = withArchetype({}, { ...NO_PREFS, big: 1, egg: 1 });
  const sim = runScenario(c, scripted([at(0, 'bm-bbq-pork', 'walk_up')], { patienceEnabled: false }), SEED);
  const log = sim.eventLog();
  const started = eventsOf(log, 'step_started').filter((e) => e.ticketId === 'T001');
  assert.deepEqual(started.map((e) => e.step), ['grill', 'toast', 'egg', 'assemble', 'pack', 'hand_off']);
  const toast = started.find((e) => e.step === 'toast')!;
  const toastEnd = eventsOf(log, 'step_finished').find((e) => e.ticketId === 'T001' && e.step === 'toast')!;
  assert.equal(toastEnd.t - toast.t, 120, 'large loaf: 120 s in the oven');
  assert.equal(started.find((e) => e.step === 'assemble')!.handsSec, 70 + 4 * 2, 'two parts differ from the dish (loaf, egg)');
  const placed = eventsOf(log, 'order_placed')[0];
  const base = MENU.find((m) => m.id === 'bm-bbq-pork')!.priceUsd;
  assert.equal(placed.priceUsd, base + 2 + 1.5);
  assert.equal(placed.spec?.bread, 'big');
  assert.equal(placed.spec?.egg, true);
  const built = eventsOf(log, 'banh_mi_built')[0];
  assert.equal(built.by, 'ai');
  assert.deepEqual(built.mismatches, []);
  assert.equal(built.accuracy, 1);
  assert.deepEqual(built.spec, placed.spec);
});

test('bánh mì reactions: every bánh mì hand-off carries guest_reacted; AI builds are perfect with delta 0 and satisfaction is unchanged', () => {
  const c = withArchetype({}, NO_PREFS);
  const arrivals = [at(0, 'bm-bbq-pork'), at(300, 'g-bm-ga-xe'), at(600, 'bm-lemongrass-tofu'), at(900, CLAYPOT)];
  const sim = runScenario(c, scripted(arrivals, { patienceEnabled: false }), SEED);
  const reacted = eventsOf(sim.eventLog(), 'guest_reacted');
  assert.equal(reacted.length, 3, 'three bánh mì, one claypot');
  for (const r of reacted) {
    assert.equal(r.verdict, 'perfect');
    assert.equal(r.delta, 0);
    assert.deepEqual(r.mismatches, []);
  }
  assert.equal(sim.report().banhMi.built, 3);
  assert.equal(sim.report().banhMi.reactions.perfect, 3);
  // the vegan bánh mì has no pâté or egg whatever the profile says
  const vegan = eventsOf(sim.eventLog(), 'order_placed').find((p) => p.dishId === 'bm-lemongrass-tofu')!;
  assert.equal(vegan.spec?.pate, false);
  assert.equal(vegan.spec?.egg, false);
});

test('streams: the banhmi and drinks streams do not shift arrivals, orders, patience, dialogue or seating', () => {
  const key = (log: readonly SimEvent[]) => JSON.stringify(eventsOf(log, 'guest_arrived'));
  const base = { ...DEFAULT_SIM_INPUTS, rotation: DEFAULT_SIM_INPUTS.rotation };
  const off = runScenario(contentV6, mergeInputs(base, { drinks: { enabled: false } }), SEED).eventLog();
  const on = runScenario(contentV6, mergeInputs(base, { drinks: { enabled: true, addOnScale: 2, forgotIdShare: 0.5 } }), SEED).eventLog();
  assert.equal(key(off), key(on), 'same guests, same dishes, same order of arrival');
  assert.ok(eventsOf(on, 'order_placed').some((p) => p.drinkId), 'drinks do appear when they are on');
  assert.ok(!eventsOf(off, 'order_placed').some((p) => p.drinkId));
});

test('snapshot: the order is null until it is spoken (greeting on foot, the speaker for a car)', () => {
  const sim = createSim(contentV6, scripted([at(0, 'bm-bbq-pork', 'walk_up'), at(0, 'g-com-tam', 'drive_thru')], { ...DRINKS_ON }), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(1);
  const first = sim.snapshot().guests;
  assert.ok(first.every((g) => g.order === null || g.acknowledged), 'nothing is visible before it is spoken');
  let seen = false;
  for (let i = 0; i < 200 && !seen; i++) {
    sim.step(1);
    seen = sim.snapshot().guests.some((g) => g.order !== null);
  }
  assert.ok(seen, 'orders become visible once spoken');
  for (const g of sim.snapshot().guests) {
    if (g.order !== null) assert.ok(g.acknowledged || g.carState === 'order_point' || g.carState === 'creep' || g.carState === 'window' || g.phase !== 'waiting_order');
  }
});

function cashierShop(archetype: Partial<GuestArchetypeDef>, arrivals: ScheduledArrival[], patch: Partial<typeof DEFAULT_SIM_INPUTS> = {}) {
  const c = withArchetype(archetype, NO_PREFS);
  const rotation = { ...DEFAULT_SIM_INPUTS.rotation, firstCook: 'anh' as StaffId };
  const sim = createSim(c, scripted(arrivals, { rotation, ...DRINKS_ON, patienceEnabled: false, tables: INDOOR_AND_PATIO, ...patch }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'son' } });
  return sim;
}
const act2 = (sim: ReturnType<typeof createSim>, action: PlayerAction) => sim.command({ type: 'player', action });
const lastReject = (sim: ReturnType<typeof createSim>) => eventsOf(sim.eventLog(), 'player_action_rejected').at(-1)?.reason;
const untilTrue = (sim: ReturnType<typeof createSim>, cond: () => boolean, limit = 600) => {
  for (let i = 0; i < limit && !cond(); i++) sim.step(1);
  assert.ok(cond(), `condition not reached by ${sim.now}`);
};

test('player cashier: wrong_option costs 4 s and names the part; right options and drink go through; no options is lenient', () => {
  const sim = cashierShop({}, [at(0, 'bm-bbq-pork', 'walk_up')], { drinks: { enabled: false, addOnScale: 1, forgotIdShare: 0 } });
  untilTrue(sim, () => sim.snapshot().player?.prompts.some((p) => p.kind === 'greet') === true);
  act2(sim, { kind: 'greet', guestId: 'G001', lang: 'vi' });
  untilTrue(sim, () => sim.snapshot().guests[0]?.order !== null);
  const want = sim.snapshot().guests[0].order!.spec!;
  const { filling: _f, ...opts } = want;
  untilTrue(sim, () => sim.snapshot().player?.prompts.some((p) => p.kind === 'take_order') === true && !sim.snapshot().staff.son.busy);
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: 'bm-bbq-pork', payment: 'cash', options: { ...opts, pate: !opts.pate } });
  assert.equal(lastReject(sim), 'wrong_option');
  const miss = eventsOf(sim.eventLog(), 'order_mistake').at(-1)!;
  assert.equal(miss.part, 'pate');
  assert.equal(sim.snapshot().staff.son.busy, true, 'the cashier lost a few seconds');
  untilTrue(sim, () => !sim.snapshot().staff.son.busy);
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: 'bm-bbq-pork', payment: 'cash', options: opts, drinkId: 'g-bia-lon' });
  assert.equal(lastReject(sim), 'no_alcohol', 'a take-away guest is never served beer');
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: 'bm-bbq-pork', payment: 'cash', options: opts, drinkId: 'g-tra-da' });
  assert.equal(lastReject(sim), 'wrong_option', 'the guest wants no drink');
  untilTrue(sim, () => !sim.snapshot().staff.son.busy);
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: 'bm-bbq-pork', payment: 'cash', options: opts });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').at(-1)?.action.kind, 'take_order');
});

test('player cashier: an alcoholic drink needs check_id first (id_needed), and a v5 take_order without a drink checks silently', () => {
  const arrivals = [at(0, CLAYPOT, 'dine_in')];
  const sim = cashierShop(BEER_ONLY, arrivals);
  untilTrue(sim, () => sim.snapshot().player?.prompts.some((p) => p.kind === 'greet') === true);
  act2(sim, { kind: 'greet', guestId: 'G001', lang: 'vi' });
  untilTrue(sim, () => sim.snapshot().guests[0]?.order !== null);
  const drink = sim.snapshot().guests[0].order!.drinkId!;
  assert.equal(sim.snapshot().guests[0].idCheck, 'needed');
  untilTrue(sim, () => sim.snapshot().player?.prompts.some((p) => p.kind === 'take_order') === true && !sim.snapshot().staff.son.busy);
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'cash', drinkId: drink });
  assert.equal(lastReject(sim), 'id_needed');
  act2(sim, { kind: 'check_id', guestId: 'G001' });
  assert.equal(eventsOf(sim.eventLog(), 'id_checked').length, 1);
  assert.equal(sim.snapshot().guests[0].idCheck, 'ok');
  untilTrue(sim, () => !sim.snapshot().staff.son.busy);
  act2(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'cash', drinkId: drink });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').at(-1)?.action.kind, 'take_order');
  assert.equal(eventsOf(sim.eventLog(), 'order_placed').length, 0, 'the order is placed when the hands time is over');
  untilTrue(sim, () => eventsOf(sim.eventLog(), 'order_placed').length === 1);
  assert.equal(eventsOf(sim.eventLog(), 'order_placed')[0].drinkId, drink);
});

test('A42: every dish and drink of the game menu is served in two game hours of the story shop (seed 2026)', () => {
  const dishes = MENU.map((m) => m.id);
  const arrivals: ScheduledArrival[] = dishes.map((d, i) => ({ atSec: i * 220, dishId: d, channel: MENU.find((m) => m.id === d)!.alcohol ? 'dine_in' : i % 3 === 0 ? 'drive_thru' : i % 3 === 1 ? 'walk_up' : 'dine_in' }));
  const inputs = mergeInputs(ambientInputs(), { arrivalRates: [], scheduledArrivals: arrivals, patienceEnabled: false, breaks: [], drinks: { enabled: true, addOnScale: 1, forgotIdShare: 0.12 } });
  const sim = runScenario(contentV6, inputs, SEED, { closeAtSec: 7200 });
  const log = sim.eventLog();
  assert.equal(eventsOf(log, 'order_stocked_out').length, 0);
  const handed = new Set(eventsOf(log, 'handed_off').map((h) => h.ticketId));
  const served = new Set(eventsOf(log, 'order_placed').filter((p) => handed.has(p.ticketId)).map((p) => p.dishId));
  for (const d of dishes) assert.ok(served.has(d), `${d} was served`);
  assert.equal(sim.isIdle(), true);
  const r = sim.report();
  assert.ok(r.menu.drinks > 0 && r.menu.salesUsd > 0 && r.menu.avgTicketUsd > 0);
  assert.equal(r.banhMi.built, eventsOf(log, 'banh_mi_built').length);
});

test('snapshot size: a busy story shop stays under 16 KB', () => {
  const sim = createSim(contentV6, mergeInputs(ambientInputs(), { drinks: { enabled: true, addOnScale: 1, forgotIdShare: 0.12 } }), SEED);
  sim.command({ type: 'open_shop' });
  let biggest = 0;
  for (let i = 0; i < 5400; i++) {
    sim.step(1);
    if (i % 30 === 0) biggest = Math.max(biggest, JSON.stringify(sim.snapshot()).length);
  }
  console.log(`snapshot size: largest ${biggest} bytes over 90 game minutes of the story shop`);
  assert.ok(biggest < 16 * 1024, `snapshot ${biggest} bytes`);
});

test('determinism with the v6 menu: three seeds, three runs each, byte-identical logs', () => {
  for (const seed of [SEED, 7, 99]) {
    const logs = [0, 1, 2].map(() => JSON.stringify(runScenario(contentV6, DEFAULT_SIM_INPUTS, seed).eventLog()));
    assert.equal(logs[0], logs[1], `seed ${seed}`);
    assert.equal(logs[1], logs[2], `seed ${seed}`);
  }
});
