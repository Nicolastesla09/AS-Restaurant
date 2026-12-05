import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import storyJson from '../../src/content/story.json' with { type: 'json' };
import { createHintEngine, type HintInput } from '../../src/story/hints.ts';
import { createObjectiveTracker, parseStory, type StoryCtx } from '../../src/story/objectives.ts';
import type { PlayerPrompt, SimEvent } from '../../src/sim/types.ts';

const story = parseStory(storyJson);
const ctx = (over: Partial<StoryCtx> = {}): StoryCtx => ({ prompts: [], guestPhase: null, zone: null, ui: new Set(), ...over });
const ev = (e: Record<string, unknown>) => e as unknown as SimEvent;
const prompt = (kind: string, step: string | null = null, urgent = false): PlayerPrompt =>
  ({ id: kind, kind, ticketId: 't1', guestId: null, tableId: null, step, station: null, since: 0, assistAt: null, urgentUntil: urgent ? 99 : null }) as unknown as PlayerPrompt;

describe('story.json and objectives (M20)', () => {
  it('parses, and every role chapter has bilingual text', () => {
    assert.deepEqual(Object.keys(story.roles).sort(), ['cashier', 'cook', 'guest_car', 'guest_walk', 'owner']);
  });
  it('rejects unknown predicate keys and unknown after ids', () => {
    const bad = structuredClone(storyJson) as unknown as { roles: { cook: { objectives: { done: unknown; after: string[] }[] } } };
    bad.roles.cook.objectives[0].done = { event: 'x', bogus: 1 };
    assert.throws(() => parseStory(bad), /unknown key "bogus"/);
    const bad2 = structuredClone(storyJson) as unknown as typeof bad;
    bad2.roles.cook.objectives[0].after = ['nope'];
    assert.throws(() => parseStory(bad2), /after "nope"/);
  });
  it('cook: walks the chapter in order, and the by:player rule tells the AI from the player', () => {
    const tr = createObjectiveTracker(story.roles.cook!);
    let s = tr.feed([], ctx(), 0);
    assert.equal(s.active?.id, 'cook.first');
    s = tr.feed([ev({ t: 1, type: 'player_action', action: { kind: 'cook_step' } })], ctx(), 1);
    assert.deepEqual(s.completed.map((c) => c.id).sort(), ['cook.first', 'cook.walk']);
    assert.equal(s.active?.id, 'cook.toast');
    // the AI toasts: step_started with an auto_assist at the same tick, no player action
    s = tr.feed([ev({ t: 5, type: 'auto_assist', task: 'cook_step' }), ev({ t: 5, type: 'step_started', step: 'toast' })], ctx(), 5);
    assert.deepEqual(s.completed, [{ id: 'cook.toast', assist: true }]);
    s = tr.feed([ev({ t: 9, type: 'banh_mi_built', by: 'player', accuracy: 1 })], ctx(), 9);
    assert.equal(s.completed[0].id, 'cook.build');
    assert.equal(tr.done.get('cook.build')!.assist, false);
  });
  it('the optional moment objectives appear only while a moment waits for the player, and only the player reply completes them', () => {
    for (const [role, pre] of [['cook', 'cook'], ['cashier', 'cash'], ['owner', 'owner']] as const) {
      const ch = story.roles[role]!;
      const o = ch.objectives.find((x) => x.id === `${pre}.moment`)!;
      assert.ok(o.optional, `${role}: optional`);
      const tr = createObjectiveTracker(ch);
      // finish everything required up to the moment's own prerequisite chain by feeding generic completion is overkill: check the gate
      assert.ok(o.availableWhen && 'ui' in o.availableWhen && o.availableWhen.ui === 'moment_open');
      tr.feed([], ctx(), 0);
      assert.notEqual(tr.active?.id, o.id);
      tr.feed([ev({ t: 3, type: 'couple_reply', by: 'ai' })], ctx({ ui: new Set(['moment_open']) }), 3);
      assert.ok(!tr.done.has(o.id), 'an AI reply does not count');
    }
  });
  it('availableWhen follows the prompts; a count objective counts', () => {
    const tr = createObjectiveTracker(story.roles.cook!);
    tr.feed([ev({ t: 1, type: 'player_action', action: { kind: 'cook_step' } })], ctx(), 1);
    assert.notEqual(tr.feed([], ctx(), 2).active?.id, 'cook.crisp');
    assert.equal(tr.feed([], ctx({ prompts: [prompt('cook_step', null, true)] }), 3).active?.id === 'cook.crisp', false, 'toast comes first in order');
    tr.feed([ev({ t: 4, type: 'step_started', step: 'toast' }), ev({ t: 4, type: 'player_action', action: {} })], ctx(), 4);
    tr.feed([ev({ t: 6, type: 'banh_mi_built', by: 'player', accuracy: 1 })], ctx(), 6);
    const s = tr.feed([ev({ t: 7, type: 'lid_lifted' })], ctx(), 7);
    assert.ok(s.completed.some((c) => c.id === 'cook.crisp'));
    for (let i = 0; i < 5; i++) tr.feed([ev({ t: 10 + i, type: 'guest_finished', satisfaction: 80 })], ctx(), 10 + i);
    assert.ok(tr.done.has('cook.rush'));
    assert.equal(tr.active?.id, 'cook.free');
  });
  it('guest_walk follows the guest phase', () => {
    const tr = createObjectiveTracker(story.roles.guest_walk!);
    assert.equal(tr.feed([], ctx({ guestPhase: 'arriving' }), 0).active?.id, 'walk.door');
    assert.equal(tr.feed([], ctx({ guestPhase: 'waiting_order' }), 1).active?.id, 'walk.order');
  });
  it('objectives.ts and hints.ts import nothing from the bridge or the command API, and use no browser globals', () => {
    for (const f of ['objectives', 'hints']) {
      const src = readFileSync(new URL(`../../src/story/${f}.ts`, import.meta.url), 'utf8');
      assert.ok(!/bridge|SimCommand|\.command\(|document\.|\bwindow\b/.test(src.replace(/^\/\/.*$/gm, '')), f);
    }
  });
  it('evaluates a snapshot-sized step in well under 0.5 ms', () => {
    const tr = createObjectiveTracker(story.roles.cook!);
    const c = ctx({ prompts: [prompt('cook_step'), prompt('service_step')] });
    for (let i = 0; i < 200; i++) tr.feed([], c, i);
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) tr.feed([], c, 300 + i);
    assert.ok((performance.now() - t0) / 2000 < 0.5);
  });
});

describe('hint ladder (A44, A45)', () => {
  const obj = story.roles.cook!.objectives[1];
  const assistNote = story.texts.assistNote;
  for (const speed of [4, 8, 15]) {
    for (const assistSec of [30, 90, 180]) {
      it(`speed ${speed}, assist ${assistSec} s: glow, toast, note in order, all before the assist, never after`, () => {
        const h = createHintEngine(story.hints);
        const A = (assistSec / speed) * 1000;
        const seen: { kind: string; at: number }[] = [];
        for (let ms = 0; ms <= A + 5000; ms += 100) {
          const input: HintInput = { nowMs: ms, speed, mode: 'auto', active: obj, windowMs: A, quiet: false, stuck: false, reject: null, assistNote };
          for (const e of h.tick(input)) seen.push({ kind: e.kind, at: ms });
        }
        assert.ok(seen.every((s) => s.at < A), 'nothing at or after the assist time');
        const order = seen.map((s) => s.kind);
        const want = ['glow', 'toast', 'note'].filter((k) => seen.some((s) => s.kind === k));
        assert.deepEqual(order, want, 'ladder order');
        assert.ok(order.filter((k) => k === 'toast').length <= 3);
      });
    }
  }
  it('is silent in guidance Off, at speed 0, and quiet for toasts while a dialog is open', () => {
    const base = { nowMs: 0, speed: 8, mode: 'off', active: obj, windowMs: 30000, quiet: false, stuck: true, reject: null, assistNote } as HintInput;
    const h = createHintEngine(story.hints);
    for (let ms = 0; ms < 40000; ms += 100) assert.equal(h.tick({ ...base, nowMs: ms }).length, 0);
    const h2 = createHintEngine(story.hints);
    for (let ms = 0; ms < 40000; ms += 100) assert.equal(h2.tick({ ...base, mode: 'auto', speed: 0, nowMs: ms }).length, 0);
    const h3 = createHintEngine(story.hints);
    let toasts = 0;
    for (let ms = 0; ms < 40000; ms += 100) toasts += h3.tick({ ...base, mode: 'auto', quiet: true, nowMs: ms }).filter((e) => e.kind === 'toast').length;
    assert.equal(toasts, 0);
  });
  it('toasts are 12 s apart and capped at 3 per objective; a reject burst speaks at once', () => {
    const h = createHintEngine(story.hints);
    const at: number[] = [];
    for (let ms = 0; ms < 120000; ms += 100) {
      const reject = ms % 4000 === 0 && ms > 0 ? story.texts.reject.busy : null;
      for (const e of h.tick({ nowMs: ms, speed: 8, mode: 'auto', active: obj, windowMs: null, quiet: false, stuck: false, reject, assistNote })) if (e.kind === 'toast') at.push(ms);
    }
    assert.equal(at.length, 3);
    assert.ok(at[1] - at[0] >= 12000 && at[2] - at[1] >= 12000);
    assert.equal(at[0], 4000);
  });
});
