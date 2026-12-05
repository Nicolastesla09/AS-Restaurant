import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skyLookFor } from '../../src/diorama/sky.ts';
import { skyTintFor } from '../../src/diorama/weatherLook.ts';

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
