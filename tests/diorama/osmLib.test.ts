// The OpenStreetMap helpers the tools share (tools/osm/osm_lib.mjs): projection, height rule, simplification, the XML reader on a
// hand-written fixture, and the credit in CREDITS.md and README.md. (The city document itself is tested in osmCity.test.ts.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error plain ESM script without type declarations
import { buildingHeight, makeProjection, parseHeight, parseOsm, signedArea, simplifyLine, simplifyRing } from '../../tools/osm/osm_lib.mjs';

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

test('the XML reader keeps the buildings, roads and light rail of the fixture and no user names', () => {
  const osm = fixture();
  const tagged = [...osm.ways.values()];
  assert.ok(tagged.some((w: { tags: Record<string, string> }) => w.tags.building));
  assert.ok(tagged.some((w: { tags: Record<string, string> }) => w.tags.highway));
  assert.ok(tagged.some((w: { tags: Record<string, string> }) => w.tags.railway === 'light_rail'));
  assert.ok(!JSON.stringify([...osm.ways.values()]).includes('user'), 'no user names or uids');
});

test('CREDITS.md and README.md credit OpenStreetMap contributors under ODbL 1.0 for the real city', () => {
  const credits = readFileSync('CREDITS.md', 'utf8');
  assert.match(credits, /Downtown Phoenix[^\n]*© OpenStreetMap contributors[^\n]*ODbL\)? 1\.0/);
  assert.ok(credits.includes('https://www.openstreetmap.org/copyright'));
  const readme = readFileSync('README.md', 'utf8');
  assert.ok(readme.includes('© OpenStreetMap contributors') && readme.includes('tools/osm/extract_city.mjs'));
});
