import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOOM_MIN_NIGHT, postPlan } from '../../src/diorama/post.ts';
import { QUALITY } from '../../src/diorama/quality.ts';

test('Low and Battery saver skip post-processing entirely', () => {
  for (const tier of [QUALITY.low, QUALITY.saver]) {
    const p = postPlan(tier, 1, false);
    assert.deepEqual([p.enabled, p.ao, p.bloom, p.tiltShift, p.smaa, p.fxaa, p.grade], [false, 'off', false, false, false, false, false], tier.tier);
  }
});

test('Medium: AO low, SMAA and grade, bloom only once it is dark, no tilt-shift', () => {
  const day = postPlan(QUALITY.medium, 0, false);
  assert.equal(day.enabled, true);
  assert.equal(day.ao, 'low');
  assert.equal(day.bloom, false);
  assert.equal(day.bloomIntensity, 0);
  assert.equal(day.tiltShift, false);
  assert.equal(day.smaa, false, 'Medium uses the cheaper single-pass FXAA');
  assert.equal(day.fxaa, true);
  const dusk = postPlan(QUALITY.medium, BLOOM_MIN_NIGHT - 0.01, false);
  assert.equal(dusk.bloom, false);
  const night = postPlan(QUALITY.medium, 1, false);
  assert.equal(night.bloom, true);
  assert.ok(night.bloomIntensity > postPlan(QUALITY.medium, 0.3, false).bloomIntensity);
});

test('High: AO medium and tilt-shift, but tilt-shift is off in reduced motion', () => {
  const p = postPlan(QUALITY.high, 0.5, false);
  assert.equal(p.ao, 'medium');
  assert.equal(p.tiltShift, true);
  assert.equal(p.smaa, true);
  assert.equal(p.fxaa, false);
  assert.equal(postPlan(QUALITY.high, 0.5, true).tiltShift, false);
  assert.equal(postPlan(QUALITY.high, 0.5, true).ao, 'medium');
});

test('night amount is clamped', () => {
  assert.equal(postPlan(QUALITY.high, 5, false).bloomIntensity, postPlan(QUALITY.high, 1, false).bloomIntensity);
  assert.equal(postPlan(QUALITY.high, -3, false).bloom, false);
});
