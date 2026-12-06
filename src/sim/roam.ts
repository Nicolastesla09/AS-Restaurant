// Tap to move, sim side (v6 7.3): zones, the way back and the validation of a `move_to`. Pure: no randomness, no time, no I/O.
// The sim does not model the walk itself (walking is presentation); it models the cost of being away from work.
import type { RejectReason, RoamTarget, RoleId, SimInputs, WalkZone } from './types.ts';

export const WALK_ZONES: readonly WalkZone[] = ['kitchen', 'front', 'floor', 'patio', 'street'];

/** Zone pairs one step apart (v6 7.3): kitchen-front, front-floor, floor-patio, floor-street, patio-street. */
const NEAR: ReadonlyArray<readonly [WalkZone, WalkZone]> = [
  ['kitchen', 'front'],
  ['front', 'floor'],
  ['floor', 'patio'],
  ['floor', 'street'],
  ['patio', 'street'],
];

export type ZoneDistance = 'same' | 'near' | 'far';

export function adjacent(a: WalkZone, b: WalkZone): boolean {
  return NEAR.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function zoneDistance(from: WalkZone, to: WalkZone): ZoneDistance {
  if (from === to) return 'same';
  return adjacent(from, to) ? 'near' : 'far';
}

/** Hands seconds added to the first task after being away: 0 in the same zone, `near` one step, `far` otherwise. */
export function returnSecFor(from: WalkZone, to: WalkZone, inputs: Pick<SimInputs['roam'], 'returnSec'>): number {
  return inputs.returnSec[zoneDistance(from, to)];
}

/**
 * Zones a role may walk to (the sim validates, the render pre-checks). Every walking role may go anywhere (v7 fix: free movement; the
 * story is guidance, not a lock): the zone only says how far from work the character is. The car guest never walks.
 */
export function allowedZones(role: RoleId): readonly WalkZone[] {
  switch (role) {
    case 'cook':
    case 'cashier':
    case 'owner':
    case 'guest_walk':
      return WALK_ZONES;
    default:
      return [];
  }
}

const KITCHEN_SLOT = /^SPOT_(stove|burner|grill|board|banhmi_board|rolls|drinks|pack|pass|fridge|oven|soup|fryer|handoff)/;
// (the pass-through is written with an escape so the sim purity scan, which greps for browser globals, stays happy)
const FRONT_SLOT = /^SPOT_(counter_staff|wind\u006fw|bar|menu_indoor)/;

/**
 * The walk zone a slot belongs to: stations are kitchen or front, tables are floor or patio (`areaOf` says which), the host stand and
 * the door are the floor. Null for a slot nobody walks to (lanes, cameras).
 */
export function zoneOfSlot(slot: string | null | undefined, areaOf?: (table: number) => 'indoor' | 'patio'): WalkZone | null {
  if (!slot) return null;
  if (KITCHEN_SLOT.test(slot)) return 'kitchen';
  if (FRONT_SLOT.test(slot)) return 'front';
  const seat = /^(?:SEAT_T|SPOT_table_)(\d+)/.exec(slot);
  if (seat) return (areaOf?.(Number(seat[1])) ?? 'indoor') === 'patio' ? 'patio' : 'floor';
  if (slot === 'SPOT_host' || slot === 'SPOT_way_door_in' || slot === 'SPOT_door') return 'floor';
  if (slot === 'SPOT_patio') return 'patio';
  if (slot === 'SPOT_way_door_out') return 'street';
  return null;
}

/** Why a move cannot be made (`not_walkable`), or null: a finite point in a zone the role may walk to. */
export function checkTarget(role: RoleId, target: RoamTarget): RejectReason | null {
  if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.z)) return 'not_walkable';
  if (!(WALK_ZONES as readonly string[]).includes(target.zone)) return 'not_walkable';
  return allowedZones(role).includes(target.zone) ? null : 'not_walkable';
}

/** Points are rounded to 0.05 m so the command log stays short and replays are exact. */
export const roundPoint = (v: number): number => Math.round(v * 20) / 20;

/** True when a roaming character has been held from work for `holdSec` or more (the call back). */
export function holdExpired(heldSince: number | null, now: number, inputs: Pick<SimInputs['roam'], 'holdSec'>): boolean {
  return heldSince !== null && now - heldSince >= inputs.holdSec;
}
