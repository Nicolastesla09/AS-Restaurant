import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueContent } from '../../src/content/index.ts';
import { BUBBLE_FADE_MS, BubbleQueue, bubbleTtlMs, fillLine, MAX_BUBBLES, pickLine, type BubbleSpec } from '../../src/diorama/feedback/bubbles.ts';
import { EMOTE_POP_MS, reactionEmote, showsWaitEmote, waitEmote } from '../../src/diorama/feedback/emotes.ts';
import { dishIconSvg, EMOTE_SVG } from '../../src/diorama/feedback/icons.ts';
import { dishNameFor } from '../../src/diorama/feedback/text.ts';
import { hitTest } from '../../src/diorama/shopFx.ts';

const spec = (n: number, anchor = `G${n}`, text = 'Ngon quá!'): BubbleSpec => ({ id: `b${n}`, anchor, text, lang: 'vi', kind: 'order', speaker: anchor });

test('bubbles: never more than four visible; the oldest fades first', () => {
  const q = new BubbleQueue();
  for (let i = 1; i <= 4; i++) assert.deepEqual(q.add(spec(i), i * 10), []);
  assert.equal(q.visible.length, MAX_BUBBLES);
  assert.deepEqual(q.add(spec(5), 100), ['b1'], 'the fifth bubble makes the oldest fade');
  assert.equal(q.visible.length, MAX_BUBBLES);
  assert.deepEqual(q.visible.map((b) => b.spec.id), ['b2', 'b3', 'b4', 'b5']);
  // the fading one is removed after the fade time
  assert.deepEqual(q.tick(100 + BUBBLE_FADE_MS - 1).removed, []);
  assert.deepEqual(q.tick(100 + BUBBLE_FADE_MS).removed, ['b1']);
  for (let i = 6; i < 40; i++) {
    q.add(spec(i), 1000 + i);
    assert.ok(q.visible.length <= MAX_BUBBLES);
  }
});

test('bubbles: one speaker has one bubble; bubbles expire after a time that depends on the text length', () => {
  const q = new BubbleQueue();
  q.add(spec(1, 'son', 'Hi!'), 0);
  assert.deepEqual(q.add(spec(2, 'son', 'Xong rồi!'), 50), ['b1'], 'the same speaker replaces their older bubble');
  assert.deepEqual(q.visible.map((b) => b.spec.id), ['b2']);
  const ttl = bubbleTtlMs('Xong rồi!');
  assert.ok(ttl >= 2200 && bubbleTtlMs('x'.repeat(200)) === 7000);
  assert.deepEqual(q.tick(50 + ttl).fading, ['b2']);
  assert.equal(q.visible.length, 0);
  q.tick(50 + ttl + BUBBLE_FADE_MS);
  assert.equal(q.all.filter((b) => b.spec.id === 'b2').length, 0, 'the faded bubble is gone');
});

test('dialogue: lines are picked in the guest language, order lines carry the dish, compliments come from content', () => {
  const lines = dialogueContent.lines;
  const rolls = [0, 0.5, 0.999];
  for (const lang of ['vi', 'en', 'mix'] as const) {
    for (const r of rolls) {
      const l = pickLine(lines, 'order', lang, r)!;
      assert.equal(l.lang, lang);
      assert.ok(l.text.includes('{dish}'));
    }
  }
  assert.equal(pickLine(lines, 'no-such-trigger', 'vi', 0), null);
  assert.equal(pickLine([{ id: 'x', lang: 'en', text: 'Hi', trigger: 't' }], 't', 'vi', 0.3)!.id, 'x', 'falls back to any language');
  assert.equal(fillLine('Cho mình {dish} nha!', 'Cơm Niêu Thịt Kho Trứng'), 'Cho mình Cơm Niêu Thịt Kho Trứng nha!');
  assert.notEqual(dishNameFor('cn-thit-kho', 'vi'), dishNameFor('cn-thit-kho', 'en'));
  const compliments = lines.filter((l) => l.trigger === 'compliment');
  assert.ok(compliments.length >= 20, 'plan 4.5: at least 20 compliments');
  for (const lang of ['vi', 'en', 'mix'] as const) assert.ok(compliments.some((l) => l.lang === lang));
  assert.ok(lines.length >= 50);
});

test('emotes: patience goes note, clock, sweat, puff; reactions are heart, star, thumbs or a dot; pop is 250 ms', () => {
  assert.deepEqual([1, 0.8, 0.6, 0.5, 0.3, 0.2, 0.05].map(waitEmote), ['note', 'note', 'clock', 'clock', 'sweat', 'puff', 'puff']);
  let prevRank = -1;
  const rank = { note: 0, clock: 1, sweat: 2, puff: 3 } as const;
  for (let p = 1; p >= 0; p -= 0.01) {
    const r = rank[waitEmote(p) as keyof typeof rank];
    assert.ok(r >= prevRank, 'only ever gets worse as patience drops');
    prevRank = r;
  }
  assert.deepEqual([100, 95, 90, 85, 70, 60, 59, 0].map(reactionEmote), ['heart', 'heart', 'star', 'star', 'thumbs', 'thumbs', 'dot', 'dot']);
  assert.equal(EMOTE_POP_MS, 250);
  assert.ok(showsWaitEmote('waiting_food') && showsWaitEmote('waiting_order') && !showsWaitEmote('eating') && !showsWaitEmote('ordering'));
  for (const k of Object.keys(EMOTE_SVG)) assert.ok(EMOTE_SVG[k as keyof typeof EMOTE_SVG].startsWith('<svg'));
  assert.notEqual(dishIconSvg('cn-thit-kho'), dishIconSvg('bm-bbq-pork'));
  assert.notEqual(dishIconSvg('ref-ca-phe-sua-da'), dishIconSvg('bm-bbq-pork'));
});

test('hot spots: the nearest one within the tap radius wins, and a tap far from everything hits nothing', () => {
  const project = (p: { x: number; y: number; z: number }) => ({ x: p.x * 10, y: p.z * 10 });
  const spots = [
    { id: 'sign' as const, points: [{ x: 10, y: 0, z: 10 }] },
    { id: 'pot' as const, points: [{ x: 12, y: 0, z: 10 }, { x: 30, y: 0, z: 30 }] },
  ];
  assert.equal(hitTest(spots, project, 101, 101, 30), 'sign');
  assert.equal(hitTest(spots, project, 119, 100, 30), 'pot');
  assert.equal(hitTest(spots, project, 310, 290, 30), 'pot', 'any of a spot’s points counts');
  assert.equal(hitTest(spots, project, 200, 200, 30), null);
  assert.equal(hitTest(spots, () => null, 100, 100, 30), null, 'points behind the camera never hit');
});
