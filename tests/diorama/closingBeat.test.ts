import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAT_MAX_SEC, beatOrder, createClosingBeat, SHOT_HALF_H, shotFor } from '../../src/diorama/closingBeat.ts';

const ctx = (arrived: boolean, pathFraction = 0) => ({ arrived, pathFraction });

test('closing beat: the order of phases, normal and reduced', () => {
  assert.deepEqual(beatOrder(false), ['gather', 'talk', 'hug', 'kiss', 'lights', 'walk', 'fade', 'card']);
  assert.deepEqual(beatOrder(true), ['gather', 'talk', 'hug', 'kiss', 'lights', 'porch', 'card']);
});

test('closing beat: walks through every phase and never runs past 20 seconds even when nobody arrives or finishes the walk', () => {
  const b = createClosingBeat(false);
  const seen = [...b.start()];
  for (let i = 0; i < 400 && b.phase !== 'card'; i++) seen.push(...b.update(0.1, ctx(false, 0)));
  assert.deepEqual(seen, ['gather', 'talk', 'hug', 'kiss', 'lights', 'walk', 'fade', 'card']);
  assert.ok(b.total <= BEAT_MAX_SEC + 0.2, `total ${b.total}`);
});

test('closing beat: arriving early and a short walk end those phases early (the porch light at 60 % of the path)', () => {
  const b = createClosingBeat(false);
  b.start();
  assert.deepEqual(b.update(0.2, ctx(true)), ['talk']);
  let entered: string[] = [];
  for (let i = 0; i < 100; i++) entered = entered.concat(b.update(0.1, ctx(true, i > 30 ? 0.7 : 0.2)));
  assert.ok(entered.includes('fade'));
  assert.ok(b.total < 12);
});

test('closing beat: the reduced version is four held cuts with no walking phase, 1.2 / 1 / 1 / 1.2 seconds', () => {
  const b = createClosingBeat(true);
  b.start();
  const at: Record<string, number> = {};
  let t = 0;
  for (let i = 0; i < 400 && b.phase !== 'card'; i++) {
    t += 0.05;
    for (const p of b.update(0.05, ctx(true))) at[p] = t;
  }
  const dur = (a: string, z: string) => Math.round((at[z] - at[a]) * 10) / 10;
  assert.equal(dur('hug', 'kiss'), 1.2);
  assert.equal(dur('kiss', 'lights'), 1.0);
  assert.equal(dur('lights', 'porch'), 1.0);
  assert.equal(dur('porch', 'card'), 1.2);
  assert.ok(!('walk' in at) && !('fade' in at));
});

test('closing beat: skip jumps straight to the card, once', () => {
  const b = createClosingBeat(false);
  b.start();
  b.update(1, ctx(true));
  assert.deepEqual(b.skip(), ['card']);
  assert.equal(b.skipped, true);
  assert.deepEqual(b.skip(), []);
  assert.deepEqual(b.update(5, ctx(true, 1)), []);
});

test('closing beat: a long step (a hidden tab) passes several phases at once, in order', () => {
  const b = createClosingBeat(false);
  b.start();
  const phases = b.update(30, ctx(false, 0));
  assert.equal(phases.at(-1), 'card');
  assert.deepEqual(phases, ['talk', 'hug', 'kiss', 'lights', 'walk', 'fade', 'card']);
});

test('closing beat camera: eases in for the hug and the kiss, follows the walk, hands the view back at the card', () => {
  const kinds = (reduced: boolean) => beatOrder(reduced).map((p) => [p, shotFor(p, reduced)] as const);
  const normal = Object.fromEntries(kinds(false));
  assert.equal(normal.gather, null);
  for (const p of ['talk', 'hug', 'kiss']) assert.deepEqual(normal[p], { kind: 'close', cut: false });
  for (const p of ['lights', 'walk', 'fade']) assert.deepEqual(normal[p], { kind: 'follow', cut: false });
  assert.equal(normal.card?.kind, 'restore');
  assert.ok(SHOT_HALF_H.close < SHOT_HALF_H.follow);
  const reduced = Object.fromEntries(kinds(true));
  for (const [p, shot] of Object.entries(reduced)) if (shot) assert.equal(shot.cut, true, `${p} must be a cut in reduced motion`);
  assert.equal(reduced.hug?.kind, 'close');
  assert.equal(reduced.kiss?.kind, 'close');
  assert.equal(reduced.porch?.kind, 'casita');
});
