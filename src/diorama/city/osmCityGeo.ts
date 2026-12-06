// The real Downtown Phoenix around the corner, as geometry (pure: no three, no DOM, so it is unit-tested in node).
// Input: public/models/osm_city.json (tools/osm/extract_city.mjs): the whole OpenStreetMap export in the diorama's world frame, real metres
// (x east, z south), the corner's lot, streets and home already cut out of it. Heights are drawn at 60 % of the real ones (the same rule as
// tools/blender/osm_ctx.py).
// Output: flat-shaded triangle soups, ONE per ~200 m tile (walls with metres-along/metres-up UVs for the window shader, roofs, ground, sidewalks,
// roads, rail all in the same soup, so one draw call per tile and one material), the tree positions for one instanced mesh, the street labels.
// Data (c) OpenStreetMap contributors, ODbL 1.0. Nothing here comes from any other map.

export interface CityDoc {
  version: number;
  attribution: string;
  unit: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The hand-built slab of the corner (world metres): no city ground there. */
  slab: Rect;
  cleared: { parcel: Rect; mainBand: Rect; sideBand: Rect; home: Rect };
  names: string[];
  /** [real height m, x0, z0, dx1, dz1, ...] in decimetres */
  buildings: number[][];
  roads: Array<{ c: 'p' | 's' | 't' | 'r' | 'v'; n: number; w: number; p: number[] }>;
  rail: number[][];
  trees: number[];
  /** Street name plates: name, position (decimetres), angle in degrees, rank (0 corner sign, 1 main street, 2 other). */
  labels: Array<{ n: string; x: number; z: number; a: number; r?: 0 | 1 | 2 }>;
  /** Real places with the name OpenStreetMap writes (never a business): n, kind, tier (1 big landmark, 2 smaller), x, z in decimetres, real height in metres. */
  places?: Array<{ n: string; k: string; t: 1 | 2; x: number; z: number; h: number }>;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface MeshData {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  idx: number[];
}

export interface TileData {
  ix: number;
  iz: number;
  /** Centre of the tile on the ground (metres). */
  cx: number;
  cz: number;
  mesh: MeshData;
  buildings: number;
  maxY: number;
}

export interface CityLabel {
  text: string;
  x: number;
  z: number;
  rotY: number;
  rank: 0 | 1 | 2;
}

export interface CityGeo {
  tileSize: number;
  tiles: TileData[];
  /** x, z, scale triples: street trees, nearest to the corner first. */
  trees: number[];
  /** x, z pairs: street lamps along the roads, nearest to the corner first (lit at night). */
  lamps: number[];
  labels: CityLabel[];
  stats: { buildings: number; roadSegments: number; trees: number; triangles: number; tiles: number; lamps: number };
}

export interface CityOptions {
  /** Tile edge in metres. */
  tileSize: number;
  /** The tile grid is laid out so this point is the middle of a tile, which keeps the default view inside one tile. */
  anchor: { x: number; z: number };
  /** The hand-built slab (world metres): the ground leaves a hole there, the slab is drawn by the corner itself. */
  slab: Rect;
  /** Height rule: drawn height = real height x this. */
  heightScale: number;
}

/** Street lamps: spacing along a road and the least distance between two (metres). */
export const LAMP_EVERY = 36;
export const LAMP_MIN = 16;
export const HEIGHT_SCALE = 0.6;
/** One floor of the real city is 3.5 m; drawn at the height scale. */
export const FLOOR_M = 3.5 * HEIGHT_SCALE;

// ---------------------------------------------------------------------------------------------- helpers

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  // sRGB -> linear: the shader works in linear space like the rest of the diorama's vertex colours
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
};

type Col = [number, number, number];

/** Deterministic 0..1 hash of two numbers. */
export function hash01(a: number, b: number): number {
  let h = (Math.imul(Math.round(a * 4) | 0, 374761393) + Math.imul(Math.round(b * 4) | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Decodes a delta-coded integer point list (x0, z0, dx1, dz1, ...) into metres. */
export function decode(flat: readonly number[], unit: number, from = 0): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let x = 0;
  let z = 0;
  for (let i = from; i + 1 < flat.length; i += 2) {
    x = i === from ? flat[i] : x + flat[i];
    z = i === from ? flat[i + 1] : z + flat[i + 1];
    out.push([x / unit, z / unit]);
  }
  return out;
}

/** Ear-clipping triangulation of a simple polygon given counter-clockwise; a fan when the ring is degenerate. */
export function triangulate(ring: Array<[number, number]>): Array<[number, number, number]> {
  const n = ring.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  const idx = Array.from({ length: n }, (_, i) => i);
  const out: Array<[number, number, number]> = [];
  const cross = (a: number, b: number, c: number) => (ring[b][0] - ring[a][0]) * (ring[c][1] - ring[a][1]) - (ring[b][1] - ring[a][1]) * (ring[c][0] - ring[a][0]);
  const inTri = (p: number, a: number, b: number, c: number) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length];
      const b = idx[i];
      const c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 1e-9) continue;
      let ear = true;
      for (const p of idx) {
        if (p === a || p === b || p === c) continue;
        if (inTri(p, a, b, c)) {
          ear = false;
          break;
        }
      }
      if (!ear) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  else for (let i = 1; i + 1 < idx.length; i++) out.push([idx[0], idx[i], idx[i + 1]]);
  return out;
}

const newMesh = (): MeshData => ({ pos: [], nor: [], col: [], uv: [], idx: [] });

class Soup {
  readonly m: MeshData;
  constructor(m: MeshData) {
    this.m = m;
  }
  /** A triangle with an explicit normal; the winding is corrected so the front face looks along the normal. */
  tri(a: number[], b: number[], c: number[], n: [number, number, number], col: Col, uvs?: number[]): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-12) return;
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    const base = this.m.pos.length / 3;
    const pts = flip ? [a, c, b] : [a, b, c];
    const uu = uvs ? (flip ? [uvs[0], uvs[1], uvs[4], uvs[5], uvs[2], uvs[3]] : uvs) : [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 3; i++) {
      this.m.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.m.nor.push(n[0], n[1], n[2]);
      this.m.col.push(col[0], col[1], col[2]);
      this.m.uv.push(uu[i * 2], uu[i * 2 + 1]);
    }
    this.m.idx.push(base, base + 1, base + 2);
  }
  quad(a: number[], b: number[], c: number[], d: number[], n: [number, number, number], col: Col, uvs?: number[]): void {
    this.tri(a, b, c, n, col, uvs ? [uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]] : undefined);
    this.tri(a, c, d, n, col, uvs ? [uvs[0], uvs[1], uvs[4], uvs[5], uvs[6], uvs[7]] : undefined);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Col): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col);
  }
}

// ---------------------------------------------------------------------------------------------- the palette (desert tones, like the corner)

const FACADE_LOW = ['#E9C79A', '#E4B98A', '#D9A77C', '#EBCDB0', '#D8B592', '#CFA58A', '#F0DDBE', '#E2A98C'];
const FACADE_MID = ['#C9B8A6', '#D9B79B', '#B8A89A', '#D6C3A8', '#C7A894'];
const FACADE_TALL = ['#8FB3B8', '#9DB0C2', '#7FA6A0', '#A9B8C4', '#8FA2B4'];
const ROOF_LOW = ['#CDB89B', '#E6D5BA', '#B9A08A', '#C98A66', '#9A93A0', '#D9BFA0', '#BDA88E'];
const ROOF_TALL = '#7E8A93';
export const GROUND = '#FBD08C';
const SIDEWALK = '#EFDFC3';
const ASPHALT = '#5F5667';
const ALLEY = '#7A6F78';
const RAIL_BED = '#D8C7A8';
const RAIL_STEEL = '#4D4654';
export const DESERT = '#F2C98C';

const pick = (list: string[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

const ROAD_COL: Record<string, Col> = { p: hex(ASPHALT), s: hex(ASPHALT), t: hex(ASPHALT), r: hex('#665C6E'), v: hex(ALLEY) };
const ROAD_Y: Record<string, number> = { p: 0.034, s: 0.032, t: 0.03, r: 0.028, v: 0.024 };

function rectSubtract(r: Rect, hole: Rect): Rect[] {
  if (hole.x1 <= r.x0 || hole.x0 >= r.x1 || hole.z1 <= r.z0 || hole.z0 >= r.z1) return [r];
  const out: Rect[] = [];
  if (hole.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: hole.z0 });
  if (hole.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: hole.z1, z1: r.z1 });
  const z0 = Math.max(r.z0, hole.z0);
  const z1 = Math.min(r.z1, hole.z1);
  if (hole.x0 > r.x0) out.push({ x0: r.x0, x1: hole.x0, z0, z1 });
  if (hole.x1 < r.x1) out.push({ x0: hole.x1, x1: r.x1, z0, z1 });
  return out;
}

// ---------------------------------------------------------------------------------------------- the builder

export function buildCity(doc: CityDoc, opt: CityOptions): CityGeo {
  const U = doc.unit;
  const T = opt.tileSize;
  const ox = opt.anchor.x - T / 2;
  const oz = opt.anchor.z - T / 2;
  const tiles = new Map<string, { ix: number; iz: number; soup: Soup; mesh: MeshData; buildings: number; maxY: number }>();
  const tileAt = (x: number, z: number) => {
    const ix = Math.floor((x - ox) / T);
    const iz = Math.floor((z - oz) / T);
    const key = `${ix},${iz}`;
    let t = tiles.get(key);
    if (!t) {
      const mesh = newMesh();
      t = { ix, iz, soup: new Soup(mesh), mesh, buildings: 0, maxY: 0 };
      tiles.set(key, t);
    }
    return t;
  };

  // ---- ground: one rectangle per tile clipped to the data, with a hole where the hand-built slab stands
  const gcol = hex(GROUND);
  const b = doc.bounds;
  const tx0 = Math.floor((b.minX - ox) / T);
  const tx1 = Math.floor((b.maxX - ox) / T);
  const tz0 = Math.floor((b.minZ - oz) / T);
  const tz1 = Math.floor((b.maxZ - oz) / T);
  for (let iz = tz0; iz <= tz1; iz++) {
    for (let ix = tx0; ix <= tx1; ix++) {
      const r: Rect = { x0: Math.max(b.minX, ox + ix * T), x1: Math.min(b.maxX, ox + (ix + 1) * T), z0: Math.max(b.minZ, oz + iz * T), z1: Math.min(b.maxZ, oz + (iz + 1) * T) };
      if (r.x1 <= r.x0 || r.z1 <= r.z0) continue;
      const t = tileAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      for (const q of rectSubtract(r, opt.slab)) t.soup.quad([q.x0, 0, q.z1], [q.x1, 0, q.z1], [q.x1, 0, q.z0], [q.x0, 0, q.z0], [0, 1, 0], gcol);
    }
  }

  // ---- roads, sidewalks, rail: flat ribbons, each segment in the tile of its middle
  let roadSegments = 0;
  const ribbon = (a: [number, number], c: [number, number], width: number, y: number, col: Col) => {
    const dx = c[0] - a[0];
    const dz = c[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) return;
    const nx = (-dz / len) * (width / 2);
    const nz = (dx / len) * (width / 2);
    const ex = (dx / len) * width * 0.3; // a little overlap so joints and crossings close
    const ez = (dz / len) * width * 0.3;
    const t = tileAt((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
    t.soup.quad([a[0] - ex + nx, y, a[1] - ez + nz], [a[0] - ex - nx, y, a[1] - ez - nz], [c[0] + ex - nx, y, c[1] + ez - nz], [c[0] + ex + nx, y, c[1] + ez + nz], [0, 1, 0], col);
  };
  const walk = hex(SIDEWALK);
  for (const r of doc.roads) {
    const pts = decode(r.p, U);
    for (let i = 0; i + 1 < pts.length; i++) {
      if (r.c !== 'v') ribbon(pts[i], pts[i + 1], r.w + 4.4, 0.012 + (r.c === 'r' ? 0 : 0.002), walk);
      ribbon(pts[i], pts[i + 1], r.w, ROAD_Y[r.c], ROAD_COL[r.c]);
      roadSegments++;
    }
  }
  const bed = hex(RAIL_BED);
  const steel = hex(RAIL_STEEL);
  for (const line of doc.rail) {
    const pts = decode(line, U);
    for (let i = 0; i + 1 < pts.length; i++) {
      ribbon(pts[i], pts[i + 1], 2.8, 0.04, bed);
      const [a, c] = [pts[i], pts[i + 1]];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const nx = -(c[1] - a[1]) / len;
      const nz = (c[0] - a[0]) / len;
      for (const s of [-0.7, 0.7]) ribbon([a[0] + nx * s, a[1] + nz * s], [c[0] + nx * s, c[1] + nz * s], 0.22, 0.046, steel);
      roadSegments++;
    }
  }

  // ---- buildings
  let buildings = 0;
  const PARAPET = 0.3;
  for (const bd of doc.buildings) {
    let ring = decode(bd, U, 1);
    if (ring.length < 3) continue;
    // the extractor writes the ring clockwise in (x, z); make sure (the tests feed hand-made rings too)
    let a2 = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x0, z0] = ring[i];
      const [x1, z1] = ring[(i + 1) % ring.length];
      a2 += x0 * z1 - x1 * z0;
    }
    if (a2 > 0) ring = [...ring].reverse();
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const real = bd[0];
    const hd = Math.max(2.8, real * opt.heightScale);
    const r = hash01(cx, cz);
    const tall = real >= 60;
    const facade = hex(tall ? pick(FACADE_TALL, r) : real >= 28 ? pick(FACADE_MID, r) : pick(FACADE_LOW, r));
    const roof = hex(tall ? ROOF_TALL : pick(ROOF_LOW, hash01(cz, cx + 7)));
    const rim = roof.map((v) => v * 0.62) as Col;
    const t = tileAt(cx, cz);
    const S = t.soup;
    const uOff = Math.floor(hash01(cz, cx) * 8) / 2;
    let run = 0;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % n];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      // clockwise in (x, z): the outward normal of a -> b is (-dz, dx)
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      const u0 = uOff + run;
      const u1 = uOff + run + len;
      S.quad([ax, -0.1, az], [bx, -0.1, bz], [bx, hd, bz], [ax, hd, az], [nx, 0, nz], facade, [u0, -0.1, u1, -0.1, u1, hd, u0, hd]);
      run += len;
    }
    const ccw = ring.map(([x, z]): [number, number] => [x, -z]).reverse();
    const order = ring.slice().reverse(); // same order as `ccw`, in world (x, z)
    for (const [i0, i1, i2] of triangulate(ccw)) S.tri([order[i0][0], hd, order[i0][1]], [order[i1][0], hd, order[i1][1]], [order[i2][0], hd, order[i2][1]], [0, 1, 0], roof);
    // a low parapet around the roof: the rim that makes flat roofs read as roofs from above
    for (let i = 0; i < n; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % n];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      S.quad([ax, hd, az], [bx, hd, bz], [bx, hd + PARAPET, bz], [ax, hd + PARAPET, az], [nx, 0, nz], rim);
      S.quad([bx, hd, bz], [ax, hd, az], [ax, hd + PARAPET, az], [bx, hd + PARAPET, bz], [-nx, 0, -nz], rim);
    }
    let top = hd + PARAPET;
    // a rooftop unit on the bigger roofs, and a stepped crown on the towers
    const area = Math.abs(a2) / 2;
    if (area > 260 && !tall) {
      const s = Math.min(3.2, Math.sqrt(area) * 0.12);
      S.box(cx - s, hd, cz - s, cx + s, hd + 1.2, cz + s, hex('#B8AFA6'));
      top = Math.max(top, hd + 1.2);
    }
    if (tall) {
      const k = 0.62;
      const inner = ring.map(([x, z]): [number, number] => [cx + (x - cx) * k, cz + (z - cz) * k]);
      const y1 = hd + Math.min(5, hd * 0.14);
      for (let i = 0; i < n; i++) {
        const [ax, az] = inner[i];
        const [bx, bz] = inner[(i + 1) % n];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1e-3) continue;
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        S.quad([ax, hd, az], [bx, hd, bz], [bx, y1, bz], [ax, y1, az], [nx, 0, nz], facade, [uOff, hd, uOff + len, hd, uOff + len, y1, uOff, y1]);
      }
      const ic = inner.map(([x, z]): [number, number] => [x, -z]).reverse();
      const io = inner.slice().reverse();
      for (const [i0, i1, i2] of triangulate(ic)) S.tri([io[i0][0], y1, io[i0][1]], [io[i1][0], y1, io[i1][1]], [io[i2][0], y1, io[i2][1]], [0, 1, 0], roof);
      top = y1;
    }
    t.maxY = Math.max(t.maxY, top);
    t.buildings++;
    buildings++;
  }

  // ---- trees: x, z, scale; nearest to the corner first so a tier can keep the first N
  const raw = decode(doc.trees, U);
  const trees = raw
    .map(([x, z]) => ({ x, z, s: 0.85 + hash01(x, z) * 0.6, d: Math.hypot(x - opt.anchor.x, z - opt.anchor.z) }))
    .sort((p, q) => p.d - q.d || p.x - q.x || p.z - q.z);
  const treesFlat: number[] = [];
  for (const t of trees) treesFlat.push(t.x, t.z, t.s);

  // ---- street lamps: along the drivable roads, every LAMP_EVERY m, alternating sides just outside the roadway, none inside the hand-built slab
  // (the corner has its own) and none within LAMP_MIN of another (junctions would double them); nearest to the corner first
  const lampPts: Array<{ x: number; z: number; d: number }> = [];
  const lampCell = new Map<string, Array<[number, number]>>();
  const lampOk = (x: number, z: number): boolean => {
    for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) for (const [ax, az] of lampCell.get(`${Math.floor(x / LAMP_MIN) + gx},${Math.floor(z / LAMP_MIN) + gz}`) ?? []) if (Math.hypot(ax - x, az - z) < LAMP_MIN) return false;
    return true;
  };
  let side = 1;
  for (const r of doc.roads) {
    if (r.c === 'v' || r.c === 'r') continue;
    const pts = decode(r.p, U);
    let carry = LAMP_EVERY / 2;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (let s0 = carry; s0 < len; s0 += LAMP_EVERY) {
        const x = ax + ((bx - ax) * s0) / len + nx * side * (r.w / 2 + 1.5);
        const z = az + ((bz - az) * s0) / len + nz * side * (r.w / 2 + 1.5);
        side = -side;
        if (x > opt.slab.x0 - 4 && x < opt.slab.x1 + 4 && z > opt.slab.z0 - 4 && z < opt.slab.z1 + 4) continue;
        if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ || !lampOk(x, z)) continue;
        const key = `${Math.floor(x / LAMP_MIN)},${Math.floor(z / LAMP_MIN)}`;
        const cell = lampCell.get(key);
        if (cell) cell.push([x, z]);
        else lampCell.set(key, [[x, z]]);
        lampPts.push({ x, z, d: Math.hypot(x - opt.anchor.x, z - opt.anchor.z) });
      }
      carry = (carry - len) % LAMP_EVERY;
      if (carry <= 0) carry += LAMP_EVERY;
    }
  }
  lampPts.sort((p, q) => p.d - q.d || p.x - q.x || p.z - q.z);
  const lamps: number[] = [];
  for (const l of lampPts) lamps.push(Math.round(l.x * 10) / 10, Math.round(l.z * 10) / 10);

  // ---- street labels
  const labels: CityLabel[] = doc.labels.map((l) => {
    let a = l.a;
    if (a > 45) a -= 180; // north-south streets read from the bottom of the screen up
    return { text: l.n, x: l.x / U, z: l.z / U, rotY: (-a * Math.PI) / 180, rank: l.r ?? 1 };
  });

  const list = [...tiles.values()].sort((p, q) => p.iz - q.iz || p.ix - q.ix);
  let triangles = 0;
  const out: TileData[] = list.map((t) => {
    triangles += t.mesh.idx.length / 3;
    return { ix: t.ix, iz: t.iz, cx: ox + (t.ix + 0.5) * T, cz: oz + (t.iz + 0.5) * T, mesh: t.mesh, buildings: t.buildings, maxY: t.maxY };
  });
  return { tileSize: T, tiles: out, trees: treesFlat, lamps, labels, stats: { buildings, roadSegments, trees: trees.length, triangles, tiles: out.length, lamps: lamps.length / 2 } };
}

/** The ground beyond the data: four slabs around the bounds out to `reach` metres, as one soup (desert colour, hazed by the shader). */
export function buildOuterGround(b: CityDoc['bounds'], reach: number): MeshData {
  const m = newMesh();
  const S = new Soup(m);
  const col = hex(DESERT);
  const q = (x0: number, z0: number, x1: number, z1: number) => S.quad([x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0], [0, 1, 0], col);
  q(b.minX - reach, b.minZ - reach, b.maxX + reach, b.minZ);
  q(b.minX - reach, b.maxZ, b.maxX + reach, b.maxZ + reach);
  q(b.minX - reach, b.minZ, b.minX, b.maxZ);
  q(b.maxX, b.minZ, b.maxX + reach, b.maxZ);
  return m;
}

/** Concatenates tile soups (the Low tier draws 2 x 2 tiles as one). Pure. */
export function concatMeshes(list: MeshData[]): MeshData {
  const out = newMesh();
  for (const m of list) {
    const base = out.pos.length / 3;
    for (const v of m.pos) out.pos.push(v);
    for (const v of m.nor) out.nor.push(v);
    for (const v of m.col) out.col.push(v);
    for (const v of m.uv) out.uv.push(v);
    for (const i of m.idx) out.idx.push(base + i);
  }
  return out;
}
