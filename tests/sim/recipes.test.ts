import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_ITEMS } from '../../src/data/menuData.ts';
import { buildRecipeBook, portionsFor, stepsForDish } from '../../src/sim/recipes.ts';
import { gameMenu } from '../../src/sim/menu.ts';
import { content } from './helpers.ts';

const menu = gameMenu(content.menu);
const book = buildRecipeBook(content.recipes, content.banhmi, menu);

test('every recipe dish ID exists in menuData or menu.json', () => {
  const ids = new Set([...MENU_ITEMS.map((m) => m.id), ...menu.map((m) => m.id)]);
  for (const id of Object.keys(book.dishes)) assert.ok(ids.has(id), id);
  assert.throws(() => buildRecipeBook({ ...content.recipes, dishes: { nope: { steps: [] } } }, content.banhmi, menu), /nope/);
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
  assert.throws(() => stepsForDish(book, 'ref-signature-combo', 'walk_up'), /no recipe/);
});

test('prepared portions follow the menu category', () => {
  assert.deepEqual(portionsFor('bm-bbq-pork'), ['baguettes', 'porkPortions']);
  assert.deepEqual(portionsFor('cn-thit-kho'), ['claypotPortions']);
  assert.deepEqual(portionsFor('ref-ca-phe-sua-da'), ['drinkPortions']);
  assert.deepEqual(portionsFor('fav-goi-cuon'), ['porkPortions']);
  assert.deepEqual(portionsFor('unknown'), ['porkPortions']);
});

test('v6: portions come from menu.json for every game item', () => {
  for (const item of menu) assert.deepEqual(portionsFor(item.id, menu), item.portions, item.id);
  assert.deepEqual(portionsFor('g-bm-ga-xe', menu), ['baguettes', 'chickenPortions']);
  assert.deepEqual(portionsFor('g-bia-lon', menu), ['barUnits']);
  assert.deepEqual(portionsFor('g-pho-bo', menu), ['noodlePortions']);
});

test('v6: stepsForDish with no options returns exactly the recipe; options add the egg and the large-loaf toast', () => {
  const plain = stepsForDish(book, 'bm-bbq-pork', 'walk_up');
  assert.deepEqual(plain.map((s) => s.step.name), ['grill', 'toast', 'assemble', 'pack', 'hand_off']);
  assert.deepEqual(plain, stepsForDish(book, 'bm-bbq-pork', 'walk_up', { spec: null }));
  const spec = { bread: 'big' as const, filling: 'thit_nuong' as const, pate: false, mayo: true, egg: true, cucumber: true, pickles: true, herbs: true, chili: 1 as const, soy: true };
  const custom = stepsForDish(book, 'bm-bbq-pork', 'walk_up', { spec });
  assert.deepEqual(custom.map((s) => s.step.name), ['grill', 'toast', 'egg', 'assemble', 'pack', 'hand_off']);
  assert.equal(custom[1].step.stationSec, 120);
  assert.equal(custom[3].step.handsSec, 70 + 4 * 2);
  assert.equal(plain[1].step.stationSec, 90, 'the recipe itself is not modified');
  // a dish that is not a bánh mì ignores the spec
  assert.deepEqual(stepsForDish(book, 'cn-thit-kho', 'walk_up', { spec }).map((s) => s.step.name), ['prep', 'cook', 'crisp', 'plate', 'pack', 'hand_off']);
});
