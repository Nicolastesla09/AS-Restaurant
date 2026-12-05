import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY } from '../../src/diorama/quality.ts';
import { flashEnvelope, FLASH_COLOR, MIN_GAP_MS, newLightning, PEAK, stepLightning } from '../../src/diorama/weather/lightning.ts';
import { CLEAR_LOOK, weatherLook } from '../../src/diorama/weather/look.ts';
import { WEATHER_IDS } from '../../src/sim/weather.ts';

const w = (id: (typeof WEATHER_IDS)[number], intensity = 1, wetness = 0) => ({ id, from: null, t: 1, intensity, wetness });

test('clear is the identity look in every tier', () => {
  for (const tier of Object.values(QUALITY)) assert.equal(weatherLook(w('clear', 0), tier, false, 'soft'), CLEAR_LOOK);
});

test('rain counts follow the tier: none on Saver, 500 / 1000 / 1800 at full storm; reduced motion draws none', () => {
  const counts = (['saver', 'low', 'medium', 'high'] as const).map((t) => weatherLook(w('monsoon', 1, 1), QUALITY[t], false, 'soft').rainCount);
  assert.deepEqual(counts, [0, 500, 1000, 1800]);
  assert.equal(weatherLook(w('monsoon', 1, 1), QUALITY.high, true, 'soft').rainCount, 0);
  assert.ok(weatherLook(w('light_rain', 1, 0.5), QUALITY.high, false, 'soft').rainCount < 1800 * 0.5);
});

test('lightning only in a storm, only when allowed; reduced motion and Saver force it off', () => {
  assert.equal(weatherLook(w('monsoon'), QUALITY.medium, false, 'soft').lightning, 'soft');
  assert.equal(weatherLook(w('monsoon'), QUALITY.medium, false, 'off').lightning, 'off');
  assert.equal(weatherLook(w('monsoon'), QUALITY.medium, true, 'full').lightning, 'off');
  assert.equal(weatherLook(w('monsoon'), QUALITY.saver, false, 'full').lightning, 'off');
  assert.equal(weatherLook(w('light_rain'), QUALITY.high, false, 'full').lightning, 'off');
});

test('every state in every tier gives finite numbers inside their ranges, and a ramp ends on the new look', () => {
  for (const id of WEATHER_IDS) {
    for (const tier of Object.values(QUALITY)) {
      for (const reduced of [false, true]) {
        const l = weatherLook(w(id, 0.8, 0.7), tier, reduced, 'soft');
        for (const v of [l.rainCount, l.rainSlant, l.wet, l.veil.opacity, ...Object.values(l.bed)]) assert.ok(Number.isFinite(v) && v >= 0);
        assert.ok(l.wet <= 0.33 && l.veil.opacity <= 0.4 && Object.values(l.bed).every((b) => b <= 1));
      }
    }
  }
  const end = weatherLook({ id: 'monsoon', from: 'clear', t: 1, intensity: 1, wetness: 1 }, QUALITY.high, false, 'soft');
  assert.equal(end.rainCount, 1800);
  const mid = weatherLook({ id: 'monsoon', from: 'clear', t: 0.5, intensity: 1, wetness: 0 }, QUALITY.high, false, 'soft');
  assert.ok(mid.rainCount > 0 && mid.rainCount < 1800);
});

test('lightning policy: no more than one flash per 4 s, envelopes stay under the peak, nothing when off, flash colour is not red', () => {
  let s = newLightning();
  const starts: number[] = [];
  for (let ms = 0; ms < 10 * 60_000; ms += 100) {
    const r = stepLightning(s, ms, 'full', 1, ((ms * 7919) % 1000) / 1000);
    s = r.state;
    if (r.flash) starts.push(ms);
  }
  assert.ok(starts.length > 20);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= MIN_GAP_MS);
  let any = 0;
  for (let ms = -10; ms < 300; ms += 5) {
    const v = flashEnvelope(ms, 'soft');
    assert.ok(v >= 0 && v <= PEAK.soft + 1e-9);
    if (v > 0) any++;
  }
  assert.ok(any > 10);
  assert.equal(flashEnvelope(40, 'off'), 0);
  assert.ok(PEAK.soft < PEAK.full && PEAK.full <= 0.4);
  const r = parseInt(FLASH_COLOR.slice(1, 3), 16), g = parseInt(FLASH_COLOR.slice(3, 5), 16), b = parseInt(FLASH_COLOR.slice(5, 7), 16);
  assert.ok(b >= r && g >= r - 10);
  let off = newLightning();
  for (let ms = 0; ms < 60_000; ms += 100) assert.equal((off = stepLightning(off, ms, 'off', 1, 0)).flash, false);
  assert.equal(stepLightning(newLightning(), 0, 'soft', 0, 0).flash, false);
});

test('snow: flakes follow the tier cap, reduced motion keeps the cover but no flakes, Saver has none, cover ramps with intensity', () => {
  const flakes = (['saver', 'low', 'medium', 'high'] as const).map((t) => weatherLook(w('snow', 1), QUALITY[t], false, 'soft').snowCount);
  assert.equal(flakes[0], 0);
  assert.ok(flakes[1] > 0 && flakes[1] < flakes[2] && flakes[2] < flakes[3]);
  assert.ok(flakes[3] <= QUALITY.high.rainDrops, 'one tier-capped mesh');
  const still = weatherLook(w('snow', 1), QUALITY.high, true, 'soft');
  assert.equal(still.snowCount, 0);
  assert.equal(still.snowCover, 1);
  assert.ok(still.sky, 'the sky takes the cool tint');
  assert.ok(weatherLook(w('snow', 0.4), QUALITY.high, false, 'soft').snowCover < weatherLook(w('snow', 1), QUALITY.high, false, 'soft').snowCover);
  for (const id of WEATHER_IDS) if (id !== 'snow') assert.equal(weatherLook(w(id, 1), QUALITY.high, false, 'soft').snowCover, 0, `${id} has no cover`);
  assert.equal(weatherLook(w('snow', 1), QUALITY.high, false, 'soft').lightning, 'off');
});
