import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';

// Rules: .agents/rules/sim-purity.md. The sim must stay free of rendering, DOM and wall-clock APIs.
const SIM_DIR = new URL('../../src/sim/', import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.ts') ? [join(dir, d.name)] : []
  );
}

/** Remove comments and string literals so that words like 'window' (a station ID) are not mistaken for globals. */
function stripCommentsAndStrings(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""');
}

const FORBIDDEN_GLOBALS = [
  /\bMath\.random\b/,
  /\bDate\b/,
  /\bperformance\b/,
  /\bwindow\b/,
  /\bdocument\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bsetTimeout\b/,
  /\bsetInterval\b/,
  /\brequestAnimationFrame\b/,
  /\bnavigator\b/,
];
const WORKER_ONLY = [/\bself\b/, /\bpostMessage\b/, /\bonmessage\b/];
const FORBIDDEN_IMPORT = /from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;
const BAD_MODULES = [/^three(\/|$)/, /^react(\/|$)/, /^react-dom(\/|$)/, /diorama/, /components/, /orderService/];

const sources = files(SIM_DIR).map((f) => ({ name: relative(SIM_DIR, f), raw: readFileSync(f, 'utf8') }));

test('src/sim contains the expected modules', () => {
  const names = sources.map((s) => s.name);
  for (const n of ['rng.ts', 'clock.ts', 'types.ts', 'recipes.ts', 'staff.ts', 'scheduler.ts', 'lane.ts', 'guests.ts', 'engine.ts', 'report.ts', 'rotation.ts', 'worker.ts']) {
    assert.ok(names.includes(n), `missing ${n}`);
  }
});

test('no forbidden globals in src/sim (worker.ts may use self.postMessage / onmessage only)', () => {
  for (const { name, raw } of sources) {
    const code = stripCommentsAndStrings(raw);
    for (const re of FORBIDDEN_GLOBALS) assert.equal(re.test(code), false, `${name} uses ${re}`);
    if (name !== 'worker.ts') {
      for (const re of WORKER_ONLY) assert.equal(re.test(code), false, `${name} uses ${re} (worker.ts only)`);
    }
  }
});

test('no imports of three, react, DOM-side code or the order service', () => {
  for (const { name, raw } of sources) {
    for (const m of raw.matchAll(FORBIDDEN_IMPORT)) {
      const mod = m[1] ?? m[2] ?? m[3];
      for (const bad of BAD_MODULES) assert.equal(bad.test(mod), false, `${name} imports ${mod}`);
    }
  }
});

test('the stripper really hides strings and comments but keeps code', () => {
  const sample = "const a = 'window'; // Date.now()\n/* performance */ const b = window.innerWidth;";
  const code = stripCommentsAndStrings(sample);
  assert.equal(/\bDate\b/.test(code), false);
  assert.equal(/\bperformance\b/.test(code), false);
  assert.equal(/\bwindow\b/.test(code), true, 'a real window access is still caught');
});
