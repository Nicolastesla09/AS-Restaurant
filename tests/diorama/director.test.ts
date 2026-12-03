import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueContent } from '../../src/content/index.ts';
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
