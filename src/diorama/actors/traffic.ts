// Ambient street traffic (plan 5.3): decorative cars on PATH_street_* and PATH_side_* with a traffic-light cycle.
// It never talks to the simulation and uses only the visual RNG. Positions come from paths.json.
import type { VisualRng } from '../visualRng.ts';
import { createArcPath, DEFAULT_CAR, spacingOf, stepCar, type ArcPath, type CarKin, type CarParams, type P3 } from './arcPath.ts';

export type LightGroup = 'street' | 'side';
export type LightColour = 'green' | 'yellow' | 'red';

/** Cycle in seconds (plan 5.3: green 20, yellow 3, red 23). The side street is shifted by half a cycle. */
export const LIGHT = { green: 20, yellow: 3, red: 23 } as const;
export const LIGHT_PERIOD = LIGHT.green + LIGHT.yellow + LIGHT.red;

export function lightState(tSec: number, group: LightGroup): { colour: LightColour; remaining: number } {
  const shift = group === 'street' ? 0 : LIGHT_PERIOD / 2;
  const t = (((tSec + shift) % LIGHT_PERIOD) + LIGHT_PERIOD) % LIGHT_PERIOD;
  if (t < LIGHT.green) return { colour: 'green', remaining: LIGHT.green - t };
  if (t < LIGHT.green + LIGHT.yellow) return { colour: 'yellow', remaining: LIGHT.green + LIGHT.yellow - t };
  return { colour: 'red', remaining: LIGHT_PERIOD - t };
}

export const groupOf = (pathName: string): LightGroup => (pathName.startsWith('PATH_street') ? 'street' : 'side');

/** First arc length at which `a` crosses any of `others` (2D, XZ), or null. */
export function firstCrossing(a: ArcPath, others: readonly ArcPath[]): number | null {
  let best: number | null = null;
  for (const o of others) {
    for (let i = 0; i + 1 < a.points.length; i++) {
      const p = a.points[i];
      const q = a.points[i + 1];
      if (best !== null && a.cum[i] > best) break;
      for (let j = 0; j + 1 < o.points.length; j += 1) {
        const r = o.points[j];
        const s = o.points[j + 1];
        const hit = segHit(p, q, r, s);
        if (hit !== null) {
          const arc = a.cum[i] + hit * (a.cum[i + 1] - a.cum[i]);
          if (best === null || arc < best) best = arc;
        }
      }
    }
  }
  return best;
}

function segHit(p: P3, q: P3, r: P3, s: P3): number | null {
  const d1x = q[0] - p[0];
  const d1z = q[2] - p[2];
  const d2x = s[0] - r[0];
  const d2z = s[2] - r[2];
  const den = d1x * d2z - d1z * d2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((r[0] - p[0]) * d2z - (r[2] - p[2]) * d2x) / den;
  const u = ((r[0] - p[0]) * d1z - (r[2] - p[2]) * d1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Stop-line arc length for each ambient path: just before it meets a path of the other light group. */
export function stopLines(paths: Record<string, ArcPath>, setback = 7.5): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [name, path] of Object.entries(paths)) {
    const other = Object.entries(paths).filter(([n]) => groupOf(n) !== groupOf(name)).map(([, p]) => p);
    const c = firstCrossing(path, other);
    out[name] = c === null ? null : Math.max(0, c - setback);
  }
  return out;
}

export interface AmbientCar {
  id: number;
  path: string;
  model: string;
  kin: CarKin;
  spin: number;
  /** Cruise speed for this car, m/s. */
  cruise: number;
}

export interface TrafficConfig {
  cap: number;
  /** Seconds between spawn attempts, [min, max]. */
  spawnEvery: [number, number];
  car: CarParams;
}

export const DEFAULT_TRAFFIC: TrafficConfig = { cap: 8, spawnEvery: [2.5, 6], car: { ...DEFAULT_CAR, vMax: 9 } };

/** Decides, for one car, where it wants to stand this step given the light. */
export function targetFor(car: AmbientCar, group: LightGroup, stop: number | null, tSec: number, end: number, p: CarParams): number {
  if (stop === null) return end;
  if (car.kin.s > stop + 0.3) return end; // already past the line: clear the junction
  const light = lightState(tSec, group);
  if (light.colour === 'green') return end;
  const brakeDist = (car.kin.v * car.kin.v) / (2 * p.brake) + 1.0;
  if (light.colour === 'yellow' && stop - car.kin.s < brakeDist) return end; // too close to stop comfortably
  return stop;
}

export interface Traffic {
  readonly cars: readonly AmbientCar[];
  update(dt: number, tSec: number): { spawned: AmbientCar[]; removed: AmbientCar[] };
  setCap(cap: number): void;
  pathOf(car: AmbientCar): ArcPath;
}

export function createTraffic(pathPoints: Record<string, readonly P3[]>, models: readonly string[], rng: VisualRng, config: Partial<TrafficConfig> = {}): Traffic {
  const cfg: TrafficConfig = { ...DEFAULT_TRAFFIC, ...config };
  const arcs: Record<string, ArcPath> = {};
  for (const [name, pts] of Object.entries(pathPoints)) arcs[name] = createArcPath(pts);
  const stops = stopLines(arcs);
  const names = Object.keys(arcs);
  const cars: AmbientCar[] = [];
  let nextId = 1;
  let cap = cfg.cap;
  let untilSpawn = rng.range(0.5, 2);
  const car = cfg.car;

  const pickModel = () => {
    const weighted: string[] = [];
    for (const m of models) {
      const w = m === 'moto' ? 1 : m === 'van' || m === 'taxi' ? 2 : m.startsWith('pickup') ? 5 : 4;
      for (let i = 0; i < w; i++) weighted.push(m);
    }
    return rng.pick(weighted);
  };

  return {
    cars,
    pathOf: (c) => arcs[c.path],
    setCap(n) {
      cap = n;
    },
    update(dt, tSec) {
      const spawned: AmbientCar[] = [];
      const removed: AmbientCar[] = [];
      untilSpawn -= dt;
      if (untilSpawn <= 0) {
        untilSpawn = rng.range(...cfg.spawnEvery);
        if (cars.length < cap && names.length > 0) {
          const path = rng.pick(names);
          const tail = cars.filter((c) => c.path === path).reduce((m, c) => Math.min(m, c.kin.s), Infinity);
          if (tail > spacingOf(car) * 1.5) {
            const c: AmbientCar = { id: nextId++, path, model: pickModel(), kin: { s: 0, v: car.vMax * 0.7, braking: false }, spin: 0, cruise: rng.range(0.7, 1) * car.vMax };
            cars.push(c);
            spawned.push(c);
          }
        }
      }
      for (const name of names) {
        const lane = cars.filter((c) => c.path === name).sort((a, b) => b.kin.s - a.kin.s);
        let ahead: number | null = null;
        for (const c of lane) {
          const params = { ...car, vMax: c.cruise };
          const target = targetFor(c, groupOf(name), stops[name], tSec, arcs[name].length + 12, params);
          c.kin = stepCar(c.kin, target, ahead, dt, params);
          c.spin += c.kin.v * dt;
          ahead = c.kin.s;
        }
      }
      for (let i = cars.length - 1; i >= 0; i--) {
        if (cars[i].kin.s >= arcs[cars[i].path].length + 1) {
          removed.push(cars[i]);
          cars.splice(i, 1);
        }
      }
      return { spawned, removed };
    },
  };
}
