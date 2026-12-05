// Plan 13: inspect the public build - no letter text, OSM credit present, third-party assets credited, the build works
// from a sub-path (relative base). Builds into a temp folder, never touches dist/.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { openScene } from './helpers.ts';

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

test('legacy scene code is gone from the bundle and ?scene=legacy shows Mini Phoenix', async ({ page }) => {
  test.setTimeout(240_000);
  const out = mkdtempSync(join(tmpdir(), 'as-dist-'));
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir'], { stdio: 'pipe' });
  const js = walk(out).filter((f) => /assets\/.*\.js$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const s of ['PhoenixDioramaController', 'LunchRushRehearsal', 'runLunchRushRehearsal']) expect(js).not.toContain(s);
  await openScene(page, 'scene=legacy&opening=skip');
  await expect(page.getByTestId('mini-phoenix-canvas')).toBeVisible();
});

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

test('A20: strict CSP build (no wasm, no worker, no inline script): the owner can be played on the main thread', async ({ page }) => {
  test.setTimeout(420_000);
  const out = mkdtempSync(join(tmpdir(), 'as-dist-'));
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', out, '--emptyOutDir'], { stdio: 'pipe' });
  // a policy without 'wasm-unsafe-eval' (WebAssembly refused), without worker-src (workers refused) and without inline or eval script
  const csp = "default-src 'self'; script-src 'self'; worker-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' data: blob: https://api.open-meteo.com; object-src 'none'";
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const file = join(out, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    try {
      const body = readFileSync(file);
      const ext = file.slice(file.lastIndexOf('.'));
      res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'content-security-policy': csp });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/.test(m.text()) && !/fonts\.(googleapis|gstatic)/.test(m.text())) violations.push(m.text());
  });
  page.on('pageerror', (e) => violations.push(String(e)));
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // the 390 px test viewport is also the screen, so the app would ask the phone-mode question first: answer it up front
    await page.addInitScript(() => localStorage.setItem('mini_phoenix_prefs_v1', JSON.stringify({ phoneMode: 'off' })));
    // Live weather is the default; with the fetch blocked the chip falls back to clear and nothing breaks (A62, A65)
    await page.route('**/api.open-meteo.com/**', (r) => r.abort());
    await page.goto(`http://127.0.0.1:${port}/index.html?opening=skip&date=2026-12-03&nointro`);
    await expect(page.getByTestId('mini-phoenix-canvas')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/Giờ trong quán/)).toBeVisible({ timeout: 120_000 });
    await expect(page.getByTestId('weather-chip')).toHaveAttribute('data-badge', 'fallback');
    // Loan Anh cooks first: the owner's front role is the not-live entry; Đổi ca ngay swaps, then the dialog opens for the owner
    await page.getByTestId('open-role-panel').click();
    await expect(page.getByTestId('role-not-live')).toBeVisible();
    await page.getByTestId('role-swap-now').click();
    await expect(page.getByTestId('try-role-dialog')).toBeVisible({ timeout: 240_000 });
    await expect(page.getByTestId('try-role-dialog')).toContainText('Chủ quán');
    await page.getByTestId('try-role-fullscreen').uncheck();
    await page.getByTestId('try-role-yes').click();
    await expect(page.getByTestId('role-sheet')).toHaveAttribute('data-role', 'owner');
    await expect(page.getByTestId('table-picker')).toBeVisible();
    expect(await page.locator('[data-testid^="plan-table-"]').count()).toBe(11);
    // the sim runs on the main thread without a worker: a worker under this policy would have been refused
    expect(violations.filter((v) => !/worker|wasm|WebAssembly/i.test(v))).toEqual([]);
  } finally {
    server.close();
  }
});
