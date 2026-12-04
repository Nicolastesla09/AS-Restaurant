import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTO_TIER_KEY,
  BAN_MS,
  ceilingFor,
  createQuality,
  DOWN_MS,
  DOWN_WINDOW_MS,
  loadAutoTier,
  pixelRatioFor,
  QUALITY,
  saveAutoTier,
  SETTLE_MS,
  startTierFor,
  TIER_ORDER,
  UP_CAPPED_MS,
  UP_WINDOW_MS,
  type QualityController,
  type QualityTier,
} from '../../src/diorama/quality.ts';

/** Feeds `seconds` of frames of `ms` each and returns the tiers it moved through. */
function run(q: QualityController, seconds: number, ms: number): QualityTier[] {
  const seen: QualityTier[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const changed = q.frame(ms);
    if (changed) seen.push(changed.tier);
  }
  return seen;
}

test('tiers are ordered lightest first and the Battery saver is the lightest in every cost that matters', () => {
  assert.deepEqual([...TIER_ORDER], ['saver', 'low', 'medium', 'high']);
  const s = QUALITY.saver;
  assert.equal(s.post, false);
  assert.equal(s.ao, 'off');
  assert.equal(s.bloomAtNight, false);
  assert.equal(s.tiltShift, false);
  assert.equal(s.shadows, 'static');
  assert.equal(s.fpsCap, 30);
  assert.ok(s.hiDpiScale <= 0.75);
  for (const t of ['low', 'medium', 'high'] as const) {
    assert.ok(s.maxGuests < QUALITY[t].maxGuests, t);
    assert.ok(s.maxLabels <= QUALITY[t].maxLabels, t);
    assert.ok(s.maxCars <= QUALITY[t].maxCars, t);
  }
  assert.equal(QUALITY.high.shadowEveryMs > 0, true, 'shadows are throttled on every dynamic tier');
  assert.equal(QUALITY.low.post, false);
  assert.equal(QUALITY.medium.aa, 'fxaa');
  assert.equal(QUALITY.high.aa, 'smaa');
});

test('pixel ratio: capped per tier, and a sharp phone screen renders at 0.75 on the Battery saver', () => {
  assert.equal(pixelRatioFor(QUALITY.high, 3), 2);
  assert.equal(pixelRatioFor(QUALITY.medium, 3), 1.5);
  assert.equal(pixelRatioFor(QUALITY.low, 3), 1);
  assert.equal(pixelRatioFor(QUALITY.saver, 3), 0.75);
  assert.equal(pixelRatioFor(QUALITY.saver, 1), 1, 'a PC screen is not blurred');
  assert.equal(pixelRatioFor(QUALITY.saver, 2), 1);
  assert.equal(pixelRatioFor(QUALITY.high, Number.NaN), 1);
});

test('phones start on Low (never above Medium), PCs on Medium, a frugal device on the Battery saver', () => {
  assert.equal(startTierFor({ coarsePointer: true, shortSide: 390 }), 'low');
  assert.equal(startTierFor({ coarsePointer: false, shortSide: 500 }), 'low');
  assert.equal(startTierFor({ coarsePointer: false, shortSide: 900 }), 'medium');
  assert.equal(startTierFor({}), 'medium');
  assert.equal(startTierFor({ coarsePointer: false, shortSide: 900, saveData: true }), 'saver');
  assert.equal(startTierFor({ coarsePointer: false, shortSide: 900, memoryGb: 2 }), 'saver');
  assert.equal(ceilingFor({ coarsePointer: true }), 'medium');
  assert.equal(ceilingFor({ coarsePointer: false, shortSide: 1000 }), 'high');
});

test('steps down one tier when the frame time stays above 33 ms for 3 seconds, not before', () => {
  const q = createQuality({ start: 'high' });
  const seen: QualityTier[] = [];
  q.onChange((s) => seen.push(s.tier));
  run(q, SETTLE_MS / 1000 + 1, 40); // settling, then one second of slow frames
  assert.deepEqual(seen, []);
  run(q, 4, 40);
  assert.deepEqual(seen, ['medium']);
  assert.equal(q.lastChange?.reason, 'slow');
  assert.ok((q.lastChange?.avgMs ?? 0) > DOWN_MS);
  // it keeps stepping down while it stays slow, one tier per window, and stops at the bottom
  run(q, 30, 60);
  assert.deepEqual(seen, ['medium', 'low', 'saver']);
  run(q, 30, 80);
  assert.deepEqual(seen, ['medium', 'low', 'saver']);
});

test('a short stutter does not step down, and a hidden-tab gap is not a slow frame', () => {
  const q = createQuality({ start: 'high' });
  run(q, 3, 16);
  run(q, 1.2, 60); // a 1.2 second hitch
  run(q, 6, 16);
  assert.equal(q.settings.tier, 'high');
  assert.equal(q.frame(20_000), null, 'a gap of seconds is ignored');
  run(q, 5, 16);
  assert.equal(q.settings.tier, 'high');
});

test('steps up only after 20 seconds of comfortably fast frames, one tier at a time, up to the ceiling', () => {
  const q = createQuality({ start: 'low', ceiling: 'medium' });
  const seen: QualityTier[] = [];
  q.onChange((s) => seen.push(s.tier));
  run(q, UP_WINDOW_MS / 1000 - 4, 12);
  assert.deepEqual(seen, [], 'not yet');
  run(q, 8, 12);
  assert.deepEqual(seen, ['medium']);
  assert.equal(q.lastChange?.reason, 'fast');
  run(q, 120, 8);
  assert.deepEqual(seen, ['medium'], 'a phone never climbs past Medium on its own');
});

test('a frame time that is only just fast enough does not step up, and one bad second inside the window stops it', () => {
  const q = createQuality({ start: 'low' });
  run(q, 40, 26);
  assert.equal(q.settings.tier, 'low');
  const r = createQuality({ start: 'low' });
  for (let i = 0; i < 3; i++) {
    run(r, 10, 12);
    run(r, 1, 45);
  }
  run(r, 5, 12);
  assert.equal(r.settings.tier, 'low', 'every 11 seconds a slow second keeps the window from ever being clean');
});

test('hysteresis: after stepping down from a tier it is banned for a while and a failed climb doubles the ban', () => {
  const q = createQuality({ start: 'high' });
  const seen: QualityTier[] = [];
  q.onChange((s) => seen.push(s.tier));
  run(q, 8, 45); // down to medium
  assert.deepEqual(seen, ['medium']);
  // fast again, but high is banned for BAN_MS: no climb within it
  run(q, BAN_MS / 1000 - 15, 8);
  assert.deepEqual(seen, ['medium']);
  // after the ban it climbs (20 s of clean frames)
  run(q, 40, 8);
  assert.deepEqual(seen, ['medium', 'high']);
  // slow again right after: down again, and the ban is now twice as long
  run(q, 8, 45);
  assert.deepEqual(seen, ['medium', 'high', 'medium']);
  run(q, BAN_MS / 1000 + 10, 8);
  assert.deepEqual(seen, ['medium', 'high', 'medium'], 'still banned after the first ban length');
  run(q, BAN_MS / 1000 + 30, 8);
  assert.deepEqual(seen, ['medium', 'high', 'medium', 'high']);
});

test('a capped tier steps up on the cap rate (30 fps keeps up) instead of needing 50 fps it can never show', () => {
  const q = createQuality({ start: 'saver', ceiling: 'medium' });
  run(q, UP_WINDOW_MS / 1000 + 6, UP_CAPPED_MS - 2);
  assert.equal(q.settings.tier, 'low');
  const slow = createQuality({ start: 'saver', ceiling: 'medium' });
  run(slow, 60, UP_CAPPED_MS + 4);
  assert.equal(slow.settings.tier, 'saver');
});

test('an override wins, stops the watching, and auto resumes from the current tier', () => {
  const q = createQuality({ start: 'high' });
  const seen: QualityTier[] = [];
  q.onChange((s) => seen.push(s.tier));
  assert.equal(q.override('saver').tier, 'saver');
  assert.equal(q.forced, 'saver');
  assert.equal(q.settled, true);
  run(q, 60, 8);
  assert.deepEqual(seen, ['saver'], 'no climbing while the player chose a tier');
  q.override('auto');
  assert.equal(q.forced, null);
  assert.equal(q.settings.tier, 'saver');
  run(q, 30, 8);
  assert.equal(q.settings.tier, 'low', 'auto picks up again');
  assert.equal(DOWN_WINDOW_MS, 3000);
});

test('the settled tier is remembered between visits, with storage that may be missing or broken', () => {
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  assert.equal(loadAutoTier(storage), null);
  saveAutoTier('low', storage);
  assert.equal(mem.get(AUTO_TIER_KEY), 'low');
  assert.equal(loadAutoTier(storage), 'low');
  mem.set(AUTO_TIER_KEY, 'ultra');
  assert.equal(loadAutoTier(storage), null);
  assert.equal(loadAutoTier(null), null);
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(loadAutoTier(broken), null);
  assert.doesNotThrow(() => saveAutoTier('high', broken));
});

test('a phone caps the loop at 30 fps on every tier: frames 33 ms apart are fine, they do not push Low down', () => {
  const q = createQuality({ start: 'low', ceiling: 'low', frameCap: 30 });
  assert.equal(q.fpsCap, 30);
  assert.deepEqual(run(q, 40, 33.4), [], 'a capped loop at its cap is not slow');
  const up = createQuality({ start: 'low', ceiling: 'medium', frameCap: 30 });
  assert.deepEqual(run(up, 25, 33.4), ['medium'], 'and it still climbs when the device keeps the cap');
  const bad = createQuality({ start: 'low', ceiling: 'medium', frameCap: 30 });
  assert.deepEqual(run(bad, 20, 60), ['saver'], 'under 17 fps it still steps down');
  assert.equal(createQuality({ start: 'low' }).fpsCap, 0, 'no device cap, no tier cap: the display rate');
  assert.equal(createQuality({ start: 'saver' }).fpsCap, 30);
});
