// A37 (function level) and the preference model of v6 3: defaults, prefs from draws, mismatches, penalties, verdicts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { banhMiContent } from '../../src/content/index.ts';
import { accuracy, buildHandsSec, defaultSpec, mismatches, nonDefaultParts, notFor, PART_ORDER, penalty, phraseKey, prefsFromDraws, priceAdd, profileFor, verdict } from '../../src/sim/banhmi.ts';
import type { BanhMiSpec } from '../../src/sim/types.ts';

const C = banhMiContent;
const fixed = (n: number) => Array.from({ length: 10 }, () => n);

test('defaults: pâté only on the special, nothing fried, regular loaf, one chili, soy on', () => {
  const nuong = defaultSpec('thit_nuong', C);
  assert.deepEqual(nuong, { bread: 'regular', filling: 'thit_nuong', pate: false, mayo: true, egg: false, cucumber: true, pickles: true, herbs: true, chili: 1, soy: true });
  assert.equal(defaultSpec('dac_biet', C).pate, true);
  const vegan = defaultSpec('chay', C);
  assert.equal(vegan.pate, false);
  assert.equal(vegan.egg, false);
});

test('notFor: the vegan bánh mì has no pâté and no egg, whatever the draws say', () => {
  assert.deepEqual(notFor(C, 'chay').sort(), ['egg', 'pate']);
  assert.deepEqual(notFor(C, 'thit_nuong'), []);
  const s = prefsFromDraws(fixed(0), profileFor(C, 'x'), 'chay', C);
  assert.equal(s.pate, false);
  assert.equal(s.egg, false);
});

test('prefs from draws: 0.99 everywhere keeps the dish defaults, 0 flips every preference', () => {
  const p = profileFor(C, 'ASU Student');
  assert.deepEqual(prefsFromDraws(fixed(0.999), p, 'thit_nuong', C), { ...defaultSpec('thit_nuong', C), chili: 2 });
  const low = prefsFromDraws(fixed(0), p, 'thit_nuong', C);
  assert.equal(low.bread, 'big');
  assert.equal(low.pate, true);
  assert.equal(low.mayo, false);
  assert.equal(low.egg, true);
  assert.equal(low.cucumber, false);
  assert.equal(low.pickles, false);
  assert.equal(low.herbs, false);
  assert.equal(low.chili, 0);
  assert.equal(low.soy, false);
});

test('profiles: archetypes merge over the default, the spice lover wants chili, the snowbird does not', () => {
  const lover = profileFor(C, 'AZ Spice Lover');
  const bird = profileFor(C, 'Snowbird');
  const draws = fixed(0.999);
  draws[7] = 0.7;
  assert.equal(prefsFromDraws(draws, lover, 'ga_xe', C).chili, 2);
  assert.equal(prefsFromDraws(draws, bird, 'ga_xe', C).chili, 1);
  assert.equal(profileFor(C, 'nobody').big, C.prefs.default.big);
  assert.equal(profileFor(C, 'construction-worker').big, 0.6);
});

test('prefs are deterministic and the tenth draw is a spare', () => {
  const p = profileFor(C, 'Snowbird');
  const a = [0.1, 0.9, 0.3, 0.05, 0.6, 0.2, 0.7, 0.4, 0.15, 0.5];
  const b = [...a.slice(0, 9), 0.01];
  assert.deepEqual(prefsFromDraws(a, p, 'heo_quay', C), prefsFromDraws(b, p, 'heo_quay', C));
});

test('mismatches, penalties and verdicts (A37 numbers: perPart 6, wrongFilling 20, wrongBread 8, cap 30)', () => {
  const want = defaultSpec('thit_nuong', C);
  assert.deepEqual(mismatches(want, want), []);
  assert.equal(verdict([]), 'perfect');
  const noPate: BanhMiSpec = { ...want, pate: true };
  assert.deepEqual(mismatches(want, noPate), ['pate']);
  assert.equal(penalty(['pate'], C), 6);
  assert.equal(verdict(['pate']), 'minor');
  assert.equal(penalty(['bread'], C), 8);
  assert.equal(penalty(['filling'], C), 20);
  assert.equal(verdict(['filling']), 'wrong');
  assert.equal(verdict(['pate', 'soy']), 'wrong');
  assert.equal(penalty(['filling', 'bread', 'pate', 'soy'], C), 30, 'capped');
  assert.equal(accuracy([], C), 1);
  assert.equal(accuracy(['pate'], C), 1 - 6 / 30);
  assert.equal(accuracy(['filling', 'bread', 'pate'], C), 0);
  // canonical order
  const all = { ...want, bread: 'big', pate: true, soy: false } as BanhMiSpec;
  assert.deepEqual(mismatches(want, all), ['bread', 'pate', 'soy']);
  assert.deepEqual(PART_ORDER.filter((p) => mismatches(want, all).includes(p)), mismatches(want, all));
});

test('AI build time: handsSec plus perLayerSec per non-default part; price add for the large loaf and the egg', () => {
  const want = defaultSpec('thit_nuong', C);
  assert.equal(buildHandsSec(70, want, C), 70);
  const spec: BanhMiSpec = { ...want, bread: 'big', egg: true, herbs: false };
  assert.deepEqual(nonDefaultParts(spec, C), ['bread', 'egg', 'herbs']);
  assert.equal(buildHandsSec(70, spec, C), 70 + 3 * C.scoring.perLayerSec);
  assert.equal(priceAdd(want, C), 0);
  assert.equal(priceAdd(spec, C), 2 + 1.5);
});

test('phrases: every non-default value has a phrase in vi, en and mix; the shown words say large loaf, never big bread', () => {
  const want = defaultSpec('thit_nuong', C);
  for (const key of Object.keys(C.phrases)) {
    const ph = C.phrases[key];
    assert.ok(ph.vi && ph.en && ph.mix, key);
  }
  assert.equal(phraseKey('bread', { ...want, bread: 'big' }), 'big');
  assert.equal(phraseKey('bread', want), null);
  assert.equal(phraseKey('chili', { ...want, chili: 2 }), 'chili:2');
  assert.equal(phraseKey('herbs', { ...want, herbs: false }), 'herbs:false');
  assert.equal(C.breads.big.vi, 'Ổ lớn');
  assert.equal(C.breads.big.en, 'Large loaf');
  assert.equal(C.phrases.big.mix, 'ổ lớn');
  assert.equal(C.fillings.thit_nuong.vi, 'Thịt nướng than');
  assert.equal(C.fillings.thit_nuong.en, 'Charcoal-grilled pork');
});
