// v7: the shop inside the real Downtown Phoenix (OpenStreetMap). The corner picker's choice, the city extractor (frame, cut-outs, no
// business names, determinism), the committed public/models/osm_city.json (attribution, nothing on the hand-built corner, size) and the
// runtime geometry builder (tiles, heights at 60 %, windows UVs, trees nearest-first, labels).
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error plain ESM script without type declarations
import { extractCity, roadWidth, subtractRects } from '../../tools/osm/extract_city.mjs';
// @ts-expect-error plain ESM script without type declarations
import { parseOsm } from '../../tools/osm/extract.mjs';
import { buildCity, buildOuterGround, concatMeshes, decode, HEIGHT_SCALE, type CityDoc } from '../../src/diorama/city/osmCityGeo.ts';

const doc = JSON.parse(readFileSync('public/models/osm_city.json', 'utf8')) as CityDoc;
const layout = JSON.parse(readFileSync('tools/osm/corner.layout.json', 'utf8'));
const cfg = JSON.parse(readFileSync('src/content/scene.config.json', 'utf8'));

test('scene.config records the picked corner: Washington St x 1st Ave, the lot north-east of the junction, rotation 0', () => {
  assert.equal(cfg.rotation_deg, 0);
  assert.match(cfg.corner.main, /^Washington Street/);
  assert.match(cfg.corner.side, /^1st Avenue/);
  assert.match(cfg.corner.quadrant, /north-east/);
  assert.equal(cfg.corner.attribution, '© OpenStreetMap contributors');
  assert.ok(Math.abs(cfg.lat - 33.448) < 0.001 && Math.abs(cfg.lon + 112.075) < 0.001, 'downtown Phoenix');
});

test('subtractRects keeps what is outside the rectangles and cuts what is inside', () => {
  const r = { x0: 10, x1: 20, z0: -5, z1: 5 };
  const out = subtractRects([[0, 0], [30, 0]], [r]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].map((p: number[]) => p[0]), [0, 10]);
  assert.deepEqual(out[1].map((p: number[]) => p[0]), [20, 30]);
  assert.equal(subtractRects([[12, 0], [18, 1]], [r]).length, 0);
  assert.equal(subtractRects([[0, 20], [30, 20]], [r]).length, 1);
});

test('road widths follow the lanes and the class', () => {
  assert.ok(roadWidth({ highway: 'primary', lanes: '5' }) <= 22);
  assert.ok(roadWidth({ highway: 'primary', lanes: '4' }) > roadWidth({ highway: 'primary', lanes: '2' }));
  assert.equal(roadWidth({ highway: 'service' }), 4.5);
});

test('the extractor puts the real junction on the layout centrelines, cuts the corner out and is deterministic', () => {
  // a fixture: one building on the junction (removed), one on the next block (kept), the main street and the side street crossing at the origin
  const lat0 = 33.4;
  const lon0 = -112;
  const kx = 6371008.8 * Math.cos((lat0 * Math.PI) / 180) * (Math.PI / 180);
  const ky = 6371008.8 * (Math.PI / 180);
  const ll = (x: number, y: number) => `lat="${(lat0 + y / ky).toFixed(7)}" lon="${(lon0 + x / kx).toFixed(7)}"`;
  const node = (id: number, x: number, y: number) => ` <node id="${id}" ${ll(x, y)}/>`;
  const sq = (id: number, cx: number, cy: number, r: number, h: number) =>
    ` <way id="${id}">${[1, 2, 3, 4, 1].map((k) => `<nd ref="${id}${k}"/>`).join('')}<tag k="building" v="yes"/><tag k="height" v="${h}"/></way>`;
  const corner = (id: number, cx: number, cy: number, r: number) => [node(+`${id}1`, cx - r, cy - r), node(+`${id}2`, cx + r, cy - r), node(+`${id}3`, cx + r, cy + r), node(+`${id}4`, cx - r, cy + r)].join('\n');
  const xml = `<osm><bounds minlat="${lat0 - 0.002}" minlon="${lon0 - 0.002}" maxlat="${lat0 + 0.002}" maxlon="${lon0 + 0.002}"/>
${corner(10, 40, 50, 12)}
${corner(20, 150, 60, 12)}
${node(31, -100, 0)}
${node(32, 100, 0)}
${node(33, 0, -100)}
${node(34, 0, 100)}
${sq(10, 40, 50, 12, 30)}
${sq(20, 150, 60, 12, 30)}
 <way id="30"><nd ref="31"/><nd ref="32"/><tag k="highway" v="primary"/><tag k="name" v="West Washington Street"/><tag k="lanes" v="3"/></way>
 <way id="40"><nd ref="33"/><nd ref="34"/><tag k="highway" v="primary"/><tag k="name" v="North 1st Avenue"/></way>
</osm>`;
  const osm = parseOsm(xml);
  const small = { ...cfg, corner: { ...cfg.corner, junction_export_m: { x: 0, y: 0 }, export_origin: { lat0, lon0 }, main: 'Washington Street (east-west)', side: '1st Avenue (north-south)' } };
  // the export's own bounds centre is not the origin here, so the origin is given explicitly: the projection is the config's
  const out = extractCity(osm, small, layout);
  assert.equal(out.version, 2);
  assert.equal(out.attribution, '© OpenStreetMap contributors');
  // the junction is at the layout's side street (x = -44) and main street (z = +40): the road of the east-west street runs along z = 40
  const roads = out.roads as Array<{ n: number; w: number; p: number[] }>;
  const washingtonIdx = out.names.indexOf('Washington St');
  assert.ok(washingtonIdx >= 0);
  const pieces = roads.filter((r) => r.n === washingtonIdx).map((r) => decode(r.p, out.unit));
  assert.ok(pieces.length > 0);
  for (const pc of pieces) for (const [, z] of pc) assert.ok(Math.abs(z - 40) < 0.2, `street z ${z}`);
  // nothing of it inside the hand-built slab's main street
  for (const pc of pieces) for (const [x] of pc) assert.ok(x < layout.slab.min[0] + 0.5 || x > layout.slab.max[0] - 0.5, `street x ${x}`);
  // the street beyond the slab starts at the layout's width and tapers to the real one
  const nearEdge = roads.filter((r) => r.n === washingtonIdx).map((r) => ({ x: decode(r.p, out.unit)[0][0], w: r.w })).filter((r) => r.x > 64 && r.x < 80);
  assert.ok(nearEdge.every((r) => r.w >= 17.9), `widths at the slab edge ${nearEdge.map((r) => r.w)}`);
  // the building on the junction block corner (inside the lot parcel) is removed, the one on the next block is kept
  assert.equal(out.buildings.length, 1);
  assert.equal(out.stats.buildingsDroppedByCorner, 1);
  assert.deepEqual(out, extractCity(parseOsm(xml), small, layout), 'deterministic');
});

test('public/models/osm_city.json: credit, frame, nothing on the hand-built corner, only street names, size budget', () => {
  assert.equal(doc.attribution, '© OpenStreetMap contributors');
  assert.ok(statSync('public/models/osm_city.json').size < 250 * 1024, 'size');
  assert.ok(doc.buildings.length > 500 && doc.roads.length > 500 && doc.trees.length > 1000 && doc.labels.length >= 4);
  // the data covers the whole export, around the corner in every direction
  assert.ok(doc.bounds.minX < -600 && doc.bounds.maxX > 600 && doc.bounds.minZ < -300 && doc.bounds.maxZ > 300, JSON.stringify(doc.bounds));
  // the corner is cut out: no building vertex strictly inside the parcel, the main band or the side band; no road point inside them
  const inside = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x > r.x0 + 0.05 && x < r.x1 - 0.05 && z > r.z0 + 0.05 && z < r.z1 - 0.05;
  const areas = [doc.cleared.parcel, doc.cleared.mainBand, doc.cleared.sideBand];
  for (const b of doc.buildings) for (const [x, z] of decode(b, doc.unit, 1)) for (const r of areas) assert.ok(!inside(r, x, z), 'building point inside the hand-built corner');
  for (const r of doc.roads) for (const [x, z] of decode(r.p, doc.unit)) for (const a of areas) assert.ok(!inside(a, x, z), 'road point inside the hand-built corner');
  // names are street names only: every one ends in a street suffix (no business names)
  for (const n of doc.names) assert.match(n, /( St| Ave| Rd| Boulevard| Drive| Way| Place| Lane| Court| Circle)$/, `street name ${n}`);
  for (const l of doc.labels) assert.ok(doc.names.includes(l.n) || /( St| Ave)$/.test(l.n));
});

test('the real city builder: one soup per 200 m tile, heights at 60 %, window UVs, trees nearest first, no NaN', () => {
  const geo = buildCity(doc, { tileSize: 200, anchor: { x: 0, z: -12 }, slab: doc.slab, heightScale: HEIGHT_SCALE });
  assert.ok(geo.tiles.length >= 80 && geo.tiles.length <= 130, `tiles ${geo.tiles.length}`);
  assert.equal(geo.stats.buildings, doc.buildings.length);
  let maxY = 0;
  for (const t of geo.tiles) {
    assert.equal(t.mesh.pos.length, t.mesh.nor.length);
    assert.equal(t.mesh.pos.length / 3, t.mesh.uv.length / 2);
    assert.ok(t.mesh.pos.every((v) => Number.isFinite(v)));
    maxY = Math.max(maxY, t.maxY);
  }
  const tallest = Math.max(...doc.buildings.map((b) => b[0]));
  assert.ok(maxY <= tallest * HEIGHT_SCALE + 6.5, `drawn ${maxY} vs real ${tallest}`);
  assert.ok(maxY >= tallest * HEIGHT_SCALE, 'the tallest tower is drawn at 60 % of its height');
  // the corner tile is the one the anchor sits in the middle of
  const t0 = geo.tiles.find((t) => t.ix === 0 && t.iz === 0);
  assert.ok(t0 && Math.abs(t0.cx) < 1e-6 && Math.abs(t0.cz + 12) < 1e-6);
  // trees: nearest to the anchor first
  const d = (i: number) => Math.hypot(geo.trees[i * 3], geo.trees[i * 3 + 1] + 12);
  for (let i = 1; i < geo.stats.trees; i++) assert.ok(d(i) >= d(i - 1) - 1e-9);
  assert.equal(geo.labels.length, doc.labels.length);
  // budgets: the whole city stays within a triangle budget
  assert.ok(geo.stats.triangles < 260_000, `triangles ${geo.stats.triangles}`);
  const merged = concatMeshes(geo.tiles.slice(0, 4).map((t) => t.mesh));
  assert.equal(merged.idx.length, geo.tiles.slice(0, 4).reduce((s, t) => s + t.mesh.idx.length, 0));
  assert.ok(Math.max(...merged.idx) < merged.pos.length / 3);
  const outer = buildOuterGround(doc.bounds, 3000);
  assert.equal(outer.idx.length, 4 * 6);
});

test('the ground leaves a hole where the hand-built slab stands', () => {
  const geo = buildCity({ ...doc, buildings: [], roads: [], rail: [], trees: [], labels: [] }, { tileSize: 200, anchor: { x: 0, z: -12 }, slab: doc.slab, heightScale: HEIGHT_SCALE });
  const t0 = geo.tiles.find((t) => t.ix === 0 && t.iz === 0)!;
  const p = t0.mesh.pos;
  // no ground triangle has its centre inside the slab
  for (let i = 0; i < t0.mesh.idx.length; i += 3) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      x += p[t0.mesh.idx[i + k] * 3] / 3;
      z += p[t0.mesh.idx[i + k] * 3 + 2] / 3;
    }
    assert.ok(!(x > doc.slab.x0 + 0.01 && x < doc.slab.x1 - 0.01 && z > doc.slab.z0 + 0.01 && z < doc.slab.z1 - 0.01), `ground at ${x}, ${z}`);
  }
});
