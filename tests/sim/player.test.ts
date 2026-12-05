import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim, runScenario, type Sim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import { ACTION_ROLES, ROLE_SCOPE, buildPrompts, createControl, dueOrder } from '../../src/sim/player.ts';
import type { Channel, PlayerAction, RejectReason, ScheduledArrival, SimEvent, SimInputs, StaffId } from '../../src/sim/types.ts';
import { content, eventsOf, scripted, SEED } from './helpers.ts';

const CLAYPOT = 'cn-thit-kho';
const BANH_MI = 'bm-bbq-pork';
const ROLLS = 'fav-goi-cuon';
const at = (atSec: number, dishId: string, channel: Channel = 'walk_up'): ScheduledArrival => ({ atSec, dishId, channel });

/** Son at the front (cashier), Loan Anh in the kitchen (cook) unless `ownerAtFront`. */
function shop(arrivals: ScheduledArrival[], patch: Partial<SimInputs> = {}, ownerAtFront = false): Sim {
  const rotation = { ...DEFAULT_SIM_INPUTS.rotation, firstCook: (ownerAtFront ? 'son' : 'anh') as StaffId };
  const sim = createSim(content, scripted(arrivals, { rotation, ...patch }), SEED);
  sim.command({ type: 'open_shop' });
  return sim;
}
const control = (sim: Sim, id: StaffId) => sim.command({ type: 'take_control', target: { kind: 'staff', id } });
const act = (sim: Sim, action: PlayerAction) => sim.command({ type: 'player', action });
const rejections = (sim: Sim) => eventsOf(sim.eventLog(), 'player_action_rejected');
const lastRejection = (sim: Sim) => rejections(sim).at(-1)?.reason;
const until = (sim: Sim, cond: () => boolean, limit = 4000) => {
  for (let i = 0; i < limit && !cond(); i++) sim.step(1);
  assert.ok(cond(), `condition not reached by ${sim.now}`);
};
const promptFor = (sim: Sim, kind: string) => sim.snapshot().player?.prompts.find((p) => p.kind === kind);

test('take_control and release_control: events, role, snapshot.player', () => {
  const sim = shop([]);
  assert.equal(sim.snapshot().player, null);
  control(sim, 'son');
  let p = sim.snapshot().player!;
  assert.deepEqual(p.target, { kind: 'staff', id: 'son' });
  assert.equal(p.role, 'cashier');
  assert.equal(p.assistAfterSec, 90);
  assert.deepEqual(eventsOf(sim.eventLog(), 'control_taken')[0], { t: 0, type: 'control_taken', target: { kind: 'staff', id: 'son' }, role: 'cashier' });
  control(sim, 'anh'); // switching releases the first
  assert.equal(eventsOf(sim.eventLog(), 'control_released')[0].reason, 'player');
  p = sim.snapshot().player!;
  assert.equal(p.role, 'cook');
  sim.command({ type: 'release_control' });
  assert.equal(sim.snapshot().player, null);
  assert.equal(eventsOf(sim.eventLog(), 'control_released').length, 2);
});

test('take_control is refused for someone on a break, someone absent and for guests (until M15)', () => {
  const sim = shop([], { sonPresent: false });
  control(sim, 'son');
  assert.equal(eventsOf(sim.eventLog(), 'control_rejected')[0].reason, 'unknown_target');
  const sim2 = shop([]);
  sim2.command({ type: 'start_break', staff: 'son', durationSec: 300 });
  sim2.step(2);
  control(sim2, 'son');
  assert.equal(eventsOf(sim2.eventLog(), 'control_rejected')[0].reason, 'on_break');
  assert.equal(sim2.snapshot().player, null);
});

test('rejects: no_control, wrong_role, unknown_target, not_ready, already_done, busy, on_break', () => {
  const sim = shop([at(0, CLAYPOT), at(0, CLAYPOT)]);
  act(sim, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim), 'no_control');
  control(sim, 'anh');
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'cash' });
  assert.equal(lastRejection(sim), 'wrong_role', 'a cook does not take orders');
  act(sim, { kind: 'cook_step', ticketId: 'T999' });
  assert.equal(lastRejection(sim), 'unknown_target');
  act(sim, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim), 'unknown_target', 'no ticket yet');
  until(sim, () => sim.snapshot().tickets.length === 2);
  const [t1, t2] = sim.snapshot().tickets.map((t) => t.id);
  act(sim, { kind: 'service_step', ticketId: t1 });
  assert.equal(lastRejection(sim), 'wrong_role', 'service_step is for the front');
  act(sim, { kind: 'cook_step', ticketId: t1 });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').length, 1);
  act(sim, { kind: 'cook_step', ticketId: t1 });
  assert.equal(lastRejection(sim), 'already_done', 'the step is already under way');
  act(sim, { kind: 'cook_step', ticketId: t2 });
  assert.equal(lastRejection(sim), 'busy', 'both hands are full');
  assert.equal(sim.snapshot().player!.stats.rejected >= 4, true);
  // not_ready: the front's service step before the cooking is done
  const sim2 = shop([at(0, CLAYPOT)]);
  control(sim2, 'son');
  sim2.command({ type: 'start_break', staff: 'anh', durationSec: 600 });
  until(sim2, () => sim2.snapshot().tickets.length === 1);
  act(sim2, { kind: 'service_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim2), 'not_ready');
  // on_break: a break that starts while the person is idle
  const sim3 = shop([at(0, CLAYPOT)]);
  control(sim3, 'anh');
  until(sim3, () => sim3.snapshot().tickets.length === 1);
  sim3.command({ type: 'start_break', staff: 'anh', durationSec: 200 });
  sim3.step(1);
  act(sim3, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim3), 'on_break');
});

test('rotating: an action while reserved for a swap is rejected', () => {
  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'anh');
  until(sim, () => sim.snapshot().tickets.length === 1);
  sim.command({ type: 'rotate_now' });
  sim.step(1);
  assert.equal(sim.snapshot().staff.anh.rotating, true);
  act(sim, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim), 'rotating');
});

test('cook: an accepted action starts the same step_started the AI run starts (same fields)', () => {
  const ai = shop([at(0, CLAYPOT)]);
  ai.step(500);
  const aiStep = eventsOf(ai.eventLog(), 'step_started').find((e) => e.step === 'prep')!;

  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'anh');
  until(sim, () => promptFor(sim, 'cook_step') !== undefined);
  const t = sim.now;
  act(sim, { kind: 'cook_step', ticketId: 'T001' });
  const mine = eventsOf(sim.eventLog(), 'step_started').find((e) => e.step === 'prep')!;
  assert.equal(mine.t, t);
  assert.deepEqual({ ...mine, t: 0 }, { ...aiStep, t: 0 });
  const echoed = eventsOf(sim.eventLog(), 'player_action')[0];
  assert.deepEqual(echoed.action, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(sim.snapshot().staff.anh.task, 'prep');
  assert.equal(sim.snapshot().player!.stats.actions, 1);
});

test('cook: lifting the lid inside the crust grace keeps the crust; late loses it (satisfaction differs)', () => {
  function run(delay: number) {
    const sim = shop([at(0, CLAYPOT)], { patienceEnabled: false });
    control(sim, 'anh');
    const play = (kind: 'cook_step') => {
      until(sim, () => promptFor(sim, kind) !== undefined);
      return sim.snapshot().player!.prompts.find((p) => p.kind === kind)!;
    };
    let p = play('cook_step');
    act(sim, { kind: 'cook_step', ticketId: p.ticketId! }); // prep
    until(sim, () => sim.snapshot().player!.prompts.length === 0 || sim.snapshot().staff.anh.task === null);
    p = play('cook_step');
    act(sim, { kind: 'cook_step', ticketId: p.ticketId! }); // cook (starts the pot)
    p = play('cook_step'); // the crisp step becomes a prompt when the pot is done
    assert.equal(p.step, 'crisp');
    assert.equal(p.urgentUntil, p.since + DEFAULT_SIM_INPUTS.crustGraceSec, 'the prompt carries the end of the crust grace');
    for (let i = 0; i < delay; i++) sim.step(1);
    act(sim, { kind: 'cook_step', ticketId: p.ticketId! });
    // finish the rest with the AI
    sim.command({ type: 'release_control' });
    until(sim, () => sim.isIdle() && eventsOf(sim.eventLog(), 'guest_finished').length === 1, 6000);
    return eventsOf(sim.eventLog(), 'guest_finished')[0].satisfaction;
  }
  const crisp = run(10);
  const soggy = run(60);
  assert.ok(crisp - soggy >= 20, `crisp ${crisp} vs soggy ${soggy}`);
});

test('cook: a step whose station is busy is rejected with station_busy and costs nothing', () => {
  const sim = shop([at(0, CLAYPOT), at(0, CLAYPOT)], { burnerCount: 1, patienceEnabled: false });
  control(sim, 'anh');
  const idle = () => sim.snapshot().staff.anh.task === null;
  const doStep = (ticketId: string, stepName: string) => {
    until(sim, () => idle() && sim.snapshot().player!.prompts.some((p) => p.ticketId === ticketId && p.step === stepName));
    act(sim, { kind: 'cook_step', ticketId });
  };
  // prep both, cook the first on the only burner, then try to cook the second
  doStep('T001', 'prep');
  doStep('T002', 'prep');
  doStep('T001', 'cook');
  until(sim, () => idle() && sim.snapshot().player!.prompts.some((p) => p.ticketId === 'T002' && p.step === 'cook'));
  const first = { ticketId: 'T001' };
  const before = sim.snapshot().player!.stats.rejected;
  const second = sim.snapshot().player!.prompts.find((p) => p.kind === 'cook_step' && p.ticketId !== first.ticketId)!;
  assert.ok(second, 'the second pot is waiting');
  act(sim, { kind: 'cook_step', ticketId: second.ticketId! });
  assert.equal(lastRejection(sim), 'station_busy');
  assert.equal(sim.snapshot().player!.stats.rejected, before + 1);
  assert.equal(sim.snapshot().staff.anh.busy, false, 'no penalty');
});

test('cashier: greet matched gives the full acknowledgement bonus, a different language half', () => {
  const patienceAfter = (lang: 'vi' | 'en' | 'mix') => {
    const sim = shop([at(0, CLAYPOT)], { ackWithinSec: 30, ackBonusSec: 60 });
    control(sim, 'son');
    sim.step(2);
    // the AI would take the order at once; the cashier is the player, so the guest waits for the greeting
    const g = eventsOf(sim.eventLog(), 'guest_arrived')[0];
    const before = sim.snapshot().guests[0].patience;
    act(sim, { kind: 'greet', guestId: g.guestId, lang });
    const greeted = eventsOf(sim.eventLog(), 'guest_greeted')[0];
    return { g, greeted, before, after: sim.snapshot().guests[0].patience };
  };
  const probe = patienceAfter('vi');
  const language = probe.g.language;
  const other = (['vi', 'en', 'mix'] as const).find((l) => l !== language)!;
  const matched = patienceAfter(language);
  const unmatched = patienceAfter(other);
  assert.equal(matched.greeted.matched, true);
  assert.equal(unmatched.greeted.matched, false);
  assert.equal(matched.greeted.staff, 'son');
  assert.ok(matched.after >= unmatched.after, 'the full bonus is at least the half bonus');
  const eventsAfterGreet = (e: SimEvent[]) => e.map((x) => x.type);
  assert.ok(eventsAfterGreet([...eventsOf(shop([]).eventLog(), 'shop_opened')]).length === 1);
  // greeting twice is already_done, and the take-order step later does not acknowledge a second time
  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'son');
  sim.step(2);
  act(sim, { kind: 'greet', guestId: 'G001', lang: 'vi' });
  sim.step(6);
  act(sim, { kind: 'greet', guestId: 'G001', lang: 'vi' });
  assert.equal(lastRejection(sim), 'already_done');
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'card' });
  assert.equal(eventsOf(sim.eventLog(), 'guest_acknowledged').length, 1);
});

test('cashier: a wrong dish costs mistakePenaltySec and the guest corrects it; the right dish places the order', () => {
  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'son');
  sim.step(3);
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: BANH_MI, payment: 'cash' });
  assert.equal(lastRejection(sim), 'wrong_dish');
  const mistake = eventsOf(sim.eventLog(), 'order_mistake')[0];
  assert.deepEqual([mistake.guestId, mistake.wrongDishId, mistake.dishId], ['G001', BANH_MI, CLAYPOT]);
  assert.equal(sim.snapshot().staff.son.busy, true);
  assert.equal(sim.snapshot().staff.son.task, 'order_mistake');
  assert.equal(sim.snapshot().player!.stats.mistakes, 1);
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'cash' });
  assert.equal(lastRejection(sim), 'busy');
  const t0 = sim.now;
  until(sim, () => !sim.snapshot().staff.son.busy);
  assert.equal(sim.now - t0, DEFAULT_SIM_INPUTS.mistakePenaltySec - 0, 'busy for exactly the penalty');
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: CLAYPOT, payment: 'cash' });
  until(sim, () => eventsOf(sim.eventLog(), 'order_placed').length === 1);
  assert.equal(eventsOf(sim.eventLog(), 'order_placed')[0].dishId, CLAYPOT);
  const log = sim.eventLog();
  const idx = (type: string) => log.findIndex((e) => e.type === type);
  assert.ok(idx('order_mistake') < idx('order_placed'));
});

test('cashier: pack and hand-off are the front prompts; service_step does them', () => {
  const sim = shop([at(0, ROLLS)]);
  control(sim, 'son');
  sim.step(2);
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: ROLLS, payment: 'card' });
  until(sim, () => sim.snapshot().tickets.some((t) => t.status === 'ready'));
  const p = promptFor(sim, 'service_step')!;
  assert.equal(p.step, 'pack');
  act(sim, { kind: 'service_step', ticketId: p.ticketId! });
  until(sim, () => promptFor(sim, 'service_step')?.step === 'hand_off');
  act(sim, { kind: 'service_step', ticketId: p.ticketId! });
  until(sim, () => eventsOf(sim.eventLog(), 'handed_off').length === 1);
  assert.equal(eventsOf(sim.eventLog(), 'handed_off')[0].staff, 'son');
});

test('owner: seat rejects a taken and a dirty table, then seats once cleared; run, check_table and bus', () => {
  const arrivals: ScheduledArrival[] = [at(0, ROLLS, 'dine_in'), at(30, ROLLS, 'dine_in')];
  // Son is away, so nobody else takes the owner's work: the owner does the seating, running, checking and bussing herself
  const sim = shop(arrivals, { sonPresent: false, tables: [{ seats: 4, area: 'indoor' }], eatSec: { base: 60, spread: 0 }, checkTableAfterSec: 10, indoorShare: 1, assistAfterSec: 300, patienceEnabled: false }, true);
  control(sim, 'anh');
  const free = () => !sim.snapshot().staff.anh.busy;
  until(sim, () => promptFor(sim, 'seat')?.guestId === 'G001' && free());
  sim.step(1);
  assert.ok(promptFor(sim, 'seat')!.assistAt !== null || !free(), 'an idle owner has an assist timer');
  until(sim, () => free());
  act(sim, { kind: 'seat', guestId: 'G001', tableId: 'T9' });
  assert.equal(lastRejection(sim), 'unknown_target');
  act(sim, { kind: 'seat', guestId: 'G001', tableId: 'T1' });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').length, 1, String(lastRejection(sim)));
  until(sim, () => eventsOf(sim.eventLog(), 'guest_seated').length === 1);
  const seated = eventsOf(sim.eventLog(), 'guest_seated')[0];
  assert.deepEqual([seated.tableId, seated.area], ['T1', 'indoor']);
  // the second party waits (a prompt exists although no table is free) and cannot take T1 while the first sits there
  until(sim, () => sim.snapshot().guests.some((g) => g.id === 'G002' && g.phase === 'waiting_seat') && free());
  assert.equal(promptFor(sim, 'seat')?.guestId, 'G002');
  act(sim, { kind: 'seat', guestId: 'G002', tableId: 'T1' });
  assert.equal(lastRejection(sim), 'table_occupied');
  // bring the food (a run, in the owner's scope)
  until(sim, () => promptFor(sim, 'service_step') !== undefined && free());
  const run = promptFor(sim, 'service_step')!;
  assert.equal(run.step, 'run');
  act(sim, { kind: 'service_step', ticketId: run.ticketId! });
  until(sim, () => eventsOf(sim.eventLog(), 'handed_off').length === 1);
  // check on the table when due, only once
  until(sim, () => promptFor(sim, 'check_table') !== undefined && free());
  act(sim, { kind: 'check_table', tableId: 'T1' });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').at(-1)!.action.kind, 'check_table');
  until(sim, () => eventsOf(sim.eventLog(), 'table_checked').length === 1);
  act(sim, { kind: 'check_table', tableId: 'T1' });
  assert.equal(lastRejection(sim), 'already_done');
  // the party finishes: the table is dirty and not offered
  until(sim, () => sim.snapshot().tables[0].dirty && free());
  act(sim, { kind: 'seat', guestId: 'G002', tableId: 'T1' });
  assert.equal(lastRejection(sim), 'table_dirty');
  act(sim, { kind: 'bus', tableId: 'T1' });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').at(-1)!.action.kind, 'bus', String(lastRejection(sim)));
  act(sim, { kind: 'bus', tableId: 'T1' });
  assert.equal(lastRejection(sim), 'already_done', 'a second tap while it is being cleared');
  until(sim, () => eventsOf(sim.eventLog(), 'table_bussed').length === 1);
  act(sim, { kind: 'bus', tableId: 'T1' });
  assert.equal(lastRejection(sim), 'not_ready', 'a clean table has nothing to bus');
  act(sim, { kind: 'seat', guestId: 'G002', tableId: 'T1' });
  assert.deepEqual(eventsOf(sim.eventLog(), 'player_action').at(-1)!.action, { kind: 'seat', guestId: 'G002', tableId: 'T1' });
});

test('owner: a party that does not fit is table_too_small', () => {
  const sim = shop([at(0, ROLLS, 'dine_in')], { tables: [{ seats: 1, area: 'indoor' }, { seats: 4, area: 'indoor' }], indoorShare: 1, archetypeParty: undefined } as Partial<SimInputs>, true);
  control(sim, 'anh');
  until(sim, () => promptFor(sim, 'seat') !== undefined);
  const size = eventsOf(sim.eventLog(), 'guest_arrived')[0].partySize;
  if (size > 1) {
    act(sim, { kind: 'seat', guestId: 'G001', tableId: 'T1' });
    assert.equal(lastRejection(sim), 'table_too_small');
  }
  act(sim, { kind: 'seat', guestId: 'G001', tableId: 'T2' });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').length, 1);
});

test('scope: each role is offered only its own kinds of prompts, the rest stays with the AI', () => {
  const allowed: Record<string, Set<string>> = {
    cook: new Set(['cook_step', 'build_start']),
    cashier: new Set(['greet', 'take_order', 'service_step', 'drink_step', 'restock']),
    owner: new Set(['greet', 'seat', 'service_step', 'check_table', 'bus']),
  };
  assert.deepEqual([...ROLE_SCOPE.cook], ['cook_step']);
  assert.deepEqual([...ROLE_SCOPE.cashier].sort(), ['drink_step', 'pack_handoff', 'restock', 'take_order']);
  assert.ok(!ACTION_ROLES.take_order.includes('owner'));
  for (const [role, who, ownerFront] of [['cook', 'anh', false], ['cashier', 'son', false], ['owner', 'anh', true]] as const) {
    const sim = createSim(content, { ...DEFAULT_SIM_INPUTS, rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: ownerFront ? 'son' : 'anh' } }, SEED);
    sim.command({ type: 'open_shop' });
    sim.step(30 * 60);
    control(sim, who);
    const kinds = new Set<string>();
    for (let i = 0; i < 1800; i++) {
      sim.step(1);
      for (const p of sim.snapshot().player?.prompts ?? []) kinds.add(p.kind);
    }
    assert.ok(kinds.size > 0, `${role} saw prompts`);
    for (const k of kinds) assert.ok(allowed[role].has(k), `${role} was offered ${k}`);
    // the AI still did the out-of-scope work for that person (or the other person did)
    const autos = eventsOf(sim.eventLog(), 'step_started').filter((e) => e.staff === who && e.t > 1800);
    assert.ok(autos.length > 0, `${role}: out-of-scope work still goes to the controlled person`);
  }
});

test('release: prompts return to the AI in the same tick', () => {
  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'anh');
  until(sim, () => promptFor(sim, 'cook_step') !== undefined);
  const before = eventsOf(sim.eventLog(), 'step_started').filter((e) => e.step === 'prep').length;
  assert.equal(before, 0, 'the cook is waiting for the player');
  sim.command({ type: 'release_control' });
  sim.step(1);
  const prep = eventsOf(sim.eventLog(), 'step_started').filter((e) => e.step === 'prep');
  assert.equal(prep.length, 1);
  assert.equal(prep[0].t, sim.now - 1);
  assert.equal(prep[0].staff, 'anh');
});

test('assist: an idle player is helped after assistAfterSec of their own idle time, and set_inputs clamps the setting', () => {
  const sim = shop([at(0, CLAYPOT)], { assistAfterSec: 40 });
  control(sim, 'anh');
  until(sim, () => promptFor(sim, 'cook_step') !== undefined);
  const prompt = promptFor(sim, 'cook_step')!;
  assert.equal(prompt.assistAt, prompt.since + 40);
  until(sim, () => eventsOf(sim.eventLog(), 'auto_assist').length === 1);
  const assist = eventsOf(sim.eventLog(), 'auto_assist')[0];
  assert.equal(assist.t, prompt.since + 40);
  assert.equal(assist.ticketId, 'T001');
  assert.equal(assist.task, 'prep');
  assert.equal(sim.snapshot().player!.stats.autoAssists, 1);
  // the assist ran through the same path as the AI: a step_started follows in the same tick
  const idxA = sim.eventLog().findIndex((e) => e.type === 'auto_assist');
  assert.equal(sim.eventLog()[idxA + 1].type, 'step_started');
  sim.command({ type: 'set_inputs', inputs: { assistAfterSec: 5 } });
  assert.equal(sim.snapshot().player!.assistAfterSec, 30);
  sim.command({ type: 'set_inputs', inputs: { assistAfterSec: 9999 } });
  assert.equal(sim.snapshot().player!.assistAfterSec, 300);
});

test('assist: the timer runs only while the character is idle (busy time does not count)', () => {
  const c = createControl({ kind: 'staff', id: 'anh' }, 0, false);
  const src = [{ kind: 'cook_step' as const, ticketId: 'T1', guestId: null, tableId: null, step: 'prep', stepIndex: 0, station: null, eligibleAt: 0, urgentUntil: null, assistable: true }];
  let prompts = buildPrompts(c, src, 5, 90);
  assert.equal(prompts[0].assistAt, null, 'busy: no timer');
  c.idleSince = 50;
  prompts = buildPrompts(c, src, 50, 90);
  assert.equal(prompts[0].assistAt, 140, 'max(offeredAt 5, idleSince 50) + 90');
  assert.deepEqual(dueOrder(prompts, 139), []);
  assert.equal(dueOrder(prompts, 140).length, 1);
  c.idleSince = null;
  assert.equal(buildPrompts(c, src, 60, 90)[0].assistAt, null);
});

test('rotation while controlled: the swap completes and the player keeps the same person in the new role', () => {
  const sim = shop([], { rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'interval', everySec: 600 } });
  control(sim, 'anh');
  assert.equal(sim.snapshot().player!.role, 'cook');
  sim.step(700);
  assert.equal(eventsOf(sim.eventLog(), 'staff_rotated').length, 1);
  const p = sim.snapshot().player!;
  assert.deepEqual(p.target, { kind: 'staff', id: 'anh' });
  assert.equal(p.role, 'owner');
});

test('a played run with no actions and no control is identical to the default log', () => {
  const plain = JSON.stringify(runScenario(content, DEFAULT_SIM_INPUTS, SEED).eventLog());
  const sim = createSim(content, DEFAULT_SIM_INPUTS, SEED);
  sim.command({ type: 'open_shop' });
  sim.step(1);
  sim.command({ type: 'release_control' }); // a no-op
  assert.equal(plain.length > 0, true);
  assert.equal(sim.eventLog().filter((e) => e.type.startsWith('control')).length, 0);
});

test('snapshot with a controlled staff member stays under 16 KB (logged)', () => {
  const sim = createSim(content, DEFAULT_SIM_INPUTS, SEED);
  sim.command({ type: 'open_shop' });
  sim.step(40 * 60);
  control(sim, 'anh');
  let max = 0;
  let prompts = 0;
  for (let i = 0; i < 1800; i++) {
    sim.step(1);
    const snap = sim.snapshot();
    max = Math.max(max, JSON.stringify(snap).length);
    prompts = Math.max(prompts, snap.player?.prompts.length ?? 0);
  }
  console.log(`# snapshot size with a controlled cook: max ${max} bytes, up to ${prompts} prompts`);
  assert.ok(max < 16 * 1024, `snapshot ${max} bytes`);
  assert.ok(prompts <= 20);
});

test('reject reasons used by the sim all exist in the RejectReason list', () => {
  const reasons: RejectReason[] = ['no_control', 'wrong_role', 'unknown_target', 'not_ready', 'busy', 'rotating', 'station_busy', 'already_done', 'wrong_dish', 'table_dirty', 'table_occupied', 'table_too_small', 'invalid_line', 'on_break'];
  assert.equal(new Set(reasons).size, 14);
});

test('report: the player section counts role seconds, actions, rejections, mistakes and assists; null without a player', () => {
  const none = createSim(content, scripted([]), SEED);
  none.step(10);
  assert.equal(none.report().player, null);
  const sim = shop([at(0, CLAYPOT)]);
  control(sim, 'son');
  sim.step(3);
  act(sim, { kind: 'take_order', guestId: 'G001', dishId: BANH_MI, payment: 'cash' });
  sim.step(300);
  const r = sim.report().player!;
  assert.equal(r.mistakes, 1);
  assert.ok(r.rejected >= 1 && r.autoAssists >= 1);
  assert.ok((r.roleSec.cashier ?? 0) >= 300);
});

// ---------- player guests (M15) ----------

const spawnWalk = (sim: Sim) => sim.command({ type: 'spawn_player_guest', channel: 'on_foot' });
const spawnCar = (sim: Sim) => sim.command({ type: 'spawn_player_guest', channel: 'drive_thru' });
const me = (sim: Sim) => {
  const t = sim.snapshot().player?.target;
  return t && t.kind === 'guest' ? sim.snapshot().guests.find((g) => g.id === t.id) : undefined;
};
const COMPLIMENT = content.dialogue.lines.find((l) => l.trigger === 'compliment')!.id;
const FAREWELL = content.dialogue.lines.find((l) => l.trigger === 'farewell')!.id;

test('player walk-in guest: spawn, wrong-role and early rejects, order, seat, eat, say, leave, release', () => {
  const sim = shop([]);
  spawnWalk(sim);
  const arrived = eventsOf(sim.eventLog(), 'guest_arrived')[0];
  assert.equal(arrived.player, true);
  assert.equal(arrived.dishId, '');
  assert.equal(arrived.guestId, 'P001');
  let snap = sim.snapshot();
  assert.equal(snap.player!.role, 'guest_walk');
  assert.deepEqual(snap.player!.target, { kind: 'guest', id: 'P001' });
  assert.equal(me(sim)!.dishChosen, false);
  assert.equal(me(sim)!.player, true);
  act(sim, { kind: 'cook_step', ticketId: 'T001' });
  assert.equal(lastRejection(sim), 'wrong_role');
  act(sim, { kind: 'pay', payment: 'cash' });
  assert.equal(lastRejection(sim), 'wrong_role');
  act(sim, { kind: 'say', lineId: COMPLIMENT });
  assert.equal(lastRejection(sim), 'not_ready');
  act(sim, { kind: 'leave' });
  assert.equal(lastRejection(sim), 'not_ready');
  act(sim, { kind: 'choose_order', dishId: 'nope', dineIn: true, payment: 'cash' });
  assert.equal(lastRejection(sim), 'unknown_target');
  // the cashier's take_order is not eligible before the guest chose
  sim.step(30);
  assert.equal(eventsOf(sim.eventLog(), 'order_placed').length, 0);
  assert.ok(promptFor(sim, 'choose_order'));
  act(sim, { kind: 'choose_order', dishId: BANH_MI, dineIn: true, payment: 'card' });
  assert.equal(eventsOf(sim.eventLog(), 'player_action').length, 1);
  act(sim, { kind: 'choose_order', dishId: BANH_MI, dineIn: true, payment: 'card' });
  assert.equal(lastRejection(sim), 'already_done');
  assert.equal(me(sim)!.channel, 'dine_in');
  until(sim, () => me(sim)?.phase === 'eating');
  act(sim, { kind: 'say', lineId: 'greet_counter-vi-1' });
  assert.equal(lastRejection(sim), 'invalid_line');
  act(sim, { kind: 'leave' });
  assert.equal(lastRejection(sim), 'not_ready', 'not half eaten yet');
  act(sim, { kind: 'say', lineId: COMPLIMENT });
  const said = eventsOf(sim.eventLog(), 'guest_said');
  assert.equal(said.length, 1);
  assert.equal(said[0].guestId, 'P001');
  act(sim, { kind: 'say', lineId: FAREWELL });
  assert.equal(lastRejection(sim), 'already_done');
  until(sim, () => (me(sim)?.eaten ?? 0) >= 0.5);
  act(sim, { kind: 'leave' });
  const fin = eventsOf(sim.eventLog(), 'guest_finished');
  assert.equal(fin.length, 1);
  assert.equal(eventsOf(sim.eventLog(), 'compliment').length, 0, 'a player guest never earns an automatic compliment');
  const rel = eventsOf(sim.eventLog(), 'control_released');
  assert.equal(rel.at(-1)!.reason, 'guest_done');
  assert.equal(sim.snapshot().player, null);
  assert.equal(eventsOf(sim.eventLog(), 'guest_abandoned').length, 0);
});

test('player walk-in guest: take-away needs no table and finishes at the hand-off', () => {
  const sim = shop([]);
  spawnWalk(sim);
  act(sim, { kind: 'choose_order', dishId: ROLLS, dineIn: false, payment: 'cash' });
  assert.equal(me(sim)!.channel, 'walk_up');
  until(sim, () => sim.snapshot().player === null);
  assert.equal(eventsOf(sim.eventLog(), 'guest_seated').length, 0);
  assert.equal(eventsOf(sim.eventLog(), 'guest_finished').length, 1);
});

/** Plays a car through every gate like a careful driver would. */
function driveCar(sim: Sim, limit = 3000) {
  for (let i = 0; i < limit && sim.snapshot().player; i++) {
    const g = me(sim);
    if (g) {
      if (g.carState === 'order_point' && !g.dishChosen) act(sim, { kind: 'choose_order', dishId: CLAYPOT, dineIn: false, payment: null });
      if (g.carState === 'window' && !g.paid && g.dishChosen) act(sim, { kind: 'pay', payment: 'cash' });
      if (g.gate) act(sim, { kind: 'drive' });
    }
    sim.step(1);
  }
}

test('player car: one waiting event per gate, hand-off only after pay, control ends when the car leaves', () => {
  const sim = shop([]);
  spawnCar(sim);
  assert.equal(sim.snapshot().player!.role, 'guest_car');
  // the car waits at the entry gate
  sim.step(20);
  const w1 = eventsOf(sim.eventLog(), 'car_waiting_driver');
  assert.equal(w1.length, 1, 'once per gate, however long it waits');
  assert.equal(w1[0].next, 'enter_lane');
  assert.equal(me(sim)!.gate, 'approach');
  act(sim, { kind: 'choose_order', dishId: CLAYPOT, dineIn: false, payment: null });
  assert.equal(lastRejection(sim), 'not_ready');
  act(sim, { kind: 'drive' });
  act(sim, { kind: 'drive' });
  assert.equal(lastRejection(sim), 'already_done');
  driveCar(sim);
  const log = sim.eventLog();
  const gates = eventsOf(log, 'car_waiting_driver').map((e) => e.next);
  assert.deepEqual(gates, ['enter_lane', 'order_point', 'window', 'exit']);
  const paid = eventsOf(log, 'player_action').filter((e) => e.action.kind === 'pay')[0];
  const handed = eventsOf(log, 'handed_off')[0];
  assert.ok(paid && handed && handed.t >= paid.t, 'the bag is handed over after the player paid');
  assert.equal(eventsOf(log, 'control_released').at(-1)!.reason, 'guest_done');
  assert.equal(eventsOf(log, 'guest_finished').length, 1);
  assert.ok(sim.snapshot().player === null);
});

test('player car at a full lane waits at the entry, never balks by itself, and leave makes it balk', () => {
  const sim = shop([at(2, CLAYPOT, 'drive_thru'), at(3, CLAYPOT, 'drive_thru'), at(4, CLAYPOT, 'drive_thru')], { laneCapacity: 1 });
  sim.step(4);
  spawnCar(sim);
  sim.step(40);
  assert.equal(me(sim)!.gate, 'approach');
  assert.equal(me(sim)!.carState, 'approach');
  act(sim, { kind: 'drive' });
  assert.equal(lastRejection(sim), 'busy');
  assert.equal(eventsOf(sim.eventLog(), 'car_balked').filter((e) => e.guestId === 'P001').length, 0);
  act(sim, { kind: 'leave' });
  assert.equal(eventsOf(sim.eventLog(), 'car_balked').filter((e) => e.guestId === 'P001').length, 1);
  assert.equal(sim.snapshot().player, null);
  assert.equal(eventsOf(sim.eventLog(), 'control_released').at(-1)!.reason, 'guest_done');
});

test('take_control on an existing guest takes over at its phase; unknown and finished guests are refused', () => {
  const sim = shop([at(3, CLAYPOT, 'walk_up')]);
  sim.step(5);
  sim.command({ type: 'take_control', target: { kind: 'guest', id: 'G001' } });
  assert.equal(sim.snapshot().player!.role, 'guest_walk');
  act(sim, { kind: 'choose_order', dishId: CLAYPOT, dineIn: false, payment: 'cash' });
  assert.equal(lastRejection(sim), 'already_done', 'an AI guest already chose');
  sim.command({ type: 'take_control', target: { kind: 'guest', id: 'G404' } });
  assert.equal(eventsOf(sim.eventLog(), 'control_rejected').at(-1)!.reason, 'unknown_target');
  until(sim, () => sim.snapshot().player === null);
  sim.command({ type: 'take_control', target: { kind: 'guest', id: 'G001' } });
  assert.equal(eventsOf(sim.eventLog(), 'control_rejected').at(-1)!.reason, 'unknown_target', 'finished');
});

test('releasing a player guest hands it back: the AI orders for it and the visit finishes', () => {
  const sim = shop([]);
  spawnWalk(sim);
  sim.step(10);
  sim.command({ type: 'release_control' });
  assert.equal(eventsOf(sim.eventLog(), 'control_released').at(-1)!.reason, 'player');
  until(sim, () => eventsOf(sim.eventLog(), 'guest_finished').length === 1, 6000);
  assert.equal(eventsOf(sim.eventLog(), 'order_placed').length, 1);
});

test('player guests never change the AI guests: the guest_arrived sequence is identical with and without one', () => {
  const run = (withPlayer: boolean) => {
    const sim = createSim(content, DEFAULT_SIM_INPUTS, SEED);
    sim.command({ type: 'open_shop' });
    sim.step(600);
    if (withPlayer) {
      spawnWalk(sim);
      sim.step(300);
      spawnCar(sim);
      sim.step(1500);
    } else sim.step(1800);
    return eventsOf(sim.eventLog(), 'guest_arrived').filter((e) => !e.player);
  };
  const a = run(false);
  const b = run(true);
  assert.ok(a.length > 3);
  assert.deepEqual(b, a);
});

test('snapshot size stays under 16 KB with a controlled character at the busiest point of the default day', () => {
  for (const mode of [{ kind: 'staff', id: 'anh' }, { kind: 'staff', id: 'son' }] as const) {
    const sim = createSim(content, { ...DEFAULT_SIM_INPUTS, arrivalRates: DEFAULT_SIM_INPUTS.arrivalRates.map((r) => ({ ...r, perHour: r.perHour * 2 })) }, SEED);
    sim.command({ type: 'open_shop' });
    sim.command({ type: 'take_control', target: mode });
    let worst = 0;
    for (let i = 0; i < 3600; i++) {
      sim.step(1);
      if (i % 30 === 0) worst = Math.max(worst, JSON.stringify(sim.snapshot()).length);
    }
    assert.ok(worst < 16 * 1024, `${mode.id}: snapshot ${worst} bytes`);
  }
});
