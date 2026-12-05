// A71 (content part, v6.1 2.1): names on the game menu. Nothing shown says "big bread" or "bánh lớn" (the larger loaf is
// "Ổ lớn / Large loaf") and no item carries a beer brand.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const files = [
  ...readdirSync('src/content').filter((f) => f.endsWith('.json')).map((f) => `src/content/${f}`),
  'src/components/Simulator/Hud/text.ts',
  'src/components/Simulator/Roles/roleText.ts',
  'src/components/Simulator/Roles/OrderTray.tsx',
  'src/components/Simulator/Roles/orderTrayModel.ts',
  'src/components/Simulator/Roles/BanhMiBench.tsx',
  'src/components/Simulator/Roles/BreadChoice.tsx',
  'src/components/Simulator/Roles/benchModel.ts',
  'src/components/Simulator/Roles/RoleHud.tsx',
  'src/components/Simulator/Hud/MenuPanel.tsx',
  'src/components/Simulator/activityLog.ts',
  'src/diorama/feedback/orderPhrase.ts',
  'src/rehearsal/report.ts',
  'src/rehearsal/reportParts.ts',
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

test('the Thực đơn panel strings mark the signature star, placeholder prices and the alcohol rule; the report says placeholder prices', async () => {
  const { HUD_TEXT } = await import('../../src/components/Simulator/Hud/text.ts');
  assert.match(HUD_TEXT.vi.menuSignature, /đặc trưng/i);
  assert.match(HUD_TEXT.en.menuSignature, /House specials/);
  assert.match(HUD_TEXT.en.menuAlcohol, /Dine-in only/);
  assert.match(HUD_TEXT.vi.menuAlcohol, /ID/);
  const { runRehearsalReport } = await import('../../src/rehearsal/run.ts');
  const { defaultForm } = await import('../../src/rehearsal/form.ts');
  const { formatReport } = await import('../../src/rehearsal/report.ts');
  const view = formatReport(runRehearsalReport(defaultForm(), {}), 'en');
  assert.match(view.menu.salesText, /Sales \(placeholder prices\)/);
  assert.match(formatReport(runRehearsalReport(defaultForm(), {}), 'vi').menu.salesText, /Doanh thu \(giá tạm\)/);
});
