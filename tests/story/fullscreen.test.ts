import assert from 'node:assert/strict';
import test from 'node:test';
import { enterFullscreen, exitFullscreen, onFullscreenChange, type FullscreenDeps } from '../../src/components/Simulator/fullscreen.ts';

function fakeDoc(over: Record<string, unknown> = {}) {
  const listeners = new Map<string, Set<() => void>>();
  const calls: string[] = [];
  const doc = {
    fullscreenEnabled: true,
    fullscreenElement: null as unknown,
    exitFullscreen: async () => void calls.push('exit'),
    addEventListener: (n: string, f: () => void) => void (listeners.get(n) ?? listeners.set(n, new Set()).get(n))!.add(f),
    removeEventListener: (n: string, f: () => void) => void listeners.get(n)?.delete(f),
    ...over,
  };
  return { deps: { doc } as unknown as FullscreenDeps, doc, listeners, calls };
}
const el = (over: Record<string, unknown> = {}) => over as unknown as HTMLElement;

test('native success passes navigationUI hide and returns native', async () => {
  const { deps } = fakeDoc();
  let arg: unknown;
  const mode = await enterFullscreen(el({ requestFullscreen: async (o: unknown) => void (arg = o) }), deps);
  assert.equal(mode, 'native');
  assert.deepEqual(arg, { navigationUI: 'hide' });
});

test('a rejected request falls back to fill', async () => {
  const { deps } = fakeDoc();
  assert.equal(await enterFullscreen(el({ requestFullscreen: () => Promise.reject(new TypeError('denied')) }), deps), 'fill');
  assert.equal(await enterFullscreen(el({ requestFullscreen: () => { throw new Error('x'); } }), deps), 'fill');
});

test('missing API or disabled fullscreen falls back to fill', async () => {
  assert.equal(await enterFullscreen(el({}), fakeDoc().deps), 'fill');
  assert.equal(await enterFullscreen(el({ requestFullscreen: async () => undefined }), fakeDoc({ fullscreenEnabled: false }).deps), 'fill');
  assert.equal(await enterFullscreen(el({}), undefined), 'fill');
});

test('webkit prefixed path counts as native', async () => {
  let called = false;
  const mode = await enterFullscreen(el({ webkitRequestFullscreen: () => void (called = true) }), fakeDoc({ fullscreenEnabled: undefined, webkitFullscreenEnabled: true }).deps);
  assert.equal(mode, 'native');
  assert.ok(called);
  assert.equal(await enterFullscreen(el({ webkitRequestFullscreen: () => { throw new Error('no'); } }), fakeDoc({ fullscreenEnabled: undefined }).deps), 'fill');
  // Chromium alias in a frame that may not go fullscreen: fullscreenEnabled is false, so no prefixed attempt
  let aliasCalled = false;
  assert.equal(await enterFullscreen(el({ webkitRequestFullscreen: () => void (aliasCalled = true) }), fakeDoc({ fullscreenEnabled: false }).deps), 'fill');
  assert.equal(aliasCalled, false);
});

test('exit calls the native API only for native mode', async () => {
  const a = fakeDoc({ fullscreenElement: {} });
  await exitFullscreen('native', a.deps);
  assert.deepEqual(a.calls, ['exit']);
  const b = fakeDoc({ fullscreenElement: {} });
  await exitFullscreen('fill', b.deps);
  await exitFullscreen('off', b.deps);
  assert.deepEqual(b.calls, []);
  const c = fakeDoc({ fullscreenElement: null, webkitFullscreenElement: {}, webkitExitFullscreen: () => void c.calls.push('webkit') });
  await exitFullscreen('native', c.deps);
  assert.deepEqual(c.calls, ['webkit']);
  const d = fakeDoc({ fullscreenElement: {}, exitFullscreen: () => Promise.reject(new Error('x')) });
  await exitFullscreen('native', d.deps); // never throws
});

test('change callback follows fullscreenElement and unsubscribes', () => {
  const { deps, doc, listeners } = fakeDoc();
  const seen: boolean[] = [];
  const off = onFullscreenChange((v) => seen.push(v), deps);
  doc.fullscreenElement = {};
  listeners.get('fullscreenchange')!.forEach((f) => f());
  doc.fullscreenElement = null;
  listeners.get('fullscreenchange')!.forEach((f) => f());
  assert.deepEqual(seen, [true, false]);
  off();
  assert.equal(listeners.get('fullscreenchange')!.size, 0);
});
