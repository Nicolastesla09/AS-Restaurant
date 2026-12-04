// A34: the order bubble names only what differs from the dish, and says the large loaf as "ổ lớn" / "large loaf".
import assert from 'node:assert/strict';
import test from 'node:test';
import { banhMiContent } from '../../src/content/index.ts';
import { defaultSpec } from '../../src/sim/banhmi.ts';
import { fillOrderLine, joinPhrases, missPhrase, orderTrigger, partPhrase, prefsText } from '../../src/diorama/feedback/orderPhrase.ts';

const C = banhMiContent;
const base = defaultSpec('thit_nuong', C);

test('nothing differs: no prefs, the v5 line is used', () => {
  assert.equal(prefsText(base, 'vi', C), null);
  assert.equal(prefsText(null, 'vi', C), null);
  assert.equal(orderTrigger('walk_up', false), 'order_counter');
  assert.equal(orderTrigger('drive_thru', false), 'order_speaker');
  assert.equal(orderTrigger('dine_in', true), 'order_counter_prefs');
  assert.equal(orderTrigger('drive_thru', true), 'order_speaker_prefs');
});

test('the spec example: large loaf, no pâté ... extra chili in Vietnamese, English and mixed speech', () => {
  const spec = { ...base, bread: 'big' as const, pate: false, chili: 2 as const, herbs: false };
  // pâté is off by default for the grilled pork, so only the loaf, the herbs and the chili differ
  assert.equal(prefsText(spec, 'vi', C), 'ổ lớn, không ngò, nhiều ớt');
  assert.equal(prefsText(spec, 'en', C), 'large loaf, no cilantro and extra chili');
  assert.equal(prefsText(spec, 'mix', C), 'ổ lớn, no ngò, nhiều ớt');
  const withPate = { ...spec, pate: true };
  assert.equal(prefsText(withPate, 'vi', C), 'ổ lớn, thêm pate, không ngò, nhiều ớt');
});

test('the special has pâté by default, so asking for none is spoken', () => {
  const special = defaultSpec('dac_biet', C);
  assert.equal(prefsText(special, 'vi', C), null);
  assert.equal(prefsText({ ...special, pate: false }, 'vi', C), 'không pate');
  assert.equal(prefsText({ ...special, pate: false }, 'mix', C), 'no pate nha');
});

test('English joins with commas and "and" before the last; one phrase stays alone', () => {
  assert.equal(joinPhrases(['a'], 'en'), 'a');
  assert.equal(joinPhrases(['a', 'b'], 'en'), 'a and b');
  assert.equal(joinPhrases(['a', 'b', 'c'], 'en'), 'a, b and c');
  assert.equal(joinPhrases(['a', 'b', 'c'], 'vi'), 'a, b, c');
});

test('the large loaf is never called "big bread" or "bánh lớn" in any language', () => {
  const spec = { ...base, bread: 'big' as const };
  for (const lang of ['vi', 'en', 'mix'] as const) {
    const text = prefsText(spec, lang, C)!;
    assert.doesNotMatch(text, /big bread|bánh lớn/i);
  }
  assert.equal(partPhrase('bread', spec, 'vi', C), 'ổ lớn');
  assert.equal(partPhrase('bread', spec, 'en', C), 'large loaf');
});

test('an egg is said out loud; a value nobody names falls back to the part label', () => {
  assert.equal(partPhrase('egg', { ...base, egg: true }, 'vi', C), 'thêm trứng');
  assert.equal(partPhrase('soy', base, 'vi', C), 'có nước tương');
  assert.equal(partPhrase('soy', base, 'en', C), 'with soy drizzle');
  assert.equal(partPhrase('chili', base, 'vi', C), 'ít ớt');
});

test('placeholders are filled and nothing stray is left behind', () => {
  assert.equal(fillOrderLine('Cho em một {dish}, {prefs} nha chị.', { dish: 'Bánh Mì Thịt Nướng Than', prefs: 'ổ lớn, nhiều ớt' }), 'Cho em một Bánh Mì Thịt Nướng Than, ổ lớn, nhiều ớt nha chị.');
  assert.equal(fillOrderLine('Thêm một ly {drink} nha.', { drink: 'Trà Đá' }), 'Thêm một ly Trà Đá nha.');
  assert.equal(fillOrderLine('Cho em một {dish}, {prefs} nha.', { dish: 'X' }).includes('{'), false);
  assert.equal(fillOrderLine('Dạ không, {fix} nha em.', { fix: 'không pate' }), 'Dạ không, không pate nha em.');
});

test('{miss}: the phrase of the first mismatch, the filling by name', () => {
  assert.equal(missPhrase(base, [], 'vi', C), null);
  assert.equal(missPhrase({ ...base, pate: false, chili: 2 }, ['chili'], 'vi', C), 'nhiều ớt');
  assert.equal(missPhrase(base, ['filling'], 'en', C), 'charcoal-grilled pork');
});
