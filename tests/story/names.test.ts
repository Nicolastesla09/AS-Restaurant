// Display names come from staff.json: no string table may show "Anh" alone as a person's name (v5 section 2).
import assert from 'node:assert/strict';
import test from 'node:test';
import { staffAddress, staffContent, staffName } from '../../src/content/index.ts';
import { describeEvent } from '../../src/components/Simulator/activityLog.ts';
import { HUD_TEXT } from '../../src/components/Simulator/Hud/text.ts';
import { RESOURCE_NAME, RESOURCE_NAME_EN, RESOURCE_PLAIN, RESOURCE_PLAIN_EN, formatReport } from '../../src/rehearsal/report.ts';
import { defaultForm } from '../../src/rehearsal/form.ts';
import { runRehearsalReport } from '../../src/rehearsal/run.ts';
import type { SimEvent } from '../../src/sim/types.ts';

/** "Anh" used as a name: not preceded by "Loan " and not part of the pronoun form "Anh/chị". */
const BARE_ANH = /(?<!Loan )\bAnh\b(?!\/chị)/;

function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (typeof v === 'function') out.push(String((v as (...a: string[]) => unknown)('X')));
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
}

test('names: staff.json is the source of display names and addresses', () => {
  assert.equal(staffName('anh'), 'Loan Anh');
  assert.equal(staffName('son'), 'Sơn');
  assert.equal(staffAddress('anh', 'vi'), 'chị Loan Anh');
  assert.equal(staffContent.staff.anh.owner, true);
});

test('no HUD string, activity-log line or report string shows "Anh" alone as a name', () => {
  const all: string[] = [...strings(HUD_TEXT.vi), ...strings(HUD_TEXT.en), ...strings(RESOURCE_NAME), ...strings(RESOURCE_NAME_EN), ...strings(RESOURCE_PLAIN), ...strings(RESOURCE_PLAIN_EN)];
  const events: SimEvent[] = [
    { t: 1, type: 'staff_break_started', staff: 'anh' },
    { t: 1, type: 'staff_break_ended', staff: 'anh' },
    { t: 1, type: 'rotation_requested', reason: 'interval' },
    { t: 1, type: 'rotation_requested', reason: 'command' },
    { t: 1, type: 'rotation_deferred', untilSec: 5 },
    { t: 1, type: 'rotation_skipped', reason: 'break' },
    { t: 1, type: 'rotation_skipped', reason: 'absent' },
    { t: 1, type: 'rotation_skipped', reason: 'closed' },
    { t: 1, type: 'staff_rotated', posts: { anh: 'front', son: 'kitchen' }, reason: 'interval' },
    { t: 1, type: 'staff_rotated', posts: { anh: 'kitchen', son: 'front' }, reason: 'queue' },
  ];
  for (const lang of ['vi', 'en'] as const) for (const e of events) all.push(describeEvent(e, lang, () => undefined) ?? '');
  const f = defaultForm();
  const report = runRehearsalReport(f, {});
  for (const lang of ['vi', 'en'] as const) {
    const view = formatReport(report, lang);
    all.push(...strings(view));
  }
  for (const text of all) assert.doesNotMatch(text, BARE_ANH, text);
  assert.ok(all.some((t) => t.includes('Loan Anh')), 'the full name is used');
  // the scanner itself catches a bare name and lets the pronoun through
  assert.match('Anh nấu', BARE_ANH);
  assert.doesNotMatch('Loan Anh nấu, Anh/chị dùng gì', BARE_ANH);
});

test('the swap log line names who takes which post and the role from roles.json', () => {
  const swap: SimEvent = { t: 1, type: 'staff_rotated', posts: { anh: 'front', son: 'kitchen' }, reason: 'interval' };
  assert.equal(describeEvent(swap, 'vi', () => undefined), 'Đổi ca: Sơn vào bếp, chị Loan Anh ra quầy (Chủ quán).');
  assert.equal(describeEvent(swap, 'en', () => undefined), 'Shift swap: Sơn takes the kitchen, Loan Anh takes the front (Owner).');
  const back: SimEvent = { t: 1, type: 'staff_rotated', posts: { anh: 'kitchen', son: 'front' }, reason: 'interval' };
  assert.equal(describeEvent(back, 'vi', () => undefined), 'Đổi ca: Loan Anh vào bếp, Sơn ra quầy (Thu ngân).');
});
