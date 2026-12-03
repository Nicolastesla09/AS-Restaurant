// Plan 13: inspect the public build - no letter text, OSM credit present, third-party assets credited, the build works
// from a sub-path (relative base). Builds into a temp folder, never touches dist/.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('public build: relative base, OSM credit, no letter content, no absolute asset URLs', async () => {
  test.setTimeout(240_000);
  const out = mkdtempSync(join(tmpdir(), 'as-dist-'));
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir'], { stdio: 'pipe' });
  const files = walk(out);
  const text = files.filter((f) => /\.(js|html|css|json)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')] as const);
  const all = text.map(([, c]) => c).join('\n');
  expect(all).toContain('OpenStreetMap contributors');
  expect(files.some((f) => /giftLetter\.local/.test(f))).toBe(false);
  expect(files.some((f) => /giftLetter.*\.json$/.test(f))).toBe(false);
  for (const [f, c] of text.filter(([f]) => f.endsWith('.html'))) expect(c, f).not.toMatch(/(src|href)="\/(?!\/)/);
  // every shipped third-party library is named in CREDITS.md
  const credits = readFileSync('CREDITS.md', 'utf8');
  for (const lib of ['three', 'postprocessing', 'n8ao', 'three-mesh-bvh', 'recast', 'React']) expect(credits.toLowerCase()).toContain(lib.toLowerCase());
});
