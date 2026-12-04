import assert from 'node:assert/strict';
import test from 'node:test';
import { menuContent } from '../../src/content/index.ts';
import { MENU_ITEMS } from '../../src/data/menuData.ts';
import { parseMenu } from '../../src/sim/content.ts';
import { gameMenu } from '../../src/sim/menu.ts';
import menuJson from '../../src/content/menu.json' with { type: 'json' };

const known = new Set(MENU_ITEMS.map((m) => m.id));
const clone = () => JSON.parse(JSON.stringify(menuJson));

test('menu.json parses and every game item has names, a price and a class', () => {
  const menu = gameMenu(menuContent);
  assert.equal(menu.length, menuContent.items.length);
  for (const m of menu) {
    assert.ok(m.nameVi.length > 0 && m.nameEn.length > 0, m.id);
    assert.ok(m.priceUsd > 0, m.id);
    assert.ok(menuContent.classes[m.class], m.id);
  }
});

test('every menuData id except the combo is in the game menu; the kiosk menu itself is untouched', () => {
  const ids = new Set(menuContent.items.map((i) => i.id));
  for (const m of MENU_ITEMS) {
    if (m.id === 'ref-signature-combo') assert.ok(!ids.has(m.id), 'the combo stays off the game menu');
  }
  for (const id of ['bm-saigon-classic', 'bm-bbq-pork', 'bm-crispy-pork-belly', 'bm-lemongrass-tofu', 'cn-thit-kho', 'cn-shaking-beef', 'cn-ca-kho-to', 'cn-mushroom-tofu', 'fav-bun-thit-nuong', 'fav-bo-la-lot', 'fav-goi-cuon', 'fav-cha-gio', 'ref-ca-phe-sua-da']) assert.ok(ids.has(id), id);
  assert.ok(MENU_ITEMS.some((m) => m.id === 'bm-bbq-pork' && m.nameVi === 'Bánh Mì Thịt Nướng'), 'menuData keeps its own name');
});

test('menuData items never copy a price; g- items are placeholders with two-decimal prices', () => {
  for (const it of menuContent.items) {
    if (it.id.startsWith('g-')) {
      assert.equal(it.placeholder, true, it.id);
      assert.ok(Number.isInteger(Math.round((it.priceUsd ?? 0) * 100)));
    } else assert.equal(it.priceUsd, undefined, it.id);
  }
  const menu = gameMenu(menuContent);
  assert.equal(menu.find((m) => m.id === 'bm-saigon-classic')!.priceUsd, MENU_ITEMS.find((m) => m.id === 'bm-saigon-classic')!.price);
});

test('alcohol only in beer_wine, with generic names (no brands), at most 12 board items', () => {
  const menu = gameMenu(menuContent);
  for (const m of menu) assert.equal(m.alcohol, m.class === 'beer_wine', m.id);
  const alcoholNames = menu.filter((m) => m.alcohol).map((m) => `${m.nameVi} ${m.nameEn}`).join(' ');
  assert.ok(!/s[àa]i\s*g[òo]n|saigon|333|heineken|tiger|budweiser/i.test(alcoholNames), alcoholNames);
  assert.ok(menu.filter((m) => m.board).length <= 12);
});

test('the two signature products are marked and renamed in the game only; "big bread" is not used', () => {
  const menu = gameMenu(menuContent);
  const sig = menu.filter((m) => m.signature).map((m) => m.id).sort();
  assert.deepEqual(sig, ['bm-bbq-pork', 'g-bm-ga-xe']);
  assert.equal(menu.find((m) => m.id === 'bm-bbq-pork')!.nameVi, 'Bánh Mì Thịt Nướng Than');
  assert.equal(menu.find((m) => m.id === 'g-bm-ga-xe')!.nameVi, 'Bánh Mì Gà Xé');
  const mix = new Map(menu.filter((m) => m.kind === 'main').map((m) => [m.id, m.mix]));
  const top = [...mix.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map((e) => e[0]).sort();
  assert.deepEqual(top, ['bm-bbq-pork', 'g-bm-ga-xe'], 'the guest mix favours the signature pair');
  assert.ok(!/big\s*bread/i.test(JSON.stringify(menuJson)));
});

test('parseMenu errors name the path', () => {
  const bad = clone();
  bad.items[0].id = 'nope';
  assert.throws(() => parseMenu(bad, known), /menu\.items\[0\]\.id/);
  const noPh = clone();
  delete noPh.items.find((i: { id: string }) => i.id === 'g-pho-bo').placeholder;
  assert.throws(() => parseMenu(noPh, known), /placeholder/);
  const alc = clone();
  alc.items.find((i: { id: string }) => i.id === 'g-tra-da').alcohol = true;
  assert.throws(() => parseMenu(alc, known), /alcohol/);
  const price = clone();
  price.items.find((i: { id: string }) => i.id === 'bm-bbq-pork').priceUsd = 9;
  assert.throws(() => parseMenu(price, known), /priceUsd/);
  const board = clone();
  for (const i of board.items) i.board = true;
  assert.throws(() => parseMenu(board, known), /board/);
});

test('v6.1: exactly two signature items with the agreed mix, the game-only display override, generic beer', () => {
  const sig = menuContent.items.filter((i) => i.signature).map((i) => i.id).sort();
  assert.deepEqual(sig, ['bm-bbq-pork', 'g-bm-ga-xe']);
  const menu = gameMenu(menuContent);
  const bbq = menu.find((m) => m.id === 'bm-bbq-pork')!;
  assert.equal(bbq.nameVi, 'Bánh Mì Thịt Nướng Than');
  assert.equal(bbq.nameEn, 'Charcoal-grilled Pork Bánh Mì');
  assert.equal(bbq.priceUsd, MENU_ITEMS.find((m) => m.id === 'bm-bbq-pork')!.price, 'the override never touches the price');
  assert.equal(menuContent.items.find((i) => i.id === 'bm-bbq-pork')!.mix, 0.18);
  assert.equal(menuContent.items.find((i) => i.id === 'g-bm-ga-xe')!.mix, 0.16);
  const beer = menuContent.items.filter((i) => i.class === 'beer_wine').map((i) => i.id).sort();
  assert.deepEqual(beer, ['g-bia-lon', 'g-bia-tuoi', 'g-ruou-mo', 'g-vang-do']);
  assert.equal(menu.find((m) => m.id === 'g-bia-lon')!.priceUsd, 5);
  assert.equal(menu.find((m) => m.id === 'g-bia-tuoi')!.priceUsd, 6.5);
});
