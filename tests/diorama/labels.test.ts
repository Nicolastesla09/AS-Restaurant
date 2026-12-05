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

test('labels read "<name> · <role>" from content, Loan Anh in the kitchen and Sơn at the front to start', () => {
  const l = staffLabels(snap(), staffContent.staff, rolesContent, 'vi');
  assert.deepEqual(l.map((x) => x.text), ['Loan Anh · Đầu bếp', 'Sơn · Thu ngân']);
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
  assert.deepEqual(l.map((x) => x.text), ['Loan Anh · Chủ quán', 'Sơn · Đầu bếp']);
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

import { labelCandidates, placeLabels, LABEL_PRIORITY, type LabelBox } from '../../src/diorama/labels.ts';
import { choiceLabel, guestRole, labelFor } from '../../src/content/roleLabels.ts';

const withGuests = (): SimSnapshot =>
  snap((s) => {
    s.guests = [
      { id: 'g1', archetype: 'a', channel: 'walk_up', language: 'vi', phase: 'ordering', patience: 1, vehicleId: null, seatId: null, partySize: 1, area: null, tableId: null, ticketId: null },
      { id: 'g2', archetype: 'a', channel: 'drive_thru', language: 'en', phase: 'arriving', patience: 1, vehicleId: 'v1', seatId: null, partySize: 1, area: null, tableId: null, ticketId: null },
      { id: 'g3', archetype: 'a', channel: 'dine_in', language: 'vi', phase: 'eating', patience: 1, vehicleId: null, seatId: 'SEAT_T7_1', partySize: 1, area: 'indoor', tableId: 'T7', ticketId: null },
    ];
  });

test('labelFor: staff by name alone, guests by role, role alone for others while playing, "Bạn · <vai>" for the played one', () => {
  const loan = { kind: 'staff', name: 'Loan Anh', role: 'cook' } as const;
  const son = { kind: 'staff', name: 'Sơn', role: 'cashier' } as const;
  // not playing: the name only, no role suffix
  assert.equal(labelFor(rolesContent, loan, 'vi'), 'Loan Anh');
  assert.equal(labelFor(rolesContent, son, 'vi'), 'Sơn');
  assert.equal(labelFor(rolesContent, son, 'en'), 'Sơn');
  // playing: everybody else by role only
  assert.equal(labelFor(rolesContent, loan, 'vi', { playing: true }), 'Đầu bếp');
  assert.equal(labelFor(rolesContent, son, 'vi', { playing: true }), 'Thu ngân');
  assert.equal(labelFor(rolesContent, { kind: 'staff', name: 'Loan Anh', role: 'owner' }, 'vi', { playing: true }), 'Chủ quán');
  assert.equal(labelFor(rolesContent, son, 'en', { playing: true }), 'Cashier');
  // the played character: "Bạn · <vai>"
  assert.equal(labelFor(rolesContent, loan, 'vi', { played: true, playing: true }), 'Bạn · Đầu bếp');
  assert.equal(labelFor(rolesContent, son, 'en', { played: true, playing: true }), 'You · Cashier');
  // guests keep their role word in both modes
  assert.equal(labelFor(rolesContent, { kind: 'guest', channel: 'walk_up' }, 'vi'), 'Khách · đi bộ');
  assert.equal(labelFor(rolesContent, { kind: 'guest', channel: 'walk_up' }, 'vi', { playing: true }), 'Khách · đi bộ');
  assert.equal(labelFor(rolesContent, { kind: 'guest', channel: 'dine_in' }, 'en'), 'Guest · on foot');
  assert.equal(labelFor(rolesContent, { kind: 'guest', channel: 'drive_thru' }, 'vi', { playing: true }), 'Khách · ô tô');
  assert.equal(guestRole('drive_thru'), 'guest_car');
  // lists where a person is picked keep name and role
  assert.equal(choiceLabel(rolesContent, 'Sơn', 'cashier', 'vi'), 'Sơn · Thu ngân');
  assert.equal(choiceLabel(rolesContent, 'Loan Anh', 'cook', 'en'), 'Loan Anh · Cook');
});

test('candidates: outside role play staff chips are names, while playing they are roles and the played one is "Bạn · <vai>"', () => {
  const s = withGuests();
  const idle = labelCandidates(s, staffContent.staff, rolesContent, 'vi', { mode: 'all', played: null, focused: null });
  assert.deepEqual(idle.filter((c) => !c.guest).map((c) => c.text), ['Loan Anh', 'Sơn']);
  assert.deepEqual(idle.filter((c) => !c.guest).map((c) => c.owner), [true, false]);
  const playing = labelCandidates(s, staffContent.staff, rolesContent, 'vi', { mode: 'all', played: 'son', focused: null });
  assert.equal(playing.find((c) => c.id === 'son')?.text, 'Bạn · Thu ngân');
  assert.equal(playing.find((c) => c.id === 'anh')?.text, 'Đầu bếp');
  assert.equal(playing.find((c) => c.id === 'anh')?.owner, true, 'the key mark stays');
  const en = labelCandidates(s, staffContent.staff, rolesContent, 'en', { mode: 'all', played: 'g2', focused: null });
  assert.equal(en.find((c) => c.id === 'anh')?.text, 'Cook');
  assert.equal(en.find((c) => c.id === 'son')?.text, 'Cashier');
  assert.equal(en.find((c) => c.id === 'g1')?.text, 'Guest · on foot');
  assert.equal(en.find((c) => c.id === 'g2')?.text, 'You · Guest · by car');
  for (const c of [...idle, ...playing, ...en]) assert.ok(!c.text.includes('·') || c.guest || c.played, `no name and role together: ${c.text}`);
});

test('candidates: everyone in "all", staff only in "staff", only played and focused in "off"; priorities order them', () => {
  const s = withGuests();
  const all = labelCandidates(s, staffContent.staff, rolesContent, 'vi', { mode: 'all', played: null, focused: null });
  assert.equal(all.length, 5);
  assert.deepEqual(all.map((c) => c.priority), [80, 80, 50, 10, 10]);
  assert.equal(all.find((c) => c.id === 'g1')?.priority, LABEL_PRIORITY.interacting);
  const staffOnly = labelCandidates(s, staffContent.staff, rolesContent, 'vi', { mode: 'staff', played: null, focused: null });
  assert.deepEqual(staffOnly.map((c) => c.id).sort(), ['anh', 'son']);
  const off = labelCandidates(s, staffContent.staff, rolesContent, 'vi', { mode: 'off', played: 'g2', focused: 'son' });
  assert.deepEqual(off.map((c) => [c.id, c.priority]), [['g2', 100], ['son', 90]]);
  assert.equal(off[0].text, 'Bạn · Khách · ô tô');
  assert.ok(off[0].played);
});

const box = (id: string, x: number, y: number, priority: number, w = 100, h = 18): LabelBox => ({ id, x, y, w, h, priority });

test('placement: a free label stays, an overlap moves up once, a second overlap collapses to a dot', () => {
  const placed = placeLabels([box('a', 200, 100, 80), box('b', 200, 100, 50), box('c', 200, 100, 10)], 400, 10);
  const by = Object.fromEntries(placed.map((p) => [p.id, p]));
  assert.equal(by.a.dot, false);
  assert.equal(by.a.y, 100);
  assert.equal(by.b.dot, false);
  assert.ok(by.b.y < 100, 'moved up');
  assert.equal(by.c.dot, true);
});

test('placement: the tier cap turns the rest into dots but never the played or focused ones', () => {
  const many = Array.from({ length: 12 }, (_, i) => box(`g${i}`, 20 + i * 110, 300, 10 + (i === 11 ? 90 : 0)));
  const placed = placeLabels(many, 1400, 4, new Set(['g0']));
  assert.equal(placed.filter((p) => !p.dot).length, 5, 'four by the cap plus the forced one (g11 is not forced)');
  assert.equal(placed.find((p) => p.id === 'g0')?.dot, false);
  assert.equal(placed.find((p) => p.id === 'g11')?.dot, false, 'highest priority is placed first');
});

test('placement: a label near the edge is kept on screen; the work for 30 guests stays tiny', () => {
  const [p] = placeLabels([box('a', 5, 100, 80, 120)], 390, 8);
  assert.ok(p.x >= 60);
  const many = Array.from({ length: 46 }, (_, i) => box(`g${i}`, (i * 37) % 380, 80 + ((i * 53) % 400), 10));
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) placeLabels(many, 390, 16);
  assert.ok((performance.now() - t0) / 200 < 2, 'under 2 ms per frame');
});

test('placeLabels slides a label sideways past a ring instead of overlapping it', () => {
  const ring = { x: 100, y: 77, w: 46, h: 46 };
  const [pl] = placeLabels([{ id: 'a', priority: 100, x: 100, y: 100, w: 120, h: 20 }], 800, 99, new Set(['a']), [ring]);
  const overlap = Math.abs(pl.x - ring.x) < (120 + ring.w) / 2 && Math.abs(pl.y - 10 - ring.y) < (20 + ring.h) / 2;
  assert.equal(overlap, false);
});
