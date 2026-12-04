// Role-play camera (v5 8.4): a perspective camera over the shoulder of one person (or behind one car), springs for position
// and yaw, a collision pull-in against the hidden COL_* meshes, and the fixed zone cameras reduced motion cuts between.
// The math here is pure (node-tested); `createCollider` is the only part that touches three meshes. Poses come out in the
// pivot / direction / distance / half-height form views.ts uses, so the overview and interior transitions can blend into it.
// Offsets are in metres of the scene. The plan's numbers assumed 1.2 m people; the scene draws them at ACTOR_SCALE 1.5 (1.8 m),
// so the person offsets are stretched to keep the same framing.
import { Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3, type BufferGeometry, type Object3D } from 'three';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import type { SpotsFile } from './loaders.ts';
import type { Pose } from './views.ts';

export type ZoneName = 'kitchen' | 'front' | 'floor' | 'patio' | 'lane';
export const ZONES: readonly ZoneName[] = ['kitchen', 'front', 'floor', 'patio', 'lane'];

export interface FollowParams {
  /** Metres behind the subject (along its forward direction), to the right of it, and above the ground. */
  back: number;
  right: number;
  up: number;
  /** Look-at point: this far ahead of the subject, at this height. */
  lookAhead: number;
  lookY: number;
}

export const FOLLOW_PERSON: FollowParams = { back: 3.1, right: 0.55, up: 2.7, lookAhead: 1.5, lookY: 1.0 };
export const FOLLOW_CAR: FollowParams = { back: 6.0, right: 0, up: 3.2, lookAhead: 5.0, lookY: 1.0 };

export const FOLLOW_HFOV_DEG = 62;
export const FOLLOW_VFOV_MIN_DEG = 40;
export const FOLLOW_VFOV_CAP_DEG = 78;
export const POS_HALF_LIFE_S = 0.18;
export const YAW_HALF_LIFE_S = 0.25;
export const YAW_MAX_DEG_PER_S = 120;
/** The camera never gets closer to the look-at point than this when a wall is in the way. */
export const COLLISION_MIN_DIST_M = 0.9;
export const COLLISION_MARGIN_M = 0.2;
export const TRANSITION_FROM_OVERVIEW_MS = 900;
export const TRANSITION_FROM_INTERIOR_MS = 600;

const rad = (d: number) => (d * Math.PI) / 180;
export type V3 = [number, number, number];

/** Vertical field of view for a viewport: horizontal 62 degrees on narrow screens (portrait), never under 40 or over 78 vertical. */
export function followVfov(aspect: number): number {
  const a = Math.max(0.1, aspect);
  const v = (2 * Math.atan(Math.tan(rad(FOLLOW_HFOV_DEG) / 2) / a) * 180) / Math.PI;
  return Math.min(FOLLOW_VFOV_CAP_DEG, Math.max(FOLLOW_VFOV_MIN_DEG, v));
}

export interface FollowSubject {
  x: number;
  y: number;
  z: number;
  /** Heading: forward is (sin yaw, cos yaw) on the ground. */
  yaw: number;
  kind: 'person' | 'car';
  zone: ZoneName;
}

export interface CamPose {
  pos: V3;
  look: V3;
}

/** The camera spot and look-at point for a subject and heading (no smoothing, no collision). */
export function desiredPose(s: Pick<FollowSubject, 'x' | 'y' | 'z' | 'kind'>, yaw: number, params?: FollowParams): CamPose {
  const p = params ?? (s.kind === 'car' ? FOLLOW_CAR : FOLLOW_PERSON);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // right-hand side of a thing facing (fx, fz) with Y up
  const rx = -fz;
  const rz = fx;
  return {
    pos: [s.x - fx * p.back + rx * p.right, s.y + p.up, s.z - fz * p.back + rz * p.right],
    look: [s.x + fx * p.lookAhead, s.y + p.lookY, s.z + fz * p.lookAhead],
  };
}

/** Casts a ray and returns the distance of the nearest hit within `maxDist`, or null. */
export type Cast = (origin: V3, dir: V3, maxDist: number) => number | null;

/** Pulls the camera toward the look-at point when something solid is between them (hit distance minus a margin, at least 0.9 m). */
export function collide(look: V3, desired: V3, cast: Cast): V3 {
  const d: V3 = [desired[0] - look[0], desired[1] - look[1], desired[2] - look[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return desired;
  const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
  const hit = cast(look, dir, len);
  if (hit === null) return desired;
  const dist = Math.max(COLLISION_MIN_DIST_M, Math.min(len, hit - COLLISION_MARGIN_M));
  return [look[0] + dir[0] * dist, look[1] + dir[1] * dist, look[2] + dir[2] * dist];
}

// ------------------------------------------------------------------------------------------------ springs

/** Spring omega for a critically damped spring whose step response reaches half way after `halfLife` seconds. */
export const omegaFor = (halfLife: number): number => 1.678 / Math.max(1e-3, halfLife);

export interface Spring {
  x: number;
  v: number;
}

/** Advances a critically damped spring toward `target` (exact solution, stable for any dt). */
export function stepSpring(s: Spring, target: number, halfLife: number, dt: number): void {
  const w = omegaFor(halfLife);
  const d = s.x - target;
  const e = Math.exp(-w * dt);
  const tmp = (s.v + w * d) * dt;
  s.x = target + (d + tmp) * e;
  s.v = (s.v - w * tmp) * e;
}

export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Yaw spring: shortest way round, limited to 120 degrees a second. */
export function stepYaw(yaw: number, target: number, dt: number): number {
  const delta = wrapAngle(target - yaw);
  const w = omegaFor(YAW_HALF_LIFE_S);
  // first-order approach with the same half-life feel, then the rate cap
  const want = delta * (1 - Math.exp(-w * dt));
  const cap = rad(YAW_MAX_DEG_PER_S) * dt;
  return wrapAngle(yaw + Math.max(-cap, Math.min(cap, want)));
}

export interface FollowRig {
  /** Moves the smoothed camera toward the subject. `snap` jumps there (first frame, reduced motion, a new subject). */
  step(dt: number, subject: FollowSubject, snap?: boolean): void;
  readonly pos: V3;
  readonly look: V3;
  readonly yaw: number;
  /** Pose in the pivot/direction form for a viewport aspect; null before the first step. */
  pose(aspect: number): Pose | null;
  reset(): void;
}

export function createFollowRig(cast: Cast | null): FollowRig {
  const sp = { px: { x: 0, v: 0 }, py: { x: 0, v: 0 }, pz: { x: 0, v: 0 }, lx: { x: 0, v: 0 }, ly: { x: 0, v: 0 }, lz: { x: 0, v: 0 } };
  let yaw = 0;
  let ready = false;
  let outPos: V3 = [0, 0, 0];
  let outLook: V3 = [0, 0, 1];
  const rig: FollowRig = {
    step(dt, s, snap = false) {
      const first = !ready || snap;
      yaw = first ? s.yaw : stepYaw(yaw, s.yaw, dt);
      const want = desiredPose(s, yaw);
      const target = cast ? collide(want.look, want.pos, cast) : want.pos;
      const set = (spring: Spring, v: number) => {
        if (first) {
          spring.x = v;
          spring.v = 0;
        } else stepSpring(spring, v, POS_HALF_LIFE_S, dt);
      };
      set(sp.px, target[0]);
      set(sp.py, target[1]);
      set(sp.pz, target[2]);
      set(sp.lx, want.look[0]);
      set(sp.ly, want.look[1]);
      set(sp.lz, want.look[2]);
      ready = true;
      const look: V3 = [sp.lx.x, sp.ly.x, sp.lz.x];
      const pos: V3 = [sp.px.x, sp.py.x, sp.pz.x];
      // the smoothed camera is checked once more: a fast turn must not swing it through a wall
      outPos = cast ? collide(look, pos, cast) : pos;
      outLook = look;
    },
    get pos() {
      return outPos;
    },
    get look() {
      return outLook;
    },
    get yaw() {
      return yaw;
    },
    pose(aspect) {
      if (!ready) return null;
      const d: V3 = [outPos[0] - outLook[0], outPos[1] - outLook[1], outPos[2] - outLook[2]];
      const dist = Math.hypot(d[0], d[1], d[2]) || 1;
      const vfov = followVfov(aspect);
      return { pivot: [...outLook] as V3, dir: [d[0] / dist, d[1] / dist, d[2] / dist], dist, halfH: dist * Math.tan(rad(vfov) / 2) };
    },
    reset() {
      ready = false;
    },
  };
  return rig;
}

// ------------------------------------------------------------------------------------------------ zones (reduced motion)

const KITCHEN_SLOT = /^SPOT_(stove|burner|grill|board|banhmi_board|rolls|drinks|pack|pass|handoff|fridge)/;
const FRONT_SLOT = /^SPOT_(counter|counter_staff|window|window_car|bell|host|pickup_wait|menu_indoor)/;

/** Which zone camera frames a character standing at an abstract slot, seat or guest mode. */
export function zoneForSlot(slot: string | null | undefined): ZoneName {
  if (!slot) return 'front';
  if (KITCHEN_SLOT.test(slot)) return 'kitchen';
  if (FRONT_SLOT.test(slot)) return 'front';
  const seat = /^(?:SEAT|SPOT)_(?:T|table_)(\d+)/.exec(slot);
  if (seat) return Number(seat[1]) >= 7 ? 'floor' : 'patio';
  if (/^SPOT_(wait_inside|dining|way_floor|way_door|way_cashier)/.test(slot)) return 'floor';
  if (/^SPOT_(order_point|menuboard|lane)|^PATH_lane/.test(slot)) return 'lane';
  if (/patio/.test(slot)) return 'patio';
  return 'front';
}

/** Fixed pose of a zone camera from its marker: position, the facing direction and pitch it looks along. */
export function zonePose(spots: SpotsFile, zone: ZoneName, aspect: number): Pose | null {
  const m = spots.spots[`SPOT_cam_${zone}`];
  if (!m) return null;
  const f = m.facing ?? [0, -1];
  const flen = Math.hypot(f[0], f[1]) || 1;
  const pitch = rad(m.pitch ?? 35);
  const fovBase = m.fov ?? 42;
  // look direction: along facing, tilted down by the pitch
  const dir: V3 = [(f[0] / flen) * Math.cos(pitch), -Math.sin(pitch), (f[1] / flen) * Math.cos(pitch)];
  // portrait screens widen the vertical fov so the horizontal one stays usable
  const wide = (2 * Math.atan(Math.tan(rad(30)) / Math.max(0.1, aspect)) * 180) / Math.PI;
  const vfov = Math.min(75, Math.max(fovBase, wide));
  const dist = 10;
  return {
    pivot: [m.pos[0] + dir[0] * dist, m.pos[1] + dir[1] * dist, m.pos[2] + dir[2] * dist],
    dir: [-dir[0], -dir[1], -dir[2]],
    dist,
    halfH: dist * Math.tan(rad(vfov) / 2),
  };
}

// ------------------------------------------------------------------------------------------------ collision against COL_* meshes

export interface Collider {
  cast: Cast;
  dispose(): void;
}

(Mesh.prototype as unknown as { raycast: unknown }).raycast = acceleratedRaycast;

/** BVH ray tests against the hidden collision meshes (COL_restaurant, COL_interior, COL_props), built once. */
export function createCollider(nodes: readonly Object3D[]): Collider {
  const meshes: Mesh[] = [];
  const geometries = new Set<BufferGeometry>();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  for (const n of nodes) {
    n.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.material = material; // never drawn; two-sided so a ray from inside a box still hits it
      meshes.push(m);
      if (!geometries.has(m.geometry)) {
        geometries.add(m.geometry);
        (m.geometry as BufferGeometry & { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree = computeBoundsTree;
        (m.geometry as BufferGeometry & { computeBoundsTree: () => void }).computeBoundsTree();
      }
    });
  }
  const ray = new Raycaster();
  (ray as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
  const o = new Vector3();
  const d = new Vector3();
  return {
    cast(origin, dir, maxDist) {
      if (meshes.length === 0) return null;
      o.set(origin[0], origin[1], origin[2]);
      d.set(dir[0], dir[1], dir[2]);
      ray.set(o, d);
      ray.near = 0;
      ray.far = maxDist;
      const hits = ray.intersectObjects(meshes, false);
      return hits.length > 0 ? hits[0].distance : null;
    },
    dispose() {
      meshes.length = 0;
      geometries.clear();
      material.dispose();
    },
  };
}
