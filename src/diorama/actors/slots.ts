// Abstract sim slots to world placements. Slots come from the snapshot (SPOT_ names, SEAT_ ids, lane order, counter
// order); the world positions come only from spots.json / paths.json (exported from the Blender markers).
import type { SpotsFile } from '../loaders.ts';
import type { SimSnapshot, SnapshotGuest } from '../../sim/types.ts';

export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Rotation about +Y so that a three object facing +Z looks along the marker's facing. */
  yaw: number;
}

export const OFFSTAGE = 'OFFSTAGE';
export const OFFSTAGE_SPOT = 'SPOT_offstage_staff';
/** Spacing of guests standing in a line at the counter, m. */
export const COUNTER_SPACING = 0.95;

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

/** A seated guest leans back a little from the SEAT_ marker so the body sits on the chair rather than against the table. */
export const SEAT_BACKSET_M = 0.18;
export function seatedPlacement(p: Placement | null): Placement | null {
  if (!p) return null;
  return { ...p, x: p.x - Math.sin(p.yaw) * SEAT_BACKSET_M, z: p.z - Math.cos(p.yaw) * SEAT_BACKSET_M };
}

export type GuestMode = 'car' | 'seat' | 'counter' | 'patio';

export interface GuestTarget {
  mode: GuestMode;
  placement: Placement | null;
}

/** Index lookups for one snapshot, computed once per snapshot rather than per guest. */
export interface SnapshotIndex {
  counter: Map<string, number>;
  patio: Map<string, number>;
}

export function indexSnapshot(snap: SimSnapshot): SnapshotIndex {
  const counter = new Map<string, number>();
  snap.counter.forEach((id, i) => counter.set(id, i));
  const patio = new Map<string, number>();
  let n = 0;
  for (const g of snap.guests) if (g.channel !== 'drive_thru' && !g.seatId && !counter.has(g.id)) patio.set(g.id, n++);
  return { counter, patio };
}

/** Where a guest should be, in mode terms. Drive-thru guests ride in their car (placement null: the car decides). */
export function guestTarget(g: SnapshotGuest, spots: SpotsFile, index: SnapshotIndex): GuestTarget {
  if (g.vehicleId) return { mode: 'car', placement: null };
  if (g.seatId) return { mode: 'seat', placement: seatedPlacement(spotPlacement(spots, g.seatId)) };
  const c = index.counter.get(g.id);
  if (c !== undefined) return { mode: 'counter', placement: counterQueuePlacement(spots, c) };
  return { mode: 'patio', placement: patioWaitPlacement(spots, index.patio.get(g.id) ?? 0) };
}

/** Clip a guest plays once at its target, from the sim phase. */
export function guestClip(g: SnapshotGuest, mode: GuestMode): string {
  if (mode === 'car') return 'drive_idle';
  if (mode === 'seat') return g.phase === 'eating' ? (g.archetype.length % 2 === 0 ? 'eat_chopsticks' : 'eat_hand') : 'sit';
  if (g.phase === 'ordering') return 'talk';
  if (g.phase === 'waiting_food') return g.patience < 0.5 ? 'check_phone' : 'idle_wait';
  return 'idle_wait';
}

/** Face state from patience and phase. */
export function guestFace(g: SnapshotGuest): 'neutral' | 'tired' | 'focus' | 'surprised' {
  if (g.patience < 0.3) return 'tired';
  if (g.phase === 'ordering') return 'focus';
  return 'neutral';
}
