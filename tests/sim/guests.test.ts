import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGuest,
  decideArrival,
  earnsCompliment,
  patienceDrains,
  pickComplimentLine,
  rateAt,
  satisfactionScore,
} from '../../src/sim/guests.ts';
import { createRng, createStreams } from '../../src/sim/rng.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import { gameMenu } from '../../src/sim/menu.ts';
import { content } from './helpers.ts';

const dishIds = Object.keys(content.recipes.dishes).sort();
const ctx = (patch = {}) => ({
  guests: content.guests,
  dishIds,
  inputs: { ...DEFAULT_SIM_INPUTS, ...patch },
  streams: createStreams(1),
  banhmi: content.banhmi,
  menu: gameMenu(content.menu),
});

test('piecewise arrival rates by game time', () => {
  const rates = DEFAULT_SIM_INPUTS.arrivalRates;
  assert.equal(rateAt(rates, 0), 16);
  assert.equal(rateAt(rates, 1800), 24);
  assert.equal(rateAt(rates, 7199), 14);
  assert.equal(rateAt(rates, 7200), 0);
});

test('the arrival process draws once per tick and matches the rate on average', () => {
  const rng = createRng(3);
  const cursor = { index: 0 };
  let arrivals = 0;
  for (let t = 0; t < 3600; t++) {
    arrivals += decideArrival({ arrivalRates: [{ fromSec: 0, toSec: 3600, perHour: 36 }], scheduledArrivals: null }, rng, t, cursor).length;
  }
  assert.ok(arrivals > 20 && arrivals < 55, `got ${arrivals}`);
});

test('scheduled arrivals are released in time order, once', () => {
  const cursor = { index: 0 };
  const inputs = {
    arrivalRates: [],
    scheduledArrivals: [
      { atSec: 5, dishId: 'a' },
      { atSec: 5, dishId: 'b' },
      { atSec: 9, dishId: 'c' },
    ],
  };
  const rng = createRng(1);
  assert.equal(decideArrival(inputs, rng, 4, cursor).length, 0);
  assert.deepEqual(decideArrival(inputs, rng, 5, cursor).map((a) => a.scheduled!.dishId), ['a', 'b']);
  assert.equal(decideArrival(inputs, rng, 6, cursor).length, 0);
  assert.deepEqual(decideArrival(inputs, rng, 20, cursor).map((a) => a.scheduled!.dishId), ['c']);
});

test('guests come from guests.json: archetype, language, channel and dish are all valid', () => {
  const c = ctx();
  const ids = new Set(content.guests.archetypes.map((a) => a.id));
  const channels = new Set<string>();
  const languages = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const g = createGuest(c, `G${i}`, 0);
    assert.ok(ids.has(g.archetype));
    assert.ok(dishIds.includes(g.dishId));
    assert.ok(g.patience >= 30);
    assert.ok(g.partySize >= 1);
    channels.add(g.channel);
    languages.add(g.language);
  }
  assert.equal(channels.size, 3);
  assert.equal(languages.size, 3);
});

test('channel split override controls the channel mix', () => {
  const c = ctx({ channelSplit: { drive_thru: 1, walk_up: 0, dine_in: 0 } });
  for (let i = 0; i < 50; i++) assert.equal(createGuest(c, `G${i}`, 0).channel, 'drive_thru');
});

test('dish mix controls dishes; dine-in parties bring their party size, others come alone', () => {
  const c = ctx({ dishMix: { 'cn-thit-kho': 1 }, channelSplit: { drive_thru: 0, walk_up: 0, dine_in: 1 } });
  let party = 0;
  for (let i = 0; i < 100; i++) {
    const g = createGuest(c, `G${i}`, 0);
    assert.equal(g.dishId, 'cn-thit-kho');
    party = Math.max(party, g.partySize);
  }
  assert.ok(party > 1);
  const solo = ctx({ channelSplit: { drive_thru: 1, walk_up: 0, dine_in: 0 } });
  for (let i = 0; i < 50; i++) assert.equal(createGuest(solo, `G${i}`, 0).partySize, 1);
});

test('a scheduled arrival can force archetype, channel and dish without changing the stream draws', () => {
  const a = createGuest(ctx(), 'G1', 10);
  const forced = createGuest(ctx(), 'G1', 10, { atSec: 10, dishId: 'bm-bbq-pork', archetype: 'Snowbird', channel: 'walk_up' });
  assert.equal(forced.archetype, 'Snowbird');
  assert.equal(forced.channel, 'walk_up');
  assert.equal(forced.dishId, 'bm-bbq-pork');
  assert.equal(forced.patienceStart, createGuest(ctx(), 'G1', 10).patienceStart, 'patience draw unchanged');
  assert.equal(forced.eatSec, a.eatSec);
  const unknown = createGuest(ctx(), 'G1', 10, { atSec: 10, dishId: 'bm-bbq-pork', archetype: 'nobody' });
  assert.equal(unknown.archetype, a.archetype, 'unknown archetype IDs are ignored');
});

test('patience only drains while waiting', () => {
  for (const phase of ['waiting_seat', 'waiting_order', 'waiting_food'] as const) assert.equal(patienceDrains(phase), true);
  for (const phase of ['arriving', 'ordering', 'eating', 'done'] as const) assert.equal(patienceDrains(phase), false);
});

test('satisfaction: half the quote is free, then points fall; quality flags shift the score', () => {
  const q = 1200;
  assert.equal(satisfactionScore(0, q, null), 100);
  assert.equal(satisfactionScore(600, q, null), 100);
  assert.equal(satisfactionScore(1200, q, null), 75);
  assert.equal(satisfactionScore(1800, q, null), 50);
  assert.equal(satisfactionScore(99999, q, null), 0);
  assert.equal(satisfactionScore(1200, q, true), 85);
  assert.equal(satisfactionScore(1200, q, false), 60);
  assert.equal(satisfactionScore(0, q, true), 100, 'capped at 100');
  assert.ok(satisfactionScore(600, 0, null) >= 0, 'a zero quote does not divide by zero');
});

test('compliment lines are chosen by language from the dialogue stream rolls', () => {
  const vi = pickComplimentLine(content.dialogue, { language: 'vi', rolls: { compliment: 0, line: 0.99 } })!;
  const en = pickComplimentLine(content.dialogue, { language: 'en', rolls: { compliment: 0, line: 0 } })!;
  assert.equal(vi.lang, 'vi');
  assert.equal(en.lang, 'en');
  const other = pickComplimentLine(content.dialogue, { language: 'vi', rolls: { compliment: 0, line: 0 } })!;
  assert.notEqual(other.id, vi.id, 'different rolls pick different lines');
  assert.equal(pickComplimentLine({ version: 1, lines: [] }, { language: 'vi', rolls: { compliment: 0, line: 0 } }), null);
  const onlyEn = { version: 1, lines: [{ id: 'x', lang: 'en' as const, text: 't', trigger: 'compliment' }] };
  assert.equal(pickComplimentLine(onlyEn, { language: 'vi', rolls: { compliment: 0, line: 0 } })!.id, 'x', 'falls back to any language');
});

test('a compliment needs satisfaction at the threshold and a lucky roll', () => {
  const inputs = { complimentThreshold: 85, complimentChance: 0.5 };
  assert.equal(earnsCompliment(90, { rolls: { compliment: 0.4, line: 0 } }, inputs), true);
  assert.equal(earnsCompliment(90, { rolls: { compliment: 0.6, line: 0 } }, inputs), false);
  assert.equal(earnsCompliment(80, { rolls: { compliment: 0.1, line: 0 } }, inputs), false);
});

test('v6 streams: every AI guest draws exactly 10 numbers from banhmi and 4 from drinks, whatever the dish and channel', () => {
  for (const [dish, channel] of [['fav-goi-cuon', 'drive_thru'], ['bm-bbq-pork', 'dine_in'], ['ref-ca-phe-sua-da', 'walk_up']] as const) {
    const c = ctx();
    createGuest(c, 'G001', 0, { atSec: 0, dishId: dish, channel });
    const ref = createStreams(1);
    for (let i = 0; i < 10; i++) ref.banhmi.next();
    for (let i = 0; i < 4; i++) ref.drinks.next();
    assert.equal(c.streams.banhmi.next(), ref.banhmi.next(), `${dish} ${channel}: banhmi`);
    assert.equal(c.streams.drinks.next(), ref.drinks.next(), `${dish} ${channel}: drinks`);
  }
});

test('a guest carries the order it will speak: the bánh mì spec follows the dish, the drink never goes on top of a drink', () => {
  const c = ctx({ drinks: { enabled: true, addOnScale: 2, forgotIdShare: 0 } });
  const bm = createGuest(c, 'G001', 0, { atSec: 0, dishId: 'bm-bbq-pork', channel: 'dine_in' });
  assert.equal(bm.order.spec?.filling, 'thit_nuong');
  const coffee = createGuest(c, 'G002', 0, { atSec: 0, dishId: 'ref-ca-phe-sua-da', channel: 'dine_in' });
  assert.equal(coffee.order.spec, null);
  assert.equal(coffee.order.drinkId, null);
});
