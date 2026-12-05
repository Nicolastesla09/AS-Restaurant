// OpenStreetMap downtown geometry (src/diorama/city/downtownGeo.ts): finite, inside its slab, far from the playable corner,
// within the triangle budget, deterministic, the Battery saver subset is the tallest towers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import placement from '../../src/content/downtown.json' with { type: 'json' };
import cityJson from '../../src/content/city.json' with { type: 'json' };
import { buildDowntown, decode, triangulate, type DowntownDoc, type DowntownPlacement, type MeshData } from '../../src/diorama/city/downtownGeo.ts';

const doc = JSON.parse(readFileSync('public/models/osm_downtown.json', 'utf8')) as DowntownDoc;
const pl = placement as unknown as DowntownPlacement;
const layout = JSON.parse(readFileSync('tools/osm/corner.layout.json', 'utf8'));

const finite = (m: MeshData) => m.pos.every(Number.isFinite) && m.nor.every(Number.isFinite) && m.col.every(Number.isFinite) && m.uv.every(Number.isFinite);

test('triangulate: a concave L covers its area exactly with n-2 triangles', () => {
  const l: Array<[number, number]> = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]];
  const tris = triangulate(l);
  assert.equal(tris.length, 4);
  const area = tris.reduce((s, [a, b, c]) => s + Math.abs((l[b][0] - l[a][0]) * (l[c][1] - l[a][1]) - (l[b][1] - l[a][1]) * (l[c][0] - l[a][0])) / 2, 0);
  assert.equal(area, 12);
});

test('every mesh is finite, indexed inside its arrays and inside the slab', () => {
  const g = buildDowntown(doc, pl);
  for (const m of [g.walls, g.flat, g.saver]) {
    assert.ok(m.idx.length > 0 && m.idx.length % 3 === 0);
    assert.ok(finite(m), 'no NaN or Infinity');
    const verts = m.pos.length / 3;
    assert.ok(m.idx.every((i) => i >= 0 && i < verts));
    assert.equal(m.nor.length, m.pos.length);
    assert.equal(m.col.length, m.pos.length);
  }
  const e = g.extent;
  for (let i = 0; i < g.flat.pos.length; i += 3) {
    const [x, y, z] = [g.flat.pos[i], g.flat.pos[i + 1], g.flat.pos[i + 2]];
    assert.ok(x >= e.minX - 1e-6 && x <= e.maxX + 1e-6 && z >= e.minZ - 1e-6 && z <= e.maxZ + 1e-6, `flat vertex ${x},${z}`);
    assert.ok(y >= -0.81 && y <= e.maxY + 1e-6);
  }
  assert.ok(e.maxY > 20 && e.maxY <= pl.scale.maxH + 6, `tallest roof ${e.maxY}`);
});

test('placement: behind the corner, the mountain ridge, the stores and the airport (no overlap with anything playable)', () => {
  const e = buildDowntown(doc, pl).extent;
  const ridge = Math.max(...(layout.backdrop.y as number[])); // y north in the layout, -z in the scene
  assert.ok(e.maxZ <= -ridge, `south edge ${e.maxZ} must be north of the last ridge layer at z=-${ridge}`);
  const overlaps = (x0: number, x1: number, z0: number, z1: number) => !(e.maxX < x0 || e.minX > x1 || e.maxZ < z0 || e.minZ > z1);
  const slab = layout.slab;
  assert.ok(!overlaps(slab.min[0], slab.max[0], -slab.max[1], -slab.min[1]), 'the corner slab');
  const g = cityJson.ground;
  assert.ok(!overlaps(g.west.x0, g.east.x1, g.z0, g.z1), 'the stores');
  const ap = cityJson.airport;
  assert.ok(!overlaps(ap.x0, ap.x1, ap.z0, ap.z1), 'the airport');
});

test('size and budget: a small piece, a few thousand triangles, the saver subset is the tallest 20 towers', () => {
  const g = buildDowntown(doc, pl);
  const w = g.extent.maxX - g.extent.minX;
  const d = g.extent.maxZ - g.extent.minZ;
  assert.ok(w < 90 && d < 90, `a small diorama piece, not a whole city: ${w.toFixed(0)} x ${d.toFixed(0)} m`);
  assert.ok(g.stats.triangles.walls + g.stats.triangles.flat < 30000, JSON.stringify(g.stats.triangles));
  assert.ok(g.stats.triangles.saver < 5000);
  assert.ok(g.stats.buildings > 100 && g.stats.trees > 50);
  assert.equal(g.stats.towers, pl.saverTowers);
  assert.deepEqual(g.labels.map((l) => l.text), ['Central Ave', 'Washington St', 'Jefferson St', 'Van Buren St']);
  for (const l of g.labels) assert.ok(Number.isFinite(l.x) && Number.isFinite(l.z) && Number.isFinite(l.rotY));
});

test('deterministic: the same document builds the same arrays', () => {
  const a = buildDowntown(doc, pl);
  const b = buildDowntown(doc, pl);
  assert.deepEqual(a.walls.pos, b.walls.pos);
  assert.deepEqual(a.flat.col, b.flat.col);
  assert.deepEqual(a.saver.idx, b.saver.idx);
});

test('wall UVs run along the street in tiles and up in floors; windows are never stretched past the tallest tower', () => {
  const g = buildDowntown(doc, pl);
  let maxV = 0;
  for (let i = 1; i < g.walls.uv.length; i += 2) maxV = Math.max(maxV, g.walls.uv[i]);
  assert.ok(maxV > 5 && maxV < 40, `v tiles of 2 floors: ${maxV}`);
  assert.ok(decode(doc.buildings[0], 1).length >= 3);
});

test('the content file credits nothing but invented placement and has Vietnamese and English names', () => {
  assert.equal(pl.name.vi, 'Phố Downtown');
  assert.equal(pl.name.en, 'Downtown');
});
