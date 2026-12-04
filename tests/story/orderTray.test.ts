// Order tray and Thực đơn model (v6 2.5): classes, order, the alcohol rule, signature first.
import assert from 'node:assert/strict';
import test from 'node:test';
import { gameMenuItems, menuContent } from '../../src/content/index.ts';
import { CLASS_ORDER, hasOptionsRow, menuByClass, orderedMenu, signatureItems, trayClasses, trayDrinks, trayItems } from '../../src/components/Simulator/Roles/orderTrayModel.ts';
import { dishIconSvg } from '../../src/diorama/feedback/icons.ts';
import { dishNameFor } from '../../src/diorama/feedback/text.ts';

test('the signature bánh mì come first in their class and in the signature strip', () => {
  const banh = trayItems(gameMenuItems, 'banh_mi');
  assert.deepEqual(banh.slice(0, 2).map((m) => m.id).sort(), ['bm-bbq-pork', 'g-bm-ga-xe']);
  assert.ok(banh.slice(0, 2).every((m) => m.signature));
  assert.ok(banh.slice(2).every((m) => !m.signature));
  assert.deepEqual(signatureItems(gameMenuItems).map((m) => m.id).sort(), ['bm-bbq-pork', 'g-bm-ga-xe']);
  assert.equal(orderedMenu(gameMenuItems).length, gameMenuItems.length);
});

test('classes follow the menu: seven in the panel, no beer tab as a main order', () => {
  assert.deepEqual(menuByClass(gameMenuItems, menuContent).map((c) => c.id), [...CLASS_ORDER]);
  assert.ok(!trayClasses(menuContent).some((c) => c.id === 'beer_wine'));
  assert.equal(trayClasses(menuContent).length, 6);
});

test('the main grid never lists beer or wine; All lists every other item', () => {
  const all = trayItems(gameMenuItems, 'all');
  assert.ok(all.every((m) => !m.alcohol));
  assert.equal(all.length, gameMenuItems.filter((m) => !m.alcohol).length);
  assert.ok(all.some((m) => m.id === 'ref-ca-phe-sua-da'));
});

test('A39 at the UI level: the drink row hides beer and wine for cars and take-away, shows them for eat-in', () => {
  const noAlcohol = trayDrinks(gameMenuItems, { allowAlcohol: false });
  assert.ok(noAlcohol.length > 0 && noAlcohol.every((m) => !m.alcohol && m.kind === 'drink'));
  const eatIn = trayDrinks(gameMenuItems, { allowAlcohol: true });
  assert.ok(eatIn.some((m) => m.alcohol));
  assert.ok(eatIn.every((m) => m.kind === 'drink'));
});

test('only bánh mì show the options row; the game name of the signature pork is the charcoal one', () => {
  assert.equal(hasOptionsRow(gameMenuItems.find((m) => m.id === 'bm-bbq-pork')), true);
  assert.equal(hasOptionsRow(gameMenuItems.find((m) => m.id === 'cn-thit-kho')), false);
  assert.equal(dishNameFor('bm-bbq-pork', 'vi'), 'Bánh Mì Thịt Nướng Than');
  assert.equal(dishNameFor('bm-bbq-pork', 'en'), 'Charcoal-grilled Pork Bánh Mì');
  assert.equal(dishNameFor('g-bia-lon', 'en'), 'Beer (can)');
});

test('every class has a generic doodle and nothing is per-item art', () => {
  const icons = new Set(gameMenuItems.map((m) => dishIconSvg(m.id)));
  assert.ok(icons.size >= 6, 'baguette, claypot, bowl, roll, cup, can or glass');
  assert.equal(dishIconSvg('g-pho-bo'), dishIconSvg('g-bun-bo-hue'));
  assert.notEqual(dishIconSvg('g-bia-lon'), dishIconSvg('g-bia-tuoi'));
});
