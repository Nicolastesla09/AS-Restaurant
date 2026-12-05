import assert from 'node:assert/strict';
import test from 'node:test';
import { createSim } from '../../src/sim/engine.ts';
import { replay } from '../../src/sim/replay.ts';
import { createWorkerHandler, type WorkerOut } from '../../src/sim/worker.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { SimInputs } from '../../src/sim/types.ts';
import { content, eventsOf, playSession } from './helpers.ts';

const INPUTS: SimInputs = { ...DEFAULT_SIM_INPUTS, rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: 'interval', everySec: 1500 } };
const UNTIL = 3600;
const SCRIPT: [number, 'anh' | 'son' | 'release' | 'rotate'][] = [
  [60, 'anh'],
  [1200, 'rotate'],
  [1700, 'release'],
  [1760, 'son'],
  [2500, 'anh'],
  [3000, 'release'],
  [3100, 'son'],
];
// the same kind of session with a player walk-in guest and a player car in the middle
const SCRIPT_GUESTS: [number, 'anh' | 'son' | 'release' | 'rotate' | 'walk' | 'car'][] = [
  [60, 'anh'],
  [900, 'walk'],
  [1700, 'car'],
  [2600, 'son'],
  [3000, 'car'],
];

for (const seed of [2026, 7, 99]) {
  test(`replay: a played session replays byte for byte (seed ${seed}, 3 runs)`, () => {
    const originals = [0, 1, 2].map(() => {
      const sim = createSim(content, INPUTS, seed);
      playSession(sim, seed ^ 0x5eed, UNTIL, SCRIPT);
      return sim;
    });
    const reference = JSON.stringify(originals[0].eventLog());
    for (const sim of originals) assert.equal(JSON.stringify(sim.eventLog()), reference);
    const log = originals[0].commandLog();
    assert.ok(eventsOf(originals[0].eventLog(), 'player_action').length > 3, 'the script really played');
    assert.ok(eventsOf(originals[0].eventLog(), 'control_taken').length >= 4);
    assert.ok(log.some((c) => c.cmd.type === 'player') && log.some((c) => c.cmd.type === 'rotate_now') && log.some((c) => c.cmd.type === 'open_shop'));
    assert.deepEqual(log.map((c) => c.seq), log.map((_, i) => i), 'seq counts commands from 0');
    for (let run = 0; run < 3; run++) {
      const again = replay(content, INPUTS, seed, log, originals[0].now);
      assert.equal(JSON.stringify(again.eventLog()), reference, `replay run ${run}`);
      assert.deepEqual(again.report(), originals[0].report());
    }
  });
}

for (const seed of [2026, 7, 99]) {
  test(`replay: player guests (a walk-in and cars) replay byte for byte (seed ${seed}, 3 runs)`, () => {
    const originals = [0, 1, 2].map(() => {
      const sim = createSim(content, INPUTS, seed);
      playSession(sim, seed ^ 0xbeef, UNTIL, SCRIPT_GUESTS);
      return sim;
    });
    const reference = JSON.stringify(originals[0].eventLog());
    for (const sim of originals) assert.equal(JSON.stringify(sim.eventLog()), reference);
    const log = originals[0].commandLog();
    assert.equal(log.filter((c) => c.cmd.type === 'spawn_player_guest').length, 3);
    assert.ok(eventsOf(originals[0].eventLog(), 'guest_arrived').some((e) => e.player), 'a player guest arrived');
    assert.ok(eventsOf(originals[0].eventLog(), 'player_action').some((e) => e.action.kind === 'choose_order'), 'the guests acted');
    for (let run = 0; run < 3; run++) {
      const again = replay(content, INPUTS, seed, JSON.parse(JSON.stringify(log)), originals[0].now);
      assert.equal(JSON.stringify(again.eventLog()), reference, `replay run ${run}`);
    }
  });
}

// v6 (M19): a cook who builds layer by layer, a cashier who writes options, checks IDs and makes drinks
const SCRIPT_V6: [number, 'anh' | 'son' | 'release'][] = [
  [60, 'anh'],
  [900, 'son'],
  [2300, 'anh'],
  [3300, 'release'],
];
const V6_KINDS = new Set<string>();
for (const seed of [2026, 7, 99]) {
  test(`replay: bench builds, option mistakes, ID checks and drink steps replay byte for byte (seed ${seed}, 3 runs)`, () => {
    const originals = [0, 1, 2].map(() => {
      const sim = createSim(content, INPUTS, seed);
      playSession(sim, seed ^ 0xb3ac, UNTIL, SCRIPT_V6);
      return sim;
    });
    const reference = JSON.stringify(originals[0].eventLog());
    for (const sim of originals) assert.equal(JSON.stringify(sim.eventLog()), reference);
    const log = originals[0].commandLog();
    const kinds = new Set(log.flatMap((c) => (c.cmd.type === 'player' ? [c.cmd.action.kind] : [])));
    for (const k of kinds) V6_KINDS.add(k);
    assert.ok(kinds.has('take_order') || kinds.has('drink_step') || kinds.has('check_id'), [...kinds].join());
    for (let run = 0; run < 3; run++) {
      const again = replay(content, INPUTS, seed, JSON.parse(JSON.stringify(log)), originals[0].now);
      assert.equal(JSON.stringify(again.eventLog()), reference, `replay run ${run}`);
    }
  });
}

test('replay: the v6 scripts together worked a build and wrote orders', () => {
  assert.ok(V6_KINDS.has('build_add') && V6_KINDS.has('take_order'), [...V6_KINDS].join());
});

test('replay: a log without a player gives the same log as the live run, and the log is plain JSON', () => {
  const live = createSim(content, INPUTS, 2026);
  live.command({ type: 'open_shop' });
  live.step(900);
  live.command({ type: 'set_inputs', inputs: { burnerCount: 3 } });
  live.step(600);
  live.command({ type: 'close_shop' });
  live.step(100);
  const log = JSON.parse(JSON.stringify(live.commandLog()));
  assert.equal(JSON.stringify(replay(content, INPUTS, 2026, log, live.now).eventLog()), JSON.stringify(live.eventLog()));
});

test('worker: command_log returns the session log and init applies a replayLog at the right ticks', () => {
  const out: WorkerOut[] = [];
  const live = createWorkerHandler((m) => out.push(m));
  live({ type: 'init', content, inputs: INPUTS, seed: 7 });
  live({ type: 'set_speed', speed: 1 });
  live({ type: 'command', command: { type: 'open_shop' } });
  live({ type: 'advance', realDtMs: 300_000 });
  live({ type: 'command', command: { type: 'rotate_now' } });
  live({ type: 'advance', realDtMs: 200_000 });
  live({ type: 'command_log' });
  const logMsg = out.filter((m): m is Extract<WorkerOut, { type: 'command_log' }> => m.type === 'command_log').at(-1)!;
  assert.deepEqual(logMsg.log.map((c) => [c.t, c.cmd.type]), [[0, 'open_shop'], [300, 'rotate_now']]);

  const out2: WorkerOut[] = [];
  const again = createWorkerHandler((m) => out2.push(m));
  again({ type: 'init', content, inputs: INPUTS, seed: 7, replayLog: logMsg.log });
  again({ type: 'set_speed', speed: 1 });
  again({ type: 'advance', realDtMs: 500_000 });
  const events = (o: WorkerOut[]) => JSON.stringify(o.flatMap((m) => (m.type === 'events' ? m.events : [])));
  assert.equal(events(out2), events(out));
  assert.ok(events(out2).includes('"staff_rotated"'));
});

test('replay: the report of a replayed played session has the same numbers (Chạy lại y hệt)', () => {
  const seed = 2026;
  const sim = createSim(content, INPUTS, seed);
  playSession(sim, 11, UNTIL, SCRIPT);
  const again = replay(content, INPUTS, seed, sim.commandLog(), sim.now);
  assert.equal(JSON.stringify(again.report()), JSON.stringify(sim.report()));
  assert.ok(sim.report().player, 'the report has a player section');
});
