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

import { departures, statusOf, STATUS_TEXT, weatherDelayMin } from '../../src/story/city.ts';

test('flights parse in time order with the shipped schedule and the two fly moments', () => {
  assert.equal(city.flights.length, 10);
  assert.deepEqual(city.flights.filter((f) => f.home).map((f) => f.home), ['vn', 'vn', 'syd', 'vn']);
  assert.match(city.airport.label, /^PHOENIX SKY HARBOR$/);
  assert.equal(city.flyMoments.vn.card.vi, 'Chuyến bay về Việt Nam đã cất cánh! Hẹn ngày về nhà.');
  const bad = JSON.parse(JSON.stringify(cityJson));
  bad.flights[3].time = '10:00';
  assert.throws(() => parseCity(bad), /flights\[3\]\.time/);
  assert.ok(city.flights.every((f) => !/air ?lines?|airways/i.test(JSON.stringify(f))));
});

test('departure statuses by game time (A68)', () => {
  const f = city.flights.find((x) => x.home === 'syd')!; // 21:10
  const at = (h: number, m: number) => h * 3600 + m * 60;
  const st = (h: number, m: number) => departures(city.flights, at(h, m), 'clear', 20).find((r) => r.flight === f)?.status;
  assert.equal(st(19, 0), 'on_time');
  assert.equal(st(20, 45), 'boarding');
  assert.equal(st(21, 5), 'gate_closed');
  assert.equal(st(21, 10), 'departed');
  assert.equal(st(21, 29), 'departed');
  assert.equal(st(21, 31), undefined); // gone 20 minutes later
  assert.equal(statusOf(at(21, 10), 0, at(21, 0)), 'gate_closed');
});

test('a storm or dust holds departures in 45 minute steps and rain does not; the board has at most six rows', () => {
  assert.equal(weatherDelayMin('monsoon'), 45);
  assert.equal(weatherDelayMin('dust'), 45);
  assert.equal(weatherDelayMin('light_rain'), 0);
  const at = (h: number, m: number) => h * 3600 + m * 60;
  const held = departures(city.flights, at(15, 20), 'monsoon');
  const hanoi = held.find((r) => r.flight.dest.en.startsWith('Hanoi'))!;
  assert.equal(hanoi.status, 'delayed');
  assert.equal(hanoi.delayMin, 45);
  assert.equal(hanoi.shownSec, at(16, 15));
  const later = departures(city.flights, at(16, 10), 'monsoon').find((r) => r.flight.dest.en.startsWith('Hanoi'))!;
  assert.equal(later.delayMin, 90); // the hold lasted, so it slides again
  assert.ok(later.shownSec > at(16, 10));
  const dry = departures(city.flights, at(15, 5), 'clear');
  assert.equal(dry.find((r) => r.flight.dest.en.startsWith('Hanoi'))!.status, 'boarding');
  assert.ok(departures(city.flights, at(12, 0), 'clear').length <= 6);
  assert.equal(STATUS_TEXT.delayed.vi, 'Hoãn · thời tiết');
});
