// v7: the names of real places over the city. The policy (tools/osm/place_names.mjs: no business, no brand), the committed list in
// public/models/osm_city.json, and the zoom rules (src/diorama/city/places.ts: none up close, big landmarks far out, the rest at mid zoom,
// never two overlapping).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error plain ESM script without type declarations
import { BRAND_NAME, displayName, placeKind, selectPlaces } from '../../tools/osm/place_names.mjs';
import { HIDE_BELOW, labelAspect, labelHeightM, MAX_SHOWN, TIER2_UNTIL, visiblePlaces, type Place, type PlaceView } from '../../src/diorama/city/places.ts';
import type { CityDoc } from '../../src/diorama/city/osmCityGeo.ts';

const doc = JSON.parse(readFileSync('public/models/osm_city.json', 'utf8')) as CityDoc;
const places = (doc.places ?? []) as Place[];
const toM = (p: Place): Place => ({ ...p, x: p.x / doc.unit, z: p.z / doc.unit });
const list = places.map(toM);

test('the policy keeps civic, arts, historic, faith, school, park and tower names as written', () => {
  assert.equal(placeKind({ name: 'Phoenix City Hall', building: 'yes' }, 60), 'civic');
  assert.equal(placeKind({ name: 'Phoenix Symphony Hall', building: 'yes', amenity: 'theatre' }, 30), 'arts');
  assert.equal(placeKind({ name: 'Luhrs Tower', building: 'yes' }, 60), 'tower');
  assert.equal(placeKind({ name: "Saint Mary's Basilica", building: 'church', amenity: 'place_of_worship' }, 20), 'faith');
  assert.equal(placeKind({ name: 'Patriots Park', leisure: 'park' }), 'park');
  assert.equal(placeKind({ name: 'Rosson House', building: 'yes', historic: 'building' }), 'historic');
  assert.equal(displayName('First Presbyterian Church;Historic First Church'), 'First Presbyterian Church');
  assert.equal(displayName('Phoenix Convention Center North Building'), 'Phoenix Convention Center');
});

test('the policy refuses anything commercial: brand tags, shops, hotels, banks, chains, company operators', () => {
  const refused: Array<[Record<string, string>, number?]> = [
    [{ name: 'Some Cafe', building: 'yes', amenity: 'cafe' }],
    [{ name: 'Corner Store', building: 'yes', shop: 'convenience' }],
    [{ name: 'The Grand Residence', building: 'hotel', tourism: 'hotel' }],
    [{ name: 'Hilton Garden Inn', building: 'yes', tourism: 'hotel' }],
    [{ name: 'Phoenix City Hall Plaza', building: 'yes', brand: 'X' }],
    [{ name: 'Phoenix City Hall Annex', building: 'yes', 'brand:wikidata': 'Q1' }],
    [{ name: 'Big Tower', building: 'commercial', operator: 'Acme Properties LLC' }, 80],
    [{ name: 'Chase Tower', building: 'commercial' }, 120],
    [{ name: 'Wells Fargo Center', building: 'commercial' }, 90],
    [{ name: 'Bank of America Tower', building: 'yes' }, 100],
    [{ name: 'Renaissance Square', building: 'yes' }, 80],
    [{ name: 'Alliance Bank Tower', building: 'office' }, 70],
    [{ name: 'Arizona Financial Theatre', building: 'yes', amenity: 'theatre' }],
    [{ name: 'Jackson Street Garage', building: 'parking', amenity: 'parking' }],
    [{ name: 'The Battery Lofts', building: 'apartments' }],
    [{ name: 'Apple Store', building: 'yes', shop: 'electronics' }],
    [{ name: 'Freeport-McMoRan Center', building: 'yes' }, 90],
  ];
  for (const [tags, h] of refused) assert.equal(placeKind(tags, h ?? 0), null, tags.name);
});

test('selectPlaces: one per name, a complex once, landmarks first, tier 1 capped, neighbours at least the gap apart', () => {
  const mk = (name: string, x: number, area: number, kind = 'civic') => ({ name, kind, x, z: 0, h: 20, area });
  const out = selectPlaces([mk('A Hall', 0, 900), mk('A Hall', 5, 100), mk('A Hall Annex', 200, 400), mk('Phoenix City Hall', 400, 500), mk('B Museum', 100, 5000, 'arts'), mk('C Chapel', 800, 300, 'faith')], { tier1: 2, gap: 45 });
  assert.deepEqual(out.map((p: { name: string }) => p.name), ['Phoenix City Hall', 'B Museum', 'A Hall', 'C Chapel']);
  assert.deepEqual(out.map((p: { tier: number }) => p.tier), [1, 1, 2, 2]);
});

test('the committed list: names as OSM writes them, every one passes the brand list, tiers, bounds, no duplicates', () => {
  assert.ok(list.length >= 20 && list.length <= 60, `${list.length} places`);
  const t1 = list.filter((p) => p.t === 1);
  assert.ok(t1.length >= 8 && t1.length <= 16, `${t1.length} big landmarks`);
  const names = list.map((p) => p.n);
  assert.equal(new Set(names).size, names.length, 'unique');
  for (const p of list) {
    assert.ok(p.n.length >= 4 && p.n.length <= 40, p.n);
    assert.ok(!BRAND_NAME.test(p.n), `brand or commercial word in "${p.n}"`);
    assert.ok(!/[;<>]/.test(p.n), p.n);
    assert.ok(p.x > doc.bounds.minX && p.x < doc.bounds.maxX && p.z > doc.bounds.minZ && p.z < doc.bounds.maxZ, p.n);
    assert.ok(['civic', 'arts', 'venue', 'faith', 'school', 'historic', 'park', 'tower'].includes(p.k), p.k);
  }
  for (const must of ['Phoenix City Hall', 'Phoenix Symphony Hall', 'Phoenix Convention Center', 'Luhrs Tower']) assert.ok(names.includes(must), must);
  // ranked: every tier 1 name comes before every tier 2 name
  assert.ok(list.findIndex((p) => p.t === 2) > list.map((p) => p.t).lastIndexOf(1));
});

const view = (halfH: number, cx = -10, cz = 0, viewHpx = 720, aspect = 1.78): PlaceView => ({ cx, cz, halfH, aspect, viewHpx });

test('zoom rules: nothing up close, tier 1 far out, tier 2 only at mid zoom', () => {
  assert.deepEqual(visiblePlaces(list, view(18)), [], 'the default view is clean');
  assert.deepEqual(visiblePlaces(list, view(HIDE_BELOW - 1)), []);
  const mid = visiblePlaces(list, view(90));
  assert.ok(mid.length > 0);
  assert.ok(mid.some((i) => list[i].t === 2), 'mid zoom shows smaller names too');
  const wide = visiblePlaces(list, view(TIER2_UNTIL + 40, 100, 0));
  assert.ok(wide.length > 0 && wide.every((i) => list[i].t === 1), 'the city view keeps the big landmarks only');
  const city = visiblePlaces(list, view(330, 100, 0));
  assert.ok(city.every((i) => list[i].t === 1));
});

test('no two shown labels overlap on screen, the count is capped per tier and a phone gets bigger labels', () => {
  for (const halfH of [60, 120, 250, 330]) {
    for (const tier of ['high', 'medium', 'low', 'saver'] as const) {
      const v = view(halfH, 60, 40);
      const vis = visiblePlaces(list, v, tier);
      assert.ok(vis.length <= MAX_SHOWN[tier]);
      const h = labelHeightM(v);
      const boxes = vis.map((i) => ({ x0: list[i].x - (h * labelAspect(list[i].n)) / 2, x1: list[i].x + (h * labelAspect(list[i].n)) / 2, y: -list[i].z * Math.sin((50 * Math.PI) / 180) + list[i].h * 0.6 * Math.cos((50 * Math.PI) / 180) }));
      for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) assert.ok(boxes[a].x1 <= boxes[b].x0 || boxes[b].x1 <= boxes[a].x0 || Math.abs(boxes[a].y - boxes[b].y) >= h * 1.15, `overlap at half height ${halfH}`);
    }
  }
  assert.equal(visiblePlaces(list, view(90), 'saver').every((i) => list[i].t === 1), true);
  // the label is at least 22 px high: on a 390 px tall phone that is 5.6 % of the view
  assert.ok(Math.abs(labelHeightM(view(100, 0, 0, 390)) / 200 - 22 / 390) < 1e-9);
  assert.ok(labelHeightM(view(100, 0, 0, 390)) > labelHeightM(view(100, 0, 0, 1080)));
  assert.deepEqual(visiblePlaces(list, view(120)), visiblePlaces(list, view(120)), 'deterministic');
});
