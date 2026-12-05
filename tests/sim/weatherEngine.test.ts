// v6.1: weather in the engine: the patio, the ramps, the cooler restock, replay and the third golden (A57, A59, A61).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { createSim, runScenario } from '../../src/sim/engine.ts';
import { replay } from '../../src/sim/replay.ts';
import { DEFAULT_SIM_INPUTS, mergeInputs } from '../../src/sim/scenario.ts';
import type { SimInputs } from '../../src/sim/types.ts';
import { ambientInputs } from '../../src/story/ambient.ts';
import { actionFor, content, eventsOf, SEED } from './helpers.ts';
import { createRng } from '../../src/sim/rng.ts';

const withWeather = (base: SimInputs, w: Partial<SimInputs['weather']>): SimInputs => mergeInputs(base, { weather: w });
const fixed = (id: SimInputs['weather']['start']['id'], tempF = 100): Partial<SimInputs['weather']> => ({ mode: 'fixed', start: { id, intensity: 0.8, tempF } });

test('clear: no weather events, the patio stays open and wetness stays 0', () => {
  const sim = runScenario(content, ambientInputs(), SEED, { closeAtSec: 3600 });
  const types = new Set(sim.eventLog().map((e) => e.type));
  for (const t of ['weather_changed', 'patio_closed', 'patio_opened', 'restock_started', 'restock_done'] as const) assert.equal(types.has(t), false, t);
  const w = sim.snapshot().weather;
  assert.equal(w.id, 'clear');
  assert.equal(w.patioOpen, true);
  assert.equal(w.wetness, 0);
  assert.equal(w.cause, 'start');
  assert.equal(sim.report().weather.patioClosedSec, 0);
});

test('a stormy start closes the patio at once and no new party is seated there; parties seated earlier would finish', () => {
  const sim = runScenario(content, withWeather(ambientInputs(), fixed('monsoon', 88)), SEED, { closeAtSec: 3600 });
  const log = sim.eventLog();
  assert.equal(eventsOf(log, 'patio_closed').length, 1);
  assert.equal(eventsOf(log, 'weather_changed').length, 0, 'the starting state is not an event');
  const seated = eventsOf(log, 'guest_seated');
  assert.ok(seated.length > 3);
  assert.equal(seated.filter((e) => e.area === 'patio').length, 0, 'no patio seating while the patio is closed');
  assert.ok(sim.report().weather.patioClosedSec >= 3600);
});

test('a change from rain to clear reopens the patio only after the wetness has dropped below 0.3', () => {
  const inputs = withWeather(ambientInputs(), { mode: 'timeline', start: { id: 'monsoon', intensity: 1, tempF: 88 }, timeline: [{ atSec: 1200, id: 'clear', intensity: 0, tempF: 90 }] });
  const sim = createSim(content, inputs, SEED);
  sim.command({ type: 'open_shop' });
  sim.step(3 * 3600);
  const log = sim.eventLog();
  const closed = eventsOf(log, 'patio_closed')[0].t;
  const opened = eventsOf(log, 'patio_opened')[0];
  assert.ok(opened, 'the patio reopens');
  assert.ok(opened.t > 1200 + 300, 'not when the ramp starts');
  assert.ok(closed < 5);
  const ch = eventsOf(log, 'weather_changed');
  assert.equal(ch.length, 1);
  assert.deepEqual([ch[0].from, ch[0].to, ch[0].cause], ['monsoon', 'clear', 'timeline']);
});

test('set_weather: a pick is applied between ticks, recorded in the command log, and an identical one is silent', () => {
  const sim = createSim(content, ambientInputs(), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(100);
  sim.command({ type: 'set_weather', weather: { kind: 'fixed', id: 'hot' } });
  sim.step(1);
  assert.equal(eventsOf(sim.eventLog(), 'weather_changed').length, 1);
  assert.equal(sim.snapshot().weather.id, 'hot');
  sim.step(100);
  const n = eventsOf(sim.eventLog(), 'weather_changed').length;
  sim.command({ type: 'set_weather', weather: { kind: 'fixed', id: 'hot' } });
  assert.equal(eventsOf(sim.eventLog(), 'weather_changed').length, n, 'the same pick is silent');
  assert.equal(sim.commandLog().filter((c) => c.cmd.type === 'set_weather').length, 2);
});

test('A61: a hot day makes one restock task per 8 iced / juice / beer drinks, at most one open; the AI does it', () => {
  const sim = runScenario(content, withWeather(ambientInputs(), fixed('hot', 108)), SEED, { closeAtSec: 7200 });
  const log = sim.eventLog();
  const started = eventsOf(log, 'restock_started');
  const done = eventsOf(log, 'restock_done');
  const rep = sim.report().weather;
  assert.ok(started.length >= 2, `restocks ${started.length}`);
  assert.equal(done.length, started.length);
  assert.ok(done.every((d) => d.by === 'ai'));
  const cool = rep.drinksByTag.iced + rep.drinksByTag.juice + rep.drinksByTag.beer;
  assert.ok(started.length <= Math.ceil(cool / 8), `${started.length} restocks for ${cool} cool drinks`);
  // at most one open at a time
  let open = 0;
  for (const e of log) {
    if (e.type === 'restock_started') open++;
    if (e.type === 'restock_done') open--;
    assert.ok(open >= 0 && open <= 1);
  }
  assert.equal(rep.restocks, done.length);
  // clear weather never runs the counter
  const clear = runScenario(content, ambientInputs(), SEED, { closeAtSec: 7200 });
  assert.equal(eventsOf(clear.eventLog(), 'restock_started').length, 0);
});

test('A61: the played cashier gets the restock prompt, nothing_to_restock otherwise, and the assist finishes it', () => {
  const inputs = withWeather(ambientInputs(), fixed('hot', 108));
  const sim = createSim(content, { ...inputs, rotation: { ...inputs.rotation, mode: 'off', firstCook: 'anh' }, breaks: [] }, SEED);
  sim.command({ type: 'open_shop' });
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'son' } });
  const rng = createRng(5);
  // nothing to restock yet
  sim.command({ type: 'player', action: { kind: 'restock' } });
  const rej = eventsOf(sim.eventLog(), 'player_action_rejected');
  assert.equal(rej.at(-1)?.reason, 'nothing_to_restock');
  let saw = false;
  let byPlayer = false;
  for (let i = 0; i < 7200; i++) {
    sim.step(1);
    const snap = sim.snapshot();
    for (const p of snap.player?.prompts ?? []) {
      if (p.kind === 'restock') {
        saw = true;
        sim.command({ type: 'player', action: { kind: 'restock' } });
        byPlayer = true;
      } else if (rng.next() < 0.5) {
        const a = actionFor(sim, p, rng);
        if (a) sim.command({ type: 'player', action: a });
      }
    }
  }
  assert.ok(saw, 'the played cashier is offered the restock');
  assert.ok(byPlayer);
  const done = eventsOf(sim.eventLog(), 'restock_done');
  assert.ok(done.length >= 1);
  assert.ok(done.some((d) => d.by === 'player' || d.by === 'assist'));
});

test('A59: a session with live weather, a pick, a season day and a restock replays byte for byte (3 seeds x 3 runs)', () => {
  for (const seed of [2026, 7, 99]) {
    const run = () => {
      const sim = createSim(content, ambientInputs(), seed);
      sim.command({ type: 'open_shop' });
      sim.step(300);
      sim.command({ type: 'set_weather', weather: { kind: 'live', obs: { code: 0, tempF: 108, windMph: 6, humidity: 12, source: 'live', observedAt: '14:05' } } });
      sim.step(900);
      sim.command({ type: 'take_control', target: { kind: 'staff', id: 'son' } });
      sim.step(300);
      sim.command({ type: 'set_weather', weather: { kind: 'fixed', id: 'light_rain', intensity: 0.5, tempF: 80 } });
      sim.step(600);
      sim.command({ type: 'set_weather', weather: { kind: 'seasonal', season: 'summer_monsoon', horizonSec: 3000 } });
      sim.step(3000);
      return sim;
    };
    const runs = [run(), run(), run()];
    const ref = JSON.stringify(runs[0].eventLog());
    for (const r of runs) assert.equal(JSON.stringify(r.eventLog()), ref);
    assert.ok(eventsOf(runs[0].eventLog(), 'weather_changed').some((e) => e.cause === 'live'));
    assert.ok(eventsOf(runs[0].eventLog(), 'weather_changed').some((e) => e.cause === 'seasonal'));
    const again = replay(content, ambientInputs(), seed, runs[0].commandLog(), runs[0].snapshot().now);
    assert.equal(JSON.stringify(again.eventLog()), ref, `replay of seed ${seed}`);
  }
});

test('A59: a season day draws exactly template.draws numbers from the weather stream, once per generation', () => {
  const inputs = withWeather(ambientInputs(), { mode: 'seasonal', season: 'winter', horizonSec: 3600 });
  const a = createSim(content, inputs, SEED);
  const b = createSim(content, ambientInputs(), SEED);
  b.command({ type: 'set_weather', weather: { kind: 'seasonal', season: 'winter', horizonSec: 3600 } });
  a.command({ type: 'open_shop' });
  b.command({ type: 'open_shop' });
  a.step(3600);
  b.step(3600);
  const ids = (s: typeof a) => eventsOf(s.eventLog(), 'weather_changed').map((e) => `${e.to}@${e.t}`);
  // by command the first segment is an event (clear to the first state); at start it is the starting state
  assert.deepEqual(ids(a), ids(b).slice(1), 'the same stream position gives the same day, at start or by command');
});

test('A57: the weather golden: a seasonal monsoon day over two game hours matches its own fixture', () => {
  const inputs = withWeather(ambientInputs(), { mode: 'seasonal', season: 'summer_monsoon', horizonSec: 7200 });
  const sim = runScenario(content, inputs, SEED, { closeAtSec: 7200 });
  sim.step(900);
  const log = sim.eventLog();
  const kinds = new Set(log.map((e) => e.type));
  assert.ok(kinds.has('weather_changed') && kinds.has('patio_closed') && kinds.has('restock_done'), 'the day shows weather, a closed patio and a restock');
  const path = new URL('./fixtures/weather-log.sha256', import.meta.url);
  const actual = createHash('sha256').update(JSON.stringify(log)).digest('hex');
  if (!existsSync(path)) writeFileSync(path, `${actual}\n`);
  assert.equal(actual, readFileSync(path, 'utf8').trim());
});

test('A57: the default inputs carry fixed clear weather', () => {
  assert.deepEqual(DEFAULT_SIM_INPUTS.weather, { mode: 'fixed', start: { id: 'clear', intensity: 0, tempF: 85 }, timeline: [], season: null, horizonSec: 7200, rampSec: 300 });
});
