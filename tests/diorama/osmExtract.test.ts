// Downtown Phoenix from OpenStreetMap: the extractor (projection, simplification, heights, determinism) on a hand-written
// fixture, and the committed public/models/osm_downtown.json (attribution, bounds, no NaN, size budget).
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error plain ESM script without type declarations
import { ATTRIBUTION, buildingHeight, decodePoints, extractDowntown, makeProjection, parseHeight, parseOsm, signedArea, simplifyLine, simplifyRing } from '../../tools/osm/extract.mjs';

const fixture = () => parseOsm(readFileSync('tools/osm/fixtures/downtown.synthetic.osm', 'utf8'));

test('projection: the centre is the origin, 1 degree of latitude is about 111 km, east is +x and north is +y', () => {
  const p = makeProjection(33.44, -112.07);
  const [x0, y0] = p.project(33.44, -112.07);
  assert.equal(x0, 0);
  assert.equal(y0, 0);
  const [, y1] = p.project(33.45, -112.07);
  assert.ok(Math.abs(y1 - 1111.95) < 1, `10 millidegrees north: ${y1}`);
  const [x1] = p.project(33.44, -112.06);
  assert.ok(x1 > 900 && x1 < 950, `10 millidegrees east at 33 N: ${x1}`);
});

test('height: height tag with units, levels x 3.5 m, and a deterministic area default', () => {
  assert.equal(parseHeight('116 m'), 116);
  assert.ok(Math.abs(parseHeight('100 ft') - 30.48) < 1e-9);
  assert.ok(Number.isNaN(parseHeight('tall')));
  assert.equal(buildingHeight({ height: '64' }, 500, 0, 0).h, 64);
  assert.equal(buildingHeight({ 'building:levels': '6' }, 500, 0, 0).h, 21);
  const a = buildingHeight({}, 900, 12, 34);
  assert.deepEqual(a, buildingHeight({}, 900, 12, 34));
  assert.equal(a.source, 'default');
  assert.ok(a.h >= 12 * 0.85 && a.h <= 12 * 1.15);
});

test('simplification keeps the corners and drops the collinear points', () => {
  const line = simplifyLine([[0, 0], [5, 0.2], [10, 0], [10, 10]], 1);
  assert.deepEqual(line, [[0, 0], [10, 0], [10, 10]]);
  const ring = simplifyRing([[0, 0], [5, 0.1], [10, 0], [10, 5], [10, 10], [0, 10], [0, 5]], 0.5);
  assert.equal(ring.length, 4);
  assert.ok(Math.abs(signedArea(ring)) === 100);
});

test('extracting the fixture: buildings, roads, light rail, labels; the business name is not kept', () => {
  const d = extractDowntown(fixture());
  assert.equal(d.attribution, ATTRIBUTION);
  assert.equal(d.buildings.length, 2, 'the 41 m2 hut is dropped');
  const heights = d.buildings.map((b: number[]) => b[0]).sort((a: number, b: number) => a - b);
  assert.deepEqual(heights, [21, 64]);
  assert.equal(d.roads.length, 2, 'the footway is not a street');
  assert.deepEqual(d.roads.map((r: { c: string }) => r.c).sort(), ['p', 's']);
  assert.equal(d.rail.length, 1);
  assert.deepEqual(d.names.sort(), ['East Washington Street', 'North Central Avenue']);
  assert.deepEqual(d.labels.map((l: { n: string }) => l.n).sort(), ['Central Ave', 'Washington St']);
  assert.ok(!JSON.stringify(d).includes('Some Business Tower'));
  // the first building is a 111 m x 83 m box... the tall one: its decoded ring is counter-clockwise integer metres around the origin
  const tall = d.buildings.find((b: number[]) => b[0] === 64) as number[];
  const ring = decodePoints(tall, 1);
  assert.equal(ring.length, 4);
  assert.ok(signedArea(ring) > 0, 'counter-clockwise');
  for (const [x, y] of ring) assert.ok(Number.isInteger(x) && Number.isInteger(y));
});

test('extraction is deterministic and free of NaN', () => {
  const a = JSON.stringify(extractDowntown(fixture()));
  const b = JSON.stringify(extractDowntown(fixture()));
  assert.equal(a, b);
  assert.ok(!/NaN|null|Infinity/.test(a.replace('"n":-1', '')), 'no NaN, null or Infinity');
});

test('the committed osm_downtown.json: attribution, license, bounds, integer metres, size, no names of businesses', () => {
  const path = 'public/models/osm_downtown.json';
  const d = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(d.attribution, '© OpenStreetMap contributors');
  assert.equal(d.license, 'ODbL 1.0');
  assert.match(d.licenseUrl, /openstreetmap\.org\/copyright/);
  assert.ok(statSync(path).size <= 400 * 1024, 'target: 400 KB at most');
  const e = d.extent;
  assert.ok(e.minX < 0 && e.maxX > 0 && e.minY < 0 && e.maxY > 0, 'the origin is the centre of the export');
  assert.ok(e.maxX - e.minX > 1500 && e.maxX - e.minX < 2500);
  const inExtent = (x: number, y: number) => x >= e.minX - 200 && x <= e.maxX + 200 && y >= e.minY - 200 && y <= e.maxY + 200;
  assert.ok(d.buildings.length > 300);
  for (const b of d.buildings) {
    assert.ok(Number.isFinite(b[0]) && b[0] >= 3 && b[0] <= 400, `height ${b[0]}`);
    const ring = decodePoints(b, 1);
    assert.ok(ring.length >= 3);
    for (const [x, y] of ring) assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isFinite(x) && Number.isFinite(y));
    assert.ok(inExtent(ring[0][0], ring[0][1]));
  }
  assert.ok(d.roads.length > 50 && d.rail.length >= 1);
  for (const r of d.roads) {
    assert.ok(['p', 's', 't', 'r'].includes(r.c));
    assert.ok(r.n >= -1 && r.n < d.names.length);
    assert.ok(decodePoints(r.p).length >= 2);
  }
  assert.ok(d.core.x1 > d.core.x0 && d.core.y1 > d.core.y0);
  assert.deepEqual(d.labels.map((l: { n: string }) => l.n), ['Central Ave', 'Washington St', 'Jefferson St', 'Van Buren St']);
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(d)));
  assert.ok(!/\b(apple|iphone|chase|freeport|sheraton|bank)\b/i.test(JSON.stringify(d)), 'no business or brand names');
});

test('CREDITS.md and README.md credit OpenStreetMap contributors under ODbL 1.0 for the downtown backdrop', () => {
  const credits = readFileSync('CREDITS.md', 'utf8');
  assert.match(credits, /downtown Phoenix backdrop[^\n]*© OpenStreetMap contributors[^\n]*ODbL\)? 1\.0/);
  assert.ok(credits.includes('https://www.openstreetmap.org/copyright'));
  const readme = readFileSync('README.md', 'utf8');
  assert.ok(readme.includes('© OpenStreetMap contributors') && readme.includes('tools/osm/extract.mjs'));
});
