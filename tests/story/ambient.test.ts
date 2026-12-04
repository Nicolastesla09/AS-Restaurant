import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import { ambientContent, ambientInputs, ambientPatch, parseAmbient } from '../../src/story/ambient.ts';
import { afterOpeningInputs } from '../../src/story/opening.ts';
import { content, SEED } from '../sim/helpers.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8')).spots as Record<string, unknown>;

test('ambient.json tables follow the SEAT_T markers: seat counts and area per table', () => {
  const tables = new Map<number, { seats: number; area: unknown }>();
  for (const [name, entry] of Object.entries(spots)) {
    const m = /^SEAT_T(\d+)_(\d+)$/.exec(name);
    if (!m) continue;
    const t = Number(m[1]);
    const cur = tables.get(t) ?? { seats: 0, area: (entry as { area?: unknown }).area };
    cur.seats = Math.max(cur.seats, Number(m[2]));
    tables.set(t, cur);
  }
  const fromMarkers = [...tables.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => ({ seats: v.seats, area: v.area }));
  assert.equal(fromMarkers.length, 11);
  assert.deepEqual(ambientContent.tables, fromMarkers);
});

test('ambient parser rejects bad content', () => {
  assert.throws(() => parseAmbient({}), /arrivals/);
  assert.throws(() => parseAmbient({ arrivals: [{ fromMin: 5, toMin: 1, perHour: 3 }], channelSplit: {}, tables: [{ seats: 2, area: 'patio' }] }), /fromMin/);
  assert.throws(() => parseAmbient({ arrivals: [{ fromMin: 0, toMin: 1, perHour: 3 }], channelSplit: { drive_thru: 1, walk_up: 1, dine_in: 1 }, tables: [] }), /tables/);
});

test('afterOpeningInputs carries the ambient arrival windows, offset by the time the story reached', () => {
  const after = afterOpeningInputs(1000);
  assert.equal(after.arrivalRates?.[0].fromSec, 1000 + ambientContent.arrivals[0].fromMin * 60);
  assert.deepEqual(after.channelSplit, ambientContent.channelSplit);
  assert.equal(ambientPatch(0).tables?.length, ambientContent.tables.length);
});

test('mid-rush on the ambient shop: several seated guests, a counter line and cars in the lane at once', () => {
  const sim = createSim(content, ambientInputs(), SEED);
  sim.command({ type: 'open_shop' });
  let seated = 0;
  let counter = 0;
  let lane = 0;
  for (let t = 0; t < 5400; t += 60) {
    sim.step(60);
    if (t < 1800) continue;
    const s = sim.snapshot();
    seated = Math.max(seated, s.guests.filter((g) => g.seatId).length);
    counter = Math.max(counter, s.cashierQueue.length);
    lane = Math.max(lane, s.lane.length);
  }
  assert.ok(seated >= 3, `seated ${seated}`);
  assert.ok(counter >= 2, `counter ${counter}`);
  assert.ok(lane >= 3, `lane ${lane}`);
});

test('a shift sounds like Phoenix: Vietnamese and mixed speech make up a large share of guests across seeds', () => {
  let total = 0;
  let viMix = 0;
  for (const seed of [SEED, 7, 99, 1234]) {
    const sim = createSim(content, ambientInputs(), seed);
    sim.command({ type: 'open_shop' });
    sim.step(7200);
    for (const e of sim.eventLog()) {
      if (e.type !== 'guest_arrived') continue;
      total++;
      if (e.language !== 'en') viMix++;
    }
  }
  assert.ok(total > 100);
  assert.ok(viMix / total >= 0.35, `share ${(viMix / total).toFixed(2)}`);
});

test('the rehearsal default is untouched by the ambient shop', () => {
  assert.deepEqual(DEFAULT_SIM_INPUTS.tables, [2, 2, 4, 4].map((seats) => ({ seats, area: 'patio' })));
  assert.equal(DEFAULT_SIM_INPUTS.channelSplit?.drive_thru, 0.5);
});

test('ambient patch carries the whole game menu mix and the rehearsal form scales drinks', async () => {
  const { gameMenuItems } = await import('../../src/content/index.ts');
  const { menuDishMix } = await import('../../src/sim/menu.ts');
  const { defaultForm, formToInputs, sanitizeForm } = await import('../../src/rehearsal/form.ts');
  assert.deepEqual(ambientPatch(0).dishMix, menuDishMix(gameMenuItems));
  assert.ok(Object.keys(ambientPatch(0).dishMix ?? {}).length > 4);
  assert.equal(formToInputs({ ...defaultForm(), drinkScale: 0.5 }).drinks.addOnScale, 0.5);
  assert.equal(sanitizeForm({ ...defaultForm(), drinkScale: 9 }).drinkScale, 2);
  assert.deepEqual(formToInputs(defaultForm()).dishMix, menuDishMix(gameMenuItems));
});
