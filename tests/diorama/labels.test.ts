import assert from 'node:assert/strict';
import test from 'node:test';
import { rolesContent, staffContent } from '../../src/content/index.ts';
import { capLabels, staffLabels } from '../../src/diorama/labels.ts';
import { QUALITY } from '../../src/diorama/quality.ts';
import { createSim } from '../../src/sim/engine.ts';
import type { SimSnapshot } from '../../src/sim/types.ts';
import { addSecondsToClock } from '../../src/components/Simulator/Hud/clockText.ts';
import { content, SEED, scripted } from '../sim/helpers.ts';

const snap = (patch: (s: SimSnapshot) => void = () => undefined): SimSnapshot => {
  const sim = createSim(content, scripted([]), SEED);
  const s = structuredClone(sim.snapshot());
  patch(s);
  return s;
};

test('labels read "<name> · <role>" from content, Loan Anh in the kitchen and Son at the front to start', () => {
  const l = staffLabels(snap(), staffContent.staff, rolesContent, 'vi');
  assert.deepEqual(l.map((x) => x.text), ['Loan Anh · Đầu bếp', 'Son · Thu ngân']);
  assert.deepEqual(l.map((x) => x.owner), [true, false]);
});

test('after a swap the roles follow the posts: Loan Anh is the owner at the front, Son cooks', () => {
  const l = staffLabels(
    snap((s) => {
      s.staff.anh.post = 'front';
      s.staff.anh.role = 'owner';
      s.staff.son.post = 'kitchen';
      s.staff.son.role = 'cook';
    }),
    staffContent.staff,
    rolesContent,
    'vi',
  );
  assert.deepEqual(l.map((x) => x.text), ['Loan Anh · Chủ quán', 'Son · Đầu bếp']);
});

test('English roles, and the swap-soon chip while a swap is pending or under way', () => {
  const en = staffLabels(snap(), staffContent.staff, rolesContent, 'en');
  assert.equal(en[0].text, 'Loan Anh · Cook');
  assert.ok(en.every((x) => !x.soon));
  const pending = staffLabels(snap((s) => { s.rotation.pending = true; }), staffContent.staff, rolesContent, 'vi');
  assert.ok(pending.every((x) => x.soon));
  const walking = staffLabels(snap((s) => { s.staff.son.rotating = true; }), staffContent.staff, rolesContent, 'vi');
  assert.deepEqual(walking.map((x) => x.soon), [false, true]);
});

test('a person who is away or on a break has no label', () => {
  const l = staffLabels(snap((s) => { s.staff.son.onBreak = true; }), staffContent.staff, rolesContent, 'vi');
  assert.deepEqual(l.map((x) => x.id), ['anh']);
});

test('tier caps keep the first labels and never go below the two staff', () => {
  assert.deepEqual([QUALITY.low.maxLabels, QUALITY.medium.maxLabels, QUALITY.high.maxLabels], [8, 12, 16]);
  assert.deepEqual(capLabels([1, 2, 3, 4], 2), [1, 2]);
  assert.deepEqual(capLabels([1, 2], 8), [1, 2]);
  assert.deepEqual(capLabels([1, 2], 0), []);
  for (const q of Object.values(QUALITY)) assert.ok(q.maxLabels >= 2);
});

test('the clock bar swap time wraps at midnight and ignores odd input', () => {
  assert.equal(addSecondsToClock('11:30', 1800), '12:00');
  assert.equal(addSecondsToClock('23:50', 1200), '00:10');
  assert.equal(addSecondsToClock('09:05', 0), '09:05');
  assert.equal(addSecondsToClock('--:--', 600), '--:--');
});
