import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clampDt, createBridge, MAX_ADVANCE_MS, SnapshotBuffer, type WorkerLike } from '../../src/diorama/bridge.ts';
import { createVisualRng } from '../../src/diorama/visualRng.ts';
import { createArcPath, DEFAULT_CAR, joinPoints, laneTargets, spacingOf, stepCar, type CarKin, type LaneCar } from '../../src/diorama/actors/arcPath.ts';
import { counterQueuePlacement, guestClip, insideWaitPlacement, pickupWaitPlacement, queuePlacement, QUEUE_SPACING, guestTarget, indexSnapshot, OFFSTAGE, patioWaitPlacement, spotPlacement, staffPlacement, COUNTER_SPACING } from '../../src/diorama/actors/slots.ts';
import { QUALITY } from '../../src/diorama/quality.ts';
import type { PathsFile, SpotsFile } from '../../src/diorama/loaders.ts';
import { createSim } from '../../src/sim/engine.ts';
import type { SimEvent, SimSnapshot, SnapshotGuest } from '../../src/sim/types.ts';
import { content, scripted, SEED } from '../sim/helpers.ts';

const spots = JSON.parse(readFileSync('public/models/spots.json', 'utf8')) as SpotsFile;
const paths = JSON.parse(readFileSync('public/models/paths.json', 'utf8')) as PathsFile;

function snap(now: number, extra: Partial<SimSnapshot> = {}): SimSnapshot {
  return {
    now,
    localTime: '11:00',
    open: true,
    lane: [],
    cars: [],
    cashierQueue: [],
    pickupWait: [],
    waitingSeat: [],
    tables: [],
    guests: [],
    seats: {},
    player: null,
    burners: { busy: 0, held: 0, total: 2 },
    tickets: [],
    counts: { arrived: 0, served: 0, balked: 0, abandoned: 0, compliments: 0 },
    ...extra,
  };
}

// ------------------------------------------------------------------------------------------------ bridge

test('snapshot buffer: keeps two snapshots and blends over the previous arrival gap', () => {
  const buf = new SnapshotBuffer();
  assert.equal(buf.sample(0), null);
  buf.push(snap(10), 1000);
  assert.equal(buf.sample(1000)?.alpha, 1, 'one snapshot: nothing to blend');
  buf.push(snap(25), 1100);
  const s0 = buf.sample(1100)!;
  assert.equal(s0.alpha, 0);
  assert.equal(s0.gameNow, 10);
  const s1 = buf.sample(1150)!;
  assert.ok(Math.abs(s1.alpha - 0.5) < 1e-9);
  assert.ok(Math.abs(s1.gameNow - 17.5) < 1e-9);
  assert.equal(buf.sample(5000)!.alpha, 1, 'clamped at the newest snapshot');
  buf.push(snap(40), 1300);
  assert.equal(buf.sample(1300)!.from.now, 25, 'only the last two are kept');
});

class FakeWorker implements WorkerLike {
  sent: unknown[] = [];
  onmessage: WorkerLike['onmessage'] = null;
  terminated = false;
  postMessage(m: unknown) {
    this.sent.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: unknown) {
    this.onmessage?.({ data } as never);
  }
}

test('bridge: advance clamps long frames, pauses while hidden, hands events over once, interpolates snapshots', () => {
  const w = new FakeWorker();
  let t = 0;
  const vis = { hidden: false };
  const bridge = createBridge({ worker: w, now: () => t, visibility: vis });
  bridge.advance(16);
  bridge.advance(5000);
  assert.deepEqual(w.sent, [
    { type: 'advance', realDtMs: 16 },
    { type: 'advance', realDtMs: MAX_ADVANCE_MS },
  ]);
  vis.hidden = true;
  bridge.advance(16);
  assert.equal(w.sent.length, 2, 'nothing is sent while the tab is hidden');
  assert.equal(bridge.paused, true);
  vis.hidden = false;
  const seen: number[] = [];
  bridge.onEvents((e) => seen.push(e.length));
  const ev = { type: 'shop_opened', t: 1 } as SimEvent;
  w.emit({ type: 'events', events: [ev] });
  assert.deepEqual(bridge.drainEvents(), [ev]);
  assert.deepEqual(bridge.drainEvents(), []);
  assert.deepEqual(seen, [1]);
  t = 100;
  w.emit({ type: 'snapshot', snapshot: snap(0) });
  t = 200;
  w.emit({ type: 'snapshot', snapshot: snap(15) });
  const s = bridge.sample(250)!;
  assert.equal(s.alpha, 0.5);
  assert.equal(bridge.latest?.now, 15);
  bridge.dispose();
  assert.equal(w.terminated, true);
  assert.equal(clampDt(-4), 0);
  assert.equal(clampDt(Number.NaN), 0);
});

// ------------------------------------------------------------------------------------------------ slots

test('slot to world: staff, offstage, counter queue, patio, seats all come from spots.json', () => {
  const stove = staffPlacement(spots, 'SPOT_stove');
  assert.deepEqual([stove.x, stove.z], [spots.spots.SPOT_stove.pos[0], spots.spots.SPOT_stove.pos[2]]);
  const off = staffPlacement(spots, OFFSTAGE);
  assert.deepEqual([off.x, off.z], [spots.spots.SPOT_offstage_staff.pos[0], spots.spots.SPOT_offstage_staff.pos[2]]);
  assert.deepEqual(staffPlacement(spots, 'NOT_A_SLOT'), staffPlacement(spots, 'SPOT_stove'));
  const q0 = counterQueuePlacement(spots, 0);
  const q2 = counterQueuePlacement(spots, 2);
  assert.equal(q0.x, spots.spots.SPOT_counter.pos[0]);
  const f = spots.spots.SPOT_counter.facing!;
  assert.ok(Math.abs(q2.z - (q0.z - f[1] * COUNTER_SPACING * 2)) < 1e-9, 'line grows away from the counter');
  const p0 = patioWaitPlacement(spots, 0);
  const p7 = patioWaitPlacement(spots, 7);
  assert.notDeepEqual([p0.x, p0.z], [p7.x, p7.z]);
  const g = (over: Partial<SnapshotGuest>): SnapshotGuest => ({ id: 'G1', archetype: 'cyclist', channel: 'walk_up', language: 'en', phase: 'waiting_order', patience: 1, vehicleId: null, seatId: null, partySize: 1, area: null, tableId: null, ticketId: null, ...over });
  const sn = snap(0, { counter: ['G1', 'G2'], cashierQueue: ['G1', 'G2'], pickupWait: ['G4'], waitingSeat: ['G5'], guests: [g({}), g({ id: 'G2' }), g({ id: 'G3', channel: 'dine_in', phase: 'arriving' }), g({ id: 'G4', phase: 'waiting_food' }), g({ id: 'G5', channel: 'dine_in', phase: 'waiting_seat' })] });
  const ix = indexSnapshot(sn);
  assert.equal(guestTarget(sn.guests[0], spots, ix, paths).mode, 'queue');
  const q1 = guestTarget(sn.guests[1], spots, ix, paths).placement!;
  assert.ok(Math.abs(Math.hypot(q1.x - q0.x, q1.z - q0.z) - QUEUE_SPACING) < 0.05, 'second guest stands 0.9 m along PATH_cashier_queue');
  assert.deepEqual(queuePlacement(spots, null, 1), counterQueuePlacement(spots, 1), 'no path: straight line');
  assert.equal(guestTarget(sn.guests[3], spots, ix, paths).mode, 'pickup');
  assert.equal(guestTarget(sn.guests[4], spots, ix, paths).mode, 'wait_inside');
  const pw = pickupWaitPlacement(spots, 0), iw = insideWaitPlacement(spots, 3);
  assert.ok(Math.hypot(pw.x - spots.spots.SPOT_pickup_wait.pos[0], pw.z - spots.spots.SPOT_pickup_wait.pos[2]) < 1.5);
  assert.ok(Math.hypot(iw.x - spots.spots.SPOT_wait_inside.pos[0], iw.z - spots.spots.SPOT_wait_inside.pos[2]) < 1.5);
  assert.equal(guestTarget(sn.guests[2], spots, ix, paths).mode, 'patio');
  const seated = guestTarget(g({ seatId: 'SEAT_T1_1' }), spots, ix);
  assert.equal(seated.mode, 'seat');
  assert.equal(seated.placement?.x, spots.spots.SEAT_T1_1.pos[0]);
  assert.equal(guestTarget(g({ vehicleId: 'C1', channel: 'drive_thru' }), spots, ix).mode, 'car');
  assert.equal(guestClip(g({ phase: 'ordering' }), 'queue'), 'talk');
  assert.equal(guestClip(g({ phase: 'waiting_food', patience: 0.2 }), 'pickup'), 'check_phone');
  assert.equal(spotPlacement(spots, 'SPOT_nope'), null);
});

// ------------------------------------------------------------------------------------------------ lane following

const lanePts = paths.paths.PATH_lane.points;
const lane = createArcPath(lanePts);

test('arc path: length matches paths.json, sampling is continuous and clamped', () => {
  assert.ok(Math.abs(lane.length - paths.paths.PATH_lane.length) < 0.5);
  const a = lane.sample(10);
  const b = lane.sample(10.01);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.02);
  const end = lane.sample(1e9);
  assert.deepEqual([end.x, end.z], [lanePts.at(-1)![0], lanePts.at(-1)![2]]);
  assert.equal(lane.sample(-5).x, lanePts[0][0]);
  const op = spots.spots.SPOT_order_point.pos;
  const s = lane.nearest(op[0], op[2]);
  const at = lane.sample(s);
  assert.ok(Math.hypot(at.x - op[0], at.z - op[2]) < 0.5, 'order point lies on the lane');
  assert.equal(joinPoints([[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [2, 0, 0]]).length, 3, 'duplicate joints are dropped');
});

const stops = () => {
  const o = spots.spots.SPOT_order_point.pos;
  const w = spots.spots.SPOT_window_car.pos;
  return { order: lane.nearest(o[0], o[2]), window: lane.nearest(w[0], w[2]), end: lane.length };
};

test('laneTargets: window, order point and creep take their stops; queued cars stand one spacing apart', () => {
  const st = stops();
  assert.ok(st.window > st.order);
  const order: LaneCar[] = [
    { id: 'A', state: 'window' },
    { id: 'B', state: 'order_point' },
    { id: 'C', state: 'queue' },
    { id: 'D', state: 'queue' },
    { id: 'E', state: 'enter_lane' },
  ];
  const t = laneTargets(order, st);
  const sp = spacingOf(DEFAULT_CAR);
  assert.equal(t.get('A'), st.window);
  assert.ok(t.get('B')! <= st.order + 1e-9);
  assert.ok(Math.abs(t.get('C')! - (t.get('B')! - sp)) < 1e-9);
  assert.ok(Math.abs(t.get('E')! - (t.get('D')! - sp)) < 1e-9);
  assert.ok(sp >= 1.2 * DEFAULT_CAR.length - 1e-9, 'spacing is 1.2 car lengths');
});

test('stepCar: eases to a stop, never overshoots, never closes below the spacing, brake lights on while stopping', () => {
  let c: CarKin = { s: 0, v: 0, braking: false };
  let sawBrake = false;
  let maxV = 0;
  for (let i = 0; i < 2000; i++) {
    c = stepCar(c, 40, null, 1 / 60);
    assert.ok(c.s <= 40 + 1e-9);
    maxV = Math.max(maxV, c.v);
    if (c.braking && c.v > 0.5) sawBrake = true;
  }
  assert.ok(Math.abs(c.s - 40) < 0.05, `stopped at target, got ${c.s}`);
  assert.ok(c.v < 0.05);
  assert.ok(maxV <= DEFAULT_CAR.vMax + 1e-9);
  assert.ok(sawBrake);
  // follower never gets closer than one spacing to a stationary leader
  let f: CarKin = { s: 0, v: 0, braking: false };
  const leader = 30;
  for (let i = 0; i < 3000; i++) {
    f = stepCar(f, 100, leader, 1 / 60);
    assert.ok(leader - f.s >= spacingOf(DEFAULT_CAR) - 1e-6);
  }
  assert.ok(Math.abs(leader - f.s - spacingOf(DEFAULT_CAR)) < 0.05, 'ends one spacing behind');
});

test('lane convoy: six cars from the lane entry keep 1.2 car lengths all the way to the stops', () => {
  const st = stops();
  const entry = Math.max(0, lane.nearest(...(([x, , z]) => [x, z] as [number, number])(spots.spots.SPOT_lane_entry_sign.pos)) - 20);
  const ids = ['A', 'B', 'C', 'D', 'E', 'F'];
  const order: LaneCar[] = ids.map((id, i) => ({ id, state: i === 0 ? 'order_point' : 'queue' }));
  const targets = laneTargets(order, st);
  const cars = new Map<string, CarKin>(ids.map((id, i) => [id, { s: entry - i * 2, v: 0, braking: false }]));
  const sp = spacingOf(DEFAULT_CAR);
  for (let step = 0; step < 60 * 90; step++) {
    let ahead: number | null = null;
    for (const id of ids) {
      const k = stepCar(cars.get(id)!, targets.get(id)!, ahead, 1 / 60);
      cars.set(id, k);
      ahead = k.s;
    }
    // After the initial bunching (cars start 2 m apart) the clamp may not hold them closer than they began.
    if (step > 60 * 80) {
      for (let i = 1; i < ids.length; i++) assert.ok(cars.get(ids[i - 1])!.s - cars.get(ids[i])!.s >= sp - 1e-6);
    }
  }
  for (const id of ids) assert.ok(Math.abs(cars.get(id)!.s - Math.min(targets.get(id)!, cars.get(id)!.s + 100)) < 0.5, `${id} reached its slot`);
  assert.ok(cars.get('A')!.s <= st.order + 1e-6);
});

// ------------------------------------------------------------------------------------------------ quality

test('quality tiers: caps per plan 9.4 and the lighter tiers below them', () => {
  assert.equal(QUALITY.low.maxGuests, 15);
  assert.equal(QUALITY.low.maxCars, 8);
  assert.equal(QUALITY.medium.maxGuests, 25);
  assert.equal(QUALITY.medium.maxCars, 12);
  assert.equal(QUALITY.high.maxGuests, 30);
  assert.equal(QUALITY.low.maxPixelRatio, 1);
  assert.equal(QUALITY.low.shadowMapSize, 1024);
  assert.equal(QUALITY.high.tiltShift, true);
  assert.ok(QUALITY.saver.maxGuests < QUALITY.low.maxGuests && QUALITY.saver.maxCars < QUALITY.low.maxCars);
}
);

// ------------------------------------------------------------------------------------------------ visual RNG isolation

test('visual RNG: deterministic, forks are independent, and drawing from it never changes the sim', () => {
  const a = createVisualRng(7);
  const b = createVisualRng(7);
  assert.deepEqual([a.next(), a.next(), a.next()], [b.next(), b.next(), b.next()]);
  const f1 = createVisualRng(7).fork('blink:anh');
  const f2 = createVisualRng(7).fork('blink:son');
  assert.notEqual(f1.next(), f2.next());
  const r = createVisualRng(1);
  for (let i = 0; i < 1000; i++) {
    const v = r.range(3, 6);
    assert.ok(v >= 3 && v < 6);
  }
  const run = (noise: boolean) => {
    const sim = createSim(content, scripted([{ atSec: 0, dishId: 'cn-thit-kho', channel: 'drive_thru' }, { atSec: 5, dishId: 'fav-goi-cuon', channel: 'walk_up' }]), SEED);
    const vis = createVisualRng(SEED);
    sim.command({ type: 'open_shop' });
    for (let i = 0; i < 400; i++) {
      if (noise) for (let k = 0; k < 17; k++) vis.next();
      sim.step(5);
    }
    return JSON.stringify(sim.eventLog());
  };
  assert.equal(run(true), run(false), 'visual draws are invisible to the sim');
  const src = readFileSync('src/diorama/visualRng.ts', 'utf8');
  assert.equal(/from ['"][^'"]*sim\/rng/.test(src), false, 'visualRng does not import the sim RNG');
  for (const f of ['bridge.ts', 'actors/arcPath.ts', 'actors/slots.ts']) assert.equal(/Math\.random\(/.test(readFileSync(`src/diorama/${f}`, 'utf8')), false);
});

// ------------------------------------------------------------------------------------------------ palette swaps

import { fitHat, ONE_SHOT } from '../../src/diorama/actors/character.ts';
import { applyRemap, buildRemap, faceRect, faceUv, lookChannels, swatchCell, type CharacterLook, type CharLayout } from '../../src/diorama/actors/palette.ts';

const layout = JSON.parse(readFileSync('public/models/chars_layout.json', 'utf8')) as CharLayout;
const looks = JSON.parse(readFileSync('src/content/guestLooks.json', 'utf8')) as { heroes: Record<string, CharacterLook>; archetypes: Record<string, CharacterLook[]>; passers: CharacterLook[] };

test('palette: swatch cells, channel remap, face rectangles', () => {
  assert.deepEqual(swatchCell('jade:3', layout), [layout.swatch.paletteRows.indexOf('jade'), 3]);
  assert.deepEqual(swatchCell('skin_tan:1', layout), [layout.skins.skin_tan, 1]);
  assert.deepEqual(swatchCell('hair_black', layout), [layout.hairs.hair_black, 3]);
  assert.throws(() => swatchCell('plum:3', layout));
  assert.throws(() => swatchCell('jade:9', layout));
  const cell = layout.swatch.cellPx;
  const atlas = layout.atlas;
  const topMain = layout.channels.CH_TOP;
  // a fake uv attribute with one vertex on the CH_TOP main cell and one elsewhere
  const data = [((topMain.cols.main + 0.5) * cell) / atlas.w, ((topMain.row + 0.5) * cell) / atlas.h, 0.01, 0.01];
  const uv = { getX: (i: number) => data[i * 2], getY: (i: number) => data[i * 2 + 1], setXY: (i: number, x: number, y: number) => { data[i * 2] = x; data[i * 2 + 1] = y; } };
  const remap = buildRemap(layout, { CH_TOP: { main: 'jade:5' } });
  assert.equal(applyRemap(uv, 0, 2, remap, layout), 1);
  const [r, c] = swatchCell('jade:5', layout);
  assert.ok(Math.abs(data[0] - ((c + 0.5) * cell) / atlas.w) < 1e-9);
  assert.ok(Math.abs(data[1] - ((r + 0.5) * cell) / atlas.h) < 1e-9);
  assert.equal(data[2], 0.01, 'unrelated vertices stay put');
  // every look in guestLooks.json resolves to real swatches
  const all: CharacterLook[] = [...Object.values(looks.heroes), ...Object.values(looks.archetypes).flat(), ...looks.passers];
  assert.ok(all.length >= 20);
  for (const look of all) buildRemap(layout, lookChannels(look));
  // face states are distinct rectangles inside the atlas, and the neutral rectangle maps onto itself
  const n = faceRect(layout, 'neutral');
  const s = faceRect(layout, 'smile');
  assert.notDeepEqual(n, s);
  for (const f of [n, s]) assert.ok(f[0] >= 0 && f[2] <= 1 && f[1] >= 0 && f[3] <= 1 && f[2] > f[0] && f[3] > f[1]);
  const mid: [number, number] = [(n[0] + n[2]) / 2, (n[1] + n[3]) / 2];
  assert.deepEqual(faceUv(layout, 'neutral', mid[0], mid[1]).map((x) => +x.toFixed(9)), mid.map((x) => +x.toFixed(9)));
  const sm = faceUv(layout, 'smile', mid[0], mid[1]);
  assert.ok(Math.abs(sm[0] - (s[0] + s[2]) / 2) < 1e-9 && Math.abs(sm[1] - (s[1] + s[3]) / 2) < 1e-9);
});

test('guest looks cover every archetype in guests.json with at least one variant', async () => {
  const guests = JSON.parse(readFileSync('src/content/guests.json', 'utf8')) as { archetypes: { id: string }[] };
  for (const a of guests.archetypes) assert.ok((looks.archetypes[a.id]?.length ?? 0) >= 1, `look for ${a.id}`);
});

test('Son keeps short curly hair (v6 9): curly_short exists in the kit, hats are fitted on the curls, fitHat is identity without a fit', () => {
  const son = looks.heroes.son as CharacterLook & { hatFit?: { scale: number; lift: number } };
  assert.equal(son.hair.style, 'curly_short');
  assert.ok((layout as unknown as { hairStyles?: string[] }).hairStyles?.includes('curly_short') ?? JSON.stringify(layout).includes('"curly_short"'));
  assert.ok(son.hatFit && son.hatFit.scale >= 1 && son.hatFit.scale <= 1.2 && son.hatFit.lift >= 0 && son.hatFit.lift <= 0.05);
  const id = { pos: [0, 1, 0] as [number, number, number], quat: [0, 0, 0, 1] as [number, number, number, number], scale: 1.5 };
  assert.deepEqual(fitHat(id, { x: 0, y: 1.1, z: 0 }, undefined), id);
  const fitted = fitHat(id, { x: 0, y: 1.1, z: 0 }, { scale: 1.1, lift: 0.02 });
  assert.ok(Math.abs(fitted.scale - 1.65) < 1e-9);
  // scaling about the hat base keeps the base centre where it was (up to the lift)
  assert.ok(Math.abs(fitted.pos[1] - (1 + 1.5 * 1.1 * (1 - 1.1) + 0.02)) < 1e-9);
  for (const nm of ['bottle', 'can', 'glass_wine', 'glass_beer', 'juice_cup', 'id_card', 'banhmi_wrapped', 'soup_bowl', 'ladle', 'basket']) assert.ok(JSON.stringify(layout).includes(`"${nm}"`), `prop ${nm} in the kit`);
});

test('Son hair (bug fix): crown and fringe curls are separate kit parts that hats hide; the hat fit only adds a little room', () => {
  const src = readFileSync('src/diorama/actors/character.ts', 'utf8');
  assert.ok(src.includes('SK_hair_curly_short_top') && src.includes('SK_hair_curly_short_fringe'));
  const hairStyles = (layout as unknown as { rig?: { hairStyles?: string[] } }).rig?.hairStyles ?? [];
  assert.ok(hairStyles.includes('curly_short_top') && hairStyles.includes('curly_short_fringe'));
  const son = looks.heroes.son as CharacterLook & { hatFit?: { scale: number; lift: number; cap_front?: { scale: number } } };
  assert.ok(son.hatFit && son.hatFit.scale <= 1.06 && (son.hatFit.cap_front?.scale ?? 1) <= 1.06);
});

test('v6.1: the home markers load, the closing clips are one-shots, and there is no side_hug', () => {
  assert.ok(JSON.stringify(spots).includes('SPOT_home'));
  assert.ok(JSON.stringify(paths).includes('PATH_walk_home'));
  for (const c of ['hug', 'cheek_kiss', 'pat_shoulder', 'cheers_cup', 'show_id']) assert.ok(ONE_SHOT.has(c), c);
  assert.equal(ONE_SHOT.has('side_hug'), false);
  assert.equal(readFileSync('tools/blender/anims.py', 'utf8').includes("clip('side_hug'"), false);
});

// ------------------------------------------------------------------------------------------------ navigation

import { BoxGeometry, Mesh as ThreeMesh, PlaneGeometry } from 'three';
import { buildNavMesh, createStraightNav, navFromMesh } from '../../src/diorama/actors/crowd.ts';

test('straight nav fallback walks at the agent speed and reports arrival', () => {
  const nav = createStraightNav();
  const a = nav.addAgent(0, 0, 0, 2);
  a.moveTo(4, 0);
  for (let i = 0; i < 60; i++) nav.update(1 / 30);
  assert.ok(Math.abs(a.x - 4) < 1e-6 && a.arrived());
  assert.equal(nav.kind, 'straight');
  a.remove();
});

test('recast navmesh: agents walk around an obstacle that is cut out of the walkable mesh', async () => {
  const floor = new ThreeMesh(new PlaneGeometry(20, 20, 20, 20).rotateX(-Math.PI / 2));
  const wall = new ThreeMesh(new BoxGeometry(1, 3, 10).translate(0, 1.5, 0));
  floor.name = 'NAV_walkable';
  floor.updateMatrixWorld(true);
  wall.updateMatrixWorld(true);
  const navMesh = await buildNavMesh([floor, wall], { cellSize: 0.25, cellHeight: 0.2, agentRadius: 0.3, agentHeight: 1.2, agentClimb: 0.4, maxAgents: 8 });
  assert.ok(navMesh, 'navmesh built');
  const nav = navFromMesh(navMesh!);
  const a = nav.addAgent(-6, 0, 0, 3);
  a.moveTo(6, 0);
  let crossedWall = false;
  let maxAbsZ = 0;
  for (let i = 0; i < 20 * 30; i++) {
    nav.update(1 / 30);
    maxAbsZ = Math.max(maxAbsZ, Math.abs(a.z));
    if (Math.abs(a.x) < 0.4 && Math.abs(a.z) < 4.5) crossedWall = true;
    if (a.arrived()) break;
  }
  assert.equal(crossedWall, false, 'went around the wall, not through it');
  assert.ok(maxAbsZ > 4.5, 'detoured past the end of the wall');
  assert.ok(a.arrived(0.6), 'reached the far side');
  assert.equal(nav.kind, 'navmesh');
  nav.dispose();
});

// ------------------------------------------------------------------------------------------------ ambient traffic

import { createTraffic, firstCrossing, groupOf, lightState, LIGHT, LIGHT_PERIOD, stopLines } from '../../src/diorama/actors/traffic.ts';

test('traffic light cycle: green 20, yellow 3, red 23; the side street is the other half of the cycle', () => {
  assert.equal(lightState(0, 'street').colour, 'green');
  assert.equal(lightState(LIGHT.green + 0.1, 'street').colour, 'yellow');
  assert.equal(lightState(LIGHT.green + LIGHT.yellow + 0.1, 'street').colour, 'red');
  assert.equal(lightState(LIGHT_PERIOD + 1, 'street').colour, 'green');
  assert.equal(LIGHT_PERIOD, 46);
  assert.equal(lightState(0, 'side').colour, 'red');
  assert.equal(lightState(LIGHT_PERIOD / 2 + 1, 'side').colour, 'green');
  assert.equal(groupOf('PATH_street_E'), 'street');
  assert.equal(groupOf('PATH_side_N'), 'side');
});

const ambient = Object.fromEntries(Object.entries(paths.paths).filter(([n]) => /^PATH_(street|side)_/.test(n)).map(([n, p]) => [n, p.points]));

test('ambient traffic: stop lines come from path crossings, cars stop on red, keep spacing and never exceed the cap', () => {
  const arcs = Object.fromEntries(Object.entries(ambient).map(([n, p]) => [n, createArcPath(p)]));
  const stops = stopLines(arcs);
  for (const n of Object.keys(arcs)) assert.ok(stops[n] !== null, `${n} meets the cross street`);
  const x = firstCrossing(arcs.PATH_street_W, [arcs.PATH_side_N, arcs.PATH_side_S]);
  assert.ok(x !== null && x > 0);
  const rng = createVisualRng(3);
  const traffic = createTraffic(ambient, ['sedan', 'pickup_a', 'suv'], rng, { cap: 5, spawnEvery: [0.5, 1] });
  const sp = spacingOf(DEFAULT_CAR);
  let t = 0;
  let maxCars = 0;
  let sawStopped = false;
  for (let i = 0; i < 60 * 240; i++) {
    traffic.update(1 / 60, t);
    t += 1 / 60;
    maxCars = Math.max(maxCars, traffic.cars.length);
    for (const name of Object.keys(arcs)) {
      const lane = traffic.cars.filter((c) => c.path === name).sort((a, b) => b.kin.s - a.kin.s);
      for (let k = 1; k < lane.length; k++) assert.ok(lane[k - 1].kin.s - lane[k].kin.s >= sp - 1e-6, 'spacing holds');
      for (const c of lane) {
        const stop = stops[name]!;
        const light = lightState(t, groupOf(name));
        if (light.colour === 'red' && c.kin.s < stop - 0.5 && c.kin.s > stop - 12 && c.kin.v < 0.05) sawStopped = true;
        // a car that is before the line on red (with room to brake) never crosses it
        if (light.colour === 'red' && light.remaining < LIGHT.red - 6 && c.kin.s < stop - 12) assert.ok(c.kin.s <= stop + 1e-6);
      }
    }
  }
  assert.ok(maxCars <= 5, `cap respected (${maxCars})`);
  assert.ok(maxCars >= 2, 'cars do appear');
  assert.ok(sawStopped, 'at least one car waited at a red light');
});
