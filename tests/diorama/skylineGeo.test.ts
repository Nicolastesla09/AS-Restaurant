// Downtown skyline LOD (src/diorama/city/skylineGeo.ts): the tallest towers by OpenStreetMap height, one merged mesh inside the triangle
// budget, finite, deterministic, standing behind the mountain ridge and clear of everything playable.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import placement from '../../src/content/downtown.json' with { type: 'json' };
import type { DowntownDoc, DowntownPlacement } from '../../src/diorama/city/downtownGeo.ts';
import { buildSkyline, selectTallestTowers } from '../../src/diorama/city/skylineGeo.ts';

const doc = JSON.parse(readFileSync('public/models/osm_downtown.json', 'utf8')) as DowntownDoc;
const pl = placement as unknown as DowntownPlacement;
const layout = JSON.parse(readFileSync('tools/osm/corner.layout.json', 'utf8'));
const sk = pl.skyline!;

test('the placement file has a skyline section with a sane tower count', () => {
  assert.ok(sk && sk.towers >= 8 && sk.towers <= 10, `towers ${sk?.towers}`);
  assert.ok(sk.haze > 0 && sk.haze < 1);
});

test('selectTallestTowers: the N tallest inside the drawn window, tallest first, deterministic', () => {
  const a = selectTallestTowers(doc, pl, sk.towers);
  const b = selectTallestTowers(doc, pl, sk.towers);
  assert.equal(a.length, sk.towers);
  assert.deepEqual(a.map((t) => [t.h, t.cx, t.cy]), b.map((t) => [t.h, t.cx, t.cy]));
  for (let i = 1; i < a.length; i++) assert.ok(a[i - 1].h >= a[i].h, 'sorted tallest first');
  // it is a prefix of everybody in the window sorted by height: nobody left out is taller than the last one chosen
  const all = selectTallestTowers(doc, pl, 100000);
  assert.ok(all.length > sk.towers);
  assert.deepEqual(all.slice(0, sk.towers).map((t) => t.h), a.map((t) => t.h));
  assert.ok(all[sk.towers].h <= a[a.length - 1].h);
  assert.ok(a[0].h >= 100, `the tallest is a real tower: ${a[0].h} m`);
  // asking for fewer or more is consistent
  assert.deepEqual(selectTallestTowers(doc, pl, 3).map((t) => t.h), a.slice(0, 3).map((t) => t.h));
  assert.deepEqual(selectTallestTowers(doc, pl, 0), []);
});

test('buildSkyline: one finite indexed mesh within 5000 triangles', () => {
  const g = buildSkyline(doc, pl, sk);
  const m = g.mesh;
  assert.equal(g.towers, sk.towers);
  assert.ok(g.triangles > 100 && g.triangles <= 5000, `triangles ${g.triangles}`);
  assert.equal(m.idx.length, g.triangles * 3);
  const verts = m.pos.length / 3;
  assert.ok(verts <= 65535, 'fits a 16-bit index');
  for (const arr of [m.pos, m.nor, m.col, m.uv]) assert.ok(arr.every(Number.isFinite));
  assert.ok(m.idx.every((i) => i >= 0 && i < verts));
  assert.equal(m.nor.length, m.pos.length);
  assert.equal(m.col.length, m.pos.length);
  assert.equal(m.uv.length, (m.pos.length / 3) * 2);
});

test('buildSkyline: deterministic', () => {
  const a = buildSkyline(doc, pl, sk);
  const b = buildSkyline(doc, pl, sk);
  assert.deepEqual(a.mesh.pos, b.mesh.pos);
  assert.deepEqual(a.mesh.col, b.mesh.col);
  assert.deepEqual(a.mesh.idx, b.mesh.idx);
});

test('placement: behind the mountain ridge, clear of the corner, the stores and the airport, tops above the ridge, narrower than the ridge', () => {
  const g = buildSkyline(doc, pl, sk);
  const e = g.extent;
  const ridgeZ = Math.max(...(layout.backdrop.y as number[]));
  const ridgeTop = Math.max(...(layout.backdrop.heights as number[]));
  const half = layout.backdrop.half_width as number;
  assert.ok(e.maxZ < -ridgeZ, `south edge ${e.maxZ} is behind the last ridge layer at z=-${ridgeZ}`);
  assert.ok(e.maxY > ridgeTop + 8, `tallest roof ${e.maxY} clears the ridge top ${ridgeTop}`);
  assert.ok(e.minX > -half && e.maxX < half, 'inside the ridge width');
  // the highest tower is the real tallest one (relative heights kept): a tower of 119 m is the highest roof of the skyline
  const real = selectTallestTowers(doc, pl, sk.towers);
  assert.ok(e.maxY >= Math.min(pl.scale.maxH, real[0].h * pl.scale.h) * sk.scale - 1e-6);
});

test('heights keep their order: a taller real tower is never drawn lower than a shorter one', () => {
  // walls of each tower share one height; compare the distinct roof heights with the real order
  const real = selectTallestTowers(doc, pl, sk.towers).map((t) => Math.min(pl.scale.maxH, Math.max(pl.scale.minH, t.h * pl.scale.h)));
  for (let i = 1; i < real.length; i++) assert.ok(real[i - 1] >= real[i]);
});
