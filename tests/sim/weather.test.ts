// v6.1 A58 and the pure weather helpers: the live mapping, hysteresis, blending, wetness and seasonal timelines.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weatherContent } from '../../src/content/index.ts';
import { createRng } from '../../src/sim/rng.ts';
import {
  blendMods,
  currentWeather,
  fromObservation,
  isIdentity,
  modsFor,
  seasonalTimeline,
  SEASON_IDS,
  WEATHER_IDENTITY,
  WEATHER_IDS,
  weatherWeight,
  wetnessStep,
  type WeatherId,
} from '../../src/sim/weather.ts';

const live = weatherContent.live;
const map = (code: number, tempF = 80, windMph = 5, humidity = 40, prev: WeatherId = 'clear') => fromObservation({ code, tempF, windMph, humidity }, prev, live);

test('A58: every row of the live mapping table', () => {
  assert.deepEqual(map(95), { id: 'monsoon', intensity: 0.8 });
  assert.deepEqual(map(96), { id: 'monsoon', intensity: 1 });
  assert.deepEqual(map(99), { id: 'monsoon', intensity: 1 });
  assert.deepEqual(map(65), { id: 'monsoon', intensity: 0.7 });
  assert.deepEqual(map(82), { id: 'monsoon', intensity: 0.7 });
  assert.deepEqual(map(63, 80, 25), { id: 'monsoon', intensity: 0.7 }, 'rain 63 with a strong wind is a storm');
  assert.deepEqual(map(81, 80, 20), { id: 'monsoon', intensity: 0.7 });
  assert.deepEqual([61, 63, 80, 81].map((c) => map(c).intensity), [0.4, 0.6, 0.4, 0.6]);
  assert.ok([61, 63, 80, 81].every((c) => map(c).id === 'light_rain'));
  assert.deepEqual([51, 53, 55, 56, 57].map((c) => map(c).intensity), [0.2, 0.3, 0.4, 0.3, 0.4]);
  assert.ok([51, 53, 55, 56, 57].every((c) => map(c).id === 'light_rain'));
  for (const c of [66, 67]) assert.deepEqual(map(c), { id: 'light_rain', intensity: 0.5 }, 'freezing rain stays a rain');
  for (const c of [71, 73, 75, 77, 85, 86]) assert.equal(map(c).id, 'snow', `code ${c} is snow`);
  assert.deepEqual([71, 73, 75, 77, 85, 86].map((c) => map(c).intensity), [0.4, 0.6, 0.9, 0.6, 0.4, 0.9]);
  assert.deepEqual(map(0, 90, 40, 20), { id: 'dust', intensity: 0.75 }, 'wind and dry air with a clear code is a haboob');
  assert.deepEqual(map(1, 90, 30, 30).id, 'dust');
  assert.deepEqual(map(2, 90, 30, 31).id, 'cloudy', 'not dry enough for dust');
  assert.deepEqual(map(45), { id: 'cloudy', intensity: 0.8 });
  assert.deepEqual(map(48), { id: 'cloudy', intensity: 0.8 });
  assert.deepEqual(map(0, 110), { id: 'hot', intensity: 0.75 });
  assert.deepEqual(map(1, 100).id, 'hot');
  assert.deepEqual(map(0, 55), { id: 'cool', intensity: 0.5 });
  assert.deepEqual(map(3, 85), { id: 'cloudy', intensity: 0.8 });
  assert.deepEqual(map(2, 85), { id: 'cloudy', intensity: 0.4 });
  assert.deepEqual(map(0, 85), { id: 'clear', intensity: 0 });
  assert.deepEqual(map(1, 85), { id: 'clear', intensity: 0 });
  assert.deepEqual(map(1234, 85), { id: 'clear', intensity: 0 }, 'unknown codes are clear');
});

test('A58: hysteresis at 100/97 F and 60/63 F', () => {
  assert.equal(map(0, 98, 5, 40, 'clear').id, 'clear');
  assert.equal(map(0, 98, 5, 40, 'hot').id, 'hot', 'stays hot down to 97');
  assert.equal(map(0, 96, 5, 40, 'hot').id, 'clear');
  assert.equal(map(0, 61, 5, 40, 'clear').id, 'clear');
  assert.equal(map(0, 62, 5, 40, 'cool').id, 'cool', 'stays cool up to 63');
  assert.equal(map(0, 64, 5, 40, 'cool').id, 'clear');
  // the clamp: 100 F is intensity 0.3 at least, 120 F is 1
  assert.equal(map(0, 100).intensity, 0.3);
  assert.equal(map(0, 125).intensity, 1);
});

test('clear is the identity; modsFor(clear) equals it; blending interpolates and the end points are exact', () => {
  assert.equal(isIdentity(WEATHER_IDENTITY), true);
  assert.equal(isIdentity(modsFor(weatherContent, 'clear')), true);
  for (const id of WEATHER_IDS) if (id !== 'clear') assert.equal(isIdentity(modsFor(weatherContent, id)), false, id);
  const a = modsFor(weatherContent, 'clear');
  const b = modsFor(weatherContent, 'monsoon');
  assert.equal(blendMods(a, b, 0), a);
  assert.equal(blendMods(a, b, 1), b);
  const mid = blendMods(a, b, 0.5);
  assert.equal(mid.arrivalScale, (1 + 0.75) / 2);
  assert.ok(Math.abs(mid.channelScale.drive_thru - 1.225) < 1e-9);
  assert.equal(mid.restockEvery, 0);
});

test('weatherWeight: identity without mods, tag scales on a base weight, weightBy for a zero base', () => {
  assert.equal(weatherWeight(3, 0, ['soup'], null), 3);
  const hot = modsFor(weatherContent, 'hot');
  assert.equal(weatherWeight(2, 0, ['iced'], hot), 2 * hot.tagScale.iced!);
  assert.equal(weatherWeight(0, 3, ['hot_drink'], hot), 0, 'hot coffee is never chosen in the heat');
  const rain = modsFor(weatherContent, 'monsoon');
  assert.equal(weatherWeight(0, 3, ['hot_drink'], rain), 3 * rain.weightBy.hot_drink!);
  assert.equal(weatherWeight(0, 0, ['hot_drink'], rain), 0);
});

test('wetness rises in rain (caps 0.6 / 1), falls slowly otherwise, never leaves 0..1', () => {
  const cfg = weatherContent.wetness;
  let w = 0;
  for (let i = 0; i < 3000; i++) w = wetnessStep(w, 'light_rain', 1, cfg);
  assert.equal(w, cfg.lightCap);
  for (let i = 0; i < 3000; i++) w = wetnessStep(w, 'monsoon', 1, cfg);
  assert.equal(w, cfg.monsoonCap);
  const dry = wetnessStep(1, 'clear', 1, cfg);
  assert.ok(dry < 1 && dry > 0.99);
  for (let i = 0; i < 5000; i++) w = wetnessStep(w, 'clear', 1, cfg);
  assert.equal(w, 0);
});

test('currentWeather: a ramp blends intensity and temperature and reports the source until it ends', () => {
  const run = { from: { id: 'clear' as const, intensity: 0, tempF: 80 }, to: { id: 'hot' as const, intensity: 1, tempF: 110 }, rampStart: 100, rampSec: 300 };
  assert.deepEqual(currentWeather(run, 100), { id: 'hot', from: 'clear', t: 0, intensity: 0, tempF: 80 });
  assert.equal(currentWeather(run, 250).tempF, 95);
  assert.deepEqual(currentWeather(run, 400), { id: 'hot', from: null, t: 1, intensity: 1, tempF: 110 });
});

test('A59: a seasonal timeline consumes exactly template.draws numbers from the stream, whatever is gated off', () => {
  for (const season of SEASON_IDS) {
    const tpl = weatherContent.seasons[season];
    assert.equal(tpl.draws, 3 * tpl.segments.length);
    for (const seed of [1, 2, 3, 2026]) {
      const a = createRng(seed);
      const pts = seasonalTimeline(tpl, a, 0, 7200);
      const b = createRng(seed);
      for (let i = 0; i < tpl.draws; i++) b.next();
      assert.equal(a.next(), b.next(), `${season} seed ${seed}`);
      assert.equal(pts[0].atSec, 0);
      assert.deepEqual([...pts].map((p) => p.atSec), [...pts].map((p) => p.atSec).sort((x, y) => x - y));
      assert.ok(pts.every((p) => p.atSec <= 7200));
    }
  }
  // same seed, same points
  const t = weatherContent.seasons.summer_monsoon;
  assert.deepEqual(seasonalTimeline(t, createRng(7), 0, 7200), seasonalTimeline(t, createRng(7), 0, 7200));
  // the optional dust wall comes in about 60 % of the seeds and monsoon is always there
  let dust = 0;
  for (let s = 0; s < 200; s++) {
    const ids = seasonalTimeline(t, createRng(s), 0, 7200).map((p) => p.id);
    assert.ok(ids.includes('monsoon'));
    if (ids.includes('dust')) dust++;
  }
  assert.ok(dust > 90 && dust < 150, `dust in ${dust} of 200`);
});
