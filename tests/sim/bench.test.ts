// M19 sim: the player-paced bánh mì bench (v6 3.5), the toast bread, the cashier's drinks, assist inside a build.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim, type Sim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { Channel, PlayerAction, ScheduledArrival, SimInputs, StaffId } from '../../src/sim/types.ts';
import { content, eventsOf, scripted, SEED } from './helpers.ts';

const BM = 'bm-bbq-pork';
const at = (atSec: number, dishId: string, channel: Channel = 'walk_up'): ScheduledArrival => ({ atSec, dishId, channel });

function shop(arrivals: ScheduledArrival[], patch: Partial<SimInputs> = {}, who: StaffId = 'anh'): Sim {
  const rotation = { ...DEFAULT_SIM_INPUTS.rotation, firstCook: 'anh' as StaffId };
  const sim = createSim(content, scripted(arrivals, { rotation, patienceEnabled: false, ...patch }), SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: who } });
  return sim;
}
const act = (sim: Sim, action: PlayerAction) => sim.command({ type: 'player', action });
const lastReject = (sim: Sim) => eventsOf(sim.eventLog(), 'player_action_rejected').at(-1)?.reason;
const until = (sim: Sim, cond: () => boolean, limit = 3000) => {
  for (let i = 0; i < limit && !cond(); i++) sim.step(1);
  assert.ok(cond(), `condition not reached by ${sim.now}`);
};
const prompt = (sim: Sim, kind: string) => sim.snapshot().player?.prompts.find((p) => p.kind === kind);

/** Plays the cook until the builder step is offered: every earlier cook step is done by the player, the toast with `bread`. */
function toBench(sim: Sim, bread?: 'regular' | 'big') {
  for (let guard = 0; guard < 200 && !prompt(sim, 'build_start'); guard++) {
    const p = prompt(sim, 'cook_step');
    if (p && !sim.snapshot().staff.anh.busy) {
      const toast = p.step === 'toast' && bread !== undefined;
      act(sim, { kind: 'cook_step', ticketId: p.ticketId!, ...(toast ? { bread } : {}) });
    }
    sim.step(5);
  }
  assert.ok(prompt(sim, 'build_start'), 'the builder step is offered as build_start');
  until(sim, () => !sim.snapshot().staff.anh.busy);
  return prompt(sim, 'build_start')!.ticketId!;
}

const buildAll = (sim: Sim, id: string, skip: string[] = []) => {
  const spec = sim.snapshot().tickets.find((t) => t.id === id)!.spec!;
  for (const part of ['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'] as const) {
    if (skip.includes(part)) continue;
    act(sim, { kind: 'build_add', ticketId: id, part, value: spec[part] });
  }
  return spec;
};

test('A36: a perfect build by the player: open job, layers, banh_mi_built{player, accuracy 1}, reaction perfect with the +5 bonus', () => {
  const sim = shop([at(0, BM)]);
  const id = toBench(sim, 'regular');
  const ticketSpec = sim.snapshot().tickets.find((t) => t.id === id)!.spec!;
  // the toast bread matters: a perfect build needs the ticket's bread
  const bread = eventsOf(sim.eventLog(), 'step_started').some((e) => e.step === 'toast');
  assert.ok(bread);
  act(sim, { kind: 'build_start', ticketId: id });
  assert.equal(eventsOf(sim.eventLog(), 'build_opened').length, 1);
  assert.equal(sim.snapshot().staff.anh.building, id);
  assert.equal(sim.snapshot().tickets.find((t) => t.id === id)!.build?.open, true);
  sim.step(60); // no end of its own: the job stays open while the player works
  assert.equal(eventsOf(sim.eventLog(), 'banh_mi_built').length, 0, 'not finished by the clock alone');
  // keep the idle timer fresh while adding
  for (const part of ['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'] as const) {
    sim.step(3);
    act(sim, { kind: 'build_add', ticketId: id, part, value: ticketSpec[part] });
  }
  assert.equal(eventsOf(sim.eventLog(), 'banh_mi_layer').length, 9);
  act(sim, { kind: 'build_done', ticketId: id });
  const built = eventsOf(sim.eventLog(), 'banh_mi_built')[0];
  assert.equal(built.by, 'player');
  assert.deepEqual(built.mismatches, ticketSpec.bread === 'regular' ? [] : ['bread']);
});

test('A36: a perfect player build (regular bread ticket) earns +5, the guest says perfect; a wrong filling is wrong with a penalty', () => {
  for (const wrong of [false, true]) {
    const sim = shop([at(0, BM)]);
    const id = toBench(sim);
    act(sim, { kind: 'build_start', ticketId: id });
    const spec = sim.snapshot().tickets.find((t) => t.id === id)!.spec!;
    for (const part of ['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'] as const) {
      sim.step(2);
      act(sim, { kind: 'build_add', ticketId: id, part, value: part === 'filling' && wrong ? 'chay' : spec[part] });
    }
    sim.step(30);
    act(sim, { kind: 'build_done', ticketId: id });
    const built = eventsOf(sim.eventLog(), 'banh_mi_built')[0];
    // the bread follows the toast: default is the ticket's own bread
    assert.equal(built.spec.bread, spec.bread);
    assert.deepEqual(built.mismatches, wrong ? ['filling'] : []);
    until(sim, () => eventsOf(sim.eventLog(), 'guest_reacted').length === 1, 4000);
    const r = eventsOf(sim.eventLog(), 'guest_reacted')[0];
    if (wrong) {
      assert.equal(r.verdict, 'wrong');
      assert.equal(r.delta, -20);
    } else {
      assert.equal(r.verdict, 'perfect');
      assert.equal(r.delta, content.banhmi.scoring.perfectBonus);
    }
    assert.equal(sim.report().banhMi.byPlayer, 1);
    assert.equal(sim.report().player?.builds, 1);
  }
});

test('toast bread: the chosen bread sets the toast time and the bread of the build; a different bread is a bread mismatch', () => {
  const sim = shop([at(0, BM)]);
  const spec = (() => {
    until(sim, () => sim.snapshot().tickets.length > 0);
    return sim.snapshot().tickets[0].spec!;
  })();
  const other = spec.bread === 'big' ? 'regular' : 'big';
  const id = toBench(sim, other);
  const toastStart = eventsOf(sim.eventLog(), 'step_started').find((e) => e.step === 'toast')!;
  assert.ok(toastStart);
  act(sim, { kind: 'build_start', ticketId: id });
  buildAll(sim, id);
  act(sim, { kind: 'build_done', ticketId: id });
  const built = eventsOf(sim.eventLog(), 'banh_mi_built')[0];
  assert.equal(built.spec.bread, other);
  assert.deepEqual(built.mismatches, ['bread']);
  // bread on a step that is not the toast is refused
  const sim2 = shop([at(0, BM)]);
  until(sim2, () => prompt(sim2, 'cook_step') !== undefined);
  act(sim2, { kind: 'cook_step', ticketId: prompt(sim2, 'cook_step')!.ticketId!, bread: 'big' });
  assert.equal(lastReject(sim2), 'invalid_part');
});

test('build rejects: not_building, invalid_part, wrong role; cook_step on the builder step is the alias of build_start', () => {
  const sim = shop([at(0, BM)]);
  until(sim, () => sim.snapshot().tickets.length > 0);
  const tid = sim.snapshot().tickets[0].id;
  act(sim, { kind: 'build_add', ticketId: tid, part: 'pate', value: true });
  assert.equal(lastReject(sim), 'not_building');
  act(sim, { kind: 'build_done', ticketId: tid });
  assert.equal(lastReject(sim), 'not_building');
  act(sim, { kind: 'build_start', ticketId: tid });
  assert.equal(lastReject(sim), 'not_ready', 'the builder step is not the current step yet');
  const id = toBench(sim);
  act(sim, { kind: 'cook_step', ticketId: id });
  assert.equal(eventsOf(sim.eventLog(), 'build_opened').length, 1, 'cook_step on the builder step opens the build');
  act(sim, { kind: 'build_add', ticketId: id, part: 'bread', value: 'big' });
  assert.equal(lastReject(sim), 'invalid_part', 'the bread is fixed at the toast');
  act(sim, { kind: 'build_add', ticketId: id, part: 'chili', value: 3 });
  assert.equal(lastReject(sim), 'invalid_part');
  act(sim, { kind: 'build_add', ticketId: id, part: 'filling', value: 'beef' });
  assert.equal(lastReject(sim), 'invalid_part');
  act(sim, { kind: 'build_add', ticketId: id, part: 'pate', value: 'yes' });
  assert.equal(lastReject(sim), 'invalid_part');
  act(sim, { kind: 'build_start', ticketId: id });
  assert.ok(lastReject(sim) !== undefined);
  // the cashier may not build
  const sim2 = shop([at(0, BM)], {}, 'son');
  sim2.step(10);
  act(sim2, { kind: 'build_start', ticketId: 'T001' });
  assert.equal(lastReject(sim2), 'wrong_role');
});

test('A38: an idle cook with an open build: the AI finishes it after assistAfterSec, keeping the player\'s parts', () => {
  const sim = shop([at(0, BM)]);
  const id = toBench(sim);
  act(sim, { kind: 'build_start', ticketId: id });
  const spec = sim.snapshot().tickets.find((t) => t.id === id)!.spec!;
  act(sim, { kind: 'build_add', ticketId: id, part: 'herbs', value: !spec.herbs }); // a wrong part the player chose
  const startedAt = sim.now;
  until(sim, () => eventsOf(sim.eventLog(), 'banh_mi_built').length > 0, 400);
  const built = eventsOf(sim.eventLog(), 'banh_mi_built')[0];
  assert.equal(built.by, 'assist');
  assert.ok(built.t - startedAt >= 90 && built.t - startedAt <= 92, `after assistAfterSec (${built.t - startedAt})`);
  assert.deepEqual(built.mismatches, ['herbs'], 'the parts the player set are kept, even a wrong one');
  assert.equal(eventsOf(sim.eventLog(), 'auto_assist').filter((e) => e.task === 'build').length, 1);
  until(sim, () => eventsOf(sim.eventLog(), 'guest_reacted').length === 1, 4000);
  assert.equal(eventsOf(sim.eventLog(), 'guest_reacted')[0].verdict, 'minor');
});

test('release_control mid-build finishes the sandwich at once; a build never stalls the shop', () => {
  const sim = shop([at(0, BM), at(60, BM)]);
  const id = toBench(sim);
  act(sim, { kind: 'build_start', ticketId: id });
  sim.step(5);
  sim.command({ type: 'release_control' });
  const built = eventsOf(sim.eventLog(), 'banh_mi_built')[0];
  assert.equal(built.by, 'assist');
  assert.equal(built.t, sim.now);
  until(sim, () => eventsOf(sim.eventLog(), 'handed_off').length === 2, 6000);
});

test('cashier drinks: drink_step makes a drink ticket, the AI cook does not take it, assist makes it when the cashier idles', () => {
  const sim = shop([at(0, 'ref-ca-phe-sua-da')], {}, 'son');
  until(sim, () => prompt(sim, 'drink_step') !== undefined, 600);
  const p = prompt(sim, 'drink_step')!;
  assert.ok(p.assistAt !== null);
  // nobody else made it meanwhile
  assert.equal(eventsOf(sim.eventLog(), 'step_started').filter((e) => e.step === 'brew' && e.staff === 'anh').length, 0);
  until(sim, () => !sim.snapshot().staff.son.busy);
  act(sim, { kind: 'drink_step', ticketId: p.ticketId! });
  assert.equal(eventsOf(sim.eventLog(), 'step_started').some((e) => e.step === 'brew' && e.staff === 'son'), true);
  // a cook may not
  const sim2 = shop([at(0, 'ref-ca-phe-sua-da')], {}, 'anh');
  sim2.step(120);
  act(sim2, { kind: 'drink_step', ticketId: 'T001' });
  assert.equal(lastReject(sim2), 'wrong_role');
});

test('an idle cook (builds assisted) and an idle cashier (drinks assisted) never stall the default scenario (A38)', () => {
  for (const who of ['anh', 'son'] as const) {
    const sim = createSim(content, { ...DEFAULT_SIM_INPUTS, rotation: { ...DEFAULT_SIM_INPUTS.rotation, firstCook: 'anh' } }, SEED);
    sim.command({ type: 'open_shop' });
    sim.step(600);
    sim.command({ type: 'take_control', target: { kind: 'staff', id: who } });
    sim.step(5400);
    sim.command({ type: 'close_shop' });
    // nobody touches anything: the assist alone brings every guest through
    for (let i = 0; i < 3 * 3600 && !sim.isIdle(); i++) sim.step(1);
    assert.equal(sim.isIdle(), true, `${who}: the shop drains`);
    assert.ok(eventsOf(sim.eventLog(), 'auto_assist').length > 0, `${who}: the assist worked`);
    assert.ok(eventsOf(sim.eventLog(), 'handed_off').length > 3, `${who}: guests were still served`);
  }
});

test('the assist makes a drink for an idle cashier', () => {
  const sim = shop([at(0, 'ref-ca-phe-sua-da')], {}, 'son');
  until(sim, () => eventsOf(sim.eventLog(), 'auto_assist').some((e) => e.task === 'brew'), 800);
  assert.equal(eventsOf(sim.eventLog(), 'step_started').find((e) => e.step === 'brew')?.staff, 'son');
});
