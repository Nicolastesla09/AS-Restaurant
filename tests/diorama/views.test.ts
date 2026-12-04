import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { OrthographicCamera } from 'three';
import { easeInOutCubic, INTERIOR_FOV_MAX, INTERIOR_FOV_MIN, createViews, interiorFov, interiorPose, orthoPose, poseAt } from '../../src/diorama/views.ts';
import type { SpotsFile } from '../../src/diorama/loaders.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8')) as SpotsFile;

function ortho(): OrthographicCamera {
  const cam = new OrthographicCamera(-12, 12, 9, -9, 1, 1200);
  const pitch = (50 * Math.PI) / 180;
  cam.position.set(0, Math.sin(pitch) * 400, Math.cos(pitch) * 400 + 3);
  cam.lookAt(0, 0, 3);
  return cam;
}

test('the interior field of view is 42 on landscape and widens on portrait, never past 75', () => {
  assert.equal(interiorFov(16 / 9), INTERIOR_FOV_MIN);
  assert.ok(interiorFov(1) > INTERIOR_FOV_MIN);
  assert.equal(interiorFov(390 / 844), INTERIOR_FOV_MAX);
  for (const a of [0.3, 0.46, 0.75, 1, 1.5, 2.4]) {
    const f = interiorFov(a);
    assert.ok(f >= INTERIOR_FOV_MIN && f <= INTERIOR_FOV_MAX);
  }
});

test('the pose slides between the overview and the interior pose and matches both ends', () => {
  const cam = ortho();
  const a = orthoPose(cam, { x: 0, z: 3 });
  const b = interiorPose(spots, 42, 0, 1, 1.78)!;
  const p0 = poseAt(a, b, 0);
  const p1 = poseAt(a, b, 1);
  assert.deepEqual(p0.pivot, a.pivot);
  assert.ok(Math.abs(p0.halfH - a.halfH) < 1e-9 && Math.abs(p0.dist - a.dist) < 1e-9);
  assert.ok(Math.abs(p1.halfH - b.halfH) < 1e-9 && Math.abs(p1.dist - b.dist) < 1e-9);
  const mid = poseAt(a, b, 0.5);
  assert.ok(mid.halfH < a.halfH && mid.halfH > b.halfH, 'framing slides between the two');
});

test('the interior pose looks at SPOT_room_centre from SPOT_cam_room', () => {
  const b = interiorPose(spots, 42, 0, 1, 1.78)!;
  const cam = spots.spots['SPOT_cam_room'].pos;
  const piv = spots.spots['SPOT_room_centre'].pos;
  assert.deepEqual(b.pivot, piv);
  const at = [b.pivot[0] + b.dir[0] * b.dist, b.pivot[1] + b.dir[1] * b.dist, b.pivot[2] + b.dir[2] * b.dist];
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(at[i] - cam[i]) < 1e-6);
});

test('easing starts and ends flat', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(easeInOutCubic(0.1) < 0.1 && easeInOutCubic(0.9) > 0.9);
});

test('views: a cut with reduced motion, a 700 ms transition otherwise, and the camera type follows', () => {
  let reduced = true;
  const cam = ortho();
  const views = createViews({ spots, ortho: cam, overviewTarget: () => ({ x: 0, z: 3 }), reduced: () => reduced, onChange: () => undefined });
  views.setViewport(390, 844);
  assert.equal(views.activeCamera, cam);
  assert.equal(views.setView('interior'), true);
  assert.equal(views.transitioning, false, 'reduced motion cuts');
  assert.equal(views.amount, 1);
  assert.equal((views.activeCamera as { isPerspectiveCamera?: boolean }).isPerspectiveCamera, true);
  views.setView('overview');
  assert.equal(views.activeCamera, cam);
  reduced = false;
  views.setView('interior');
  assert.equal(views.transitioning, true);
  views.tick(350);
  assert.ok(views.amount > 0 && views.amount < 1);
  views.tick(400);
  assert.equal(views.transitioning, false);
  assert.equal(views.amount, 1);
});

test('orbit stays within 35 degrees and the dolly within 0.75 to 1.35', () => {
  const views = createViews({ spots, ortho: ortho(), overviewTarget: () => ({ x: 0, z: 3 }), reduced: () => true, onChange: () => undefined });
  views.setView('interior');
  views.orbitBy(500);
  assert.equal(views.orbitDeg, 35);
  views.orbitBy(-500);
  assert.equal(views.orbitDeg, -35);
  views.dollyBy(10);
  assert.equal(views.dolly, 0.75);
  views.dollyBy(0.01);
  assert.equal(views.dolly, 1.35);
  views.reset();
  assert.equal(views.orbitDeg, 0);
  assert.equal(views.dolly, 1);
});

test('follow: a 900 ms move from the overview, a cut with reduced motion, and the exit goes back to the exact overview', () => {
  let reduced = false;
  const cam = ortho();
  const views = createViews({ spots, ortho: cam, overviewTarget: () => ({ x: 0, z: 3 }), reduced: () => reduced, onChange: () => undefined });
  views.setViewport(390, 844);
  const pose = { pivot: [2, 1, 2] as [number, number, number], dir: [0, 0.5, 0.87] as [number, number, number], dist: 3.2, halfH: 1.6 };
  assert.equal(views.setFollow(() => pose), true);
  assert.equal(views.following, true);
  assert.equal(views.followPhase, 'in');
  assert.equal(views.activeCamera.type, 'PerspectiveCamera');
  assert.equal(views.setView('interior'), false, 'the base view cannot change while following');
  views.tick(450);
  assert.equal(views.followPhase, 'in');
  views.tick(450);
  assert.equal(views.followPhase, 'on');
  views.tick(16);
  const at = views.activeCamera.position;
  assert.ok(Math.abs(at.y - (1 + 0.5 * 3.2)) < 1e-6);
  // leave: back to the overview ortho camera after 900 ms
  views.setFollow(null);
  assert.equal(views.followPhase, 'out');
  views.tick(900);
  assert.equal(views.following, false);
  assert.equal(views.activeCamera, cam, 'exactly the overview camera again');
  // reduced motion: cuts both ways
  reduced = true;
  views.setFollow(() => pose);
  assert.equal(views.followPhase, 'on');
  views.setFollow(null);
  assert.equal(views.following, false);
  assert.equal(views.activeCamera, cam);
});

test('follow from the interior returns to the interior view (600 ms), not to the overview', () => {
  const cam = ortho();
  const views = createViews({ spots, ortho: cam, overviewTarget: () => ({ x: 0, z: 3 }), reduced: () => true, onChange: () => undefined });
  views.setViewport(1280, 720);
  views.setView('interior');
  const pose = { pivot: [2, 1, 2] as [number, number, number], dir: [0, 0.5, 0.87] as [number, number, number], dist: 3.2, halfH: 1.6 };
  views.setFollow(() => pose);
  views.setFollow(null);
  assert.equal(views.mode, 'interior');
  assert.equal(views.activeCamera.type, 'PerspectiveCamera');
  assert.equal(views.amount, 1);
});
