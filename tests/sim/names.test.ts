// A71 (content part, v6.1 2.1): names on the game menu. Nothing shown says "big bread" or "bánh lớn" (the larger loaf is
// "Ổ lớn / Large loaf") and no item carries a beer brand.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const files = [
  ...readdirSync('src/content').filter((f) => f.endsWith('.json')).map((f) => `src/content/${f}`),
  'src/components/Simulator/Hud/text.ts',
  'src/components/Simulator/Roles/roleText.ts',
];
const BANNED = [/big bread/i, /bánh lớn/i, /banh lon/i];
const BRANDS = [/sài gòn/i, /saigon beer/i, /\b333\b/, /heineken/i, /tiger/i, /budweiser/i, /corona/i, /\bbia saigon\b/i, /g-bia-saigon/i, /g-bia-333/i];

test('no content or UI string says "big bread" or "bánh lớn"', () => {
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const re of BANNED) assert.equal(re.test(text), false, `${f} matches ${re}`);
  }
});

test('no menu item name or id carries a beer brand', () => {
  const menu = JSON.parse(readFileSync('src/content/menu.json', 'utf8')) as { items: { id: string; nameVi?: string; nameEn?: string; class: string }[] };
  for (const it of menu.items.filter((i) => i.class === 'beer_wine' || /bia|beer/i.test(`${i.id}${i.nameVi ?? ''}${i.nameEn ?? ''}`))) {
    for (const re of BRANDS) assert.equal(re.test(`${it.id} ${it.nameVi ?? ''} ${it.nameEn ?? ''}`), false, `${it.id} matches ${re}`);
  }
});
