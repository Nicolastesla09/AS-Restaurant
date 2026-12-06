// Abstract sim slots to world placements. Slots come from the snapshot (SPOT_ names, SEAT_ ids, lane order, counter
// order); the world positions come only from spots.json / paths.json (exported from the Blender markers).
import type { PathsFile, SpotsFile } from '../loaders.ts';
import type { SimSnapshot, SnapshotGuest } from '../../sim/types.ts';

export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Rotation about +Y so that a three object facing +Z looks along the marker's facing. */
  yaw: number;
  /** A free walk (a played character roaming anywhere): the walker routes with the free-walk planner. */
  free?: boolean;
}

export const OFFSTAGE = 'OFFSTAGE';
export const OFFSTAGE_SPOT = 'SPOT_offstage_staff';
/** Spacing of guests standing in a line at the counter, m. */
export const COUNTER_SPACING = 0.95;
/** Spacing of guests along PATH_cashier_queue, m. */
export const QUEUE_SPACING = 0.9;

export function spotPlacement(spots: SpotsFile, name: string): Placement | null {
  const s = spots.spots[name];
  if (!s) return null;
  return { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: s.rotY ?? 0 };
}

function need(spots: SpotsFile, name: string): Placement {
  const p = spotPlacement(spots, name);
  if (!p) throw new Error(`spots.json lacks ${name}`);
  return p;
}

/** Where a staff slot is. `OFFSTAGE` is the spot behind the back door; an unknown slot falls back to the stove. */
export function staffPlacement(spots: SpotsFile, slot: string): Placement {
  if (slot === OFFSTAGE) return need(spots, OFFSTAGE_SPOT);
  return spotPlacement(spots, slot) ?? need(spots, 'SPOT_stove');
}

/** The n-th place in the walk-up line: the first guest stands at SPOT_counter, the rest queue up behind (away from the counter). */
export function counterQueuePlacement(spots: SpotsFile, index: number): Placement {
  const base = need(spots, 'SPOT_counter');
  const f = spots.spots.SPOT_counter.facing ?? [0, -1];
  return { x: base.x - f[0] * COUNTER_SPACING * index, y: base.y, z: base.z - f[1] * COUNTER_SPACING * index, yaw: base.yaw };
}

/** Waiting spots on the patio for guests who have no seat yet: a deterministic ring around SPOT_patio. */
export function patioWaitPlacement(spots: SpotsFile, index: number): Placement {
  const base = need(spots, 'SPOT_patio');
  const ring = 1.1 + 0.9 * Math.floor(index / 6);
  const a = (index % 6) * (Math.PI / 3) + (Math.floor(index / 6) % 2) * (Math.PI / 6);
  return { x: base.x + Math.cos(a) * ring, y: base.y, z: base.z + Math.sin(a) * ring, yaw: Math.atan2(base.x - (base.x + Math.cos(a) * ring), base.z - (base.z + Math.sin(a) * ring)) };
}

/** The n-th place in the cashier line: sampled along PATH_cashier_queue every 0.9 m (head at SPOT_counter), each guest facing the one ahead. Falls back to the straight line. */
export function queuePlacement(spots: SpotsFile, paths: PathsFile | null | undefined, index: number): Placement {
  const pts = paths?.paths.PATH_cashier_queue?.points;
  if (!pts || pts.length < 2) return counterQueuePlacement(spots, index);
  const at = (d: number): [number, number, number] => {
    let left = Math.max(0, d);
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
      if (left <= seg || i === pts.length - 1) {
        const k = seg > 0 ? Math.min(1, left / seg) : 0;
        return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k, pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * k];
      }
      left -= seg;
    }
    return pts[pts.length - 1];
  };
  const here = at(index * QUEUE_SPACING);
  const ahead = index === 0 ? null : at((index - 1) * QUEUE_SPACING);
  const head = spots.spots.SPOT_counter;
  const yaw = ahead ? Math.atan2(ahead[0] - here[0], ahead[2] - here[2]) : (head?.rotY ?? 0);
  return { x: here[0], y: here[1], z: here[2], yaw };
}

function ring(spots: SpotsFile, spot: string, index: number): Placement {
  const base = need(spots, spot);
  const r = 0.8 + 0.8 * Math.floor(index / 5);
  const a = (index % 5) * ((Math.PI * 2) / 5) + (Math.floor(index / 5) % 2) * 0.6;
  const x = base.x + Math.cos(a) * r;
  const z = base.z + Math.sin(a) * r;
  return { x, y: base.y, z, yaw: Math.atan2(base.x - x, base.z - z) };
}
/** Take-away guests waiting for their bag: a ring around SPOT_pickup_wait. */
export function pickupWaitPlacement(spots: SpotsFile, index: number): Placement {
  return ring(spots, 'SPOT_pickup_wait', index);
}
/** Dine-in guests who ordered and wait for a table: a ring around SPOT_wait_inside. */
export function insideWaitPlacement(spots: SpotsFile, index: number): Placement {
  return ring(spots, 'SPOT_wait_inside', index);
}

/** A seated guest leans back a little from the SEAT_ marker so the body sits on the chair rather than against the table. */
export const SEAT_BACKSET_M = 0.18;
export function seatedPlacement(p: Placement | null): Placement | null {
  if (!p) return null;
  return { ...p, x: p.x - Math.sin(p.yaw) * SEAT_BACKSET_M, z: p.z - Math.cos(p.yaw) * SEAT_BACKSET_M };
}

export type GuestMode = 'car' | 'seat' | 'queue' | 'pickup' | 'wait_inside' | 'patio';

export interface GuestTarget {
  mode: GuestMode;
  placement: Placement | null;
}

/** Index lookups for one snapshot, computed once per snapshot rather than per guest. */
export interface SnapshotIndex {
  counter: Map<string, number>;
  pickup: Map<string, number>;
  inside: Map<string, number>;
  patio: Map<string, number>;
}

export function indexSnapshot(snap: SimSnapshot): SnapshotIndex {
  const order = (ids: readonly string[]) => new Map(ids.map((id, i) => [id, i] as [string, number]));
  const counter = order(snap.cashierQueue ?? []);
  const pickup = order(snap.pickupWait ?? []);
  const inside = order(snap.waitingSeat ?? []);
  const patio = new Map<string, number>();
  let n = 0;
  for (const g of snap.guests) {
    if (g.channel !== 'drive_thru' && !g.seatId && !counter.has(g.id) && !pickup.has(g.id) && !inside.has(g.id)) patio.set(g.id, n++);
  }
  return { counter, pickup, inside, patio };
}

/** Where a guest should be, in mode terms. Drive-thru guests ride in their car (placement null: the car decides). */
export function guestTarget(g: SnapshotGuest, spots: SpotsFile, index: SnapshotIndex, paths?: PathsFile | null): GuestTarget {
  if (g.vehicleId) return { mode: 'car', placement: null };
  if (g.seatId) return { mode: 'seat', placement: seatedPlacement(spotPlacement(spots, g.seatId)) };
  const c = index.counter.get(g.id);
  if (c !== undefined) return { mode: 'queue', placement: queuePlacement(spots, paths, c) };
  const pk = index.pickup.get(g.id);
  if (pk !== undefined) return { mode: 'pickup', placement: pickupWaitPlacement(spots, pk) };
  const wi = index.inside.get(g.id);
  if (wi !== undefined) return { mode: 'wait_inside', placement: insideWaitPlacement(spots, wi) };
  return { mode: 'patio', placement: patioWaitPlacement(spots, index.patio.get(g.id) ?? 0) };
}

/** Clip a guest plays once at its target, from the sim phase. */
export function guestClip(g: SnapshotGuest, mode: GuestMode): string {
  if (mode === 'car') return 'drive_idle';
  if (mode === 'seat') return g.phase === 'eating' ? (g.archetype.length % 2 === 0 ? 'eat_chopsticks' : 'eat_hand') : 'sit';
  if (g.phase === 'ordering') return 'talk';
  if (mode === 'queue' && g.phase === 'waiting_order') return 'idle_wait';
  if (g.phase === 'waiting_food') return g.patience < 0.5 ? 'check_phone' : 'idle_wait';
  return 'idle_wait';
}

/** Face state from patience and phase. */
export function guestFace(g: SnapshotGuest): 'neutral' | 'tired' | 'focus' | 'surprised' {
  if (g.patience < 0.3) return 'tired';
  if (g.phase === 'ordering') return 'focus';
  return 'neutral';
}
