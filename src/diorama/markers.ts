// Marker nodes in the exported glTF scenes (plan 8.3). The renderer never hard-codes scene coordinates:
// everything is looked up here by name. Missing required names fail loudly (.agents/rules/diorama-render.md).
import type { Object3D } from 'three';
import required from '../../tools/blender/required_names.json' with { type: 'json' };

export interface RequiredNames {
  spots: string[];
  seats: { tables: number; minPerTable: number };
  paths: string[];
  lights: string[];
  lightPrefixes: string[];
  nodes: string[];
  prefixes: string[];
}

export const REQUIRED_NAMES = required as RequiredNames;

export class MarkerError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Mini Phoenix scene is missing required markers: ${problems.join('; ')}`);
    this.name = 'MarkerError';
    this.problems = problems;
  }
}

/** Pure check over node names; returns human-readable problems (empty when everything required is present). */
export function checkNames(names: Iterable<string>, req: RequiredNames = REQUIRED_NAMES): string[] {
  const list = [...names];
  const seen = new Map<string, number>();
  for (const n of list) seen.set(n, (seen.get(n) ?? 0) + 1);
  const problems: string[] = [];
  for (const [n, c] of seen) if (c > 1) problems.push(`duplicate node name ${n} (x${c})`);
  for (const n of [...req.spots, ...req.paths, ...req.lights, ...req.nodes]) if (!seen.has(n)) problems.push(`missing ${n}`);
  for (let t = 1; t <= req.seats.tables; t++) {
    const seats = list.filter((n) => new RegExp(`^SEAT_T${t}_\\d+$`).test(n));
    if (seats.length < req.seats.minPerTable) problems.push(`table ${t} has ${seats.length} seats, needs ${req.seats.minPerTable}`);
  }
  for (const p of req.lightPrefixes) if (!list.some((n) => n.startsWith(p))) problems.push(`no node named ${p}*`);
  return problems;
}

export interface MarkerIndex {
  /** Every named node by name. */
  readonly nodes: ReadonlyMap<string, Object3D>;
  readonly spots: ReadonlyMap<string, Object3D>;
  readonly seats: ReadonlyMap<string, Object3D>;
  readonly lights: ReadonlyMap<string, Object3D>;
  readonly paths: ReadonlyMap<string, Object3D>;
  /** Non-rendered helpers: NAV_*, COL_* and anything flagged `hidden` in glTF extras. */
  readonly helpers: readonly Object3D[];
  /** Nodes that fade when the camera is close (SM_roof_cutaway, SM_frontwall_cutaway, extras.cutaway). */
  readonly cutaway: readonly Object3D[];
  seat(table: number, seat: number): Object3D | undefined;
  /** Seats of a table in order (SEAT_T<table>_1 ...). */
  seatsOf(table: number): Object3D[];
  get(name: string): Object3D | undefined;
  /** Throws a MarkerError naming every missing item. */
  require(name: string): Object3D;
}

function byPrefix(nodes: Map<string, Object3D>, prefix: string): Map<string, Object3D> {
  const out = new Map<string, Object3D>();
  for (const [n, o] of nodes) if (n.startsWith(prefix)) out.set(n, o);
  return out;
}

/** Indexes the named nodes below `roots` by prefix. Throws MarkerError (and logs it) when required names are missing. */
export function indexMarkers(roots: Object3D | Object3D[], req: RequiredNames = REQUIRED_NAMES, opts: { log?: (msg: string) => void } = {}): MarkerIndex {
  const nodes = new Map<string, Object3D>();
  const names: string[] = [];
  const list = Array.isArray(roots) ? roots : [roots];
  for (const root of list) {
    root.traverse((o) => {
      if (!o.name) return;
      names.push(o.name);
      if (!nodes.has(o.name)) nodes.set(o.name, o);
    });
  }
  const problems = checkNames(names, req);
  if (problems.length > 0) {
    const err = new MarkerError(problems);
    (opts.log ?? ((m: string) => console.error(m)))(err.message);
    throw err;
  }
  const helpers: Object3D[] = [];
  const cutaway: Object3D[] = [];
  for (const [n, o] of nodes) {
    if (n.startsWith('NAV_') || n.startsWith('COL_') || o.userData?.hidden) helpers.push(o);
    if (n === 'SM_roof_cutaway' || n === 'SM_frontwall_cutaway' || typeof o.userData?.cutaway === 'string') cutaway.push(o);
  }
  const seats = byPrefix(nodes, 'SEAT_');
  return {
    nodes,
    spots: byPrefix(nodes, 'SPOT_'),
    seats,
    lights: byPrefix(nodes, 'LIGHT_'),
    paths: byPrefix(nodes, 'PATH_'),
    helpers,
    cutaway,
    seat: (t, s) => seats.get(`SEAT_T${t}_${s}`),
    seatsOf(t) {
      const out: Object3D[] = [];
      for (let i = 1; seats.has(`SEAT_T${t}_${i}`); i++) out.push(seats.get(`SEAT_T${t}_${i}`)!);
      return out;
    },
    get: (name) => nodes.get(name),
    require(name) {
      const o = nodes.get(name);
      if (!o) throw new MarkerError([`missing ${name}`]);
      return o;
    },
  };
}
