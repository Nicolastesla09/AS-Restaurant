import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Object3D } from 'three';
import { checkNames, indexMarkers, MarkerError, REQUIRED_NAMES } from '../../src/diorama/markers.ts';
import { clampTarget, clampZoom, fitBounds, presetBounds, ZOOM_MAX, ZOOM_MIN } from '../../src/diorama/camera.ts';
import { CUTAWAY_MIN_OPACITY, cutawayOpacityForZoom } from '../../src/diorama/cutaway.ts';
import { PALETTE } from '../../src/diorama/materials/toon.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8'));
const paths = JSON.parse(readFileSync('public/models/paths.json', 'utf8'));

function allRequired(): string[] {
  const r = REQUIRED_NAMES;
  const names = [...r.spots, ...r.paths, ...r.lights, ...r.nodes];
  for (let t = 1; t <= r.seats.tables; t++) for (let s = 1; s <= r.seats.minPerTable; s++) names.push(`SEAT_T${t}_${s}`);
  for (const p of r.lightPrefixes) names.push(`${p}extra`);
  return names;
}

function sceneOf(names: string[]): Object3D {
  const root = new Object3D();
  for (const n of names) {
    const o = new Object3D();
    o.name = n;
    root.add(o);
  }
  return root;
}

test('checkNames accepts a complete synthetic scene', () => {
  assert.deepEqual(checkNames(allRequired()), []);
});

test('checkNames reports missing and duplicate names', () => {
  const names = allRequired();
  const gone = names.shift()!;
  names.push(names[0], 'SEAT_T1_1');
  const problems = checkNames(names).join('|');
  assert.match(problems, new RegExp(`missing ${gone}`));
  assert.match(problems, /duplicate node name/);
});

test('indexMarkers indexes by prefix and throws loudly when names are missing', () => {
  const idx = indexMarkers(sceneOf(allRequired()), REQUIRED_NAMES, { log: () => {} });
  assert.ok(idx.spots.size > 0 && idx.paths.size > 0 && idx.seats.size > 0);
  assert.ok(idx.cutaway.length >= 0);
  assert.equal(idx.seatsOf(1).length, REQUIRED_NAMES.seats.minPerTable);
  assert.equal(idx.seat(1, 1)?.name, 'SEAT_T1_1');
  assert.throws(() => idx.require('NOPE'), MarkerError);
  let logged = '';
  assert.throws(() => indexMarkers(sceneOf(['SPOT_x']), REQUIRED_NAMES, { log: (m) => (logged = m) }), MarkerError);
  assert.match(logged, /missing/);
});

test('exported spots/paths data satisfies the required names', () => {
  for (const n of REQUIRED_NAMES.spots) assert.ok(spots.spots[n], `spot ${n}`);
  for (const n of REQUIRED_NAMES.paths) assert.ok(paths.paths[n], `path ${n}`);
});

test('camera zoom clamps to 0.7-2.5 and the pan target stays inside bounds', () => {
  assert.equal(clampZoom(0.1), ZOOM_MIN);
  assert.equal(clampZoom(9), ZOOM_MAX);
  const t = clampTarget({ x: 1e6, z: -1e6 }, 10, 10, { minX: -50, maxX: 50, minZ: -50, maxZ: 50 });
  assert.ok(t.x <= 50 && t.z >= -50);
});

test('presets frame marker bounds computed from the data', () => {
  for (const name of ['center', 'kitchen', 'lane', 'wide'] as const) {
    const b = presetBounds(name, spots, paths);
    assert.ok(b, name);
    assert.ok(b.maxX > b.minX && b.maxZ > b.minZ);
    const fit = fitBounds(b, 1.5);
    assert.ok(fit.halfH > 0 && Number.isFinite(fit.x) && Number.isFinite(fit.z));
  }
  const k = presetBounds('kitchen', spots, paths)!;
  const c = presetBounds('center', spots, paths)!;
  const w = presetBounds('wide', spots, paths)!;
  assert.ok(k.maxX - k.minX < c.maxX - c.minX, 'kitchen is tighter than center');
  assert.ok(c.maxX - c.minX < w.maxX - w.minX, 'center is tighter than wide');
});

test('cutaway fades to 15% when close and steps with reduced motion', () => {
  assert.equal(cutawayOpacityForZoom(ZOOM_MIN, false), 1);
  assert.ok(Math.abs(cutawayOpacityForZoom(ZOOM_MAX, false) - CUTAWAY_MIN_OPACITY) < 1e-9);
  const mid = cutawayOpacityForZoom(1.15, false);
  assert.ok(mid < 1 && mid > CUTAWAY_MIN_OPACITY);
  for (const z of [0.7, 1.15, 1.9, 2.5]) { const v = cutawayOpacityForZoom(z, true); assert.ok(v === 1 || Math.abs(v - CUTAWAY_MIN_OPACITY) < 1e-9); }
});

test('palette constants are hex colours', () => {
  for (const v of Object.values(PALETTE)) if (typeof v === 'number') assert.ok(v >= 0 && v <= 0xffffff);
});
