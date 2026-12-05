// Orthographic dollhouse camera (plan 2.6; spec/tasks/M1.md step 6).
// Pitch 50 degrees, yaw 0, zoom 0.12x-4x, pan clamped to the scene bounds, presets framed from marker bounds.
// No scene coordinates live here: presets are computed from spots.json / paths.json (exported from Blender markers).
// Three space: +Y up, north is -Z, east is +X. Screen up (v) = y*cos(pitch) + (-z)*sin(pitch), screen right (u) = x.
import { rotationOf, toLocalDelta, type Rotation } from '../components/Simulator/phone/rotate.ts';
import { OrthographicCamera, Vector3 } from 'three';
import type { PathData, PathsFile, SpotsFile } from './loaders.ts';

export const CAMERA_PITCH_DEG = 50;
export const CAMERA_YAW_DEG = 0;
/** v7: the player can pull back to the city view (about 330 m of Downtown tall); the pan limits follow the city's extent. */
export const ZOOM_MIN = 0.12;
/** Zoom is relative to the whole-lot ("wide") framing; the default framing sits at about 2x so people read on a phone. */
export const ZOOM_MAX = 4;
export const CAMERA_DISTANCE = 400;
/** Scripted shots (the closing beat) may go closer than the player can: half of the view height in metres is what they ask for. */
export const SCRIPTED_ZOOM_MAX = 16;
/** Scripted shots may also go much wider than the player can (the v7 city view shows about 600 m of Downtown). */
export const SCRIPTED_ZOOM_MIN = 0.06;

export type PresetName = 'center' | 'kitchen' | 'lane' | 'wide';

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Height of the tallest thing the view must contain (metres above the ground). */
  height: number;
}
export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface Fit {
  /** Ground point at the screen centre. */
  x: number;
  z: number;
  /** Half of the frustum height in metres. */
  halfH: number;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Fit a bounds box into a viewport of the given aspect (width / height). */
export function fitBounds(b: Bounds, aspect: number, pitchDeg = CAMERA_PITCH_DEG): Fit {
  const s = Math.sin(rad(pitchDeg));
  const c = Math.cos(rad(pitchDeg));
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const x of [b.minX, b.maxX]) {
    for (const z of [b.minZ, b.maxZ]) {
      for (const y of [0, b.height]) {
        const v = y * c + -z * s;
        minU = Math.min(minU, x);
        maxU = Math.max(maxU, x);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
    }
  }
  const halfW = (maxU - minU) / 2;
  const halfV = (maxV - minV) / 2;
  const cv = (minV + maxV) / 2;
  return { x: (minU + maxU) / 2, z: -cv / s, halfH: Math.max(halfV, halfW / aspect) };
}

/** Clamp the view centre so the view stays inside `bounds` (or is centred when the view is larger than the bounds). */
export function clampTarget(t: { x: number; z: number }, halfW: number, halfGroundZ: number, bounds: Rect): { x: number; z: number } {
  const axis = (v: number, min: number, max: number, half: number) => (2 * half >= max - min ? (min + max) / 2 : Math.min(max - half, Math.max(min + half, v)));
  return { x: axis(t.x, bounds.minX, bounds.maxX, halfW), z: axis(t.z, bounds.minZ, bounds.maxZ, halfGroundZ) };
}

export function clampZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

// ---------------------------------------------------------------------------------------------- preset rules
interface PresetRule {
  /** Padding in metres around the marker bounds: west, east, south, north. */
  pad: [number, number, number, number];
  height: number;
}
const RULES: Record<PresetName, PresetRule> = {
  /** Default framing: the shop, the patio and the window, close enough that people read on a 390 px phone. */
  center: { pad: [4.5, 2.5, 2.5, 3.5], height: 4 },
  /** The whole lot including the lane approach (used for the golden-hour ease and as the zoom reference). */
  wide: { pad: [4, 4, 4, 4], height: 4 },
  kitchen: { pad: [3, 2.2, 2.2, 3.2], height: 3.6 },
  lane: { pad: [3, 3, 3, 3], height: 2 },
};
const KITCHEN_SPOTS = ['SPOT_burner_1', 'SPOT_burner_2', 'SPOT_grill', 'SPOT_banhmi_board', 'SPOT_rolls', 'SPOT_drinks', 'SPOT_pack', 'SPOT_window', 'SPOT_counter_staff'];
/** Spots the default framing keeps in view: shop front, kitchen, patio tables, the window and the order point. */
const CENTER_SPOTS = [...KITCHEN_SPOTS, 'SPOT_sign', 'SPOT_door', 'SPOT_counter', 'SPOT_order_point', 'SPOT_window_car', 'SPOT_menuboard', 'SPOT_table_1', 'SPOT_table_2', 'SPOT_table_3', 'SPOT_table_4', 'SPOT_table_5', 'SPOT_table_6', 'SPOT_dining', 'SPOT_menu_indoor'];
/** Spots that sit outside the playable lot and must not widen the wide framing. */
const CENTER_EXCLUDE = /^SPOT_(spawn_|offstage|roof|cam_|room_)/;
/** The lane preset spans this many metres of PATH_lane before the order point and after the window. */
export const LANE_BEFORE_ORDER_M = 30;
export const LANE_AFTER_WINDOW_M = 10;

function arcLengths(points: [number, number, number][]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    out.push(out[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return out;
}

function nearestIndex(points: [number, number, number][], p: [number, number, number]): number {
  let best = 0;
  let bd = Infinity;
  points.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** PATH_lane points from LANE_BEFORE_ORDER_M before the order point to LANE_AFTER_WINDOW_M after the pickup window. */
export function laneStretch(lane: PathData, order: [number, number, number], window: [number, number, number]): [number, number, number][] {
  const arc = arcLengths(lane.points);
  const so = arc[nearestIndex(lane.points, order)];
  const sw = arc[nearestIndex(lane.points, window)];
  return lane.points.filter((_, i) => arc[i] >= so - LANE_BEFORE_ORDER_M && arc[i] <= sw + LANE_AFTER_WINDOW_M);
}

/** Marker bounds for a preset, or null when the data does not contain what the rule needs. */
export function presetBounds(name: PresetName, spots: SpotsFile, paths: PathsFile): Bounds | null {
  const pts: [number, number, number][] = [];
  const get = (n: string) => spots.spots[n]?.pos;
  const lane = paths.paths['PATH_lane'];
  const order = get('SPOT_order_point');
  const win = get('SPOT_window_car');
  const stretch = lane && order && win ? laneStretch(lane, order, win) : [];
  if (name === 'wide') {
    for (const [n, s] of Object.entries(spots.spots)) if (!CENTER_EXCLUDE.test(n)) pts.push(s.pos);
    pts.push(...stretch);
  } else if (name === 'center') {
    for (const n of CENTER_SPOTS) {
      const p = get(n);
      if (p) pts.push(p);
    }
  } else if (name === 'kitchen') {
    for (const n of KITCHEN_SPOTS) {
      const p = get(n);
      if (p) pts.push(p);
    }
  } else {
    pts.push(...stretch);
    for (const n of ['SPOT_order_point', 'SPOT_window_car', 'SPOT_menuboard']) {
      const p = get(n);
      if (p) pts.push(p);
    }
  }
  if (pts.length === 0) return null;
  const rule = RULES[name];
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[2]);
  return {
    minX: Math.min(...xs) - rule.pad[0],
    maxX: Math.max(...xs) + rule.pad[1],
    maxZ: Math.max(...zs) + rule.pad[2], // south is +Z
    minZ: Math.min(...zs) - rule.pad[3],
    height: rule.height,
  };
}

// ---------------------------------------------------------------------------------------------- rig
export interface CameraRig {
  readonly camera: OrthographicCamera;
  readonly zoom: number;
  readonly target: { x: number; z: number };
  setViewport(width: number, height: number): void;
  setZoom(zoom: number): void;
  zoomBy(factor: number): void;
  /** Pan by a pointer movement in CSS pixels (drag right moves the scene right). */
  panByPixels(dx: number, dy: number): void;
  /** Pan by a fraction of the visible size (keyboard). Positive x is east, positive y is north. */
  panByView(fx: number, fy: number): void;
  setPreset(name: PresetName): boolean;
  /** Centres the view on a ground point, optionally zooming in at least to `minZoom`. */
  focusOn(x: number, z: number, minZoom?: number): void;
  /** Ground-plane half extents of the current view (metres). */
  viewHalfExtents(): { x: number; z: number };
  /** Slowly eases to a preset (the golden-hour wide shot). Any manual camera input cancels it. Returns false when unknown. */
  easeToPreset(name: PresetName, durationMs: number, holdMs?: number): boolean;
  /** Scripted shot: glides toward a ground point and a view half-height (metres) with an exponential ease (`rate` per second). Call again each frame to follow a moving subject. */
  glideTo(x: number, z: number, halfHeightM: number, rate: number): void;
  /** Scripted shot without any motion (reduced motion). */
  cutTo(x: number, z: number, halfHeightM: number): void;
  /** Ends a scripted shot where the camera is. */
  release(): void;
  /** Advances an ease; returns true while one is running (the renderer must redraw). */
  tick(dtMs: number): boolean;
  readonly easing: boolean;
}

export function createCameraRig(spots: SpotsFile, paths: PathsFile, sceneBounds: Rect, onChange: () => void): CameraRig {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, CAMERA_DISTANCE * 3);
  const pitch = rad(CAMERA_PITCH_DEG);
  const yaw = rad(CAMERA_YAW_DEG);
  const dir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  let width = 1;
  let height = 1;
  let aspect = 1;
  let zoom = 1;
  let baseHalfH = 30;
  const target = { x: 0, z: 0 };
  const s = Math.sin(pitch);

  const fitFor = (name: PresetName) => {
    const b = presetBounds(name, spots, paths);
    return b ? fitBounds(b, aspect) : null;
  };

  const apply = () => {
    const halfH = baseHalfH / zoom;
    const halfW = halfH * aspect;
    const c = clampTarget(target, halfW, halfH / s, sceneBounds);
    target.x = c.x;
    target.z = c.z;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.position.set(target.x + dir.x * CAMERA_DISTANCE, dir.y * CAMERA_DISTANCE, target.z + dir.z * CAMERA_DISTANCE);
    camera.lookAt(target.x, 0, target.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    onChange();
  };

  // `t` starts at -holdMs: the camera stays where it is while t < 0, then eases
  let ease: { from: { zoom: number; x: number; z: number }; to: { zoom: number; x: number; z: number }; t: number; dur: number } | null = null;
  let glide: { x: number; z: number; zoom: number; rate: number } | null = null;
  const scriptedZoom = (halfHeightM: number) => Math.min(SCRIPTED_ZOOM_MAX, Math.max(SCRIPTED_ZOOM_MIN, baseHalfH / Math.max(0.5, halfHeightM)));
  const cancelEase = () => {
    ease = null;
    glide = null;
  };

  const rig: CameraRig = {
    camera,
    get zoom() {
      return zoom;
    },
    get easing() {
      return ease !== null;
    },
    easeToPreset(name, durationMs, holdMs = 0) {
      const fit = fitFor(name);
      if (!fit) return false;
      ease = { from: { zoom, x: target.x, z: target.z }, to: { zoom: clampZoom(baseHalfH / fit.halfH), x: fit.x, z: fit.z }, t: -Math.max(0, holdMs), dur: Math.max(1, durationMs) };
      return true;
    },
    glideTo(x, z, halfHeightM, rate) {
      ease = null;
      glide = { x, z, zoom: scriptedZoom(halfHeightM), rate };
    },
    cutTo(x, z, halfHeightM) {
      ease = null;
      glide = null;
      zoom = scriptedZoom(halfHeightM);
      target.x = x;
      target.z = z;
      apply();
    },
    release() {
      glide = null;
    },
    tick(dtMs) {
      if (glide) {
        const k = 1 - Math.exp(-glide.rate * (dtMs / 1000));
        const dz = (glide.zoom - zoom) * k;
        // zoom in log space so in and out feel the same
        zoom = Math.exp(Math.log(zoom) + (Math.log(glide.zoom) - Math.log(zoom)) * k);
        const dx = (glide.x - target.x) * k;
        const dzz = (glide.z - target.z) * k;
        target.x += dx;
        target.z += dzz;
        const moving = Math.abs(dz) > 1e-4 || Math.abs(dx) > 1e-4 || Math.abs(dzz) > 1e-4;
        if (moving) apply(); // a settled glide costs nothing per frame
        return moving;
      }
      if (!ease) return false;
      ease.t = Math.min(ease.dur, ease.t + dtMs);
      if (ease.t < 0) return true; // still holding
      const k = ease.t / ease.dur;
      const e = k * k * (3 - 2 * k);
      zoom = ease.from.zoom + (ease.to.zoom - ease.from.zoom) * e;
      target.x = ease.from.x + (ease.to.x - ease.from.x) * e;
      target.z = ease.from.z + (ease.to.z - ease.from.z) * e;
      if (ease.t >= ease.dur) ease = null;
      apply();
      return true;
    },
    target,
    setViewport(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      aspect = width / height;
      const wide = fitFor('wide');
      if (wide) {
        baseHalfH = wide.halfH;
        if (zoom === 1 && target.x === 0 && target.z === 0) {
          target.x = wide.x;
          target.z = wide.z;
        }
      }
      apply();
    },
    setZoom(z) {
      cancelEase();
      zoom = clampZoom(z);
      apply();
    },
    zoomBy(f) {
      rig.setZoom(zoom * f);
    },
    panByPixels(dx, dy) {
      cancelEase();
      const halfH = baseHalfH / zoom;
      target.x -= (dx * 2 * halfH * aspect) / width;
      target.z -= (dy * 2 * halfH) / height / s;
      apply();
    },
    panByView(fx, fy) {
      cancelEase();
      const halfH = baseHalfH / zoom;
      target.x += fx * 2 * halfH * aspect;
      target.z -= (fy * 2 * halfH) / s;
      apply();
    },
    setPreset(name) {
      cancelEase();
      const fit = fitFor(name);
      if (!fit) return false;
      zoom = clampZoom(baseHalfH / fit.halfH);
      target.x = fit.x;
      target.z = fit.z;
      apply();
      return true;
    },
    focusOn(x, z, minZoom) {
      cancelEase();
      if (minZoom !== undefined && zoom < minZoom) zoom = clampZoom(minZoom);
      target.x = x;
      target.z = z;
      apply();
    },
    viewHalfExtents() {
      const halfH = baseHalfH / zoom;
      return { x: halfH * aspect, z: halfH / s };
    },
  };
  return rig;
}

/** Pointer, wheel, pinch and keyboard controls. Returns a function that removes the listeners. */
/** What the pointer, wheel and keyboard drive: the overview rig, or the orbit and dolly of the interior view. */
export type ControlTarget = Pick<CameraRig, 'panByPixels' | 'panByView' | 'zoomBy' | 'setPreset'>;

export function attachControls(el: HTMLElement, rig: ControlTarget, rotation: () => Rotation = () => rotationOf(el)): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;
  const down = (e: PointerEvent) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture?.(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const move = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const nx = e.clientX;
    const ny = e.clientY;
    if (pointers.size === 1) {
      const d = toLocalDelta(nx - p.x, ny - p.y, rotation()); // canvas axes, also in the CSS-rotated phone layout
      rig.panByPixels(d.x, d.y);
    } else if (pointers.size === 2) {
      pointers.set(e.pointerId, { x: nx, y: ny });
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && d > 0) rig.zoomBy(d / pinchDist);
      pinchDist = d;
    }
    pointers.set(e.pointerId, { x: nx, y: ny });
  };
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    pinchDist = 0;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    rig.zoomBy(Math.exp(-e.deltaY * 0.0015));
  };
  const key = (e: KeyboardEvent) => {
    const step = 0.06;
    switch (e.key) {
      case 'ArrowLeft': rig.panByView(-step, 0); break;
      case 'ArrowRight': rig.panByView(step, 0); break;
      case 'ArrowUp': rig.panByView(0, step); break;
      case 'ArrowDown': rig.panByView(0, -step); break;
      case '+': case '=': rig.zoomBy(1.2); break;
      case '-': case '_': rig.zoomBy(1 / 1.2); break;
      case '0': rig.setPreset('center'); break;
      default: return;
    }
    e.preventDefault();
  };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('keydown', key);
  };
}
