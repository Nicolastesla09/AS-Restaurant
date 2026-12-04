import assert from 'node:assert/strict';
import test from 'node:test';
import { localSize, rotationOf, toLocal, toLocalDelta, type RectLike } from '../../src/components/Simulator/phone/rotate.ts';

const rect = (left: number, top: number, width: number, height: number): RectLike => ({ left, top, width, height, right: left + width, bottom: top + height });

test('rotation 0: client minus the rect origin', () => {
  const r = rect(10, 20, 300, 200);
  assert.deepEqual(toLocal(10, 20, r, 0), { x: 0, y: 0 });
  assert.deepEqual(toLocal(310, 220, r, 0), { x: 300, y: 200 });
  assert.deepEqual(toLocal(110, 70, r), { x: 100, y: 50 });
});

// a 300 x 200 canvas rotated 90 degrees clockwise fills a 200 x 300 box at (50, 40)
test('rotation 90: the four corners of the rect map onto the canvas corners', () => {
  const r = rect(50, 40, 200, 300);
  // the canvas' top-left lands at the box's top-right, its top-right at the bottom-right
  assert.deepEqual(toLocal(250, 40, r, 90), { x: 0, y: 0 });
  assert.deepEqual(toLocal(250, 340, r, 90), { x: 300, y: 0 });
  assert.deepEqual(toLocal(50, 340, r, 90), { x: 300, y: 200 });
  assert.deepEqual(toLocal(50, 40, r, 90), { x: 0, y: 200 });
  assert.deepEqual(toLocal(150, 190, r, 90), { x: 150, y: 100 }, 'the centre stays the centre');
});

test('rotation 270: the four corners of the rect map onto the canvas corners', () => {
  const r = rect(50, 40, 200, 300);
  assert.deepEqual(toLocal(50, 340, r, 270), { x: 0, y: 0 });
  assert.deepEqual(toLocal(50, 40, r, 270), { x: 300, y: 0 });
  assert.deepEqual(toLocal(250, 40, r, 270), { x: 300, y: 200 });
  assert.deepEqual(toLocal(250, 340, r, 270), { x: 0, y: 200 });
  assert.deepEqual(toLocal(150, 190, r, 270), { x: 150, y: 100 });
});

test('rotating a point forward with the CSS matrix and mapping it back returns the point', () => {
  const w = 300;
  const h = 200;
  for (const rotation of [0, 90, 270] as const) {
    // forward: canvas-local (lx, ly) -> client, with the rotated box at (left, top)
    const left = 12;
    const top = 7;
    const box = rotation === 0 ? rect(left, top, w, h) : rect(left, top, h, w);
    const forward = (lx: number, ly: number) => (rotation === 0 ? { x: box.left + lx, y: box.top + ly } : rotation === 90 ? { x: box.right - ly, y: box.top + lx } : { x: box.left + ly, y: box.bottom - lx });
    for (const [lx, ly] of [[0, 0], [w, h], [77, 31], [250, 190]]) {
      const c = forward(lx, ly);
      const back = toLocal(c.x, c.y, box, rotation);
      assert.ok(Math.abs(back.x - lx) < 1e-9 && Math.abs(back.y - ly) < 1e-9, `rotation ${rotation} (${lx}, ${ly})`);
    }
  }
});

test('deltas: a drag to the right on a 90 degree layout is a drag up the canvas', () => {
  assert.deepEqual(toLocalDelta(10, 4, 0), { x: 10, y: 4 });
  assert.deepEqual(toLocalDelta(10, 4, 90), { x: 4, y: -10 });
  assert.deepEqual(toLocalDelta(10, 4, 270), { x: -4, y: 10 });
});

test('local size swaps width and height when rotated; rotationOf reads data-phone', () => {
  assert.deepEqual(localSize({ width: 200, height: 300 }, 90), { width: 300, height: 200 });
  assert.deepEqual(localSize({ width: 200, height: 300 }, 0), { width: 200, height: 300 });
  const fake = (v: string | null) => ({ closest: () => (v === null ? null : { getAttribute: () => v }) }) as unknown as Element;
  assert.equal(rotationOf(fake('rotated')), 90);
  assert.equal(rotationOf(fake('landscape')), 0);
  assert.equal(rotationOf(fake(null)), 0);
  assert.equal(rotationOf(null), 0);
});
