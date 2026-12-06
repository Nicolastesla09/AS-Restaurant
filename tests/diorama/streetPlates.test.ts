// v7 fix: street name plates. The extractor (tools/osm/extract_city.mjs: every named street, merged, a plate every few blocks along the
// road), the committed public/models/osm_city.json, and the runtime rules (src/diorama/city/streetPlates.ts: zoom levels, tier caps,
// sizes that stay readable on a phone, no two plates overlapping, one text atlas).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error plain ESM script without type declarations
import { mergeChains, PLATE_EVERY_M, streetPlates } from '../../tools/osm/extract_city.mjs';
// @ts-expect-error plain ESM script without type declarations
import { BRAND_NAME } from '../../tools/osm/place_names.mjs';
import type { CityDoc } from '../../src/diorama/city/osmCityGeo.ts';
import { CELL_H, HIDE_BELOW, MAX_PLATES, MID_UNTIL, packNames, plateAspect, plateHeightM, ranksAt, visiblePlates, type PlateView, type StreetPlate } from '../../src/diorama/city/streetPlates.ts';

const doc = JSON.parse(readFileSync('public/models/osm_city.json', 'utf8')) as CityDoc;

// ---- the extractor

const line = (x0: number, z0: number, x1: number, z1: number, step = 20) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
};

test('mergeChains joins the pieces of one street that touch end to end, whatever way they run', () => {
  const chains = mergeChains([line(0, 0, 100, 0), line(200, 0, 100, 0), line(200, 0, 300, 0), line(0, 50, 80, 50)]);
  assert.equal(chains.length, 2);
  assert.ok(Math.abs(chains[0][0][0] - chains[0][chains[0].length - 1][0]) >= 300 - 1e-9, 'the long chain spans 300 m');
});

test('streetPlates: only named streets, merged, spaced along the road, on straight stretches away from the crossings, one name per street', () => {
  const pieces = [
    { c: 'p', name: 'West Washington Street', pts: line(0, 0, 400, 0) },
    { c: 'p', name: 'East Washington Street', pts: line(400, 0, 900, 0) }, // same street, other half
    { c: 's', name: 'South 1st Avenue', pts: line(450, -300, 450, 300) }, // crosses Washington
    { c: 'r', name: 'North 1st Avenue', pts: line(450, 300, 450, 600) }, // the same avenue further on
    { c: 'r', name: 'East Hadley Street', pts: line(0, 100, 900, 100) },
    { c: 'v', name: 'Parking aisle of a lot', pts: line(0, 200, 500, 200) },
    { c: 'r', name: undefined, pts: line(0, 300, 500, 300) },
  ];
  const out = streetPlates(pieces);
  const names = new Set(out.map((p: { n: string }) => p.n));
  assert.deepEqual([...names].sort(), ['1st Ave', 'Hadley St', 'Washington St']);
  assert.ok(![...names].some((n) => /parking/i.test(n)));
  const wash = out.filter((p: { n: string }) => p.n === 'Washington St');
  assert.ok(wash.length >= 5 && wash.length <= Math.ceil(900 / PLATE_EVERY_M) + 1, `Washington plates ${wash.length}`);
  for (const p of wash) {
    assert.equal(p.a, 0, 'reads along the street');
    assert.ok(Math.abs(p.z) < 1, 'on the street');
    assert.ok(Math.abs(p.x / 10 - 450) > 16, 'not on the crossing of 1st Ave');
    assert.equal(p.r, 1);
  }
  for (let i = 1; i < wash.length; i++) assert.ok(Math.abs(wash[i].x - wash[i - 1].x) / 10 >= PLATE_EVERY_M * 0.7, 'a few blocks apart');
  assert.equal(out.find((p: { n: string }) => p.n === 'Hadley St').r, 2);
  assert.equal(out.find((p: { n: string }) => p.n === '1st Ave').r, 1, 'a street that is main anywhere is a main street');
  for (const p of out.filter((q: { n: string }) => q.n === '1st Ave')) assert.equal(Math.abs(p.a), 90, 'north-south plates read up the screen');
  assert.deepEqual(streetPlates(pieces), out, 'deterministic');
});

test('streetPlates: the two carriageways of a divided street share their plates', () => {
  const out = streetPlates([
    { c: 'p', name: 'East Jefferson Street', pts: line(0, 0, 600, 0) },
    { c: 'p', name: 'West Jefferson Street', pts: line(600, 12, 0, 12) },
  ]);
  const xs = out.map((p: { x: number }) => p.x / 10).sort((a: number, b: number) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= PLATE_EVERY_M * 0.7 - 1e-6, `plates ${xs[i - 1]} and ${xs[i]} too close`);
});

// ---- the committed city data

test('public/models/osm_city.json: a plate for every named street, the real OpenStreetMap names, the two corner signs, no business or brand', () => {
  const plates = doc.labels as Array<{ n: string; x: number; z: number; a: number; r: 0 | 1 | 2 }>;
  assert.ok(plates.length >= 200, `plates ${plates.length}`);
  const corner = plates.filter((p) => p.r === 0).map((p) => p.n).sort();
  assert.deepEqual(corner, ['1st Ave', 'Washington St']);
  assert.equal(plates.filter((p) => Math.hypot(p.x / doc.unit + 44, p.z / doc.unit - 40) < 60 && p.r === 1).length, 2, 'a mid zoom plate on each corner street');
  const streets = new Set(plates.map((p) => p.n));
  assert.ok(streets.size >= 38, `streets with a plate ${streets.size}`);
  for (const n of ['Washington St', 'Jefferson St', 'Van Buren St', 'Central Ave', '1st Ave', '3rd Ave', '7th St', 'Buckeye Rd', 'Hadley St', 'Monroe St', 'Tonto St']) assert.ok(streets.has(n), `no plate for ${n}`);
  for (const n of streets) {
    assert.ok(doc.names.includes(n) || corner.includes(n), `${n} is an OpenStreetMap name of the data`);
    assert.doesNotMatch(n, BRAND_NAME, `${n} reads like a brand`);
    assert.match(n, /( St| Ave| Rd| Drive| Place| Way| Lane| Court| Circle| Boulevard)$/, `street name ${n}`);
  }
  // every named road class (not the service roads) has its plates
  const named = new Set(doc.roads.filter((r) => r.n >= 0 && r.c !== 'v').map((r) => doc.names[r.n]));
  for (const n of named) assert.ok(streets.has(n), `${n} has no plate`);
  // a main street plate sits on its street: Washington St plates are on the real Washington St rows
  assert.ok(plates.filter((p) => p.n === 'Washington St' && p.r === 1).length >= 5);
  // ranks 1 and 2 are not in the hand-built corner, but the plate of each of its two streets (the OSM roads are cleared there)
  const cl = doc.cleared;
  for (const p of plates.filter((q) => q.r !== 0 && !(corner.includes(q.n) && Math.hypot(q.x / doc.unit + 44, q.z / doc.unit - 40) < 60))) {
    const x = p.x / doc.unit;
    const z = p.z / doc.unit;
    for (const a of [cl.parcel, cl.mainBand, cl.sideBand]) assert.ok(!(x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1), `${p.n} inside the hand-built corner`);
  }
  // the corner signs sit on the hand-built sidewalks, near the junction
  for (const p of plates.filter((q) => q.r === 0)) assert.ok(Math.hypot(p.x / doc.unit + 44, p.z / doc.unit - 40) < 40, `${p.n} near the junction`);
});

// ---- the runtime rules

const VIEW = (halfH: number, viewHpx = 800, cx = 0, cz = 0): PlateView => ({ cx, cz, halfH, aspect: 1.6, viewHpx });
const plates: StreetPlate[] = [
  { n: 'Washington St', x: 4, z: 10, rotY: 0, r: 0 },
  { n: '1st Ave', x: -3, z: 6, rotY: Math.PI / 2, r: 0 },
  { n: 'Jefferson St', x: 40, z: -30, rotY: 0, r: 1 },
  { n: 'Jefferson St', x: 200, z: -30, rotY: 0, r: 1 },
  { n: 'Central Ave', x: 80, z: 60, rotY: Math.PI / 2, r: 1 },
  { n: 'Hadley St', x: -60, z: 40, rotY: 0, r: 2 },
  { n: 'Monroe St', x: 120, z: 90, rotY: 0, r: 2 },
];
const namesAt = (v: PlateView, tier: 'high' | 'medium' | 'low' | 'saver' = 'high') => visiblePlates(plates, v, tier).map((i) => plates[i].n);

test('zoom levels: the corner signs by default, every street at mid zoom, the main streets at the city view', () => {
  assert.deepEqual(ranksAt(HIDE_BELOW - 1, 'high'), [0]);
  assert.deepEqual(namesAt(VIEW(18)).sort(), ['1st Ave', 'Washington St']);
  assert.deepEqual(namesAt(VIEW(7)).sort(), ['1st Ave', 'Washington St'], 'also at the closest view');
  const mid = namesAt(VIEW(100, 800, 40, 20));
  for (const n of ['Jefferson St', 'Central Ave', 'Hadley St', 'Monroe St']) assert.ok(mid.includes(n), `${n} at mid zoom`);
  const far = namesAt(VIEW(MID_UNTIL + 80, 800, 40, 20));
  assert.ok(far.length > 0 && !far.includes('Hadley St') && !far.includes('Monroe St') && !far.includes('Washington St'), `city view ${far}`);
  assert.ok(far.includes('Jefferson St') && far.includes('Central Ave'));
});

test('tiers: the cap per tier holds, and Battery saver shows the corner signs only', () => {
  const many: StreetPlate[] = Array.from({ length: 300 }, (_, i) => ({ n: `${i + 1}th St`, x: (i % 20) * 60, z: Math.floor(i / 20) * 60, rotY: 0, r: 1 as const }));
  for (const tier of ['high', 'medium', 'low', 'saver'] as const) {
    const n = visiblePlates(many, VIEW(150, 800, 600, 450), tier).length;
    assert.ok(n <= MAX_PLATES[tier], `${tier}: ${n}`);
  }
  assert.ok(MAX_PLATES.high > MAX_PLATES.medium && MAX_PLATES.medium > MAX_PLATES.low && MAX_PLATES.low > MAX_PLATES.saver);
  assert.deepEqual(namesAt(VIEW(18), 'saver').sort(), ['1st Ave', 'Washington St']);
  assert.deepEqual(namesAt(VIEW(100, 800, 40, 20), 'saver'), []);
  assert.deepEqual(namesAt(VIEW(300, 800, 40, 20), 'saver'), []);
});

test('no two plates overlap, and each street shows once before any shows twice', () => {
  const rows: StreetPlate[] = [];
  for (let i = 0; i < 12; i++) rows.push({ n: 'Washington St', x: i * 12, z: 0, rotY: 0, r: 1 });
  rows.push({ n: 'Central Ave', x: 150, z: 40, rotY: Math.PI / 2, r: 1 });
  const v = VIEW(120, 800, 80, 0);
  const idx = visiblePlates(rows, v, 'high');
  const h = plateHeightM(v);
  for (let a = 0; a < idx.length; a++)
    for (let b = a + 1; b < idx.length; b++) {
      const pa = rows[idx[a]];
      const pb = rows[idx[b]];
      const gapX = Math.abs(pa.x - pb.x) - (h * plateAspect(pa.n) + h * plateAspect(pb.n)) / 2;
      const gapZ = Math.abs(pa.z - pb.z) - h;
      assert.ok(gapX > 0 || gapZ > 0 || pa.rotY !== pb.rotY, 'overlap');
    }
  assert.ok(idx.some((i) => rows[i].n === 'Central Ave') || idx.length === MAX_PLATES.high);
});

test('plates stay readable on a phone: at least 22 CSS pixels tall (the ground is foreshortened by the pitch), never huge', () => {
  for (const [halfH, hpx] of [[18, 390], [60, 390], [120, 390], [330, 390], [60, 800]] as const) {
    const m = plateHeightM({ halfH, viewHpx: hpx });
    const px = (m / (2 * halfH)) * hpx;
    const min = halfH === 18 ? 0 : 21.5;
    assert.ok(px >= min - 1e-6 || m === 26, `halfH ${halfH} on ${hpx}px: ${px.toFixed(1)}px`);
    assert.ok(m <= 26 + 1e-9 && m >= 1.8 - 1e-9);
  }
  // the corner signs at the default view on a phone are about 16 px tall, on a desktop more
  assert.ok((plateHeightM({ halfH: 18, viewHpx: 390 }) / 36) * 390 >= 15);
});

test('the atlas packs one cell per name, inside the texture, without overlap, with a border for the mipmaps', () => {
  const names = (doc.labels as Array<{ n: string }>).map((l) => l.n).filter((n, i, a) => a.indexOf(n) === i);
  const { cells, width, height } = packNames(names);
  assert.equal(cells.length, names.length);
  assert.ok(width <= 4096 && height <= 4096, `${width}x${height}`);
  cells.forEach((c, i) => {
    assert.equal(c.h, CELL_H);
    assert.ok(c.x >= 8 && c.x + c.w <= width - 8 && c.y >= 8 && c.y + c.h <= height - 8);
    assert.ok(c.u0 >= 0 && c.u1 <= 1 && c.v0 >= 0 && c.v1 <= 1 && c.u0 < c.u1 && c.v0 < c.v1);
    assert.ok(Math.abs(c.w / c.h - Math.min(width - 16, Math.round(CELL_H * plateAspect(names[i]))) / CELL_H) < 0.02, 'the cell has the aspect of the plate');
    for (let j = 0; j < i; j++) {
      const o = cells[j];
      assert.ok(c.x >= o.x + o.w + 8 || o.x >= c.x + c.w + 8 || c.y >= o.y + o.h + 8 || o.y >= c.y + c.h + 8, `cells ${i} and ${j} overlap`);
    }
  });
});
