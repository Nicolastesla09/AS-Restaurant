import assert from 'node:assert/strict';
import test from 'node:test';
import { banhMiContent, dialogueContent } from '../../src/content/index.ts';
import { createDirector } from '../../src/diorama/director.ts';
import type { BubbleSpec } from '../../src/diorama/feedback/bubbles.ts';
import { createVisualRng } from '../../src/diorama/visualRng.ts';
import type { SimEvent } from '../../src/sim/types.ts';

const noop = new Proxy({}, { get: () => () => undefined }) as never;

function setup(reduced = true) {
  const bubbles: BubbleSpec[] = [];
  let now = 0;
  const d = createDirector({
    feedback: noop,
    fx: noop,
    dialogue: dialogueContent,
    banhmi: banhMiContent,
    rng: createVisualRng(7),
    nowMs: () => now,
    reduced: () => reduced,
    session: () => 'rehearsal',
    mistOn: () => false,
    staffName: (id) => id,
    onBubble: (b) => bubbles.push(b),
  });
  return { d, bubbles, tick: (ms: number) => (now += ms) };
}

const arrive = (guestId: string, channel: 'dine_in' | 'walk_up' | 'drive_thru', language: 'vi' | 'en' | 'mix' = 'vi'): SimEvent =>
  ({ t: 0, type: 'guest_arrived', guestId, archetype: 'cyclist', language, channel, dishId: 'bm-saigon-classic', partySize: 1 }) as unknown as SimEvent;

test('director: a counter order gets the guest line then the cashier confirmation with dish and price', () => {
  const { d, bubbles } = setup(true);
  d.onEvents([arrive('G1', 'dine_in'), { t: 1, type: 'order_placed', ticketId: 'T1', guestId: 'G1', dishId: 'bm-saigon-classic' } as SimEvent]);
  assert.ok(bubbles.length >= 2);
  assert.equal(bubbles[0].speaker, 'G1');
  assert.ok(/Saigon|Đặc Biệt/.test(bubbles[0].text));
  const confirm = bubbles.find((b) => b.speaker !== 'G1');
  assert.ok(confirm);
  assert.ok(!confirm.text.includes('{'), 'no unfilled placeholders');
});

test('director: seating, delivery and table checks each say a dining line', () => {
  const { d, bubbles } = setup(true);
  d.onEvents([arrive('G2', 'dine_in', 'en')]);
  d.onEvents([{ t: 5, type: 'guest_seated', guestId: 'G2', seatIds: ['SEAT_T7_1'], tableId: 'T7', area: 'indoor' } as SimEvent]);
  d.onEvents([{ t: 9, type: 'handed_off', ticketId: 'T2', guestId: 'G2', staff: 'son' } as SimEvent]);
  d.onEvents([{ t: 99, type: 'table_checked', tableId: 'T7', guestId: 'G2', staff: 'son' } as SimEvent]);
  const triggers = ['seat_offer', 'food_delivered', 'check_table', 'check_reply'];
  for (const t of triggers) {
    const texts = dialogueContent.lines.filter((l) => l.trigger === t).map((l) => l.text);
    assert.ok(bubbles.some((b) => texts.includes(b.text)), t);
  }
});

test('director: with motion on, the follow-up lines wait for a later snapshot', () => {
  const { d, bubbles, tick } = setup(false);
  d.onEvents([arrive('G3', 'walk_up'), { t: 1, type: 'order_placed', ticketId: 'T3', guestId: 'G3', dishId: 'bm-saigon-classic' } as SimEvent]);
  assert.equal(bubbles.length, 1);
  tick(3000);
  d.onSnapshot({ guests: [], staff: { anh: { post: 'kitchen', rotating: false }, son: { post: 'front', rotating: false } }, burners: { busy: 0, held: 0, total: 2 }, tickets: [], open: true } as never);
  assert.ok(bubbles.length >= 2);
});

// ---------- M18: v6 lines (A34 at the director level) ----------

import { defaultSpec } from '../../src/sim/banhmi.ts';

const orderWith = (extra: Record<string, unknown>): SimEvent => ({ t: 1, type: 'order_placed', ticketId: 'T1', guestId: 'G1', dishId: 'bm-bbq-pork', ...extra }) as unknown as SimEvent;
const spec = { ...defaultSpec('thit_nuong', banhMiContent), bread: 'big' as const, chili: 2 as const };

test('director: a bánh mì with preferences names them, the large loaf as "ổ lớn" / "large loaf", and a drink is a second line', () => {
  const vi = setup(true);
  vi.d.onEvents([arrive('G1', 'walk_up', 'vi'), orderWith({ spec, drinkId: 'g-tra-da', companionId: 'T2', priceUsd: 14 })]);
  const first = vi.bubbles[0].text;
  assert.match(first, /ổ lớn/);
  assert.match(first, /nhiều ớt/);
  assert.match(first, /Bánh Mì Thịt Nướng Than/, 'the game name, not the kiosk name');
  assert.ok(vi.bubbles.some((b) => /Trà Đá/.test(b.text)), 'the drink add-on is spoken');
  const en = setup(true);
  en.d.onEvents([arrive('G2', 'walk_up', 'en'), { ...orderWith({ spec }), guestId: 'G2' } as SimEvent]);
  assert.match(en.bubbles[0].text, /large loaf and extra chili/);
  for (const b of [...vi.bubbles, ...en.bubbles]) {
    assert.ok(!b.text.includes('{'));
    assert.doesNotMatch(b.text, /big bread|bánh lớn/i);
  }
});

test('director: the ID check is a question, then the guest shows it or says they forgot (with the fallback drink)', () => {
  const ok = setup(true);
  ok.d.onEvents([arrive('G1', 'dine_in'), orderWith({ drinkId: 'g-bia-lon' }), { t: 2, type: 'id_checked', guestId: 'G1', staff: 'son', ok: true, drinkId: 'g-bia-lon' } as SimEvent]);
  assert.ok(ok.bubbles.some((b) => b.speaker === 'son' && /ID/.test(b.text)));
  const forgot = setup(true);
  forgot.d.onEvents([arrive('G1', 'dine_in'), orderWith({ drinkId: 'g-bia-lon' }), { t: 2, type: 'id_checked', guestId: 'G1', staff: 'son', ok: false, drinkId: 'g-tra-da' } as SimEvent]);
  assert.ok(forgot.bubbles.some((b) => b.speaker === 'G1' && /Trà Đá|Iced Tea|iced tea/i.test(b.text)));
});

test('director: reactions: minor and wrong always speak with the missed part, a perfect build only some of the time', () => {
  const minor = setup(true);
  minor.d.onEvents([arrive('G1', 'walk_up'), orderWith({ spec }), { t: 9, type: 'guest_reacted', guestId: 'G1', ticketId: 'T1', verdict: 'minor', mismatches: ['chili'], delta: -6 } as SimEvent]);
  assert.ok(minor.bubbles.some((b) => /nhiều ớt/.test(b.text) && !b.text.includes('{')));
  const perfect = setup(true);
  let spoken = 0;
  perfect.d.onEvents([arrive('G1', 'walk_up')]);
  for (let i = 0; i < 40; i++) {
    const before = perfect.bubbles.length;
    perfect.d.onEvents([{ t: i, type: 'guest_reacted', guestId: 'G1', ticketId: 'T1', verdict: 'perfect', mismatches: [], delta: 0 } as SimEvent]);
    if (perfect.bubbles.length > before) spoken++;
  }
  assert.ok(spoken > 3 && spoken < 25, `about 1 in 4 of 40 perfect builds spoke (${spoken})`);
});

test('director: a wrong option makes the guest correct the first wrong part', () => {
  const { d, bubbles } = setup(true);
  d.onEvents([arrive('G1', 'walk_up'), orderWith({ spec }), { t: 3, type: 'order_mistake', guestId: 'G1', wrongDishId: 'bm-bbq-pork', dishId: 'bm-bbq-pork', part: 'chili' } as SimEvent]);
  const fix = bubbles.at(-1)!;
  assert.equal(fix.speaker, 'G1');
  assert.match(fix.text, /nhiều ớt/);
});
