// Camera views (M12 step 10): the dollhouse overview (orthographic, camera.ts) and the interior view (perspective, from the
// SPOT_cam_room and SPOT_room_centre markers). `activeCamera` is the one camera the renderer, the picker, the post chain and
// the bubble projection use. Moving between the views is a matched-pose transition: a perspective camera whose pivot,
// direction, distance and framing slide from the overview pose to the interior pose (700 ms ease-in-out cubic), or a cut
// with reduced motion. No coordinates live here; the poses come from spots.json.
import { OrthographicCamera, PerspectiveCamera, Vector3, type Camera } from 'three';
import type { SpotsFile } from './loaders.ts';

export type ViewMode = 'overview' | 'interior';
/** The role-play follow camera sits on top of a base view; leaving it returns to that exact view. */
export type FollowProvider = (aspect: number) => Pose | null;
export const FOLLOW_FROM_OVERVIEW_MS = 900;
export const FOLLOW_FROM_INTERIOR_MS = 600;

export const VIEW_TRANSITION_MS = 700;
export const INTERIOR_FOV_MIN = 42;
export const INTERIOR_FOV_MAX = 75;
export const INTERIOR_ORBIT_MAX_DEG = 35;
export const INTERIOR_DOLLY_MIN = 0.75;
export const INTERIOR_DOLLY_MAX = 1.35;
/** Portrait screens tilt the interior camera up to this many degrees steeper (the floor then fills more of the tall frame). */
export const INTERIOR_PORTRAIT_LIFT_DEG = 18;

const rad = (d: number) => (d * Math.PI) / 180;

/** Vertical field of view for a viewport aspect: 42 degrees on landscape screens, wider on portrait ones so the room fits across. */
export function interiorFov(aspect: number, baseDeg = INTERIOR_FOV_MIN): number {
  const a = Math.max(0.1, aspect);
  const wide = (2 * Math.atan(Math.tan(rad(30)) / a) * 180) / Math.PI;
  return Math.min(INTERIOR_FOV_MAX, Math.max(baseDeg, wide));
}

export const easeInOutCubic = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** A camera as a pivot, the unit direction from the pivot to the camera, the distance and the visible half height at the pivot. */
export interface Pose {
  pivot: [number, number, number];
  dir: [number, number, number];
  dist: number;
  halfH: number;
}

const norm = (v: [number, number, number]): [number, number, number] => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Pose between a and b: pivot and direction by lerp (direction re-normalised), distance and framing geometrically. */
export function poseAt(a: Pose, b: Pose, k: number): Pose {
  const lerp = (x: number, y: number) => x + (y - x) * k;
  const geo = (x: number, y: number) => x * Math.pow(y / x, k);
  return {
    pivot: [lerp(a.pivot[0], b.pivot[0]), lerp(a.pivot[1], b.pivot[1]), lerp(a.pivot[2], b.pivot[2])],
    dir: norm([lerp(a.dir[0], b.dir[0]), lerp(a.dir[1], b.dir[1]), lerp(a.dir[2], b.dir[2])]),
    dist: geo(a.dist, b.dist),
    halfH: geo(a.halfH, b.halfH),
  };
}

/** Pose of an orthographic camera looking at a ground point. */
export function orthoPose(cam: OrthographicCamera, target: { x: number; z: number }): Pose {
  const pos = cam.position;
  const dir = norm([pos.x - target.x, pos.y, pos.z - target.z]);
  return { pivot: [target.x, 0, target.z], dir, dist: Math.hypot(pos.x - target.x, pos.y, pos.z - target.z), halfH: (cam.top - cam.bottom) / 2 };
}

/** The interior pose from the markers, with an orbit about the vertical axis (degrees) and a dolly factor. */
export function interiorPose(spots: SpotsFile, fovDeg: number, orbitDeg = 0, dolly = 1, aspect = 1.78): Pose | null {
  const cam = spots.spots['SPOT_cam_room'];
  const pivotName = cam?.pivot ?? 'SPOT_room_centre';
  const piv = spots.spots[pivotName] ?? spots.spots['SPOT_room_centre'];
  if (!cam || !piv) return null;
  const v: [number, number, number] = [cam.pos[0] - piv.pos[0], cam.pos[1] - piv.pos[1], cam.pos[2] - piv.pos[2]];
  const a = rad(orbitDeg);
  let rx = v[0] * Math.cos(a) + v[2] * Math.sin(a);
  let rz = -v[0] * Math.sin(a) + v[2] * Math.cos(a);
  let ry = v[1];
  const len = Math.hypot(rx, ry, rz);
  // portrait lift: raise the camera along its orbit sphere as the screen gets narrower
  const lift = rad(INTERIOR_PORTRAIT_LIFT_DEG) * Math.min(1, Math.max(0, (1 - aspect) / 0.5));
  if (lift > 0) {
    const h = Math.hypot(rx, rz) || 1;
    const el = Math.min(rad(80), Math.atan2(ry, h) + lift);
    rx *= (Math.cos(el) * len) / h;
    rz *= (Math.cos(el) * len) / h;
    ry = Math.sin(el) * len;
  }
  const dist = len * dolly;
  return { pivot: [piv.pos[0], piv.pos[1], piv.pos[2]], dir: norm([rx, ry, rz]), dist, halfH: dist * Math.tan(rad(fovDeg) / 2) };
}

export interface ViewsOptions {
  spots: SpotsFile;
  ortho: OrthographicCamera;
  /** Ground point the overview looks at. */
  overviewTarget: () => { x: number; z: number };
  reduced: () => boolean;
  /** Called whenever the active camera moved or switched (redraw). */
  onChange: () => void;
  /** Called when the mode switches and again with the transition amount (0 overview .. 1 interior) as it changes. */
  onMode?: (mode: ViewMode, amount: number) => void;
}

export interface Views {
  readonly mode: ViewMode;
  /** The camera to render, project and pick with. */
  readonly activeCamera: Camera;
  readonly available: boolean;
  /** 0 in the overview, 1 inside, in between while moving. */
  readonly amount: number;
  readonly transitioning: boolean;
  readonly orbitDeg: number;
  readonly dolly: number;
  setView(mode: ViewMode): boolean;
  /** True from the start of the move into the follow camera until the move back has finished. */
  readonly following: boolean;
  /** 'in' and 'out' while a transition runs, 'on' while the follow camera is in charge, null otherwise. */
  readonly followPhase: 'in' | 'on' | 'out' | null;
  /** Starts the follow camera (900 ms from the overview, 600 ms from the interior; a cut with reduced motion) or, with null, leaves it. */
  setFollow(provider: FollowProvider | null): boolean;
  setViewport(width: number, height: number): void;
  orbitBy(deg: number): void;
  dollyBy(factor: number): void;
  /** Back to the marker pose (Về giữa). */
  reset(): void;
  /** Advances a transition; true while one runs. */
  tick(dtMs: number): boolean;
  dispose(): void;
}

export function createViews(opts: ViewsOptions): Views {
  const persp = new PerspectiveCamera(INTERIOR_FOV_MIN, 1, 0.2, 800);
  let mode: ViewMode = 'overview';
  let aspect = 1;
  let orbit = 0;
  let dolly = 1;
  let amount = 0;
  let move: { from: number; to: number; t: number; dur: number } | null = null;
  let using: Camera = opts.ortho;
  let follow: { provider: FollowProvider; phase: 'in' | 'on' | 'out'; t: number; dur: number; from: Pose; last: Pose | null; key: string } | null = null;
  const available = !!(opts.spots.spots['SPOT_cam_room'] && opts.spots.spots['SPOT_room_centre']);
  const fovNow = () => interiorFov(aspect);

  const interior = () => interiorPose(opts.spots, fovNow(), orbit, dolly, aspect);
  const overview = () => orthoPose(opts.ortho, opts.overviewTarget());

  const place = (p: Pose) => {
    const fov = (2 * Math.atan(p.halfH / p.dist) * 180) / Math.PI;
    persp.fov = fov;
    persp.aspect = aspect;
    persp.near = Math.max(0.1, p.dist * 0.02);
    persp.far = p.dist * 3 + 400;
    persp.position.set(p.pivot[0] + p.dir[0] * p.dist, p.pivot[1] + p.dir[1] * p.dist, p.pivot[2] + p.dir[2] * p.dist);
    persp.lookAt(new Vector3(p.pivot[0], p.pivot[1], p.pivot[2]));
    persp.updateProjectionMatrix();
    persp.updateMatrixWorld(true);
  };

  const basePose = (): Pose | null => (mode === 'interior' ? interior() : overview());

  /** True when the follow camera pose changed since the last call (a still camera must not force a redraw every frame). */
  let followMoved = true;
  const refresh = () => {
    if (follow) {
      const live = follow.provider(aspect) ?? follow.last;
      if (live) follow.last = live;
      let pose: Pose | null = live;
      if (follow.phase === 'in' && live) pose = poseAt(follow.from, live, easeInOutCubic(follow.t / follow.dur));
      else if (follow.phase === 'out') {
        const base = basePose();
        pose = base && follow.from ? poseAt(follow.from, base, easeInOutCubic(follow.t / follow.dur)) : base;
      }
      const key = pose ? `${follow.phase}|${pose.pivot.map((v) => v.toFixed(4))}|${pose.dir.map((v) => v.toFixed(4))}|${pose.dist.toFixed(4)}|${pose.halfH.toFixed(4)}|${aspect.toFixed(3)}` : 'none';
      followMoved = key !== follow.key;
      follow.key = key;
      if (!followMoved && using === persp) return;
      if (pose) place(pose);
      using = persp;
      opts.onChange();
      return;
    }
    if (move) {
      const e = easeInOutCubic(move.t / move.dur);
      const a = overview();
      const b = interior();
      if (a && b) {
        // the transition runs between the live overview pose (0) and the live interior pose (1), in either direction
        place(poseAt(a, b, move.from + (move.to - move.from) * e));
      }
      using = persp;
    } else if (mode === 'interior') {
      const b = interior();
      if (b) place(b);
      using = persp;
    } else {
      using = opts.ortho;
    }
    opts.onChange();
  };

  const setAmount = (a: number) => {
    amount = a;
    opts.onMode?.(mode, amount);
  };

  return {
    get mode() {
      return mode;
    },
    get activeCamera() {
      return using;
    },
    get available() {
      return available;
    },
    get amount() {
      return amount;
    },
    get transitioning() {
      return move !== null;
    },
    get orbitDeg() {
      return orbit;
    },
    get dolly() {
      return dolly;
    },
    get following() {
      return follow !== null;
    },
    get followPhase() {
      return follow?.phase ?? null;
    },
    setFollow(provider) {
      if (provider === null) {
        if (!follow || follow.phase === 'out') return follow !== null;
        if (opts.reduced()) {
          follow = null;
        } else {
          follow = { ...follow, phase: 'out', t: 0, dur: mode === 'interior' ? FOLLOW_FROM_INTERIOR_MS : FOLLOW_FROM_OVERVIEW_MS, from: follow.last ?? follow.from };
        }
        refresh();
        return true;
      }
      if (follow && follow.phase !== 'out') {
        follow.provider = provider;
        return true;
      }
      if (move) {
        setAmount(move.to);
        move = null;
      }
      const from = basePose();
      if (!from) return false;
      const reduced = opts.reduced();
      follow = { provider, phase: reduced ? 'on' : 'in', t: 0, dur: mode === 'interior' ? FOLLOW_FROM_INTERIOR_MS : FOLLOW_FROM_OVERVIEW_MS, from, last: null, key: '' };
      refresh();
      return true;
    },
    setView(next) {
      if (follow) return false;
      if (!available || next === mode) return available && next === mode;
      mode = next;
      const from = amount;
      const to = next === 'interior' ? 1 : 0;
      if (next === 'interior') {
        orbit = 0;
        dolly = 1;
      }
      if (opts.reduced()) {
        move = null;
        setAmount(to);
      } else {
        move = { from, to, t: 0, dur: VIEW_TRANSITION_MS * Math.abs(to - from) };
        if (move.dur <= 0) {
          move = null;
          setAmount(to);
        } else {
          opts.onMode?.(mode, amount);
        }
      }
      refresh();
      return true;
    },
    setViewport(w, h) {
      aspect = Math.max(1, w) / Math.max(1, h);
      persp.aspect = aspect;
      refresh();
    },
    orbitBy(deg) {
      if (mode !== 'interior') return;
      orbit = Math.min(INTERIOR_ORBIT_MAX_DEG, Math.max(-INTERIOR_ORBIT_MAX_DEG, orbit + deg));
      refresh();
    },
    dollyBy(factor) {
      if (mode !== 'interior') return;
      dolly = Math.min(INTERIOR_DOLLY_MAX, Math.max(INTERIOR_DOLLY_MIN, dolly / factor));
      refresh();
    },
    reset() {
      if (mode !== 'interior') return;
      orbit = 0;
      dolly = 1;
      refresh();
    },
    tick(dtMs) {
      if (follow) {
        if (follow.phase !== 'on') {
          follow.t = Math.min(follow.dur, follow.t + dtMs);
          if (follow.t >= follow.dur) {
            if (follow.phase === 'in') follow.phase = 'on';
            else follow = null;
          }
        }
        refresh();
        return follow !== null && (follow.phase !== 'on' || followMoved);
      }
      if (!move) return false;
      move.t = Math.min(move.dur, move.t + dtMs);
      const done = move.t >= move.dur;
      const k = easeInOutCubic(move.t / move.dur);
      const target = move.to;
      const from = move.from;
      setAmount(from + (target - from) * k);
      if (done) {
        move = null;
        setAmount(target);
      }
      refresh();
      return true;
    },
    dispose() {
      move = null;
      follow = null;
    },
  };
}
