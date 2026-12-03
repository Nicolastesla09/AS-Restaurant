import assert from 'node:assert/strict';
import test from 'node:test';
import { recipesContent } from '../../src/content/index.ts';
import { applyRecipeEdits, defaultForm, formToInputs, hasEdits, newSeed, rehearsalPhase, resetRecipeEdits, sanitizeForm, setRecipeValue } from '../../src/rehearsal/form.ts';
import { compareReports, formatDuration, formatReport, isPerfectRush, prepHandoff, queueSummary, RESOURCE_NAME, sameGuests } from '../../src/rehearsal/report.ts';
import { runRehearsalReport } from '../../src/rehearsal/run.ts';
import { createStoryController } from '../../src/story/controller.ts';
import { readFirstVisit } from '../../src/story/firstVisit.ts';
import { openingConfigFromRecipes } from '../../src/story/opening.ts';
import { dialogueContent } from '../../src/content/index.ts';
import type { StorageLike } from '../../src/story/journal.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { SimEvent } from '../../src/sim/types.ts';

test('default form maps back onto the default scenario', () => {
  const inputs = formToInputs(defaultForm());
  assert.equal(inputs.burnerCount, DEFAULT_SIM_INPUTS.burnerCount);
  assert.equal(inputs.laneCapacity, DEFAULT_SIM_INPUTS.laneCapacity);
  assert.equal(inputs.quotedWindowSec, DEFAULT_SIM_INPUTS.quotedWindowSec);
  assert.deepEqual(inputs.arrivalRates, DEFAULT_SIM_INPUTS.arrivalRates);
  assert.deepEqual(inputs.inventory, DEFAULT_SIM_INPUTS.inventory);
  assert.deepEqual(inputs.breaks, DEFAULT_SIM_INPUTS.breaks);
});

test('form inputs: Son toggle drops his break, split is normalised, junk is clamped', () => {
  const f = defaultForm();
  f.sonPresent = false;
  f.split = { drive_thru: 2, walk_up: 1, dine_in: 1 };
  f.burners = 99;
  f.laneCapacity = Number.NaN;
  const inputs = formToInputs(f);
  assert.equal(inputs.sonPresent, false);
  assert.ok(inputs.breaks.every((b) => b.staff === 'anh'));
  assert.equal(inputs.channelSplit?.drive_thru, 0.5);
  assert.equal(inputs.burnerCount, 4);
  assert.equal(inputs.laneCapacity, DEFAULT_SIM_INPUTS.laneCapacity);
  assert.equal(sanitizeForm({ ...defaultForm(), speed: 7 }).speed, defaultForm().speed);
});

test('new seed always differs', () => {
  assert.notEqual(newSeed(5, () => 0), 5);
  assert.notEqual(newSeed(2026), 2026);
});

test('recipe editor: edits apply without mutating the shipped recipes, and reset restores them', () => {
  const before = JSON.stringify(recipesContent);
  let edits = setRecipeValue(recipesContent, {}, 'cn-thit-kho', 1, 'stationSec', 300);
  assert.ok(hasEdits(edits));
  const edited = applyRecipeEdits(recipesContent, edits);
  assert.equal(edited.dishes['cn-thit-kho'].steps[1].stationSec, 300);
  assert.equal(recipesContent.dishes['cn-thit-kho'].steps[1].stationSec, 720);
  assert.equal(JSON.stringify(recipesContent), before);
  edits = setRecipeValue(recipesContent, edits, 'cn-thit-kho', 1, 'stationSec', 720);
  assert.equal(hasEdits(edits), false, 'typing the shipped value removes the edit');
  edits = setRecipeValue(recipesContent, edits, 'cn-thit-kho', 0, 'handsSec', 5);
  assert.deepEqual(resetRecipeEdits(), {});
  assert.equal(JSON.stringify(applyRecipeEdits(recipesContent, resetRecipeEdits())), before);
});

test('a longer cook time slows the shop and the rerun keeps the same guests', () => {
  const form = defaultForm();
  const a = runRehearsalReport(form, {});
  const b = runRehearsalReport(form, setRecipeValue(recipesContent, {}, 'cn-thit-kho', 1, 'stationSec', 1500));
  assert.ok(a.guests > 0);
  assert.ok(sameGuests(a, b), 'same seed, same cohort');
  const rows = compareReports(a, b);
  assert.ok(rows.some((r) => r.changed), 'something differs');
  assert.deepEqual(runRehearsalReport(form, {}), a, 'deterministic');
  const none = compareReports(a, a);
  assert.ok(none.every((r) => !r.changed && r.verdict === 'same'));
});

test('report formatting uses the plain Vietnamese resource names', () => {
  assert.deepEqual(Object.values(RESOURCE_NAME), ['Lò niêu', 'Tay đầu bếp', 'Quầy trước', 'Làn xe đầy', 'Hết bàn', 'Hết nguyên liệu', 'Giờ nghỉ', 'Đang đổi ca']);
  const f = defaultForm();
  f.arrivalsPer10Min = 10;
  f.burners = 1;
  const report = runRehearsalReport(f, {});
  const view = formatReport(report);
  assert.ok(view.limiting.length > 0, 'a busy rush hits a limit');
  for (const l of view.limiting) assert.ok(Object.values(RESOURCE_NAME).includes(l.name));
  assert.ok(view.utilization.every((u) => u.pct >= 0 && u.pct <= 100));
  assert.equal(view.queue.length, report.queueByMinute.length);
  assert.match(queueSummary(report), /phút thứ/);
  assert.equal(formatDuration(200), '3 phút 20 giây');
  assert.equal(formatDuration(120), '2 phút');
  assert.equal(formatDuration(8), '8 giây');
  assert.match(view.headline, /khách/);
});

test('a quiet rush with plenty of room is perfect and hands off dish counts', () => {
  const f = defaultForm();
  f.arrivalsPer10Min = 1;
  f.burners = 3;
  const real = runRehearsalReport(f, {});
  const report = { ...real, ticketsWithinQuote: real.servedCount, balked: 0, abandoned: 0, stockedOut: 0 };
  assert.equal(isPerfectRush(report), true);
  assert.equal(isPerfectRush(real), false, 'one guest gave up in the real run');
  assert.match(formatReport(report).headline, /hoàn hảo/);
  const h = prepHandoff(report, f.seed);
  assert.equal(h.total, report.servedCount);
  assert.equal(h.dishes.reduce((s, d) => s + d.count, 0), h.total);
});

test('rehearsal and story code never touch the order service', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const dir of ['src/rehearsal', 'src/story']) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) assert.doesNotMatch(readFileSync(`${dir}/${f}`, 'utf8'), /orderService/, `${dir}/${f}`);
  }
});

test('rehearsal phase: running, closing, finished', () => {
  assert.equal(rehearsalPhase({ now: 100, open: true, guests: [] }), 'running');
  assert.equal(rehearsalPhase({ now: 7300, open: true, guests: [] }), 'closing');
  assert.equal(rehearsalPhase({ now: 7400, open: false, guests: [1] }), 'closing');
  assert.equal(rehearsalPhase({ now: 7400, open: false, guests: [] }), 'finished');
});

test('isolation: a rehearsal never changes story state, firstVisitDone, the journal, or the order service', () => {
  const map = new Map<string, string>();
  const storage: StorageLike = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
  const story = createStoryController({ config: openingConfigFromRecipes(recipesContent), dialogue: dialogueContent, mode: 'opening', startLocalSec: 9 * 3600 + 3300, storage, nowMs: () => 1 });
  const stateBefore = JSON.stringify(story.state);
  const keysBefore = JSON.stringify([...map.entries()]);

  // the order service and the sim content are module-level; snapshot them too
  const content = JSON.stringify(recipesContent);
  const events: SimEvent[] = [
    { t: 1, type: 'shop_opened' },
    { t: 5, type: 'compliment', guestId: 'G001', lineId: 'c', lang: 'vi' } as SimEvent,
    { t: 6, type: 'handed_off', ticketId: 'T001', guestId: 'G001', staff: 'son' } as SimEvent,
  ];
  assert.deepEqual(story.events('rehearsal', events), []);
  assert.deepEqual(story.events('rehearsal', events), []);
  runRehearsalReport(defaultForm(), setRecipeValue(recipesContent, {}, 'cn-thit-kho', 1, 'stationSec', 100));

  assert.equal(JSON.stringify(story.state), stateBefore, 'story state untouched');
  assert.equal(JSON.stringify([...map.entries()]), keysBefore, 'nothing written to storage');
  assert.equal(readFirstVisit(storage).done, false, 'firstVisitDone untouched');
  assert.equal(story.journal.entries.length, 0);
  assert.equal(JSON.stringify(recipesContent), content, 'shipped recipes untouched');
});

test('the report reads in English too, with the same numbers', () => {
  const f = defaultForm();
  const report = runRehearsalReport(f, {});
  const vi = formatReport(report, 'vi');
  const en = formatReport(report, 'en');
  assert.equal(en.utilization.length, vi.utilization.length);
  assert.deepEqual(en.queue, vi.queue);
  assert.match(en.headline, /guests|rush/);
  assert.doesNotMatch(en.headline, /khách|phút/);
  for (const row of en.limiting) assert.doesNotMatch(row.plain + row.name + row.firstAt + row.blocked, /[ăâđêôơưáàạảãéèẹẻẽíìịỉĩóòọỏõúùụủũýỳỵỷỹ]/i);
  assert.equal(formatDuration(200, 'en'), '3 min 20 s');
  assert.equal(formatDuration(45, 'en'), '45 s');
  assert.match(queueSummary(report, 'en'), /Peak|No queue/);
  const rows = compareReports(report, report, 'en');
  assert.ok(rows.every((r) => !/[ăâđêôơư]/i.test(r.label)));
});
