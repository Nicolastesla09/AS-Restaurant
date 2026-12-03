import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_ITEMS } from '../../src/data/menuData.ts';
import { buildRecipeBook, portionsFor, recipeFromMenuTiming, stepsForDish } from '../../src/sim/recipes.ts';
import { content } from './helpers.ts';

const book = buildRecipeBook(content.recipes);

test('every recipe dish ID exists in menuData', () => {
  const ids = new Set(MENU_ITEMS.map((m) => m.id));
  for (const id of Object.keys(book.dishes)) assert.ok(ids.has(id), id);
  assert.throws(() => buildRecipeBook({ ...content.recipes, dishes: { nope: { steps: [] } } }), /nope/);
});

test('claypot is an ordered task graph with a burner chain', () => {
  const steps = stepsForDish(book, 'cn-thit-kho', 'walk_up');
  assert.deepEqual(steps.map((s) => s.step.name), ['prep', 'cook', 'crisp', 'plate', 'pack', 'hand_off']);
  assert.deepEqual(steps.map((s) => s.phase), ['cook', 'cook', 'cook', 'cook', 'service', 'service']);
  assert.equal(steps[1].step.station, 'burner');
  assert.equal(steps[2].step.station, 'burner');
  assert.equal(steps[1].step.stationSec, 720);
});

test('dine-in guests get a patio run instead of the window hand-off', () => {
  const steps = stepsForDish(book, 'ref-ca-phe-sua-da', 'dine_in');
  assert.deepEqual(steps.map((s) => s.step.name), ['brew', 'finish', 'run']);
  assert.throws(() => stepsForDish(book, 'bm-saigon-classic', 'walk_up'), /no recipe/);
});

test('prepared portions follow the menu category', () => {
  assert.deepEqual(portionsFor('bm-bbq-pork'), ['baguettes', 'porkPortions']);
  assert.deepEqual(portionsFor('cn-thit-kho'), ['claypotPortions']);
  assert.deepEqual(portionsFor('ref-ca-phe-sua-da'), ['drinkPortions']);
  assert.deepEqual(portionsFor('fav-goi-cuon'), ['porkPortions']);
  assert.deepEqual(portionsFor('unknown'), ['porkPortions']);
});

test('menu timing converts to recipes: burner dishes hold the burner until served', () => {
  const claypot = recipeFromMenuTiming({ handsPrepMin: 1.5, burnerMin: 5.5, handsFinishMin: 1 });
  assert.equal(claypot.steps.length, 2);
  assert.ok(claypot.steps.every((s) => s.station === 'burner'));
  assert.equal(claypot.steps[0].handsSec, 90);
  assert.equal(claypot.steps[0].stationSec, 90 + 330);
  const banhMi = recipeFromMenuTiming({ handsPrepMin: 1.5, burnerMin: 0, handsFinishMin: 1.5 });
  assert.equal(banhMi.steps.length, 1);
  assert.equal(banhMi.steps[0].handsSec, 180);
});
