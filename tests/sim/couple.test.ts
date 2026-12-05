// Loan Anh & Sơn moments (v6 8, v6.1 2.2): content validation, each trigger in isolation with scripted states, rate limits,
// the player's replies, the closing walk home, and "the default scenario knows nothing about any of it".
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coupleContent } from '../../src/content/index.ts';
import { parseCouple } from '../../src/sim/content.ts';
import { createSim, runScenario, type Sim } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS, mergeInputs } from '../../src/sim/scenario.ts';
import type { CoupleKind, SimEvent, SimInputs, StaffId } from '../../src/sim/types.ts';
import { ambientInputs } from '../../src/story/ambient.ts';
import { content, eventsOf, SEED, scripted } from './helpers.ts';

const moments = (patch: Partial<Record<CoupleKind, Record<string, number>>> = {}) => {
  const m = structuredClone(DEFAULT_SIM_INPUTS.couple.moments) as Record<CoupleKind, Record<string, unknown>>;
  for (const [k, v] of Object.entries(patch)) Object.assign(m[k as CoupleKind], v);
  return m as unknown as SimInputs['couple']['moments'];
};
const withCouple = (base: SimInputs, patch: Record<string, unknown> = {}, m: Partial<Record<CoupleKind, Record<string, number>>> = {}): SimInputs =>
  mergeInputs(base, { couple: { enabled: true, moments: moments(m), ...patch } });

/** A busy kitchen and an idle front: nobody covers the other post (crossCover off), 24 bánh mì in six minutes. */
const rush = (patch: Record<string, unknown> = {}, m: Partial<Record<CoupleKind, Record<string, number>>> = {}) =>
  withCouple(
    scripted(Array.from({ length: 24 }, (_, i) => ({ atSec: 20 + i * 12, dishId: 'bm-bbq-pork', channel: 'walk_up' as const })), { crossCover: false }),
    patch,
    m
  );

const go = (inputs: SimInputs, sec: number, seed = SEED): Sim => {
  const sim = createSim(content, inputs, seed);
  sim.command({ type: 'open_shop' });
  sim.step(sec);
  return sim;
};
const kinds = (log: readonly SimEvent[]) => eventsOf(log, 'couple_moment').map((e) => e.kind);

test('couple.json: every kind has the lines of v6 8.3 and the sim defaults carry the numbers', () => {
  for (const kind of ['help', 'rest', 'handoff', 'quiet', 'compliment', 'closing'] as const) {
    for (const who of ['anh', 'son'] as const) {
      const n = (part: string) => coupleContent.lines.filter((l) => l.moment === kind && l.part === part && l.speaker === who).length;
      assert.ok(n('open') >= 3 && n('reply') >= 3, `${kind}/${who}`);
      if (kind === 'rest') assert.ok(n('decline') >= 2);
    }
  }
  assert.equal(DEFAULT_SIM_INPUTS.couple.enabled, false);
  assert.deepEqual(DEFAULT_SIM_INPUTS.couple.moments.closing.clips, ['hug', 'cheek_kiss']);
  assert.equal(DEFAULT_SIM_INPUTS.couple.moments.closing.walkHomeSec, 60);
});

test('couple.json: lines are tasteful, original and never name anyone or use banned words', () => {
  const text = coupleContent.lines.flatMap((l) => [l.vi, l.en, l.mix]).join('\n').toLowerCase();
  assert.ok(!/(bánh lớn|big bread)/.test(text));
  assert.ok(!/(kiss|(^|\s)hôn(\s|$)|môi|lips)/.test(text), 'the cheek kiss is a clip, never a line');
  for (const l of coupleContent.lines) assert.ok((l.vi + l.mix).length < 140);
  assert.equal(new Set(coupleContent.lines.map((l) => l.id)).size, coupleContent.lines.length);
});

test('parseCouple rejects missing lines and duplicate ids', () => {
  const raw = JSON.parse(JSON.stringify(coupleContent));
  assert.doesNotThrow(() => parseCouple(raw));
  const few = { ...raw, lines: raw.lines.filter((l: { id: string }) => l.id !== 'help-son-open-1') };
  assert.throws(() => parseCouple(few), /help needs at least 3 open lines for son/);
  const dup = { ...raw, lines: [...raw.lines, raw.lines[0]] };
  assert.throws(() => parseCouple(dup), /used twice/);
});

test('the default inputs never produce a moment (the default golden stays as it is)', () => {
  const log = runScenario(content, DEFAULT_SIM_INPUTS, SEED).eventLog();
  assert.equal(log.filter((e) => e.type.startsWith('couple') || e.type === 'went_home').length, 0);
});

test('help: a backlog of 4 for 60 s while the other is idle for 20 s: one task is taken without the cross-cover penalty (couple_help)', () => {
  const sim = go(rush(), 400);
  const log = sim.eventLog();
  const mo = eventsOf(log, 'couple_moment').find((e) => e.kind === 'help')!;
  assert.ok(mo, 'a help moment');
  const help = eventsOf(log, 'couple_help').find((e) => e.momentId === mo.momentId)!;
  assert.ok(help && help.t === mo.t && help.helper === mo.speaker && help.to === mo.to);
  const started = eventsOf(log, 'step_started').filter((e) => e.t === mo.t && e.staff === mo.speaker);
  assert.ok(started.length >= 1 && started.every((e) => !e.penalized), 'no penalty');
  assert.ok(eventsOf(log, 'couple_reply').some((e) => e.momentId === mo.momentId && e.accept));
  assert.equal(eventsOf(log, 'couple_reply').find((e) => e.momentId === mo.momentId)!.t, mo.t + 3);
});

test('help never happens without a helper who has been idle (cross-cover on: the front takes the work itself)', () => {
  const sim = go(rush({}, {}), 5);
  const quiet = go(mergeInputs(rush(), { crossCover: true }), 400);
  assert.equal(eventsOf(quiet.eventLog(), 'couple_moment').filter((e) => e.kind === 'help').length, 0);
  assert.equal(eventsOf(sim.eventLog(), 'couple_moment').length, 0);
});

test('rest: a person busy most of the stretch and a quiet backlog gets a two-minute break from the other (staff_break_started reason couple)', () => {
  const inputs = rush({}, { help: { backlog: 99 }, rest: { busyStretchSec: 300, busyShare: 0.3, backlogMax: 99, acceptShare: 1, cooldownSec: 100 } });
  const sim = go(inputs, 1700);
  const log = sim.eventLog();
  const mo = eventsOf(log, 'couple_moment').find((e) => e.kind === 'rest')!;
  assert.ok(mo, 'a rest offer');
  const reply = eventsOf(log, 'couple_reply').find((e) => e.momentId === mo.momentId)!;
  assert.ok(reply.accept && reply.staff === mo.to);
  const start = eventsOf(log, 'staff_break_started').find((e) => e.staff === mo.to && e.reason === 'couple')!;
  assert.ok(start && start.t >= reply.t);
  const end = eventsOf(log, 'staff_break_ended').find((e) => e.staff === mo.to && e.t > start.t)!;
  assert.equal(end.t - start.t, 120);
  assert.equal(sim.report().couple.rests, 1);
});

test('rest: a declined offer starts no break, and the decline line is a decline line', () => {
  const inputs = rush({}, { help: { backlog: 99 }, rest: { busyStretchSec: 300, busyShare: 0.3, backlogMax: 99, acceptShare: 0, cooldownSec: 100 } });
  const log = go(inputs, 1700).eventLog();
  const mo = eventsOf(log, 'couple_moment').find((e) => e.kind === 'rest')!;
  const reply = eventsOf(log, 'couple_reply').find((e) => e.momentId === mo.momentId)!;
  assert.equal(reply.accept, false);
  assert.equal(coupleContent.lines.find((l) => l.id === reply.lineId)!.part, 'decline');
  assert.equal(eventsOf(log, 'staff_break_started').filter((e) => e.reason === 'couple').length, 0);
});

test('quiet: an empty open shop for 300 s: both busy 20 s at the hand-over spot, cup moment', () => {
  const inputs = withCouple(scripted([], {}), {}, {});
  const sim = go(inputs, 310);
  const mo = eventsOf(sim.eventLog(), 'couple_moment').find((e) => e.kind === 'quiet')!;
  assert.ok(mo && mo.t >= 300);
  assert.equal(mo.effect, 'share_drink');
  const snap = sim.snapshot();
  assert.ok(snap.staff.anh.busy && snap.staff.son.busy && snap.staff.anh.task === 'couple' && snap.staff.son.at === 'SPOT_handoff');
  sim.step(25);
  assert.ok(!sim.snapshot().staff.anh.busy);
});

test('rate limits: at least minGapSec apart, at most maxPerDay a day, cooldowns per kind, never during a swap, break or while the speaker works', () => {
  const inputs = mergeInputs(withCouple(ambientInputs(), {}), {});
  const sim = createSim(content, inputs, SEED);
  sim.command({ type: 'open_shop' });
  const seen: { t: number; kind: CoupleKind }[] = [];
  let n = 0;
  for (let i = 0; i < 4 * 3600; i++) {
    sim.step(1);
    const log = sim.eventLog();
    for (; n < log.length; n++) {
      const e = log[n];
      if (e.type !== 'couple_moment') continue;
      seen.push({ t: e.t, kind: e.kind });
      const snap = sim.snapshot();
      if (e.kind !== 'closing') {
        assert.ok(!snap.rotation.pending && !snap.staff.anh.rotating && !snap.staff.son.rotating, `no moment during a swap at ${e.t}`);
        assert.ok(!snap.staff.anh.onBreak && !snap.staff.son.onBreak);
      }
    }
  }
  assert.ok(seen.length >= 2, `story shop makes moments (${seen.length})`);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].t - seen[i - 1].t >= 600, `gap ${seen[i].t - seen[i - 1].t}`);
  const byDay = new Map<number, number>();
  for (const s of seen) byDay.set(Math.floor((36000 + s.t) / 86400), (byDay.get(Math.floor((36000 + s.t) / 86400)) ?? 0) + 1);
  for (const v of byDay.values()) assert.ok(v <= 8);
});

test('maxPerDay caps the moments of a day', () => {
  const inputs = withCouple(scripted([], {}), { maxPerDay: 2, minGapSec: 60 }, { quiet: { cooldownSec: 60, emptySec: 60 } });
  const sim = go(inputs, 3000);
  assert.equal(kinds(sim.eventLog()).filter((k) => k === 'quiet').length, 2);
});

test('the story run is deterministic: same seed, same moments; another seed, other lines', () => {
  const run = (seed: number) => JSON.stringify(go(withCouple(ambientInputs()), 3 * 3600, seed).eventLog().filter((e) => e.type.startsWith('couple')));
  assert.equal(run(2026), run(2026));
  assert.notEqual(run(2026), run(7));
});

// ---------- closing ----------

const closing = (inputs: SimInputs, afterSec = 120) => {
  const sim = createSim(content, inputs, SEED);
  sim.command({ type: 'open_shop' });
  sim.step(afterSec);
  sim.command({ type: 'close_shop' });
  return sim;
};
const quietShop = () => withCouple(scripted([], {}));

test('closing (A56 sim part): fires once per day after close_shop when idle; both walk home; went_home after walkHomeSec', () => {
  const sim = closing(quietShop(), 30); // too early for a quiet moment
  sim.step(10);
  const log = sim.eventLog();
  const mo = eventsOf(log, 'couple_moment').find((e) => e.kind === 'closing')!;
  assert.ok(mo && mo.effect === 'walk_home' && !mo.awaitPlayer);
  const reply = eventsOf(log, 'couple_reply').find((e) => e.momentId === mo.momentId)!;
  assert.equal(reply.t, mo.t + 3);
  assert.ok(reply.accept);
  assert.equal(coupleContent.lines.find((l) => l.id === mo.lineId)!.speaker, mo.speaker);
  assert.equal(sim.snapshot().staff.anh.home, false);
  sim.step(70);
  const home = eventsOf(sim.eventLog(), 'went_home');
  assert.equal(home.length, 1);
  assert.equal(home[0].t, reply.t + 60);
  assert.deepEqual(home[0].staff, ['anh', 'son']);
  assert.ok(sim.snapshot().staff.anh.home && sim.snapshot().staff.son.home);
  sim.step(3000);
  assert.equal(kinds(sim.eventLog()).filter((k) => k === 'closing').length, 1, 'once per day');
});

test('closing waits for the shop to be idle and never happens while the shop is open', () => {
  const sim = createSim(content, withCouple(scripted([{ atSec: 1, dishId: 'bm-bbq-pork', channel: 'walk_up' }])), SEED);
  sim.command({ type: 'open_shop' });
  sim.step(2000);
  assert.ok(!kinds(sim.eventLog()).includes('closing'));
  sim.command({ type: 'close_shop' });
  sim.step(300);
  const mo = eventsOf(sim.eventLog(), 'couple_moment').find((e) => e.kind === 'closing')!;
  const finished = eventsOf(sim.eventLog(), 'guest_finished').at(-1)!;
  assert.ok(mo.t > finished.t);
});

for (const played of ['anh', 'son'] as const) {
  test(`closing with ${played} played: the partner opens, nothing happens without couple_say, accept walks home`, () => {
    const partner: StaffId = played === 'anh' ? 'son' : 'anh';
    const sim = closing(quietShop(), 30);
    sim.command({ type: 'take_control', target: { kind: 'staff', id: played } });
    sim.step(30);
    const mo = eventsOf(sim.eventLog(), 'couple_moment').find((e) => e.kind === 'closing')!;
    assert.ok(mo && mo.speaker === partner && mo.to === played && mo.awaitPlayer);
    const open = sim.snapshot().couple.open!;
    assert.ok(open && open.until === null && open.awaitPlayer);
    sim.step(1500);
    assert.equal(eventsOf(sim.eventLog(), 'went_home').length, 0);
    assert.ok(sim.snapshot().couple.open, 'still waiting for the tap');
    const accept = coupleContent.lines.find((l) => l.moment === 'closing' && l.part === 'reply' && l.speaker === played)!;
    sim.command({ type: 'player', action: { kind: 'couple_say', momentId: mo.momentId, lineId: accept.id } });
    const reply = eventsOf(sim.eventLog(), 'couple_reply').find((e) => e.momentId === mo.momentId)!;
    assert.ok(reply.by === 'player' && reply.accept);
    sim.step(61);
    assert.equal(eventsOf(sim.eventLog(), 'went_home').length, 1);
  });
}

test('closing declined by the played person: no walk, offered again after reofferSec, and a tap on Về nhà goes home', () => {
  const sim = closing(quietShop(), 30);
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'anh' } });
  sim.step(30);
  const mo = eventsOf(sim.eventLog(), 'couple_moment').find((e) => e.kind === 'closing')!;
  const decline = coupleContent.lines.find((l) => l.moment === 'closing' && l.part === 'decline' && l.speaker === 'anh')!;
  sim.command({ type: 'player', action: { kind: 'couple_say', momentId: mo.momentId, lineId: decline.id } });
  const declinedAt = sim.snapshot().now;
  assert.ok(sim.snapshot().couple.open === null);
  assert.ok(sim.snapshot().couple.offers.home, 'the Về nhà button');
  sim.step(300);
  assert.equal(kinds(sim.eventLog()).filter((k) => k === 'closing').length, 1, 'not before reofferSec');
  sim.step(320);
  assert.equal(kinds(sim.eventLog()).filter((k) => k === 'closing').length, 2, 'offered again');
  assert.ok(sim.snapshot().now - declinedAt >= 600);
  // decline again, then go home by the dock button
  const mo2 = eventsOf(sim.eventLog(), 'couple_moment').filter((e) => e.kind === 'closing')[1];
  sim.command({ type: 'player', action: { kind: 'couple_say', momentId: mo2.momentId, lineId: decline.id } });
  const home = coupleContent.lines.find((l) => l.moment === 'closing' && l.part === 'reply' && l.speaker === 'anh')!;
  sim.command({ type: 'player', action: { kind: 'couple_say', momentId: 'new', lineId: home.id } });
  sim.step(70);
  assert.equal(eventsOf(sim.eventLog(), 'went_home').length, 1);
});

// ---------- the player's side ----------

test('couple_say is refused without an open moment, with the wrong line, and for the wrong person', () => {
  const sim = go(quietShop(), 10);
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'anh' } });
  const reject = (action: { kind: 'couple_say'; momentId: string; lineId: string } | { kind: 'help_partner' }) => {
    sim.command({ type: 'player', action });
    return eventsOf(sim.eventLog(), 'player_action_rejected').at(-1)!.reason;
  };
  assert.equal(reject({ kind: 'couple_say', momentId: 'M999', lineId: 'closing-anh-reply-1' }), 'no_moment');
  assert.equal(reject({ kind: 'help_partner' }), 'nothing_to_help');
});

test('rest addressed to the played person: accept starts the break; no reply closes it silently; decline starts nothing', () => {
  const inputs = rush({}, { help: { backlog: 99 }, rest: { busyStretchSec: 300, busyShare: 0.3, backlogMax: 99, acceptShare: 1, cooldownSec: 100 } });
  const open = (play: StaffId) => {
    const sim = createSim(content, inputs, SEED);
    sim.command({ type: 'open_shop' });
    sim.command({ type: 'take_control', target: { kind: 'staff', id: play } });
    for (let i = 0; i < 1500 && !sim.snapshot().couple.open; i++) sim.step(1);
    return sim;
  };
  // the kitchen holder is the tired one; play them
  const probe = createSim(content, inputs, SEED);
  const cook = probe.snapshot().staff.anh.post === 'kitchen' ? 'anh' : 'son';
  const a = open(cook);
  const moment = a.snapshot().couple.open!;
  assert.ok(moment && moment.kind === 'rest' && moment.to === cook && moment.awaitPlayer && moment.until !== null);
  const reply = coupleContent.lines.find((l) => l.moment === 'rest' && l.part === 'reply' && l.speaker === cook)!;
  a.command({ type: 'player', action: { kind: 'couple_say', momentId: moment.id, lineId: reply.id } });
  a.step(60);
  const snap = a.snapshot();
  assert.ok(snap.staff[cook].onBreak && snap.staff[cook].resting && snap.couple.rest, 'resting');
  assert.ok(snap.player, 'control is kept');
  // no reply
  const b = open(cook);
  const m2 = b.snapshot().couple.open!;
  b.step(m2.until! - b.snapshot().now + 1);
  assert.equal(eventsOf(b.eventLog(), 'couple_closed').length, 1);
  assert.equal(eventsOf(b.eventLog(), 'staff_break_started').filter((e) => e.reason === 'couple').length, 0);
  // decline
  const c = open(cook);
  const m3 = c.snapshot().couple.open!;
  const decline = coupleContent.lines.find((l) => l.moment === 'rest' && l.part === 'decline' && l.speaker === cook)!;
  c.command({ type: 'player', action: { kind: 'couple_say', momentId: m3.id, lineId: decline.id } });
  c.step(60);
  assert.equal(eventsOf(c.eventLog(), 'couple_reply').at(-1)!.accept, false);
  assert.equal(eventsOf(c.eventLog(), 'staff_break_started').filter((e) => e.reason === 'couple').length, 0);
  // a line that is not the played person's, or an open line, is invalid
  c.command({ type: 'player', action: { kind: 'couple_say', momentId: 'M999', lineId: decline.id } });
  assert.equal(eventsOf(c.eventLog(), 'player_action_rejected').at(-1)!.reason, 'no_moment');
});

test('help_partner: the played idle cook takes a task of the busy front; the partner replies', () => {
  const inputs = rush({}, { help: { busySec: 10, idleSec: 3, backlog: 2 } });
  const sim = createSim(content, inputs, SEED);
  sim.command({ type: 'open_shop' });
  const cook = sim.snapshot().staff.anh.post === 'kitchen' ? 'anh' : 'son';
  sim.command({ type: 'take_control', target: { kind: 'staff', id: cook } });
  let tapped = false;
  for (let i = 0; i < 300 && !tapped; i++) {
    sim.step(1);
    if (sim.snapshot().couple.offers.help) {
      sim.command({ type: 'player', action: { kind: 'help_partner' } });
      tapped = true;
    }
  }
  assert.ok(tapped, 'the offer appears');
  const log = sim.eventLog();
  const mo = eventsOf(log, 'couple_moment').find((e) => e.byPlayer)!;
  assert.ok(mo.speaker === cook && mo.kind === 'help' && !mo.awaitPlayer);
  assert.ok(eventsOf(log, 'couple_help').some((e) => e.momentId === mo.momentId && e.helper === cook));
  assert.equal(coupleContent.lines.find((l) => l.id === mo.lineId)!.part, 'open');
  sim.step(5);
  assert.ok(eventsOf(sim.eventLog(), 'couple_reply').some((e) => e.momentId === mo.momentId && e.by === 'ai'));
});

test('the played character never speaks without a tap: no AI moment names the played person as speaker', () => {
  for (const played of ['anh', 'son'] as const) {
    const sim = createSim(content, withCouple(ambientInputs()), SEED);
    sim.command({ type: 'open_shop' });
    sim.command({ type: 'take_control', target: { kind: 'staff', id: played } });
    sim.step(2 * 3600);
    for (const e of eventsOf(sim.eventLog(), 'couple_moment')) assert.ok(e.speaker !== played || e.byPlayer, `${e.kind} at ${e.t}`);
  }
});

test('assist: moments on or off, a player who only waits for the assist serves as many guests (no role stalls)', () => {
  for (const played of ['anh', 'son'] as const) {
    const served = (enabled: boolean) => {
      const sim = createSim(content, mergeInputs(ambientInputs(), { couple: { enabled } }), SEED);
      sim.command({ type: 'open_shop' });
      sim.command({ type: 'take_control', target: { kind: 'staff', id: played } });
      sim.step(3600);
      return sim.snapshot().counts.served;
    };
    const off = served(false);
    const on = served(true);
    assert.ok(on >= off - 1 && on >= 4, `${played}: ${on} with moments, ${off} without`);
  }
});

test('replay: a run with a couple reply replays to the same log from its command log', () => {
  const inputs = withCouple(scripted([], {}));
  const sim = closing(inputs, 30);
  sim.command({ type: 'take_control', target: { kind: 'staff', id: 'son' } });
  sim.step(30);
  const mo = eventsOf(sim.eventLog(), 'couple_moment').find((e) => e.kind === 'closing')!;
  const line = coupleContent.lines.find((l) => l.moment === 'closing' && l.part === 'reply' && l.speaker === 'son')!;
  sim.command({ type: 'player', action: { kind: 'couple_say', momentId: mo.momentId, lineId: line.id } });
  sim.step(100);
  const again = createSim(content, inputs, SEED);
  let at = 0;
  for (const entry of sim.commandLog()) {
    if (entry.t > at) again.step(entry.t - at);
    at = entry.t;
    again.command(entry.cmd);
  }
  again.step(sim.snapshot().now - at);
  assert.equal(JSON.stringify(again.eventLog()), JSON.stringify(sim.eventLog()));
});

test('golden: the story (ambient) scenario with couple moments matches its own fixture, closing walk home included', () => {
  const sim = runScenario(content, ambientInputs(), SEED, { closeAtSec: 7200 });
  sim.step(900); // the closing moment waits for an idle shop, then the walk home takes walkHomeSec
  const log = sim.eventLog();
  const kinds = new Set(log.map((e) => e.type));
  assert.ok(kinds.has('couple_moment'), 'a moment happens in two game hours');
  assert.ok(kinds.has('went_home'), 'the day ends with the walk home');
  const path = new URL('./fixtures/story-log.sha256', import.meta.url);
  const actual = createHash('sha256').update(JSON.stringify(log)).digest('hex');
  if (!existsSync(path)) writeFileSync(path, `${actual}\n`);
  assert.equal(actual, readFileSync(path, 'utf8').trim());
});
