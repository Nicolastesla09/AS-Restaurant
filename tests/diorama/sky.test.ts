import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneConfig } from '../../src/content/index.ts';
import {
  addDays,
  goldenHourStartSec,
  phoenixToday,
  phoenixToUtcMs,
  skyLookFor,
  sunStateAt,
  sunTimesLocalSec,
  type PhoenixDate,
} from '../../src/diorama/sky.ts';

const { lat, lon } = sceneConfig;
const DEC3: PhoenixDate = { year: 2026, month: 12, day: 3 };
const JUN21: PhoenixDate = { year: 2026, month: 6, day: 21 };
const h = (hh: number, mm = 0) => hh * 3600 + mm * 60;

test('Phoenix local time maps to UTC with a fixed -7 h offset in summer and winter (no daylight saving)', () => {
  assert.equal(phoenixToUtcMs({ year: 2026, month: 6, day: 21 }, h(12)), Date.UTC(2026, 5, 21, 19, 0, 0));
  assert.equal(phoenixToUtcMs({ year: 2026, month: 12, day: 3 }, h(12)), Date.UTC(2026, 11, 3, 19, 0, 0));
  // the game clock may pass midnight: 25:00 is 01:00 the next day
  assert.equal(phoenixToUtcMs(DEC3, h(25)), Date.UTC(2026, 11, 4, 8, 0, 0));
  assert.deepEqual(phoenixToday(Date.UTC(2026, 11, 4, 5, 0, 0)), { year: 2026, month: 12, day: 3 }, '05:00 UTC is still the evening before in Phoenix');
  assert.deepEqual(addDays({ year: 2026, month: 12, day: 31 }, 1), { year: 2027, month: 1, day: 1 });
});

test('sunrise and sunset in Phoenix match the known local times (winter and summer), proving there is no DST shift', () => {
  const dec = sunTimesLocalSec(lat, lon, DEC3);
  assert.ok(Math.abs(dec.sunrise - h(7, 21)) < 12 * 60, `Dec sunrise ${dec.sunrise / 3600}`);
  assert.ok(Math.abs(dec.sunset - h(17, 25)) < 12 * 60, `Dec sunset ${dec.sunset / 3600}`);
  const jun = sunTimesLocalSec(lat, lon, JUN21);
  assert.ok(Math.abs(jun.sunrise - h(5, 19)) < 12 * 60, `Jun sunrise ${jun.sunrise / 3600}`);
  // with a DST shift this would read 20:42
  assert.ok(Math.abs(jun.sunset - h(19, 42)) < 12 * 60, `Jun sunset ${jun.sunset / 3600}`);
});

test('sun altitude and direction follow the day: east in the morning, high and south at noon, west in the afternoon', () => {
  const morning = sunStateAt(lat, lon, DEC3, h(9));
  const noon = sunStateAt(lat, lon, DEC3, h(12, 25));
  const evening = sunStateAt(lat, lon, DEC3, h(16, 30));
  assert.ok(morning.bearingDeg > 90 && morning.bearingDeg < 150, `morning bearing ${morning.bearingDeg}`);
  assert.ok(morning.direction[0] > 0, 'east is +X');
  assert.ok(Math.abs(noon.bearingDeg - 180) < 8, `noon bearing ${noon.bearingDeg}`);
  assert.ok(noon.direction[2] > 0.5, 'a southern sun is on the +Z side (north is -Z)');
  assert.ok(evening.bearingDeg > 215 && evening.bearingDeg < 260, `evening bearing ${evening.bearingDeg}`);
  assert.ok(evening.direction[0] < 0, 'west is -X');
  // solar noon altitude = 90 - latitude + declination: about 33 deg at the winter solstice, 80 deg at the summer solstice
  const dec21 = sunStateAt(lat, lon, { year: 2026, month: 12, day: 21 }, h(12, 27));
  const jun21 = sunStateAt(lat, lon, JUN21, h(12, 25));
  assert.ok(Math.abs(dec21.altitudeDeg - 33.1) < 1, `${dec21.altitudeDeg}`);
  assert.ok(Math.abs(jun21.altitudeDeg - 79.9) < 1, `${jun21.altitudeDeg}`);
  for (const s of [morning, noon, evening]) assert.ok(Math.abs(Math.hypot(...s.direction) - 1) < 1e-9, 'direction is a unit vector');
});

test('the scene rotation turns the sun bearing', () => {
  const a = sunStateAt(lat, lon, DEC3, h(9), 0);
  const b = sunStateAt(lat, lon, DEC3, h(9), 90);
  assert.ok(Math.abs(((a.bearingDeg - b.bearingDeg + 360) % 360) - 90) < 1e-6);
});

test('night lights fade on around sunset and off at sunrise; daylight is the mirror', () => {
  const noon = sunStateAt(lat, lon, DEC3, h(12));
  const goldenHour = sunStateAt(lat, lon, DEC3, h(16, 40));
  const sunset = sunStateAt(lat, lon, DEC3, h(17, 25));
  const dusk = sunStateAt(lat, lon, DEC3, h(18, 10));
  const late = sunStateAt(lat, lon, DEC3, h(21));
  assert.equal(noon.lights, 0);
  assert.ok(goldenHour.lights < 0.3);
  assert.ok(sunset.lights > 0.4 && sunset.lights < 0.95, `at sunset the lights are coming on (${sunset.lights})`);
  assert.ok(dusk.lights > 0.95);
  assert.equal(late.lights, 1);
  assert.ok(noon.daylight > 0.99 && late.daylight === 0);
  // monotonic through the evening
  let prev = -1;
  for (let s = h(15); s <= h(19); s += 300) {
    const l = sunStateAt(lat, lon, DEC3, s).lights;
    assert.ok(l >= prev - 1e-12);
    prev = l;
  }
  assert.ok(sunStateAt(lat, lon, DEC3, h(6)).lights > 0.9, 'lights are still on before dawn');
  assert.ok(sunStateAt(lat, lon, DEC3, h(8, 30)).lights < 0.05);
});

test('golden hour starts in the afternoon and moves with the season', () => {
  const dec = goldenHourStartSec(lat, lon, DEC3)!;
  const jun = goldenHourStartSec(lat, lon, JUN21)!;
  assert.ok(dec > h(15, 30) && dec < h(17), `${dec / 3600}`);
  assert.ok(jun > h(18, 30) && jun < h(19, 40), `${jun / 3600}`);
});

test('sky look: warm daylight, orange and violet dusk, Night ink at night', () => {
  const day = skyLookFor({ altitudeDeg: 60 });
  const dusk = skyLookFor({ altitudeDeg: -1 });
  const night = skyLookFor({ altitudeDeg: -30 });
  assert.equal(day.castShadow, true);
  assert.equal(night.castShadow, false, 'no sun shadows at night');
  assert.ok(day.sunIntensity > dusk.sunIntensity && dusk.sunIntensity > night.sunIntensity - 1e-9);
  assert.equal(night.top.toLowerCase(), '#2b2440', 'the top of the night sky is Night ink');
  assert.notEqual(dusk.horizon, day.horizon);
  assert.notEqual(dusk.top, night.top);
  assert.ok(day.hemiIntensity > night.hemiIntensity);
});
