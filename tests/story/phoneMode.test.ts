import assert from 'node:assert/strict';
import test from 'node:test';
import { enterPhoneMode, exitPhoneMode, watchOrientation, type PhoneDeps } from '../../src/components/Simulator/phone/phoneMode.ts';
import { DEFAULT_PREFS, sanitizePrefs } from '../../src/components/Simulator/Hud/prefs.ts';

function fakeRoot(opts: { fsOk: boolean }): HTMLElement {
  return { requestFullscreen: () => (opts.fsOk ? Promise.resolve() : Promise.reject(new TypeError('denied'))) } as unknown as HTMLElement;
}
function fakeDeps(o: { fsEnabled: boolean; lockOk?: boolean; hasLock?: boolean; landscape?: boolean; log?: string[] }): PhoneDeps {
  const log = o.log ?? [];
  return {
    fullscreen: {
      doc: {
        fullscreenEnabled: o.fsEnabled,
        fullscreenElement: o.fsEnabled ? ({} as Element) : null,
        exitFullscreen: () => {
          log.push('exitFullscreen');
          return Promise.resolve();
        },
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    },
    orientation:
      o.hasLock === false
        ? null
        : {
            lock: (v) => {
              log.push(`lock:${v}`);
              return o.lockOk ? Promise.resolve() : Promise.reject(new Error('NotSupportedError'));
            },
            unlock: () => log.push('unlock'),
          },
    isLandscape: () => o.landscape ?? false,
    subscribe: () => () => undefined,
  };
}

test('native fullscreen and an accepted lock give the landscape layout', async () => {
  const r = await enterPhoneMode(fakeRoot({ fsOk: true }), fakeDeps({ fsEnabled: true, lockOk: true }));
  assert.deepEqual(r, { fullscreen: 'native', locked: true, layout: 'landscape' });
});

test('a rejected lock gives the rotate prompt', async () => {
  const r = await enterPhoneMode(fakeRoot({ fsOk: true }), fakeDeps({ fsEnabled: true, lockOk: false }));
  assert.deepEqual(r, { fullscreen: 'native', locked: false, layout: 'rotate_prompt' });
});

test('no fullscreen: the fill mode and the rotate prompt; the lock is never tried', async () => {
  const log: string[] = [];
  const r = await enterPhoneMode(fakeRoot({ fsOk: false }), fakeDeps({ fsEnabled: false, lockOk: true, log }));
  assert.deepEqual(r, { fullscreen: 'fill', locked: false, layout: 'rotate_prompt' });
  assert.ok(!log.some((l) => l.startsWith('lock')));
});

test('a refused request and a missing orientation API never throw', async () => {
  const r = await enterPhoneMode(fakeRoot({ fsOk: false }), fakeDeps({ fsEnabled: true, hasLock: false }));
  assert.equal(r.fullscreen, 'fill');
  assert.equal(r.layout, 'rotate_prompt');
  const native = await enterPhoneMode(fakeRoot({ fsOk: true }), fakeDeps({ fsEnabled: true, hasLock: false }));
  assert.deepEqual(native, { fullscreen: 'native', locked: false, layout: 'rotate_prompt' });
});

test('already landscape without a lock is still the landscape layout', async () => {
  const r = await enterPhoneMode(fakeRoot({ fsOk: false }), fakeDeps({ fsEnabled: false, landscape: true }));
  assert.equal(r.layout, 'landscape');
});

test('exit unlocks first, then leaves fullscreen; failures are swallowed', async () => {
  const log: string[] = [];
  await exitPhoneMode({ fullscreen: 'native', locked: true, layout: 'landscape' }, fakeDeps({ fsEnabled: true, lockOk: true, log }));
  assert.deepEqual(log, ['unlock', 'exitFullscreen']);
  const bad = fakeDeps({ fsEnabled: true });
  bad.orientation = { unlock: () => { throw new Error('x'); } };
  await exitPhoneMode({ fullscreen: 'native', locked: false, layout: 'rotate_prompt' }, bad);
  await exitPhoneMode({ fullscreen: 'fill', locked: false, layout: 'rotate_prompt' }, fakeDeps({ fsEnabled: false }));
});

test('watchOrientation reports landscape on every change and unsubscribes', () => {
  let cb: (() => void) | null = null;
  let land = false;
  let unsubscribed = false;
  const deps: PhoneDeps = { isLandscape: () => land, subscribe: (c) => { cb = c; return () => { unsubscribed = true; }; } };
  const seen: boolean[] = [];
  const stop = watchOrientation((l) => seen.push(l), deps);
  cb!();
  land = true;
  cb!();
  assert.deepEqual(seen, [false, true]);
  stop();
  assert.ok(unsubscribed);
});

test('phoneMode pref: only on, off or null survive sanitising', () => {
  assert.equal(DEFAULT_PREFS.phoneMode, null);
  assert.equal(sanitizePrefs(null).phoneMode, null);
  assert.equal(sanitizePrefs({ phoneMode: 'on' }).phoneMode, 'on');
  assert.equal(sanitizePrefs({ phoneMode: 'off' }).phoneMode, 'off');
  assert.equal(sanitizePrefs({ phoneMode: 'yes' }).phoneMode, null);
  assert.equal(sanitizePrefs({ phoneMode: true }).phoneMode, null);
});

test('guidance pref: auto, story, stuck or off; anything else is auto', () => {
  assert.equal(DEFAULT_PREFS.guidance, 'auto');
  for (const g of ['story', 'stuck', 'off'] as const) assert.equal(sanitizePrefs({ guidance: g }).guidance, g);
  assert.equal(sanitizePrefs({ guidance: 'loud' }).guidance, 'auto');
});
