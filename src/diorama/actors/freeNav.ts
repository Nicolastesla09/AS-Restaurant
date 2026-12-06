// The free-walk router (v7 fix): routes for a played character that may walk anywhere walkable. Inside the shop the waypoint graph keeps
// the pass gate and the door; outside, the planner (freeWalk.ts) keeps to the lot, the sidewalks and the crosswalks. A walk that starts or
// ends in the shop goes through the front door. Pure: built from the graph, the walk data and a clearance test (the navmesh).
import { buildMask, createPlanner, type Clear, type Planner, type Pt, type Rect, type WalkData, type WalkMask } from '../freeWalk.ts';
import type { WaypointGraph } from './waypoints.ts';

export interface FreeRoutes {
  mask: WalkMask;
  /** Routes outside the shop (never enters the shop box). */
  planner: Planner;
  /** Where a character may stand or step, the shop included (the navmesh keeps it off walls and furniture). */
  ground: Planner;
  /** The shop box (walls included) the planner never enters. */
  shop: Rect;
  inShop(x: number, z: number): boolean;
  /** Same shape as the waypoint graph's: a polyline from a point to a point ending at the target. */
  polyline(from: Pt, to: Pt): Pt[];
  isIndoor(x: number, z: number): boolean;
}

/** The shop footprint from its waypoints: the walls and the porch are a few metres beyond them (door side shorter: the patio starts there). */
export function shopBox(graph: Pick<WaypointGraph, 'pos'>): Rect {
  const pts = [...graph.pos.values()];
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  return { id: 'shop', x0: Math.min(...xs) - 3.2, x1: Math.max(...xs) + 3.2, z0: Math.min(...zs) - 3.1, z1: Math.max(...zs) + 1 };
}

export function createFreeRoutes(graph: WaypointGraph, walk: WalkData, lane: readonly Pt[], clear: Clear): FreeRoutes {
  const mask = buildMask(walk, lane);
  const shop = shopBox(graph);
  const doorOut = graph.pos.get('SPOT_way_door_out');
  const door: Pt = doorOut ? { x: doorOut[0], z: doorOut[1] } : { x: (shop.x0 + shop.x1) / 2, z: shop.z1 };
  const planner = createPlanner(mask, clear, { blocked: [shop], open: [{ ...door, r: 2.2 }] });
  const ground = createPlanner(mask, clear);
  const inShop = (x: number, z: number) => x >= shop.x0 && x <= shop.x1 && z >= shop.z0 && z <= shop.z1;
  const polyline = (a: Pt, b: Pt): Pt[] => {
    const ia = inShop(a.x, a.z);
    const ib = inShop(b.x, b.z);
    if (ia && ib) return ground.lineClear(a, b) ? [b] : graph.polyline(a, b); // a short step inside is straight; round a counter the graph routes
    if (!ia && !ib) return planner.route(a, b) ?? [b];
    if (ia) return [...graph.polyline(a, door), ...(planner.route(door, b) ?? [b])];
    return [...(planner.route(a, door) ?? [door]), ...graph.polyline(door, b)];
  };
  return { mask, planner, ground, shop, inShop, polyline, isIndoor: inShop };
}

/** Fetches walk.json; null when it is missing (free walking then stays off and the old rules stand). */
export async function loadWalkData(baseUrl: string): Promise<WalkData | null> {
  try {
    const res = await fetch(`${baseUrl}walk.json`);
    if (!res.ok) return null;
    const d = (await res.json()) as WalkData;
    return Array.isArray(d.areas) && Array.isArray(d.crossings) ? d : null;
  } catch {
    return null;
  }
}
