import assert from 'node:assert/strict';
import { test } from 'node:test';
import cityJson from '../../src/content/city.json' with { type: 'json' };
import { city, CITY_WALKERS, FORBIDDEN, hoursText, parseCity, statusText, storeOpen, walkerWeights } from '../../src/story/city.ts';

const clone = () => JSON.parse(JSON.stringify(cityJson));
const at = (h: number, m = 0) => h * 3600 + m * 60;

test('the four stores parse with fictional names, hours and boxes', () => {
  assert.deepEqual(city.stores.map((s) => s.id).sort(), ['cinema', 'jewelry', 'phones', 'pub']);
  const phones = city.stores.find((s) => s.id === 'phones')!;
  assert.equal(phones.name.vi, 'Hộp Sáng');
  assert.equal(phones.name.en, 'Bright Box');
  assert.equal(hoursText(city.stores.find((s) => s.id === 'pub')!), '15:00 – 02:00');
  for (const s of city.stores) assert.ok(!FORBIDDEN.test(JSON.stringify(s)), s.id);
});

test('errors name the path', () => {
  const bad = clone();
  bad.stores[1].box.w = 'wide';
  assert.throws(() => parseCity(bad), /stores\[1\]\.box\.w/);
  const t = clone();
  t.stores[0].open = '9am';
  assert.throws(() => parseCity(t), /stores\[0\]\.open/);
  const k = clone();
  k.stores[2].kind = 'bank';
  assert.throws(() => parseCity(k), /stores\[2\]\.kind/);
  const b = clone();
  b.stores[1].name.en = 'iPhone Corner';
  assert.throws(() => parseCity(b), /brand/);
  const m = clone();
  m.stores.pop();
  assert.throws(() => parseCity(m), /pub is missing/);
});

test('opening hours, including the pub past midnight', () => {
  const [j, p, c, pub] = ['jewelry', 'phones', 'cinema', 'pub'].map((id) => city.stores.find((s) => s.id === id)!);
  assert.equal(storeOpen(j, at(9, 59)), false);
  assert.equal(storeOpen(j, at(10)), true);
  assert.equal(storeOpen(j, at(19)), false);
  assert.equal(storeOpen(p, at(20, 30)), true);
  assert.equal(storeOpen(c, at(23, 59)), true);
  assert.equal(storeOpen(c, at(5)), false);
  assert.equal(storeOpen(pub, at(25) % 86400), true); // 01:00
  assert.equal(storeOpen(pub, at(2)), false);
  assert.equal(storeOpen(pub, at(14)), false);
  assert.equal(statusText(j, at(12), 'en'), 'Open until 19:00');
  assert.equal(statusText(j, at(8), 'vi'), 'Đóng cửa, mở lúc 10:00');
});

test('walker weights: only open stores, sum to 1, rain favours the cinema and the pub', () => {
  assert.deepEqual(walkerWeights(at(5), 'clear'), []);
  const noon = walkerWeights(at(12), 'clear');
  assert.deepEqual(noon.map((w) => w.id).sort(), ['cinema', 'jewelry', 'phones']);
  assert.ok(Math.abs(noon.reduce((a, w) => a + w.weight, 0) - 1) < 1e-9);
  const share = (list: typeof noon, id: string) => list.find((w) => w.id === id)!.weight;
  const rain = walkerWeights(at(16), 'monsoon');
  const dry = walkerWeights(at(16), 'clear');
  assert.ok(share(rain, 'cinema') > share(dry, 'cinema'));
  assert.ok(share(rain, 'jewelry') < share(dry, 'jewelry'));
  assert.deepEqual(CITY_WALKERS, { saver: 0, low: 0, medium: 2, high: 4 });
});

test('the stores sit on the sidewalk side, do not overlap and stay inside the ground', () => {
  for (const s of city.stores) {
    const { x, z, w, d } = s.box;
    assert.ok(z + d <= city.ground.roadZ0 - 3, `${s.id} front`);
    const g = city.ground[s.block];
    assert.ok(x >= g.x0 && x + w <= g.x1, `${s.id} inside ground`);
  }
  const east = city.stores.filter((s) => s.block === 'east').sort((a, b) => a.box.x - b.box.x);
  for (let i = 1; i < east.length; i++) assert.ok(east[i].box.x >= east[i - 1].box.x + east[i - 1].box.w, 'no overlap');
});
