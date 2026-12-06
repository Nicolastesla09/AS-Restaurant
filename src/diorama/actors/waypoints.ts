// Waypoint routing through the building: SPOT_way_* markers with `links` form an undirected graph (M12 step 9). Staff walk
// along it for every move so they use the pass gate and the door instead of cutting through walls; guests use it only in
// the straight-line fallback (with the navmesh the NAV_walkable slabs already route them through the door).
import type { SpotsFile } from '../loaders.ts';
import type { Nav, NavAgent } from './crowd.ts';

export interface WaypointGraph {
  readonly names: string[];
  readonly pos: ReadonlyMap<string, [number, number]>;
  readonly links: ReadonlyMap<string, string[]>;
  /** Waypoint names from `from` to `to` (inclusive), or null when they are not connected. Ties break by name. */
  route(from: string, to: string): string[] | null;
  /** Nearest waypoint to a point. */
  nearest(x: number, z: number): string | null;
  /** Polyline from a point to a point through the graph, trimmed so it never walks back. */
  polyline(from: { x: number; z: number }, to: { x: number; z: number }): Array<{ x: number; z: number }>;
  /** True when a point lies inside the building (behind the midpoint of the door pair). */
  isIndoor(x: number, z: number): boolean;
}

const PREFIX = 'SPOT_way_';

export function buildWaypointGraph(spots: SpotsFile): WaypointGraph {
  const pos = new Map<string, [number, number]>();
  const links = new Map<string, string[]>();
  const names = Object.keys(spots.spots).filter((n) => n.startsWith(PREFIX)).sort();
  for (const n of names) {
    pos.set(n, [spots.spots[n].pos[0], spots.spots[n].pos[2]]);
    links.set(n, []);
  }
  const add = (a: string, b: string) => {
    const la = links.get(a);
    if (!la || !links.has(b) || a === b || la.includes(b)) return;
    la.push(b);
  };
  for (const n of names) {
    const raw = spots.spots[n].links;
    const list = typeof raw === 'string' ? raw.split(',').map((x) => x.trim()).filter(Boolean) : (raw ?? []);
    for (const m of list) {
      add(n, m);
      add(m, n); // links are undirected
    }
  }
  for (const l of links.values()) l.sort();
  const dist = (a: string, b: string) => Math.hypot(pos.get(a)![0] - pos.get(b)![0], pos.get(a)![1] - pos.get(b)![1]);

  const route = (from: string, to: string): string[] | null => {
    if (!pos.has(from) || !pos.has(to)) return null;
    const best = new Map<string, number>([[from, 0]]);
    const prev = new Map<string, string>();
    const open = new Set<string>([from]);
    const done = new Set<string>();
    while (open.size > 0) {
      let cur: string | null = null;
      for (const n of [...open].sort()) if (cur === null || best.get(n)! < best.get(cur)! - 1e-9) cur = n;
      if (cur === null) break;
      open.delete(cur);
      if (done.has(cur)) continue;
      done.add(cur);
      if (cur === to) break;
      for (const nb of links.get(cur) ?? []) {
        if (done.has(nb)) continue;
        const d = best.get(cur)! + dist(cur, nb);
        const old = best.get(nb);
        // strictly shorter wins; an equal route keeps the lexicographically smaller predecessor
        if (old === undefined || d < old - 1e-9 || (Math.abs(d - old) <= 1e-9 && cur < (prev.get(nb) ?? '~'))) {
          best.set(nb, d);
          prev.set(nb, cur);
          open.add(nb);
        }
      }
    }
    if (!done.has(to)) return null;
    const out = [to];
    while (out[0] !== from) out.unshift(prev.get(out[0])!);
    return out;
  };

  const nearest = (x: number, z: number): string | null => {
    let bestN: string | null = null;
    let bestD = Infinity;
    for (const n of names) {
      const [px, pz] = pos.get(n)!;
      const d = Math.hypot(px - x, pz - z);
      if (d < bestD - 1e-9) {
        bestD = d;
        bestN = n;
      }
    }
    return bestN;
  };

  const doorIn = pos.get('SPOT_way_door_in');
  const doorOut = pos.get('SPOT_way_door_out');
  const doorMidZ = doorIn && doorOut ? (doorIn[1] + doorOut[1]) / 2 : null;

  return {
    names,
    pos,
    links,
    route,
    nearest,
    isIndoor: (_x, z) => doorMidZ !== null && z < doorMidZ,
    polyline(a, b) {
      const na = nearest(a.x, a.z);
      const nb = nearest(b.x, b.z);
      const r = na && nb ? route(na, nb) : null;
      if (!r) return [b];
      const pts = r.map((n) => ({ x: pos.get(n)![0], z: pos.get(n)![1] }));
      // do not walk back to the first node when the second is closer to us than it is to the first, and the same at the end
      while (pts.length >= 2 && Math.hypot(a.x - pts[1].x, a.z - pts[1].z) < Math.hypot(pts[0].x - pts[1].x, pts[0].z - pts[1].z)) pts.shift();
      while (pts.length >= 2) {
        const last = pts[pts.length - 1];
        const before = pts[pts.length - 2];
        if (Math.hypot(b.x - before.x, b.z - before.z) < Math.hypot(last.x - before.x, last.z - before.z)) pts.pop();
        else break;
      }
      pts.push({ x: b.x, z: b.z });
      return pts;
    },
  };
}

export interface WaypointNavOptions {
  /** Seconds a walk may take at most; longer routes speed up (the staff keep up with fast game speeds). */
  maxWalkSec?: number;
  /** Route only moves that start or end indoors (guests in the straight fallback); otherwise every move. */
  indoorOnly?: boolean;
}

/** Wraps a straight-line nav so agents follow the waypoint graph. */
export function createWaypointNav(inner: Nav, graph: Pick<WaypointGraph, 'polyline' | 'isIndoor'>, opts: WaypointNavOptions = {}): Nav & { setSpeedScale(k: number): void } {
  const maxWalk = opts.maxWalkSec ?? 7;
  let scale = 1;
  class WpAgent implements NavAgent {
    private cur: NavAgent;
    private pts: Array<{ x: number; z: number }> = [];
    private i = 0;
    private final: { x: number; z: number } | null = null;
    private readonly base: number;
    constructor(x: number, y: number, z: number, maxSpeed: number) {
      this.base = maxSpeed;
      this.cur = inner.addAgent(x, y, z, maxSpeed * scale);
    }
    get x() { return this.cur.x; }
    get y() { return this.cur.y; }
    get z() { return this.cur.z; }
    get speed() { return this.cur.speed; }
    get heading() { return this.cur.heading; }
    moveTo(x: number, z: number) {
      this.final = { x, z };
      const from = { x: this.cur.x, z: this.cur.z };
      const via = !opts.indoorOnly || graph.isIndoor(from.x, from.z) || graph.isIndoor(x, z);
      this.pts = via ? graph.polyline(from, { x, z }) : [{ x, z }];
      this.i = 0;
      let len = 0;
      let p = from;
      for (const q of this.pts) {
        len += Math.hypot(q.x - p.x, q.z - p.z);
        p = q;
      }
      this.cur = this.rebuild(Math.max(this.base * scale, len / maxWalk));
      this.cur.moveTo(this.pts[0].x, this.pts[0].z);
    }
    private rebuild(speed: number): NavAgent {
      const { x, y, z } = this.cur;
      this.cur.remove();
      return inner.addAgent(x, y, z, speed);
    }
    arrived(radius = 0.2) {
      this.advance();
      return !!this.final && this.i >= this.pts.length - 1 && this.cur.arrived(radius);
    }
    /** Called each frame via arrived() and update(): moves on to the next waypoint once the current one is reached. */
    advance() {
      while (this.i < this.pts.length - 1 && this.cur.arrived(0.25)) {
        this.i++;
        this.cur.moveTo(this.pts[this.i].x, this.pts[this.i].z);
      }
    }
    teleport(x: number, y: number, z: number) {
      this.cur.teleport(x, y, z);
      this.pts = [];
      this.final = null;
    }
    remove() {
      this.cur.remove();
      agents.delete(this);
    }
  }
  const agents = new Set<WpAgent>();
  return {
    kind: 'straight',
    addAgent(x, y, z, maxSpeed) {
      const a = new WpAgent(x, y, z, maxSpeed);
      agents.add(a);
      return a;
    },
    update(dt) {
      inner.update(dt);
      for (const a of agents) a.advance();
    },
    snap: (x, z) => inner.snap(x, z),
    setSpeedScale(k) {
      scale = k;
    },
    dispose() {
      agents.clear();
      inner.dispose();
    },
  };
}
