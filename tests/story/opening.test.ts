import assert from 'node:assert/strict';
import test from 'node:test';
import { recipesContent } from '../../src/content/index.ts';
import { createSim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { SimEvent, SimSnapshot } from '../../src/sim/types.ts';
import {
  afterOpeningInputs,
  initialOpening,
  openingConfigFromRecipes,
  openingModeFor,
  openingSessionInputs,
  OPENING_SPEED,
  OPENING_START_LOCAL_SEC,
  SHOP_SPEED,
  skippedOpening,
  stepOpening,
  type OpeningConfig,
  type OpeningState,
} from '../../src/story/opening.ts';
import { content } from '../sim/helpers.ts';

const config: OpeningConfig = openingConfigFromRecipes(recipesContent);

const snapWith = (step: string | null): SimSnapshot =>
  ({ tickets: [{ id: 'T001', guestId: 'G001', dishId: config.dishId, status: 'in_progress', step }] }) as unknown as SimSnapshot;
const ev = (e: Partial<SimEvent> & { type: SimEvent['type'] }) => ({ t: 1, ...e }) as SimEvent;

test('opening config reads the dish and the lid step from recipes.json, not from literals', () => {
  assert.equal(config.dishId, 'cn-thit-kho');
  const burner = recipesContent.dishes[config.dishId].steps.filter((s) => s.station === 'burner');
  assert.equal(config.lidStep, burner[1].name);
  assert.throws(() => openingConfigFromRecipes(recipesContent, 'bm-bbq-pork'), /burner/);
});

test('opening: starts closed, only Mở cửa moves it, and each phase waits for its own input', () => {
  let s: OpeningState = initialOpening();
  assert.equal(s.phase, 'closed');
  assert.equal(s.unlocked, false);
  // nothing but press_open moves the closed state
  for (const input of [{ type: 'press_lid' }, { type: 'snapshot', snapshot: snapWith('crisp') }] as const) {
    assert.equal(stepOpening(s, input, config).state.phase, 'closed');
  }
  let step = stepOpening(s, { type: 'press_open' }, config);
  s = step.state;
  assert.equal(s.phase, 'ordering');
  assert.deepEqual(step.effects.map((e) => e.type), ['command', 'speed', 'log']);
  assert.deepEqual(step.effects[0], { type: 'command', command: { type: 'open_shop' } });
  assert.deepEqual(step.effects[1], { type: 'speed', value: OPENING_SPEED });

  // an order for another dish does not count
  step = stepOpening(s, { type: 'event', event: ev({ type: 'order_placed', ticketId: 'T9', guestId: 'G9', dishId: 'bm-bbq-pork' }) }, config);
  assert.equal(step.state.phase, 'ordering');
  step = stepOpening(s, { type: 'event', event: ev({ type: 'order_placed', ticketId: 'T001', guestId: 'G001', dishId: config.dishId }) }, config);
  s = step.state;
  assert.equal(s.phase, 'cooking');
  assert.equal(s.ticketId, 'T001');

  // still cooking until the lid step is reached, then the story pauses and waits for the lid
  assert.equal(stepOpening(s, { type: 'snapshot', snapshot: snapWith('prep') }, config).state.phase, 'cooking');
  assert.equal(stepOpening(s, { type: 'snapshot', snapshot: snapWith('cook') }, config).state.phase, 'cooking');
  step = stepOpening(s, { type: 'snapshot', snapshot: snapWith(config.lidStep) }, config);
  s = step.state;
  assert.equal(s.phase, 'lid_ready');
  assert.ok(step.effects.some((e) => e.type === 'speed' && e.value === 0), 'time pauses until Anh lifts the lid');
  assert.equal(stepOpening(s, { type: 'snapshot', snapshot: snapWith('plate') }, config).state.phase, 'lid_ready', 'only the button moves on');

  step = stepOpening(s, { type: 'press_lid' }, config);
  s = step.state;
  assert.equal(s.phase, 'serving');
  assert.deepEqual(step.effects.find((e) => e.type === 'lift_lid'), { type: 'lift_lid', ticketId: 'T001' });
  assert.ok(step.effects.some((e) => e.type === 'speed' && e.value === OPENING_SPEED));

  // a hand-off to somebody else is ignored
  assert.equal(stepOpening(s, { type: 'event', event: ev({ type: 'handed_off', ticketId: 'T2', guestId: 'G2', staff: 'son' }) }, config).state.phase, 'serving');
  s = stepOpening(s, { type: 'event', event: ev({ type: 'handed_off', ticketId: 'T001', guestId: 'G001', staff: 'son' }) }, config).state;
  assert.equal(s.phase, 'complimenting');
  step = stepOpening(s, { type: 'event', event: ev({ type: 'compliment', guestId: 'G001', lineId: 'compliment-vi-1', lang: 'vi' }) }, config);
  s = step.state;
  assert.equal(s.phase, 'done');
  assert.equal(s.ticketVisible, true, 'ticket #001 appears');
  assert.equal(s.unlocked, true, 'rehearsal and the other controls unlock');
  assert.equal(s.complimentLineId, 'compliment-vi-1');
  assert.ok(step.effects.some((e) => e.type === 'complete' && !e.skipped));
  assert.ok(step.effects.some((e) => e.type === 'speed' && e.value === SHOP_SPEED));
  // done is final
  assert.deepEqual(stepOpening(s, { type: 'press_open' }, config).state, s);
});

test('opening: a guest who finishes without a compliment still ends the story; skip goes straight to the open shop', () => {
  let s: OpeningState = { ...initialOpening(), phase: 'complimenting', guestId: 'G001', ticketId: 'T001' };
  s = stepOpening(s, { type: 'event', event: ev({ type: 'guest_finished', guestId: 'G001', satisfaction: 50, waitSec: 9 }) }, config).state;
  assert.equal(s.phase, 'complimenting', 'a compliment may still follow in the same tick');
  s = stepOpening(s, { type: 'snapshot', snapshot: snapWith(null) }, config).state;
  assert.equal(s.phase, 'done');
  const skipped = stepOpening(initialOpening(), { type: 'skip' }, config);
  assert.equal(skipped.state.phase, 'done');
  assert.ok(skipped.effects.some((e) => e.type === 'command' && e.command.type === 'open_shop'));
  assert.ok(skipped.effects.some((e) => e.type === 'complete' && e.skipped), 'the dev skip is marked so it never sets firstVisitDone');
  assert.deepEqual(skippedOpening().ticketVisible, true);
});

test('opening: a hand-off that the screen missed while paused still moves the story on', () => {
  const s: OpeningState = { ...initialOpening(), phase: 'lid_ready', guestId: 'G001', ticketId: 'T001' };
  const step = stepOpening(s, { type: 'event', event: ev({ type: 'handed_off', ticketId: 'T001', guestId: 'G001', staff: 'son' }) }, config);
  assert.equal(step.state.phase, 'complimenting');
  assert.ok(step.effects.some((e) => e.type === 'speed' && e.value === OPENING_SPEED), 'time resumes');
  const done = stepOpening(step.state, { type: 'event', event: ev({ type: 'compliment', guestId: 'G001', lineId: 'c', lang: 'vi' }) }, config);
  assert.equal(done.state.phase, 'done');
});

test('first visit plays the opening, returning visits and ?opening=skip skip it, ?opening=replay forces it', () => {
  assert.equal(openingModeFor(false, ''), 'opening');
  assert.equal(openingModeFor(true, ''), 'skip');
  assert.equal(openingModeFor(false, '?opening=skip'), 'skip');
  assert.equal(openingModeFor(true, '?scene=mini&opening=replay'), 'opening');
});

test('opening session inputs: 09:55, one scheduled cơm niêu guest, compliment guaranteed; after the opening ambient arrivals resume', () => {
  const inputs = openingSessionInputs(DEFAULT_SIM_INPUTS, config);
  assert.equal(inputs.startLocalSec, OPENING_START_LOCAL_SEC);
  assert.equal(inputs.scheduledArrivals?.length, 1);
  assert.equal(inputs.scheduledArrivals?.[0].dishId, config.dishId);
  assert.equal(inputs.complimentChance, 1);
  const after = afterOpeningInputs(1200);
  assert.equal(after.scheduledArrivals, null);
  assert.equal(after.arrivalRates?.[0].fromSec, 1200);
  assert.equal(after.complimentChance, DEFAULT_SIM_INPUTS.complimentChance);
});

test('opening runs end to end on the real simulation: closed, open, order, lid, hand-off, compliment, ticket', () => {
  const sim = createSim(content, openingSessionInputs(DEFAULT_SIM_INPUTS, config), 2026);
  let state: OpeningState = initialOpening();
  const feed = (input: Parameters<typeof stepOpening>[1]) => {
    const r = stepOpening(state, input, config);
    state = r.state;
    return r.effects;
  };
  // the shop stays closed and nobody arrives until Mở cửa
  sim.step(120);
  assert.equal(sim.snapshot().open, false);
  assert.equal(sim.snapshot().guests.length, 0);
  for (const e of feed({ type: 'press_open' })) if (e.type === 'command') sim.command(e.command);
  const seen: string[] = [];
  let guard = 0;
  while (state.phase !== 'done' && guard++ < 6000) {
    sim.step(1);
    for (const e of sim.drainEvents()) {
      seen.push(e.type);
      feed({ type: 'event', event: e });
    }
    feed({ type: 'snapshot', snapshot: sim.snapshot() });
    if (state.phase === 'lid_ready') {
      for (const e of feed({ type: 'press_lid' })) if (e.type === 'lift_lid') sim.command({ type: 'lift_lid', ticketId: e.ticketId });
    }
  }
  assert.equal(state.phase, 'done', `stalled after ${guard} s`);
  assert.ok(state.complimentLineId, 'the first guest always compliments Anh');
  assert.ok(sim.now < 40 * 60, 'the opening takes well under 40 game minutes');
  for (const type of ['shop_opened', 'order_placed', 'ticket_ready', 'handed_off', 'compliment']) assert.ok(seen.includes(type), type);
});
