// Downtown Phoenix from OpenStreetMap, as geometry (pure: no three, no DOM, so it is unit-tested in node).
// Input: public/models/osm_downtown.json (tools/osm/extract.mjs) and src/content/downtown.json (placement and scale).
// Output: flat-shaded triangle soups that createDowntown merges into at most two meshes:
//   walls : building walls with window-tile UVs (one material: toon + window map + night emissive map)
//   flat  : ground slab, roofs, roads, light rail, trees (vertex colours only)
//   saver : the tallest towers only, walls and roofs in vertex colours (Battery saver: one mesh)
// Data (c) OpenStreetMap contributors, ODbL 1.0. Nothing here comes from any other map.

export interface DowntownDoc {
  version: number;
  attribution: string;
  license: string;
  licenseUrl: string;
  core: { x0: number; y0: number; x1: number; y1: number };
  names: string[];
  /** [height m, x0, y0, dx1, dy1, ...] */
  buildings: number[][];
  roads: Array<{ c: 'p' | 's' | 't' | 'r'; n: number; p: number[] }>;
  rail: number[][];
  /** Delta-coded tree points (x0, y0, dx1, dy1, ...), absent in older files. */
  trees?: number[];
  labels: Array<{ n: string; x: number; y: number; a: number }>;
  landmarks: Array<{ n: string; x: number; y: number; h: number }>;
}

export interface DowntownPlacement {
  anchor: { x: number; z: number };
  scale: { xy: number; h: number; minH: number; maxH: number };
  marginM: number;
  stepTowerAboveM: number;
  /** Footprint factor for the towers (>= stepTowerAboveM). */
  towerWiden: number;
  saverTowers: number;
  trees: boolean;
  shot: { halfH: number };
  /** The far skyline LOD (src/diorama/city/skylineGeo.ts) and how hazy it is (0..1 toward the sky's horizon colour). */
  skyline?: { towers: number; x: number; z: number; scale: number; depth: number; haze: number };
  name: { vi: string; en: string };
}

export interface MeshData {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  idx: number[];
}

export interface DowntownLabel {
  text: string;
  x: number;
  z: number;
  /** Rotation about Y in radians (the text runs along the street, reading left to right or bottom to top on the screen). */
  rotY: number;
}

export interface DowntownGeo {
  walls: MeshData;
  flat: MeshData;
  saver: MeshData;
  labels: DowntownLabel[];
  /** Ground-plane box of the ground slab plus the highest roof. */
  extent: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
  center: { x: number; z: number };
  stats: { buildings: number; towers: number; roadSegments: number; trees: number; triangles: { walls: number; flat: number; saver: number } };
}

// ---------------------------------------------------------------------------------------------- helpers

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  // sRGB -> linear: the toon materials work in linear space like the rest of the diorama's vertex colours
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
};

const newMesh = (): MeshData => ({ pos: [], nor: [], col: [], uv: [], idx: [] });

/** Deterministic 0..1 hash of two integers. */
export function hash01(a: number, b: number): number {
  let h = (Math.imul(Math.round(a) | 0, 374761393) + Math.imul(Math.round(b) | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function decode(flat: readonly number[], from = 0): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let x = 0;
  let y = 0;
  for (let i = from; i + 1 < flat.length; i += 2) {
    x = i === from ? flat[i] : x + flat[i];
    y = i === from ? flat[i + 1] : y + flat[i + 1];
    out.push([x, y]);
  }
  return out;
}

const area2 = (p: Array<[number, number]>): number => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a;
};

/** Ear-clipping triangulation of a simple polygon given counter-clockwise; falls back to a fan when the ring is degenerate. Returns index triples. */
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
      if (cross(a, b, c) <= 1e-9) continue; // reflex or flat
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
  else for (let i = 1; i + 1 < idx.length; i++) out.push([idx[0], idx[i], idx[i + 1]]); // a fan for what could not be clipped
  return out;
}

class Soup {
  readonly m: MeshData;
  constructor(m: MeshData) {
    this.m = m;
  }
  /** A triangle with an explicit normal; the winding is corrected so the front face looks along the normal. */
  tri(a: number[], b: number[], c: number[], n: [number, number, number], col: [number, number, number], uvs?: number[]): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-12) return; // degenerate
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
  quad(a: number[], b: number[], c: number[], d: number[], n: [number, number, number], col: [number, number, number], uvs?: number[]): void {
    this.tri(a, b, c, n, col, uvs ? [uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]] : undefined);
    this.tri(a, c, d, n, col, uvs ? [uvs[0], uvs[1], uvs[4], uvs[5], uvs[6], uvs[7]] : undefined);
  }
  /** An axis-aligned box without its bottom. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: [number, number, number]): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col);
  }
}

// ---------------------------------------------------------------------------------------------- the palette (desert tones)

const FACADE_LOW = ['#E9C79A', '#E4B98A', '#D9A77C', '#EBCDB0', '#D8B592', '#CFA58A', '#F0DDBE'];
const FACADE_MID = ['#C9B8A6', '#D9B79B', '#B8A89A', '#D6C3A8'];
const FACADE_TALL = ['#8FB3B8', '#9DB0C2', '#7FA6A0', '#A9B8C4', '#8FA2B4'];
const ROOF_LOW = ['#CDB89B', '#E6D5BA', '#B9A08A', '#C98A66', '#9A93A0', '#D9BFA0', '#BDA88E'];
const ROOF_TALL = '#7E8A93';
const GROUND = '#E4C393';
const GROUND_EDGE = '#B99A6B';
const ROAD = '#5D5463';
const RAIL = '#E8DCC4';
const TREE = '#5C8F4A';
const TREE_B = '#6FA45A';

const pick = (list: string[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// ---------------------------------------------------------------------------------------------- the builder

export type DowntownTier = 'full' | 'low' | 'saver';

/** Liang-Barsky: the part of a segment inside the box, or null. */
function clipSegment(a: [number, number], b: [number, number], x0: number, y0: number, x1: number, y1: number): [[number, number], [number, number]] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]] as const) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}

export function buildDowntown(doc: DowntownDoc, pl: DowntownPlacement): DowntownGeo {
  const s = pl.scale.xy;
  const core = doc.core;
  const ccx = (core.x0 + core.x1) / 2;
  const ccy = (core.y0 + core.y1) / 2;
  const X = (x: number) => pl.anchor.x + (x - ccx) * s;
  const Z = (y: number) => pl.anchor.z - (y - ccy) * s;
  const m = pl.marginM;
  const wx0 = core.x0 - m;
  const wx1 = core.x1 + m;
  const wy0 = core.y0 - m;
  const wy1 = core.y1 + m;
  const walls = newMesh();
  const flat = newMesh();
  const saver = newMesh();
  const W = new Soup(walls);
  const F = new Soup(flat);
  const S = new Soup(saver);
  const floorH = 3.5 * pl.scale.h;
  const heightOf = (hReal: number) => Math.min(pl.scale.maxH, Math.max(pl.scale.minH, hReal * pl.scale.h));

  // ---- ground: a slab with a visible edge, like the other slabs of the diorama
  const gx0 = X(wx0);
  const gx1 = X(wx1);
  const gz0 = Z(wy1); // north edge (smaller z)
  const gz1 = Z(wy0);
  // the slab also goes into the Battery saver mesh, so the towers stand on something
  const gq = (...a: Parameters<Soup['quad']>) => {
    F.quad(...a);
    S.quad(...a);
  };
  const gc = hex(GROUND);
  gq([gx0, 0, gz1], [gx1, 0, gz1], [gx1, 0, gz0], [gx0, 0, gz0], [0, 1, 0], gc);
  const ge = hex(GROUND_EDGE);
  gq([gx0, -0.8, gz1], [gx1, -0.8, gz1], [gx1, 0, gz1], [gx0, 0, gz1], [0, 0, 1], ge);
  gq([gx1, -0.8, gz0], [gx0, -0.8, gz0], [gx0, 0, gz0], [gx1, 0, gz0], [0, 0, -1], ge);
  gq([gx1, -0.8, gz1], [gx1, -0.8, gz0], [gx1, 0, gz0], [gx1, 0, gz1], [1, 0, 0], ge);
  gq([gx0, -0.8, gz0], [gx0, -0.8, gz1], [gx0, 0, gz1], [gx0, 0, gz0], [-1, 0, 0], ge);

  // ---- roads and the light rail: flat ribbons
  const ribbon = (pts: Array<[number, number]>, width: number, y: number, col: [number, number, number]) => {
    let n = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ins = (width * 0.6) / s; // keep the overlapping end caps inside the slab
      const c = clipSegment(pts[i], pts[i + 1], wx0 + ins, wy0 + ins, wx1 - ins, wy1 - ins);
      if (!c) continue;
      const [a, b] = c;
      const ax = X(a[0]);
      const az = Z(a[1]);
      const bx = X(b[0]);
      const bz = Z(b[1]);
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const nx = (-dz / len) * (width / 2);
      const nz = (dx / len) * (width / 2);
      const ex = (dx / len) * (width / 2) * 0.6; // a little overlap so corners close
      const ez = (dz / len) * (width / 2) * 0.6;
      F.quad([ax - ex + nx, y, az - ez + nz], [ax - ex - nx, y, az - ez - nz], [bx + ex - nx, y, bz + ez - nz], [bx + ex + nx, y, bz + ez + nz], [0, 1, 0], col);
      n++;
    }
    return n;
  };
  const roadW = { p: 2.4, s: 2.0, t: 1.5, r: 1.2 } as const;
  const roadY = { p: 0.05, s: 0.045, t: 0.04, r: 0.035 } as const;
  const rc = hex(ROAD);
  let roadSegments = 0;
  for (const r of doc.roads) roadSegments += ribbon(decode(r.p), roadW[r.c], roadY[r.c], rc);
  const railc = hex(RAIL);
  for (const r of doc.rail) roadSegments += ribbon(decode(r), 0.42, 0.09, railc);

  // ---- trees: tiny low-poly cones on the sidewalks and in the parks
  let trees = 0;
  if (pl.trees && doc.trees) {
    const t1 = hex(TREE);
    const t2 = hex(TREE_B);
    for (const [x, y] of decode(doc.trees)) {
      const tin = 0.4 / s; // a cone is 0.38 m wide: keep it on the slab
      if (x < wx0 + tin || x > wx1 - tin || y < wy0 + tin || y > wy1 - tin) continue;
      const px = X(x);
      const pz = Z(y);
      const hgt = 0.9 + hash01(x, y) * 0.6;
      const r = 0.38;
      const col = hash01(y, x) > 0.5 ? t1 : t2;
      // a four-sided cone: four triangles, flat normals
      const apex = [px, hgt, pz];
      const q: number[][] = [[px - r, 0.05, pz - r], [px + r, 0.05, pz - r], [px + r, 0.05, pz + r], [px - r, 0.05, pz + r]];
      for (let i = 0; i < 4; i++) {
        const a = q[i];
        const b = q[(i + 1) % 4];
        const mx = (a[0] + b[0]) / 2 - px;
        const mz = (a[2] + b[2]) / 2 - pz;
        const l = Math.hypot(mx, mz) || 1;
        F.tri(a, b, apex, [(mx / l) * 0.8, 0.6, (mz / l) * 0.8], col);
      }
      trees++;
    }
  }

  // ---- buildings
  type B = { h: number; ring: Array<[number, number]>; cx: number; cy: number };
  const list: B[] = [];
  for (const b of doc.buildings) {
    const ring = decode(b, 1);
    if (ring.length < 3) continue;
    if (ring.some(([x, y]) => x < wx0 || x > wx1 || y < wy0 || y > wy1)) continue;
    const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
    const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    // towers are drawn a little fatter than they are, so a 120 m tower does not turn into a needle at toy height scale
    const k = b[0] >= pl.stepTowerAboveM ? pl.towerWiden : 1;
    const wide = k === 1 ? ring : ring.map(([x, y]): [number, number] => [cx + (x - cx) * k, cy + (y - cy) * k]);
    if (wide.some(([x, y]) => x < wx0 || x > wx1 || y < wy0 || y > wy1)) continue;
    list.push({ h: b[0], ring: area2(wide) < 0 ? [...wide].reverse() : wide, cx, cy });
  }
  // deterministic order: the tallest last (so the saver subset is the tail of a stable sort)
  list.sort((a, b) => a.h - b.h || a.cx - b.cx || a.cy - b.cy);
  const towerCut = list.length > pl.saverTowers ? list.length - pl.saverTowers : 0;
  let maxY = 0;
  let towers = 0;

  const emit = (soup: Soup, withUv: boolean, ring: Array<[number, number]>, y0: number, y1: number, facade: [number, number, number], uOff: number) => {
    const n = ring.length;
    let run = 0;
    const floors = Math.max(1, (y1 - y0) / floorH);
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % n];
      const len = Math.hypot(bx - ax, by - ay);
      const A = [X(ax), y0, Z(ay)];
      const B2 = [X(bx), y0, Z(by)];
      const C = [X(bx), y1, Z(by)];
      const D = [X(ax), y1, Z(ay)];
      // outward normal of a counter-clockwise ring in map space (dy, -dx), then into diorama space (z is mirrored)
      const nx = (by - ay) / (len || 1);
      const nz = (bx - ax) / (len || 1);
      const u0 = uOff + run / 9;
      const u1 = uOff + (run + len) / 9;
      const v1 = floors / 2;
      soup.quad(A, B2, C, D, [nx, 0, nz], facade, withUv ? [u0, 0, u1, 0, u1, v1, u0, v1] : undefined);
      run += len;
    }
  };
  const emitRoof = (soup: Soup, ring: Array<[number, number]>, y: number, col: [number, number, number]) => {
    for (const [a, b, c] of triangulate(ring)) soup.tri([X(ring[a][0]), y, Z(ring[a][1])], [X(ring[b][0]), y, Z(ring[b][1])], [X(ring[c][0]), y, Z(ring[c][1])], [0, 1, 0], col);
  };

  // a low parapet around each roof: a thin darker rim that makes the flat roofs read as roofs from above
  const PARAPET = 0.28;
  const emitParapet = (soup: Soup, ring: Array<[number, number]>, y: number, col: [number, number, number]) => {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % n];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const nx = (by - ay) / len;
      const nz = (bx - ax) / len;
      const A = [X(ax), y, Z(ay)];
      const B2 = [X(bx), y, Z(by)];
      const C = [X(bx), y + PARAPET, Z(by)];
      const D = [X(ax), y + PARAPET, Z(ay)];
      soup.quad(A, B2, C, D, [nx, 0, nz], col);
      soup.quad(B2, A, D, C, [-nx, 0, -nz], col); // the inner face, seen from the south
    }
  };
  list.forEach((b, i) => {
    const hd = heightOf(b.h);
    const r = hash01(b.cx, b.cy);
    const tall = b.h >= 60;
    const facade = hex(tall ? pick(FACADE_TALL, r) : b.h >= 28 ? pick(FACADE_MID, r) : pick(FACADE_LOW, r));
    const roof = hex(tall ? ROOF_TALL : pick(ROOF_LOW, hash01(b.cy, b.cx + 7)));
    const rim = roof.map((v) => v * 0.62) as [number, number, number];
    const uOff = Math.floor(hash01(b.cy, b.cx) * 8) / 2;
    emit(W, true, b.ring, 0, hd, facade, uOff);
    emitRoof(F, b.ring, hd, roof);
    emitParapet(F, b.ring, hd, rim);
    maxY = Math.max(maxY, hd + PARAPET);
    // a stepped crown on the tallest towers
    let crown: { ring: Array<[number, number]>; y1: number } | null = null;
    if (b.h >= pl.stepTowerAboveM) {
      const k = 0.62;
      const ring2 = b.ring.map(([x, y]): [number, number] => [b.cx + (x - b.cx) * k, b.cy + (y - b.cy) * k]);
      crown = { ring: ring2, y1: hd + Math.min(5, hd * 0.16) };
      emit(W, true, ring2, hd, crown.y1, facade, uOff);
      emitRoof(F, ring2, crown.y1, roof);
      maxY = Math.max(maxY, crown.y1);
    }
    if (i >= towerCut) {
      towers++;
      emit(S, false, b.ring, 0, hd, facade, 0);
      emitRoof(S, b.ring, hd, roof);
      if (crown) {
        emit(S, false, crown.ring, hd, crown.y1, facade, 0);
        emitRoof(S, crown.ring, crown.y1, roof);
      }
    }
  });

  // ---- street labels
  const labels: DowntownLabel[] = doc.labels.map((l) => {
    let a = l.a;
    if (Math.abs(a) > 45 && a < 0) a += 180; // north-south streets read from the bottom of the screen up
    return { text: l.n, x: X(l.x), z: Z(l.y), rotY: (a * Math.PI) / 180 };
  });

  const tri = (g: MeshData) => g.idx.length / 3;
  return {
    walls,
    flat,
    saver,
    labels,
    extent: { minX: Math.min(gx0, gx1), maxX: Math.max(gx0, gx1), minZ: Math.min(gz0, gz1), maxZ: Math.max(gz0, gz1), maxY },
    center: { x: pl.anchor.x, z: pl.anchor.z },
    stats: { buildings: list.length, towers, roadSegments, trees, triangles: { walls: tri(walls), flat: tri(flat), saver: tri(saver) } },
  };
}

/** The part of the ground slab that is rendered (for the camera shot and the "in view" test). */
export const DOWNTOWN_ATTRIBUTION = '© OpenStreetMap contributors';
