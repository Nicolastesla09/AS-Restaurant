// Arc-length parametrised polylines and the follow-the-leader car kinematics for the drive-thru lane.
// Pure maths (no three, no DOM) so it can be tested in node. Points come from paths.json, never from constants.

export type P3 = readonly [number, number, number];

export interface ArcPath {
  readonly length: number;
  readonly points: readonly P3[];
  /** Cumulative arc length of every point. */
  readonly cum: readonly number[];
  /** Position and heading (radians about +Y, so that forward = +Z rotated by it) at arc length `s`, clamped to the path. */
  sample(s: number): { x: number; y: number; z: number; yaw: number };
  /** Arc length of the point on the path nearest to (x, z). */
  nearest(x: number, z: number): number;
}

export function createArcPath(points: readonly P3[]): ArcPath {
  if (points.length < 2) throw new Error('an ArcPath needs at least two points');
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const length = cum[cum.length - 1];
  const segment = (s: number): number => {
    let lo = 0;
    let hi = cum.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  return {
    length,
    points,
    cum,
    sample(sRaw) {
      const s = Math.min(length, Math.max(0, sRaw));
      const i = segment(s);
      const a = points[i];
      const b = points[i + 1];
      const segLen = cum[i + 1] - cum[i] || 1;
      const t = (s - cum[i]) / segLen;
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) };
    },
    nearest(x, z) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < points.length; i++) {
        const d = (points[i][0] - x) ** 2 + (points[i][2] - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return cum[best];
    },
  };
}

/** Concatenates polylines, dropping duplicated joints. */
export function joinPoints(...parts: readonly (readonly P3[])[]): P3[] {
  const out: P3[] = [];
  for (const part of parts) {
    for (const p of part) {
      const last = out[out.length - 1];
      if (last && Math.hypot(last[0] - p[0], last[1] - p[1], last[2] - p[2]) < 1e-3) continue;
      out.push(p);
    }
  }
  return out;
}

/** Resampled points of `path` between two arc lengths (used to cut the street approach out of PATH_street_W). */
export function subPath(path: ArcPath, fromS: number, toS: number, step = 1): P3[] {
  const out: P3[] = [];
  const a = Math.max(0, Math.min(fromS, toS));
  const b = Math.min(path.length, Math.max(fromS, toS));
  for (let s = a; s < b; s += step) {
    const p = path.sample(s);
    out.push([p.x, p.y, p.z]);
  }
  const e = path.sample(b);
  out.push([e.x, e.y, e.z]);
  return fromS <= toS ? out : out.reverse();
}

// ---------------------------------------------------------------------------------------------- car kinematics

export interface CarParams {
  /** Top speed, m/s. */
  vMax: number;
  accel: number;
  /** Comfortable braking, m/s^2 (also used for the stopping-distance curve). */
  brake: number;
  /** Centre-to-centre distance to the car ahead when queued, in car lengths (plan 5.2: 1.2). */
  spacingCars: number;
  /** Car length, m. */
  length: number;
}

export const DEFAULT_CAR: CarParams = { vMax: 9, accel: 3.2, brake: 5.5, spacingCars: 1.2, length: 4.8 };

export interface CarKin {
  s: number;
  v: number;
  /** True while the car is braking or stopped (drives the brake lights). */
  braking: boolean;
}

export const spacingOf = (p: CarParams) => p.spacingCars * p.length;

/**
 * One kinematic step towards `targetS`, never passing `leaderS - spacing` (the car ahead). Speeds follow a braking curve
 * v <= sqrt(2 * brake * distance), so the car eases to a stop at the target; accel and brake are bounded.
 */
export function stepCar(car: CarKin, targetS: number, leaderS: number | null, dt: number, p: CarParams = DEFAULT_CAR): CarKin {
  const limit = leaderS === null ? Infinity : leaderS - spacingOf(p);
  const goal = Math.min(targetS, limit);
  const dist = goal - car.s;
  let desired: number;
  if (dist <= 0.02) desired = 0;
  else desired = Math.min(p.vMax, Math.sqrt(2 * p.brake * dist));
  let v = car.v;
  if (desired > v) v = Math.min(desired, v + p.accel * dt);
  else v = Math.max(desired, v - p.brake * 1.6 * dt);
  let s = car.s + v * dt;
  if (s > goal && goal >= car.s) {
    s = goal;
    v = Math.min(v, dist / Math.max(dt, 1e-6));
  }
  if (s < car.s) s = car.s; // cars never reverse
  return { s, v, braking: desired < car.v - 0.05 || (v < 0.2 && dist < 3) };
}

export interface LaneCar {
  id: string;
  state: 'enter_lane' | 'queue' | 'order_point' | 'creep' | 'window' | 'exit';
}

export interface LaneStops {
  /** Arc length of the order-point stop. */
  order: number;
  /** Arc length of the pick-up window stop. */
  window: number;
  /** Arc length at which cars leave the stage. */
  end: number;
}

/**
 * Target arc length for every car, from the snapshot order (window side first). Queued cars line up behind the car
 * ahead at one spacing; the order-point, creep and window cars take their stops.
 */
export function laneTargets(order: readonly LaneCar[], stops: LaneStops, p: CarParams = DEFAULT_CAR): Map<string, number> {
  const out = new Map<string, number>();
  const spacing = spacingOf(p);
  let ahead: number | null = null;
  for (const car of order) {
    let target: number;
    switch (car.state) {
      case 'window':
        target = stops.window;
        break;
      case 'order_point':
        target = ahead === null ? stops.order : Math.min(stops.order, ahead - spacing);
        break;
      case 'creep': {
        const creep = stops.order + (stops.window - stops.order) * 0.55;
        target = ahead === null ? creep : Math.min(creep, ahead - spacing);
        break;
      }
      case 'exit':
        target = stops.end;
        break;
      default:
        target = ahead === null ? stops.order - spacing : ahead - spacing;
    }
    out.set(car.id, target);
    ahead = target;
  }
  return out;
}
