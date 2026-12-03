import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkerHandler, MAX_SNAPSHOTS_PER_SECOND, type WorkerIn, type WorkerOut } from '../../src/sim/worker.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import { content, SEED } from './helpers.ts';

function setup() {
  const out: WorkerOut[] = [];
  const handle = createWorkerHandler((m) => out.push(m));
  const send = (m: WorkerIn) => handle(m);
  send({ type: 'init', content, inputs: DEFAULT_SIM_INPUTS, seed: SEED });
  return { out, send };
}

const snapshots = (out: WorkerOut[]) => out.filter((m) => m.type === 'snapshot');

test('init answers ready and posts the first snapshot', () => {
  const { out } = setup();
  assert.deepEqual(out.map((m) => m.type), ['ready', 'snapshot']);
});

test('advance steps whole game-seconds at the requested speed and carries the remainder', () => {
  const { out, send } = setup();
  send({ type: 'command', command: { type: 'open_shop' } });
  send({ type: 'set_speed', speed: 60 });
  send({ type: 'advance', realDtMs: 1000 });
  const last = [...snapshots(out)].pop()! as Extract<WorkerOut, { type: 'snapshot' }>;
  assert.equal(last.snapshot.now, 60);
  send({ type: 'set_speed', speed: 1 });
  send({ type: 'advance', realDtMs: 600 });
  send({ type: 'advance', realDtMs: 600 });
  send({ type: 'advance', realDtMs: 600 });
  send({ type: 'report' });
  const report = out.find((m) => m.type === 'report') as Extract<WorkerOut, { type: 'report' }>;
  assert.equal(report.report.durationSec, 61, '1.8 game-seconds at speed 1 is one whole second');
});

test('snapshots are limited to ten per real second', () => {
  const { out, send } = setup();
  send({ type: 'set_speed', speed: 15 });
  const before = snapshots(out).length;
  for (let i = 0; i < 100; i++) send({ type: 'advance', realDtMs: 16 }); // 1.6 real seconds
  const posted = snapshots(out).length - before;
  assert.ok(posted <= Math.ceil(1.6 * MAX_SNAPSHOTS_PER_SECOND), `posted ${posted}`);
  assert.ok(posted >= 1);
});

test('paused speed never advances; events are posted when something happens', () => {
  const { out, send } = setup();
  send({ type: 'command', command: { type: 'open_shop' } });
  assert.ok(out.some((m) => m.type === 'events'));
  send({ type: 'set_speed', speed: 0 });
  send({ type: 'advance', realDtMs: 5000 });
  send({ type: 'report' });
  const report = out.find((m) => m.type === 'report') as Extract<WorkerOut, { type: 'report' }>;
  assert.equal(report.report.durationSec, 0);
});

test('messages before init are ignored and errors are reported, not thrown', () => {
  const out: WorkerOut[] = [];
  const handle = createWorkerHandler((m) => out.push(m));
  handle({ type: 'advance', realDtMs: 100 });
  handle({ type: 'report' });
  assert.deepEqual(out, []);
  handle({ type: 'init', content: { ...content, recipes: { ...content.recipes, dishes: { nope: { steps: [] } } } }, inputs: DEFAULT_SIM_INPUTS, seed: 1 });
  assert.equal(out[0].type, 'error');
});
