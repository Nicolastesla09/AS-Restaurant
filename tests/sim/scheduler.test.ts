import assert from 'node:assert/strict';
import test from 'node:test';
import {
  candidatesFor,
  compareTasks,
  penalizedHands,
  schedule,
  type SchedOptions,
  type SchedTask,
  type StationGate,
} from '../../src/sim/scheduler.ts';
import { addBreak, canStartTask, createStaff, endActiveBreak, updateBreaks, type StaffState } from '../../src/sim/staff.ts';
import type { StaffId, StepRole } from '../../src/sim/types.ts';

const opts = (patch: Partial<SchedOptions> = {}): SchedOptions => ({ now: 100, crossCover: false, penalty: 1.4, ...patch });

function crew(sonPresent = true): Record<StaffId, StaffState> {
  return { anh: createStaff('anh', true, [], 'kitchen'), son: createStaff('son', sonPresent, [], 'front') };
}

let n = 0;
function task(role: StepRole, patch: Partial<SchedTask> = {}): SchedTask {
  n += 1;
  return { key: `t${n}`, priority: 3, since: 0, role, handsSec: 60, station: null, ...patch };
}

test('priority order: station-about-to-finish, then customer-facing, then oldest ticket, then bussing', () => {
  const tasks = [
    task('any', { key: 'bus', priority: 4, since: 0 }),
    task('cook', { key: 'new', priority: 3, since: 50 }),
    task('cook', { key: 'old', priority: 3, since: 10 }),
    task('window', { key: 'handoff', priority: 2, since: 90 }),
    task('cook', { key: 'crisp', priority: 1, since: 99 }),
  ];
  assert.deepEqual(
    [...tasks].sort(compareTasks).map((t) => t.key),
    ['crisp', 'handoff', 'old', 'new', 'bus']
  );
  // Equal priority and age fall back to the key so the order is total and deterministic.
  assert.ok(compareTasks(task('cook', { key: 'a' }), task('cook', { key: 'b' })) < 0);
  assert.ok(compareTasks(task('cook', { key: 'b' }), task('cook', { key: 'a' })) > 0);
  assert.equal(compareTasks(task('cook', { key: 'a' }), task('cook', { key: 'a' })), 0);
});

test('cook tasks go to Anh and window tasks go to Son with no penalty', () => {
  const r = schedule([task('cook', { key: 'c' }), task('window', { key: 'w' })], crew(), opts());
  const by = Object.fromEntries(r.assignments.map((a) => [a.task.key, a]));
  assert.equal(by.c.staff, 'anh');
  assert.equal(by.w.staff, 'son');
  assert.equal(by.c.penalized, false);
  assert.equal(by.c.handsSec, 60);
  assert.equal(r.blocked.length, 0);
});

test('a staff member takes only one task per tick; the rest are blocked as busy', () => {
  const r = schedule([task('cook', { key: 'a', since: 1 }), task('cook', { key: 'b', since: 2 })], crew(), opts());
  assert.equal(r.assignments.length, 1);
  assert.equal(r.assignments[0].task.key, 'a');
  assert.deepEqual(r.blocked[0].reason, { kind: 'staff_busy', staff: 'anh' });
});

test('busy staff are not assigned; blocked reason names them', () => {
  const c = crew();
  c.anh.busyUntil = 150;
  const r = schedule([task('cook')], c, opts());
  assert.equal(r.assignments.length, 0);
  assert.deepEqual(r.blocked[0].reason, { kind: 'staff_busy', staff: 'anh' });
});

test('cross-cover is off by default and costs the penalty when on', () => {
  const c = crew();
  c.son.busyUntil = 500;
  const off = schedule([task('window')], c, opts());
  assert.equal(off.assignments.length, 0, 'Anh does not take window work when cross-cover is off');

  const on = schedule([task('window', { handsSec: 50 })], c, opts({ crossCover: true }));
  assert.equal(on.assignments[0].staff, 'anh');
  assert.equal(on.assignments[0].penalized, true);
  assert.equal(on.assignments[0].handsSec, 70, '50s x 1.4');

  const c2 = crew();
  c2.anh.busyUntil = 500;
  const son = schedule([task('cook', { handsSec: 30 })], c2, opts({ crossCover: true }));
  assert.equal(son.assignments[0].staff, 'son');
  assert.equal(son.assignments[0].handsSec, 42);
});

test('Son absent: Anh covers the window at the penalty even with cross-cover off', () => {
  const r = schedule([task('window', { handsSec: 30 })], crew(false), opts());
  assert.equal(r.assignments[0].staff, 'anh');
  assert.equal(r.assignments[0].penalized, true);
  assert.equal(r.assignments[0].handsSec, 42);
  // Cook work is never given to an absent Son.
  const cook = schedule([task('cook')], crew(false), opts({ crossCover: true }));
  assert.equal(cook.assignments[0].staff, 'anh');
  assert.equal(cook.assignments[0].penalized, false);
});

test('"any" tasks prefer Son so Anh stays on the cooking work', () => {
  assert.deepEqual(
    candidatesFor('any', crew(), { crossCover: false }).map((c) => c.staff.id),
    ['son', 'anh']
  );
  assert.deepEqual(
    candidatesFor('any', crew(false), { crossCover: false }).map((c) => c.staff.id),
    ['anh']
  );
  const c = crew();
  c.son.busyUntil = 999;
  assert.equal(schedule([task('any')], c, opts()).assignments[0].staff, 'anh');
});

test('penalizedHands never shortens a task and rounds up', () => {
  assert.equal(penalizedHands(10, 1.4), 14);
  assert.equal(penalizedHands(7, 1.4), 10);
  assert.equal(penalizedHands(10, 0.5), 10);
});

test('station gate: a task waits for a free unit while staff stay free for other work', () => {
  const claimed: string[] = [];
  const gate: StationGate<SchedTask> = {
    canClaim: (t) => t.station !== 'burner',
    claim: (t) => void claimed.push(t.key),
  };
  const r = schedule(
    [task('cook', { key: 'claypot', station: 'burner', since: 1 }), task('cook', { key: 'board', station: 'banh_mi_board', since: 2 })],
    crew(),
    opts(),
    gate
  );
  assert.deepEqual(r.blocked.map((b) => [b.task.key, b.reason]), [['claypot', { kind: 'station', station: 'burner' }]]);
  assert.deepEqual(claimed, ['board'], 'only assigned tasks claim a unit');
  assert.equal(r.assignments[0].staff, 'anh', 'Anh was not wasted on the blocked claypot');
});

test('staff on break cannot start work; a task that would run into a break waits', () => {
  const c = crew();
  addBreak(c.anh, { staff: 'anh', startSec: 120, durationSec: 300 });
  // 100 + 60 > 120: would cross the break start.
  const crossing = schedule([task('cook', { handsSec: 60 })], c, opts());
  assert.deepEqual(crossing.blocked[0].reason, { kind: 'staff_break', staff: 'anh' });
  // 100 + 20 <= 120 fits before the break.
  assert.equal(schedule([task('cook', { handsSec: 20 })], c, opts()).assignments.length, 1);

  // During the break nobody covers for Anh unless cross-cover is on.
  updateBreaks(c.anh, 120);
  assert.equal(c.anh.onBreak, true);
  assert.equal(c.anh.at, 'OFFSTAGE');
  const during = schedule([task('cook')], c, opts({ now: 130 }));
  assert.deepEqual(during.blocked[0].reason, { kind: 'staff_break', staff: 'anh' });
  const covered = schedule([task('cook')], c, opts({ now: 130, crossCover: true }));
  assert.equal(covered.assignments[0].staff, 'son');
});

test('staff breaks: start when idle, end after their full length, can be ended early', () => {
  const s = createStaff('son', true, [{ staff: 'son', startSec: 50, durationSec: 100 }, { staff: 'anh', startSec: 0, durationSec: 10 }], 'front');
  assert.equal(s.breaks.length, 1, 'only this person\'s breaks are kept');
  s.busyUntil = 80; // still working when the break is due
  assert.deepEqual(updateBreaks(s, 60), []);
  assert.equal(canStartTask(s, 60, 5), false);
  const started = updateBreaks(s, 80);
  assert.deepEqual(started, [{ staff: 'son', kind: 'started' }]);
  assert.equal(s.breaks[0].startSec, 80, 'a delayed break still lasts its full length');
  assert.deepEqual(updateBreaks(s, 179), []);
  assert.deepEqual(updateBreaks(s, 180), [{ staff: 'son', kind: 'ended' }]);
  assert.equal(s.at, 'SPOT_counter_staff');

  addBreak(s, { staff: 'son', startSec: 200, durationSec: 60 });
  updateBreaks(s, 200);
  assert.equal(endActiveBreak(s, 230), true);
  assert.deepEqual(updateBreaks(s, 230), [{ staff: 'son', kind: 'ended' }]);
  assert.equal(endActiveBreak(s, 300), false);
});

test('a person who is not in the scenario never starts a break or a task', () => {
  const s = createStaff('son', false, [{ staff: 'son', startSec: 0, durationSec: 60 }], 'front');
  assert.equal(s.at, 'OFFSTAGE');
  assert.deepEqual(updateBreaks(s, 10), []);
  assert.equal(canStartTask(s, 10, 5), false);
});
