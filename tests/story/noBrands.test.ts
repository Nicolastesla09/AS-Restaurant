// v6.1 8, 12 (A67): no Apple, iPhone or other real brand in the source, the model data or the sign list.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// `-apple-system` is the CSS font keyword, not a brand mention
const BRAND = /(?<!-)\bapple\b(?!-system)|iphone|\bmacbook\b/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === 'node_modules' || name === 'dist') continue;
      walk(p, out);
    } else if (/\.(ts|tsx|json|css|html)$/.test(name)) out.push(p);
  }
  return out;
}

test('no Apple or iPhone in the content, the city code, the store cards or the model data', () => {
  // Device detection code legitimately names the iPhone; the audit covers what the player sees in the city: content, city code, the cards and the model data.
  const files = [...walk('src/content'), ...walk('src/diorama/city'), 'src/story/city.ts', 'src/components/Simulator/Hud/StorePanel.tsx', ...walk('public').filter((f) => f.endsWith('.json'))];
  const bad: string[] = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const m = BRAND.exec(text);
    if (m) bad.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('the real-name labels (places in osm_city.json) hold no brand, shop or business name', async () => {
  const doc = JSON.parse(readFileSync('public/models/osm_city.json', 'utf8')) as { places?: Array<{ n: string }> };
  // @ts-expect-error plain ESM script without type declarations
  const { BRAND_NAME } = await import('../../tools/osm/place_names.mjs');
  const names = (doc.places ?? []).map((p) => p.n);
  assert.ok(names.length > 0);
  assert.deepEqual(names.filter((n) => BRAND_NAME.test(n) || BRAND.test(n)), []);
});
