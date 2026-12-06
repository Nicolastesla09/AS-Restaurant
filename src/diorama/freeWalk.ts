// Free walking in role play (v7 fix): where a played character may stand and how it gets there. Pure (no three, no DOM, no clock, no
// randomness): a grid mask from public/models/walk.json (the lot parcel, the sidewalks of the two streets, the painted crosswalks) minus
// the drive-thru lane, an A* planner over that mask, and the step a held key or joystick asks for. The sim never sees any of this: it
// only receives the `move_to` command (zone and point) that the HUD builds from it.
import { zoneOfSlot } from '../sim/roam.ts';
import type { RoamTarget, WalkZone } from '../sim/types.ts';

export interface Rect {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
export interface WalkData {
  areas: Rect[];
  crossings: Rect[];
  places: Record<string, { x: number; z: number }>;
}
export interface Pt {
  x: number;
  z: number;
}

/** Grid cell size (metres) of the mask and the planner. */
export const CELL_M = 0.5;
/** Half width of the drive-thru lane that is not walkable inside the lot (metres). */
export const LANE_HALF_M = 2.1;
/** How far a tap may be from walkable ground and still be moved to the nearest walkable point (metres). */
export const SNAP_M = 2.5;
/** The step a held key or joystick asks for (metres), and the shortest worth taking. */
export const STEP_M = 2.6;
export const MIN_STEP_M = 0.5;

const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

export interface WalkMask {
  /** True when a character may stand at (x, z): a sidewalk or crosswalk, or the lot outside the lane. */
  allowed(x: number, z: number): boolean;
  /** The nearest allowed cell centre within `maxM`, or null. */
  nearest(x: number, z: number, maxM?: number, ok?: (x: number, z: number) => boolean): Pt | null;
  readonly bounds: { x0: number; z0: number; x1: number; z1: number };
  readonly cols: number;
  readonly rows: number;
  cellOf(x: number, z: number): number;
  centre(i: number): Pt;
}

/** Rasterises the areas; the lane (a polyline) is not walkable on the lot, but a driveway over a sidewalk is. */
export function buildMask(data: Pick<WalkData, 'areas' | 'crossings'>, lane: readonly Pt[] = [], laneHalfM = LANE_HALF_M): WalkMask {
  const all = [...data.areas, ...data.crossings];
  const bounds = {
    x0: Math.min(...all.map((r) => r.x0)),
    z0: Math.min(...all.map((r) => r.z0)),
    x1: Math.max(...all.map((r) => r.x1)),
    z1: Math.max(...all.map((r) => r.z1)),
  };
  const cols = Math.ceil((bounds.x1 - bounds.x0) / CELL_M);
  const rows = Math.ceil((bounds.z1 - bounds.z0) / CELL_M);
  const cells = new Uint8Array(cols * rows);
  const laneCells = new Uint8Array(cols * rows);
  // the lane: stamp a disc along every segment
  const r = Math.ceil(laneHalfM / CELL_M);
  const stamp = (x: number, z: number) => {
    const cx = Math.floor((x - bounds.x0) / CELL_M);
    const cz = Math.floor((z - bounds.z0) / CELL_M);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const ix = cx + dx;
        const iz = cz + dz;
        if (ix < 0 || iz < 0 || ix >= cols || iz >= rows) continue;
        const px = bounds.x0 + (ix + 0.5) * CELL_M;
        const pz = bounds.z0 + (iz + 0.5) * CELL_M;
        if (Math.hypot(px - x, pz - z) <= laneHalfM) laneCells[iz * cols + ix] = 1;
      }
    }
  };
  for (let i = 0; i < lane.length; i++) {
    const a = lane[i];
    stamp(a.x, a.z);
    const b = lane[i + 1];
    if (!b) break;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(len / (CELL_M * 0.5));
    for (let k = 1; k < n; k++) stamp(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
  }
  const parcel = data.areas.filter((a) => a.id === 'parcel');
  const walks = [...data.areas.filter((a) => a.id !== 'parcel'), ...data.crossings];
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const x = bounds.x0 + (ix + 0.5) * CELL_M;
      const z = bounds.z0 + (iz + 0.5) * CELL_M;
      const i = iz * cols + ix;
      if (walks.some((a) => inRect(a, x, z))) cells[i] = 1; // a driveway over a sidewalk stays walkable
      else if (parcel.some((a) => inRect(a, x, z)) && !laneCells[i]) cells[i] = 1;
    }
  }
  const cellOf = (x: number, z: number) => {
    const ix = Math.floor((x - bounds.x0) / CELL_M);
    const iz = Math.floor((z - bounds.z0) / CELL_M);
    return ix < 0 || iz < 0 || ix >= cols || iz >= rows ? -1 : iz * cols + ix;
  };
  const centre = (i: number): Pt => ({ x: bounds.x0 + ((i % cols) + 0.5) * CELL_M, z: bounds.z0 + (Math.floor(i / cols) + 0.5) * CELL_M });
  return {
    bounds,
    cols,
    rows,
    cellOf,
    centre,
    allowed(x, z) {
      const i = cellOf(x, z);
      return i >= 0 && cells[i] === 1;
    },
    nearest(x, z, maxM = SNAP_M, ok) {
      let best: Pt | null = null;
      let bestD = Infinity;
      const rr = Math.ceil(maxM / CELL_M);
      const c = cellOf(x, z);
      const cx = c >= 0 ? c % cols : Math.floor((x - bounds.x0) / CELL_M);
      const cz = c >= 0 ? Math.floor(c / cols) : Math.floor((z - bounds.z0) / CELL_M);
      for (let dz = -rr; dz <= rr; dz++) {
        for (let dx = -rr; dx <= rr; dx++) {
          const ix = cx + dx;
          const iz = cz + dz;
          if (ix < 0 || iz < 0 || ix >= cols || iz >= rows || cells[iz * cols + ix] !== 1) continue;
          const p = centre(iz * cols + ix);
          const d = Math.hypot(p.x - x, p.z - z);
          if (d > maxM || d >= bestD - 1e-9) continue;
          if (ok && !ok(p.x, p.z)) continue;
          best = p;
          bestD = d;
        }
      }
      return best;
    },
  };
}

/** Extra ground test (the navmesh: walls and furniture the mask does not know). */
export type Clear = (x: number, z: number) => boolean;

export interface Planner {
  /** A smoothed walking route from `a` to `b` over walkable cells (the first point is not `a`), or null when there is none. */
  route(a: Pt, b: Pt): Pt[] | null;
  /** True when the straight segment a→b stays on walkable ground. */
  lineClear(a: Pt, b: Pt): boolean;
  /** Walkable and clear at the point. */
  walkable(x: number, z: number): boolean;
}

export interface PlannerOptions {
  /** Boxes the planner never enters (the shop: it routes through the building with the waypoint graph instead). */
  blocked?: readonly Rect[];
  /** Points whose surroundings stay open even inside a blocked box (the door). */
  open?: ReadonlyArray<Pt & { r: number }>;
}

export function createPlanner(mask: WalkMask, clear: Clear = () => true, opts: PlannerOptions = {}): Planner {
  const blocked = opts.blocked ?? [];
  const open = opts.open ?? [];
  const memo = new Map<number, boolean>();
  const cellOk = (i: number): boolean => {
    const hit = memo.get(i);
    if (hit !== undefined) return hit;
    const p = mask.centre(i);
    let ok = mask.allowed(p.x, p.z);
    if (ok && blocked.some((b) => inRect(b, p.x, p.z)) && !open.some((o) => Math.hypot(o.x - p.x, o.z - p.z) <= o.r)) ok = false;
    if (ok) ok = clear(p.x, p.z);
    memo.set(i, ok);
    return ok;
  };
  const walkable = (x: number, z: number) => {
    const i = mask.cellOf(x, z);
    return i >= 0 && cellOk(i);
  };
  const lineClear = (a: Pt, b: Pt): boolean => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(len / (CELL_M * 0.5)));
    for (let k = 0; k <= n; k++) if (!walkable(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) return false;
    return true;
  };
  const snapCell = (p: Pt): number => {
    const i = mask.cellOf(p.x, p.z);
    if (i >= 0 && cellOk(i)) return i;
    const q = mask.nearest(p.x, p.z, SNAP_M, (x, z) => walkable(x, z));
    return q ? mask.cellOf(q.x, q.z) : -1;
  };
  const { cols, rows } = mask;
  const DIRS: ReadonlyArray<readonly [number, number, number]> = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];
  return {
    walkable,
    lineClear,
    route(a, b) {
      const s = snapCell(a);
      const g = snapCell(b);
      if (s < 0 || g < 0) return null;
      const gp = mask.centre(g);
      const h = (i: number) => {
        const dx = Math.abs((i % cols) - (g % cols));
        const dz = Math.abs(Math.floor(i / cols) - Math.floor(g / cols));
        return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
      };
      const best = new Map<number, number>([[s, 0]]);
      const prev = new Map<number, number>();
      // a binary heap on [f, index]: ties go to the smaller index, so a route is the same every time
      const heap: Array<[number, number]> = [[h(s), s]];
      const less = (x: [number, number], y: [number, number]) => x[0] < y[0] - 1e-9 || (Math.abs(x[0] - y[0]) <= 1e-9 && x[1] < y[1]);
      const push = (e: [number, number]) => {
        heap.push(e);
        let k = heap.length - 1;
        while (k > 0) {
          const p = (k - 1) >> 1;
          if (!less(heap[k], heap[p])) break;
          [heap[k], heap[p]] = [heap[p], heap[k]];
          k = p;
        }
      };
      const pop = (): [number, number] => {
        const top = heap[0];
        const last = heap.pop()!;
        if (heap.length > 0) {
          heap[0] = last;
          let k = 0;
          for (;;) {
            const l = 2 * k + 1;
            const r = l + 1;
            let m = k;
            if (l < heap.length && less(heap[l], heap[m])) m = l;
            if (r < heap.length && less(heap[r], heap[m])) m = r;
            if (m === k) break;
            [heap[k], heap[m]] = [heap[m], heap[k]];
            k = m;
          }
        }
        return top;
      };
      const done = new Set<number>();
      let found = false;
      while (heap.length > 0) {
        const [, cur] = pop();
        if (done.has(cur)) continue;
        done.add(cur);
        if (cur === g) {
          found = true;
          break;
        }
        const cx = cur % cols;
        const cz = Math.floor(cur / cols);
        for (const [dx, dz, cost] of DIRS) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
          const ni = nz * cols + nx;
          if (done.has(ni) || !cellOk(ni)) continue;
          // no cutting a corner of a blocked cell
          if (dx !== 0 && dz !== 0 && (!cellOk(cz * cols + nx) || !cellOk(nz * cols + cx))) continue;
          const d = best.get(cur)! + cost;
          const old = best.get(ni);
          if (old === undefined || d < old - 1e-9) {
            best.set(ni, d);
            prev.set(ni, cur);
            push([d + h(ni), ni]);
          }
        }
      }
      if (!found) return null;
      const cells: Pt[] = [];
      for (let i: number | undefined = g; i !== undefined; i = prev.get(i)) cells.push(mask.centre(i));
      cells.reverse();
      // the exact start and end replace the first and last cell centres when the straight link is clear
      const pts: Pt[] = [cells[0], ...cells.slice(1)];
      pts[pts.length - 1] = lineClear(pts.length > 1 ? pts[pts.length - 2] : cells[0], b) && walkable(b.x, b.z) ? { x: b.x, z: b.z } : gp;
      // string pulling: from each anchor, the farthest later point it sees
      const out: Pt[] = [];
      let at = 0;
      let from: Pt = lineClear(a, pts[0]) && walkable(a.x, a.z) ? a : pts[0];
      while (at < pts.length - 1) {
        let far = at + 1;
        for (let k = pts.length - 1; k > at; k--) {
          if (lineClear(from, pts[k])) {
            far = k;
            break;
          }
        }
        out.push(pts[far]);
        from = pts[far];
        at = far;
      }
      return out.length > 0 ? out : [pts[pts.length - 1]];
    },
  };
}

// ---------------------------------------------------------------------------------------------- steps and taps

/**
 * The point a held direction reaches from `p`: up to `stepM` ahead, turning up to 90 degrees either way to slide along a wall or a
 * curb, shorter when the ground ends. Null when nothing at least MIN_STEP_M long is walkable.
 */
export function stepToward(p: Pt, dirX: number, dirZ: number, planner: Pick<Planner, 'lineClear' | 'walkable'>, stepM = STEP_M): Pt | null {
  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-6) return null;
  const ux = dirX / len;
  const uz = dirZ / len;
  let best: { q: Pt; score: number } | null = null;
  for (const deg of [0, 30, -30, 60, -60, 90, -90]) {
    const a = (deg * Math.PI) / 180;
    const dx = ux * Math.cos(a) - uz * Math.sin(a);
    const dz = ux * Math.sin(a) + uz * Math.cos(a);
    for (const f of [1, 0.7, 0.45, 0.25]) {
      const d = stepM * f;
      if (d < MIN_STEP_M) continue;
      const q = { x: p.x + dx * d, z: p.z + dz * d };
      if (!planner.walkable(q.x, q.z) || !planner.lineClear(p, q)) continue;
      const score = (q.x - p.x) * ux + (q.z - p.z) * uz - (deg === 0 ? 0 : 0.01);
      if (!best || score > best.score + 1e-9) best = { q, score };
      break;
    }
  }
  return best ? { x: Math.round(best.q.x * 20) / 20, z: Math.round(best.q.z * 20) / 20 } : null;
}

/** A point rounded as the sim stores it (0.05 m). */
export const roundPt = (p: Pt): Pt => ({ x: Math.round(p.x * 20) / 20, z: Math.round(p.z * 20) / 20 });

export interface ZoneSpot {
  name: string;
  x: number;
  z: number;
}
/** How far from a named zone spot a free point still belongs to that spot's zone (metres); farther out it is the street. */
export const ZONE_REACH_M = 4.5;

/** The walk zone of any point: the zone of the nearest named spot within reach, else the street (sidewalks and the far lot). */
export function zoneOfPoint(x: number, z: number, spots: readonly ZoneSpot[], areaOf?: (table: number) => 'indoor' | 'patio'): WalkZone {
  let best: { d: number; zone: WalkZone } | null = null;
  for (const s of spots) {
    const zone = zoneOfSlot(s.name, areaOf);
    if (!zone) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= ZONE_REACH_M && (!best || d < best.d)) best = { d, zone };
  }
  return best ? best.zone : 'street';
}

/** The `move_to` target for a free point (the zone is the nearest named spot's). */
export function targetFor(p: Pt, spots: readonly ZoneSpot[], areaOf?: (table: number) => 'indoor' | 'patio'): RoamTarget {
  const q = roundPt(p);
  return { zone: zoneOfPoint(q.x, q.z, spots, areaOf), x: q.x, z: q.z };
}
