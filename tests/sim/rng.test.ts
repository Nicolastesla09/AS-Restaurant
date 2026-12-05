import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng, createStreams, STREAM_NAMES } from '../../src/sim/rng.ts';

const take = (rng: { next(): number }, n: number) => Array.from({ length: n }, () => rng.next());

test('same seed gives the same sequence; different seeds differ', () => {
  assert.deepEqual(take(createRng(7), 20), take(createRng(7), 20));
  assert.notDeepEqual(take(createRng(7), 20), take(createRng(8), 20));
  for (const v of take(createRng(1), 1000)) assert.ok(v >= 0 && v < 1);
});

test('fork derives a stream from the seed and name only, not from consumption', () => {
  const a = createRng(99);
  const b = createRng(99);
  take(b, 500); // consuming b must not change what b.fork('x') yields
  assert.deepEqual(take(a.fork('x'), 10), take(b.fork('x'), 10));
  assert.notDeepEqual(take(a.fork('x'), 10), take(a.fork('y'), 10));
});

test('named streams are independent of each other', () => {
  const s1 = createStreams(2026);
  const s2 = createStreams(2026);
  take(s1.arrivals, 1000);
  assert.deepEqual(take(s1.orders, 5), take(s2.orders, 5));
  assert.deepEqual([...STREAM_NAMES].sort(), ['arrivals', 'banhmi', 'couple', 'dialogue', 'drinks', 'orders', 'patience', 'player', 'seating', 'weather']);
});

test('int, range and weighted stay in bounds and weighted follows the weights', () => {
  const rng = createRng(5);
  for (let i = 0; i < 500; i++) {
    const n = rng.int(7);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 7);
    const r = rng.range(2, 3);
    assert.ok(r >= 2 && r < 3);
  }
  assert.equal(rng.int(0), 0);
  const counts = [0, 0, 0];
  for (let i = 0; i < 3000; i++) counts[rng.weighted([0, 1, 3])] += 1;
  assert.equal(counts[0], 0);
  assert.ok(counts[2] > counts[1] * 2);
  assert.equal(rng.weighted([0, 0]), 0);
});
