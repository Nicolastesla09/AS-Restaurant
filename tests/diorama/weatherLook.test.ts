import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skyLookFor } from '../../src/diorama/sky.ts';
import { blendTint, settledWeather, skyTintFor } from '../../src/diorama/weatherLook.ts';

const sun = (alt: number) => ({ altitudeDeg: alt });
const snap = (id: never, intensity: number, from: never | null = null, t = 1) => ({ id, from, t, intensity });

test('clear (or no tint) leaves the sky look exactly as it was', () => {
  for (const alt of [-20, -3, 4, 15, 45, 70]) {
    assert.deepEqual(skyLookFor(sun(alt), skyTintFor(snap('clear', 0))), skyLookFor(sun(alt)));
    assert.deepEqual(skyLookFor(sun(alt), null), skyLookFor(sun(alt)));
  }
});

test('storm and cloud darken the day sun and move the sky; the night barely changes', () => {
  const clear = skyLookFor(sun(60));
  const storm = skyLookFor(sun(60), skyTintFor(snap('monsoon', 1)));
  assert.ok(storm.sunIntensity < clear.sunIntensity * 0.5);
  assert.notEqual(storm.top, clear.top);
  const nightClear = skyLookFor(sun(-30));
  const nightStorm = skyLookFor(sun(-30), skyTintFor(snap('monsoon', 1)));
  assert.ok(nightStorm.sunIntensity >= nightClear.sunIntensity * 0.9);
});

test('a ramp blends between the two looks and ends on the new one', () => {
  const mid = skyTintFor(snap('cloudy', 0.8, 'clear' as never, 0.5))!;
  const end = skyTintFor(snap('cloudy', 0.8, 'clear' as never, 1))!;
  assert.ok(mid.amount > 0 && mid.amount < end.amount + 1e-9);
  assert.equal(skyTintFor(snap('clear', 0, 'monsoon' as never, 1)), null);
});

test('settledWeather: a pick shows its final look at once, whatever the ramp has reached; without a target nothing changes', () => {
  const mid = { id: 'snow' as never, from: 'clear' as never, t: 0.1, intensity: 0.08, tempF: 84, target: { intensity: 0.9, tempF: 30 } };
  assert.deepEqual(settledWeather(mid), { ...mid, from: null, t: 1, intensity: 0.9, tempF: 30 });
  const plain = { id: 'hot' as never, from: null, t: 1, intensity: 0.5, tempF: 100 };
  assert.equal(settledWeather(plain), plain);
});

test('blendTint: ends are exact, the middle is between, the clear look blends from nothing', () => {
  const a = { color: '#000000', amount: 0, sun: 1 };
  const b = { color: '#ffffff', amount: 0.6, sun: 0.4 };
  assert.deepEqual(blendTint(a, b, 0), a);
  assert.deepEqual(blendTint(a, b, 1), b);
  const m = blendTint(a, b, 0.5)!;
  assert.ok(Math.abs(m.amount - 0.3) < 1e-9 && Math.abs(m.sun - 0.7) < 1e-9);
  assert.equal(blendTint(null, null, 0.5), null);
  assert.equal(blendTint(null, b, 0.5)!.color.length, 7);
});
