// v7 fix: free walking. The mask, the planner, the held-key step and the zone of a free point, on the real walk.json and paths.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildMask, createPlanner, stepToward, targetFor, zoneOfPoint, CELL_M, type Pt, type WalkData } from '../../src/diorama/freeWalk.ts';
import { checkTarget } from '../../src/sim/roam.ts';

const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../../public/models/${f}`, import.meta.url), 'utf8')) as T;
const walk = read<WalkData>('walk.json');
const lane = (read<{ paths: Record<string, { points: [number, number, number][] }> }>('paths.json').paths.PATH_lane.points).map(([x, , z]) => ({ x, z }));
const mask = buildMask(walk, lane);
const planner = createPlanner(mask);

const len = (a: Pt, pts: Pt[]) => pts.reduce((s, p, i) => s + Math.hypot(p.x - (i ? pts[i - 1].x : a.x), p.z - (i ? pts[i - 1].z : a.z)), 0);

test('mask: the lot, the sidewalks and the crosswalks are walkable; the streets, the lane and the neighbours are not', () => {
  assert.ok(mask.allowed(-8, 9), 'patio');
  assert.ok(mask.allowed(0.5, 4), 'in front of the door');
  assert.ok(mask.allowed(6, 29), 'sidewalk in front of the shop');
  assert.ok(mask.allowed(-37, 40), 'the crosswalk over the main street');
  assert.ok(mask.allowed(-37, 51), 'the far sidewalk');
  assert.ok(!mask.allowed(20, 40), 'the main street');
  assert.ok(!mask.allowed(-44, 0), 'the side street');
  assert.ok(!mask.allowed(11.5, 0), 'the drive-thru lane inside the lot');
  assert.ok(!mask.allowed(40, 10), 'the building lot next door');
  assert.ok(mask.allowed(11.5, 29), 'a driveway over the sidewalk stays walkable');
});

test('planner: from the patio across the main street goes through the crosswalk, never over the road', () => {
  const a = { x: -8, z: 9 };
  const b = { x: -37, z: 51 };
  const r = planner.route(a, b)!;
  assert.ok(r, 'a route exists');
  // every sample along the route is walkable ground
  let prev = a;
  for (const p of r) {
    const n = Math.ceil(Math.hypot(p.x - prev.x, p.z - prev.z) / (CELL_M * 0.5));
    for (let k = 0; k <= n; k++) assert.ok(mask.allowed(prev.x + ((p.x - prev.x) * k) / n, prev.z + ((p.z - prev.z) * k) / n), `walkable at step ${k} to ${p.x},${p.z}`);
    prev = p;
  }
  assert.ok(r.some((p) => p.x >= -39 && p.x <= -35 && p.z >= 31 && p.z <= 49), 'uses the crosswalk');
  assert.ok(len(a, r) < 80);
});

test('planner: deterministic, and a point on a road is moved to the nearest walkable cell', () => {
  const a = { x: 0.5, z: 4 };
  const b = { x: 40, z: 29 };
  assert.deepEqual(planner.route(a, b), planner.route(a, b));
  const r = planner.route(a, { x: 20, z: 32.5 })!; // on the road, one and a half metres from the kerb
  assert.ok(r);
  assert.equal(planner.route(a, { x: 20, z: 40 }), null, 'the middle of the street is too far from any walkable ground');
  const end = r[r.length - 1];
  assert.ok(mask.allowed(end.x, end.z));
});

test('planner: crossing the side street to the west block goes round by a painted crosswalk', () => {
  const r = planner.route({ x: -37, z: 10 }, { x: -51, z: 10 })!;
  assert.ok(r);
  const samples: Pt[] = [];
  let prev: Pt = { x: -37, z: 10 };
  for (const p of r) {
    for (let k = 0; k <= 10; k++) samples.push({ x: prev.x + ((p.x - prev.x) * k) / 10, z: prev.z + ((p.z - prev.z) * k) / 10 });
    prev = p;
  }
  assert.ok(samples.some((p) => p.x > -48 && p.x < -40 && ((p.z >= 24 && p.z <= 27) || (p.z >= -31.5 && p.z <= -28.5) || (p.z >= 53 && p.z <= 56))), 'passes over a side-street crosswalk');
});

test('planner: blocked boxes are never entered; the open door stays open', () => {
  const box = [{ id: 'shop', x0: -12, z0: -19, x1: 8, z1: 0.6 }];
  const p = createPlanner(mask, () => true, { blocked: box, open: [{ x: 0.5, z: 0.9, r: 1.5 }] });
  const r = p.route({ x: -20, z: 5 }, { x: 14, z: -6 }) ;
  if (r) for (const q of r) assert.ok(!(q.x > -12 && q.x < 8 && q.z > -19 && q.z < 0.6 && Math.hypot(q.x - 0.5, q.z - 0.9) > 1.5), `outside the box at ${q.x},${q.z}`);
});

test('planner: the extra clearance test (the navmesh) removes cells', () => {
  const wall = createPlanner(mask, (x) => !(x > -5 && x < -4)); // a wall across the lot
  assert.equal(wall.walkable(-4.5, 5), false);
  assert.equal(wall.walkable(-8, 5), true);
});

test('stepToward: a held direction gives a step on walkable ground; it slides along a curb and stops at a wall', () => {
  const east = stepToward({ x: 0, z: 29 }, 1, 0, planner)!;
  assert.ok(east.x > 1.5 && Math.abs(east.z - 29) < 0.5);
  // walking south from the sidewalk edge into the street: refused (or slid sideways), never onto the road
  const south = stepToward({ x: 20, z: 30.5 }, 0, 1, planner);
  if (south) assert.ok(mask.allowed(south.x, south.z));
  assert.equal(stepToward({ x: 0, z: 29 }, 0, 0, planner), null);
  const none = stepToward({ x: 0, z: 29 }, 1, 0, { walkable: () => false, lineClear: () => false });
  assert.equal(none, null);
});

test('zones of free points: the nearest named spot within reach, else the street; the sim accepts every zone for every walking role', () => {
  const spots = [
    { name: 'SPOT_banhmi_board', x: -3, z: -14 },
    { name: 'SPOT_counter_staff', x: 5, z: -8 },
    { name: 'SPOT_patio', x: -8, z: 9.25 },
    { name: 'SPOT_host', x: -1.7, z: -3.7 },
  ];
  assert.equal(zoneOfPoint(-3, -13, spots), 'kitchen');
  assert.equal(zoneOfPoint(5, -7, spots), 'front');
  assert.equal(zoneOfPoint(-8, 8, spots), 'patio');
  assert.equal(zoneOfPoint(30, 29, spots), 'street');
  const t = targetFor({ x: 30.012, z: 29.049 }, spots);
  assert.deepEqual(t, { zone: 'street', x: 30, z: 29.05 });
  for (const role of ['owner', 'cashier', 'cook', 'guest_walk'] as const) assert.equal(checkTarget(role, t), null);
});

test('named free places lie on walkable ground', () => {
  for (const [name, p] of Object.entries(walk.places)) assert.ok(mask.allowed(p.x, p.z), name);
});
