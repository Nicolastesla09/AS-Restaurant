import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeTarget } from '../../src/diorama/feedback/targetRing.ts';
import { placesFor } from '../../src/components/Simulator/Roles/placesModel.ts';

test('a target inside the box is a ring at its point', () => {
  assert.deepEqual(placeTarget(300, 200, 800, 400), { kind: 'ring', x: 300, y: 200, angle: 0 });
});

test('a target off the right edge is an arrow on the right margin pointing right', () => {
  const p = placeTarget(1600, 200, 800, 400);
  assert.equal(p.kind, 'arrow');
  assert.equal(p.x, 800 - 28);
  assert.ok(Math.abs(p.angle) < 20);
});

test('a target above the box points up; one behind the camera flips to the opposite side', () => {
  const up = placeTarget(400, -500, 800, 400);
  assert.equal(up.kind, 'arrow');
  assert.equal(up.y, 28);
  assert.ok(up.angle < -60 && up.angle > -120);
  const behind = placeTarget(700, 200, 800, 400, 28, true);
  assert.equal(behind.kind, 'arrow');
  assert.ok(behind.x < 400, 'a point behind and to the right is shown on the left');
});

test('no point or an empty box places nothing', () => {
  assert.equal(placeTarget(null, null, 800, 400).kind, 'none');
  assert.equal(placeTarget(10, 10, 0, 0).kind, 'none');
});

test('Đi tới… lists the role places and adds tables for the owner and the walk-in guest only', () => {
  const tables = [{ id: 'T1' }, { id: 'T2' }];
  const cook = placesFor('cook', 'vi', tables);
  assert.deepEqual(cook.map((p) => p.id), ['board', 'stove', 'oven', 'walk-sidewalk', 'walk-corner', 'walk-crossing', 'walk-across']);
  const owner = placesFor('owner', 'en', tables);
  assert.ok(owner.some((p) => p.marker === 'SPOT_table_2' && p.label === 'Table 2'));
  assert.ok(owner.some((p) => p.id === 'patio'));
  assert.equal(placesFor('guest_car', 'vi', tables).length, 0);
});
