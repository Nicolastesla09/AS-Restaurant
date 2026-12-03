import assert from 'node:assert/strict';
import test from 'node:test';
import { canSeat, chooseTable, createTables, normalizeTables } from '../../src/sim/tables.ts';

const specs = normalizeTables([{ seats: 2, area: 'patio' }, { seats: 4, area: 'patio' }, { seats: 4, area: 'indoor' }, { seats: 2, area: 'indoor' }, { seats: 4, area: 'indoor' }]);

test('normalizeTables turns old numeric lists into patio tables and keeps objects', () => {
  assert.deepEqual(normalizeTables([2, 4]), [{ seats: 2, area: 'patio' }, { seats: 4, area: 'patio' }]);
  assert.deepEqual(normalizeTables([{ seats: 3, area: 'indoor' }, 2]), [{ seats: 3, area: 'indoor' }, { seats: 2, area: 'patio' }]);
});

test('createTables numbers tables T1..Tn and seats SEAT_T<n>_<k>', () => {
  const t = createTables(specs);
  assert.deepEqual(t.map((x) => x.id), ['T1', 'T2', 'T3', 'T4', 'T5']);
  assert.deepEqual(t[2].seats.map((s) => s.id), ['SEAT_T3_1', 'SEAT_T3_2', 'SEAT_T3_3', 'SEAT_T3_4']);
  assert.equal(t[3].area, 'indoor');
});

test('canSeat says why a table is not available', () => {
  const t = createTables(specs);
  assert.equal(canSeat(t[1], 3), 'ok');
  assert.equal(canSeat(t[0], 3), 'too_small');
  t[1].guestId = 'G001';
  assert.equal(canSeat(t[1], 2), 'occupied');
  t[1].guestId = null;
  t[1].seats[0].guestId = 'G002';
  assert.equal(canSeat(t[1], 2), 'occupied');
  t[1].seats[0].guestId = null;
  t[1].dirty = true;
  assert.equal(canSeat(t[1], 2), 'dirty');
});

test('chooseTable: smallest fitting table, preferred area first, then the other area, then the lowest number', () => {
  const t = createTables(specs);
  assert.equal(chooseTable(t, 2, 'indoor')!.id, 'T4');
  assert.equal(chooseTable(t, 2, 'patio')!.id, 'T1');
  assert.equal(chooseTable(t, 3, 'indoor')!.id, 'T3', 'lowest number among equal sizes');
  assert.equal(chooseTable(t, 4, 'patio')!.id, 'T2');
  t[1].guestId = 'G1';
  assert.equal(chooseTable(t, 4, 'patio')!.id, 'T3', 'falls back to the other area');
  for (const x of t) x.dirty = true;
  assert.equal(chooseTable(t, 2, 'patio'), null);
});
