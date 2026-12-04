import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  COLLISION_MIN_DIST_M,
  collide,
  createFollowRig,
  desiredPose,
  followVfov,
  stepSpring,
  stepYaw,
  wrapAngle,
  zoneForSlot,
  zonePose,
  type Cast,
  type FollowSubject,
} from '../../src/diorama/followCam.ts';
import type { SpotsFile } from '../../src/diorama/loaders.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8')) as SpotsFile;
const subject = (patch: Partial<FollowSubject> = {}): FollowSubject => ({ x: 0, y: 0, z: 0, yaw: 0, kind: 'person', zone: 'front', ...patch });

test('the camera sits behind and above the person, looks ahead, and follows the heading', () => {
  const north = desiredPose(subject({ yaw: Math.PI }), Math.PI); // facing -z
  assert.ok(north.pos[2] > 0 && north.pos[1] > 2, 'behind (south) and up');
  assert.ok(north.look[2] < 0, 'looks north');
  const east = desiredPose(subject(), Math.PI / 2); // facing +x
  assert.ok(east.pos[0] < 0 && east.look[0] > 0);
});

test('vertical fov: horizontal 62 degrees, clamped between 40 and 78', () => {
  assert.equal(followVfov(16 / 9) >= 40, true);
  assert.equal(followVfov(0.46), 78);
  assert.equal(followVfov(3), 40);
});

test('spring: critically damped, settles without overshoot', () => {
  const s = { x: 0, v: 0 };
  let max = 0;
  for (let i = 0; i < 200; i++) {
    stepSpring(s, 1, 0.18, 1 / 60);
    max = Math.max(max, s.x);
  }
  assert.ok(max <= 1.0001, 'no overshoot');
  assert.ok(Math.abs(s.x - 1) < 1e-3);
  const half = { x: 0, v: 0 };
  for (let i = 0; i < 11; i++) stepSpring(half, 1, 0.18, 1 / 60);
  assert.ok(half.x > 0.3 && half.x < 0.8, 'about half way after one half life');
});

test('yaw turns by the short way and is rate limited to 120 degrees per second', () => {
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9);
  let y = 0;
  y = stepYaw(y, Math.PI, 0.1);
  assert.ok(Math.abs(y) <= (120 * Math.PI) / 180 * 0.1 + 1e-9);
  // 350 degrees is 10 degrees the other way
  const near = stepYaw(0, (350 * Math.PI) / 180, 1);
  assert.ok(near < 0);
});

test('collision: a wall between the look point and the camera pulls the camera in, never below the minimum', () => {
  const wallAt = (d: number): Cast => (_o, _dir, max) => (d <= max ? d : null);
  const look: [number, number, number] = [0, 1, 0];
  const far: [number, number, number] = [0, 1, 4];
  assert.deepEqual(collide(look, far, () => null), far);
  const pulled = collide(look, far, wallAt(2));
  assert.ok(Math.abs(pulled[2] - 1.8) < 1e-6, 'wall at 2 m puts the camera 0.2 m in front of it');
  const tight = collide(look, far, wallAt(0.3));
  assert.ok(Math.hypot(tight[0] - look[0], tight[1] - look[1], tight[2] - look[2]) >= COLLISION_MIN_DIST_M - 1e-9);
});

test('rig: snaps on the first step, follows smoothly afterwards, and the pose has the view framing', () => {
  const rig = createFollowRig(null);
  assert.equal(rig.pose(1), null);
  rig.step(0.016, subject({ x: 5, z: 5 }), true);
  const p0 = rig.pose(390 / 844)!;
  assert.ok(p0 && p0.dist > 2);
  assert.ok(Math.abs(p0.halfH - p0.dist * Math.tan((followVfov(390 / 844) * Math.PI) / 360)) < 1e-9);
  const before = [...rig.pos];
  rig.step(0.016, subject({ x: 8, z: 5 }));
  assert.ok(rig.pos[0] > before[0] && rig.pos[0] < 8 - 3 + 0.5, 'moves toward the target, not all the way in one frame');
  for (let i = 0; i < 300; i++) rig.step(0.016, subject({ x: 8, z: 5 }));
  const settled = desiredPose(subject({ x: 8, z: 5 }), rig.yaw);
  assert.ok(Math.abs(rig.pos[0] - settled.pos[0]) < 0.01);
});

test('rig with a wall: the camera never ends up behind it', () => {
  // a wall at z = -1 (north of the person at the origin) while the person faces south (yaw 0): the camera is north of them
  const wall: Cast = (o, d, max) => {
    if (d[2] >= -1e-9) return null;
    const t = (-1 - o[2]) / d[2];
    return t > 0 && t <= max ? t : null;
  };
  const rig = createFollowRig(wall);
  for (let i = 0; i < 120; i++) rig.step(0.016, subject({ yaw: 0, z: 0 }), i === 0);
  assert.ok(rig.pos[2] >= -1, 'camera stays on the person side of the wall');
});

test('zones: slots map to the five zone cameras and every zone has a marker pose', () => {
  assert.equal(zoneForSlot('SPOT_burner_1'), 'kitchen');
  assert.equal(zoneForSlot('SPOT_counter'), 'front');
  assert.equal(zoneForSlot('SEAT_T3_1'), 'patio');
  assert.equal(zoneForSlot('SEAT_T8_2'), 'floor');
  assert.equal(zoneForSlot(null), 'front');
  for (const z of ['kitchen', 'front', 'floor', 'patio', 'lane'] as const) {
    const p = zonePose(spots, z, 16 / 9);
    assert.ok(p && p.halfH > 0, z);
  }
});

// ---- collision against the real COL_* meshes of restaurant.glb (parsed with GLTFLoader + the Meshopt decoder, as the app does)
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Group, type Object3D } from 'three';
import { createCollider } from '../../src/diorama/followCam.ts';

async function readCollisionMeshes(file: string): Promise<Group> {
  const raw = readFileSync(file);
  // drop the textures first: node has no image decoding and the collision meshes do not need them
  const jsonLen = raw.readUInt32LE(12);
  const json = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8'));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) {
      delete m.pbrMetallicRoughness.baseColorTexture;
      delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
  }
  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const jsonBuf = Buffer.from(text);
  const rest = raw.subarray(20 + jsonLen);
  const head = Buffer.alloc(20);
  raw.copy(head, 0, 0, 12);
  head.writeUInt32LE(12 + 8 + jsonBuf.length + rest.length, 8);
  head.writeUInt32LE(jsonBuf.length, 12);
  raw.copy(head, 16, 16, 20);
  const buf = Buffer.concat([head, jsonBuf, rest]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '');
  gltf.scene.updateMatrixWorld(true);
  const group = new Group();
  const keep: Object3D[] = [];
  gltf.scene.traverse((o) => {
    if (o.name.startsWith('COL_')) keep.push(o);
  });
  for (const o of keep) group.add(o);
  group.updateMatrixWorld(true);
  return group;
}

test('walk-through: with the real COL meshes the camera stays inside the restaurant shell for a person standing inside it, at any heading', async () => {
  const group = await readCollisionMeshes('public/models/restaurant.glb');
  assert.ok(group.children.length >= 2, 'COL_interior and COL_restaurant are in the glb');
  const interior = group.children.find((c) => c.name === 'COL_interior')!;
  const half = interior.scale.x / 2;
  const box = { minX: interior.position.x - half, maxX: interior.position.x + half, minZ: interior.position.z - half, maxZ: interior.position.z + half };
  const collider = createCollider([group]);
  const indoor = ['SPOT_counter', 'SPOT_room_centre', 'SPOT_burner_1', 'SPOT_table_9'].filter((n) => spots.spots[n]);
  assert.ok(indoor.length >= 3);
  let checked = 0;
  for (const name of indoor) {
    const [x, , z] = spots.spots[name].pos;
    if (x < box.minX + 0.5 || x > box.maxX - 0.5 || z < box.minZ + 0.5 || z > box.maxZ - 0.5) continue; // not inside the shell
    for (let k = 0; k < 8; k++) {
      const rig = createFollowRig(collider.cast);
      const yaw = (k * Math.PI) / 4;
      for (let i = 0; i < 150; i++) rig.step(0.016, subject({ x, z, yaw }), i === 0);
      assert.ok(rig.pos[0] >= box.minX - 0.01 && rig.pos[0] <= box.maxX + 0.01 && rig.pos[2] >= box.minZ - 0.01 && rig.pos[2] <= box.maxZ + 0.01, `${name} yaw ${k}: camera inside the shell`);
      checked++;
    }
  }
  assert.ok(checked >= 8, 'at least a few indoor spots were checked');
  collider.dispose();
});
