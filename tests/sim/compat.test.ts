import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_REHEARSAL_INPUTS,
  formatLimitingResource,
  generateArrivalCohort,
  runLunchRushRehearsal,
} from '../../src/services/rehearsalEngine.ts';

const cohort = generateArrivalCohort(8, 10, 2026);

test('rehearsal engine keeps its API and is now backed by src/sim', () => {
  const run = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  assert.equal(run.simulated, true);
  assert.equal(run.totalTickets, 8);
  assert.equal(run.tickets.length, 8);
  assert.equal(run.servedCount + run.stockedOutCount, 8);
  assert.ok(run.longestWaitMin >= run.averageWaitMin);
  assert.equal(formatLimitingResource(run.firstLimitingResource).length > 0, true);
  assert.deepEqual(run.cohort.map((g) => g.guestIndex), cohort.map((g) => g.guestIndex));
});

test('rehearsal is deterministic', () => {
  const a = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  const b = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('a ticket never becomes ready before it started or before the guest arrived', () => {
  const run = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  for (const t of run.tickets) {
    assert.ok(t.startMin !== null && t.readyMin !== null && t.waitMin !== null);
    assert.ok(t.startMin! >= t.arrivalMin - 0.05);
    assert.ok(t.readyMin! > t.startMin!);
    assert.equal(t.withinQuoted, t.waitMin! <= t.quotedWindowMin);
  }
});

test('more burners and no break never lengthen the longest wait', () => {
  const base = runLunchRushRehearsal(DEFAULT_REHEARSAL_INPUTS, cohort);
  const better = runLunchRushRehearsal({ ...DEFAULT_REHEARSAL_INPUTS, burnerCount: 3, breakDurationMin: 0 }, cohort);
  assert.ok(better.longestWaitMin <= base.longestWaitMin);
});

test('the break window is reported as a limit when it delays Anh', () => {
  const cohortNow = generateArrivalCohort(8, 10, 2026);
  const withBreak = runLunchRushRehearsal({ ...DEFAULT_REHEARSAL_INPUTS, breakStartMin: 0, breakDurationMin: 6 }, cohortNow);
  assert.equal(withBreak.firstLimitingResource, 'break_window');
  assert.match(withBreak.bottleneckDetail, /break/);
});

test('prepared portions run out and are reported', () => {
  const run = runLunchRushRehearsal(
    { ...DEFAULT_REHEARSAL_INPUTS, preparedPortions: { baguettes: 0, claypotPortions: 0, porkPortions: 0, drinkPortions: 0 } },
    cohort
  );
  assert.equal(run.stockedOutCount, 8);
  assert.equal(run.servedCount, 0);
  assert.equal(run.longestWaitMin, 0);
  assert.equal(run.firstLimitingResource, 'prepared_portions');
  assert.ok(run.tickets.every((t) => t.stockedOut && t.limitingFactor === 'prepared_portions'));
});

test('a single guest with plenty of capacity has no limiting resource', () => {
  const one = generateArrivalCohort(1, 10, 2026).slice(0, 1);
  const run = runLunchRushRehearsal({ ...DEFAULT_REHEARSAL_INPUTS, breakDurationMin: 0, burnerCount: 3 }, one);
  assert.equal(run.firstLimitingResource, 'none');
  assert.match(run.bottleneckDetail, /smoothly/);
  assert.equal(run.withinQuotedCount, 1);
});

test('input portions are not mutated and remaining portions are reported', () => {
  const inputs = { ...DEFAULT_REHEARSAL_INPUTS, preparedPortions: { ...DEFAULT_REHEARSAL_INPUTS.preparedPortions } };
  const run = runLunchRushRehearsal(inputs, cohort);
  assert.deepEqual(inputs.preparedPortions, DEFAULT_REHEARSAL_INPUTS.preparedPortions);
  const used =
    inputs.preparedPortions.baguettes + inputs.preparedPortions.claypotPortions + inputs.preparedPortions.porkPortions + inputs.preparedPortions.drinkPortions;
  const left = run.remainingPortions;
  assert.ok(left.baguettes + left.claypotPortions + left.porkPortions + left.drinkPortions < used);
});
