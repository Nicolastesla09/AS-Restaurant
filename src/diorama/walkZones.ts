// Tap to move, scene side (v6 7.3): which walk zone a floor point belongs to. Pure: the zone of a point is the zone of the nearest
// named spot (stations, tables, host stand, door, patio) when one lies within reach; a point farther than that is not walkable.
import { checkTarget, roundPoint, zoneOfSlot } from '../sim/roam.ts';
import type { RoamTarget, RoleId } from '../sim/types.ts';

export interface SpotPoint {
  name: string;
  x: number;
  z: number;
}
/** How far from a zone spot a tap still counts (metres). */
export const REACH_M = 4.5;

export function zoneAt(x: number, z: number, spots: readonly SpotPoint[], areaOf?: (table: number) => 'indoor' | 'patio'): RoamTarget | null {
  let best: { d: number; zone: NonNullable<ReturnType<typeof zoneOfSlot>> } | null = null;
  for (const s of spots) {
    const zone = zoneOfSlot(s.name, areaOf);
    if (!zone) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= REACH_M && (!best || d < best.d)) best = { d, zone };
  }
  return best ? { zone: best.zone, x: roundPoint(x), z: roundPoint(z) } : null;
}

export type GroundTap = { ok: true; target: RoamTarget } | { ok: false; reason: 'not_walkable' };

/** A tap on the floor while playing `role`: a move target, or why it cannot be (outside the shop yard, or a zone this role never walks to). */
export function resolveGroundTap(role: RoleId, x: number, z: number, spots: readonly SpotPoint[], areaOf?: (table: number) => 'indoor' | 'patio'): GroundTap {
  const target = zoneAt(x, z, spots, areaOf);
  if (!target || checkTarget(role, target)) return { ok: false, reason: 'not_walkable' };
  return { ok: true, target };
}
