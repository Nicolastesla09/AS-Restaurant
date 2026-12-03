import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createClock,
  formatClock,
  formatGameTime,
  localSecondOfDay,
  phoenixLocalFromUtcEpoch,
  PHOENIX_UTC_OFFSET_SEC,
} from '../../src/sim/clock.ts';

test('clock advances one integer game-second per tick', () => {
  const c = createClock(10 * 3600);
  assert.equal(c.now, 0);
  assert.equal(c.tick(), 1);
  c.tick();
  assert.equal(c.now, 2);
  assert.equal(c.startLocalSec, 36000);
});

test('game time maps to Phoenix local clock time and wraps at midnight', () => {
  assert.equal(formatGameTime(10 * 3600, 0), '10:00');
  assert.equal(formatGameTime(10 * 3600, 90 * 60), '11:30');
  assert.equal(localSecondOfDay(23 * 3600, 2 * 3600), 3600);
  assert.equal(formatClock(-60), '23:59');
});

test('Phoenix is UTC-7 all year: no daylight saving', () => {
  assert.equal(PHOENIX_UTC_OFFSET_SEC, -25200);
  // 2023-07-01T19:00:00Z (summer) and 2023-01-01T19:00:00Z (winter) are both 12:00 in Phoenix.
  const summer = phoenixLocalFromUtcEpoch(Date.UTC(2023, 6, 1, 19, 0, 0) / 1000);
  const winter = phoenixLocalFromUtcEpoch(Date.UTC(2023, 0, 1, 19, 0, 0) / 1000);
  assert.equal(summer.hour, 12);
  assert.equal(winter.hour, 12);
  assert.deepEqual([summer.year, summer.month, summer.day], [2023, 7, 1]);
});

test('Phoenix local conversion crosses date boundaries and reports the weekday', () => {
  // 2023-11-15T02:30:00Z is 2023-11-14 19:30 in Phoenix, a Tuesday.
  const t = phoenixLocalFromUtcEpoch(Date.UTC(2023, 10, 15, 2, 30, 0) / 1000);
  assert.deepEqual(
    [t.year, t.month, t.day, t.hour, t.minute, t.second, t.weekday],
    [2023, 11, 14, 19, 30, 0, 2]
  );
  // Leap day.
  const leap = phoenixLocalFromUtcEpoch(Date.UTC(2024, 1, 29, 12, 0, 0) / 1000);
  assert.deepEqual([leap.year, leap.month, leap.day, leap.hour], [2024, 2, 29, 5]);
});
