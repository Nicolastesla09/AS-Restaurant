// Downtown skyline LOD as geometry (pure: no three, no DOM, so it is unit-tested in node).
// The tallest few towers of public/models/osm_downtown.json as plain extruded prisms (walls, a stepped crown, flat roofs), merged into ONE
// triangle soup, keeping the real relative layout and heights; the group as a whole is moved and scaled (src/content/downtown.json "skyline")
// so it stands behind the mountain ridge of the corner scene. Walls carry (metres along the wall, metres up) as UVs so one fragment shader can
// paint windows with no extra geometry. Data (c) OpenStreetMap contributors, ODbL 1.0.
import { decode, hash01, triangulate, type DowntownDoc, type DowntownPlacement } from './downtownGeo.ts';

export interface SkylinePlacement {
  /** How many of the tallest towers are drawn. */
  towers: number;
  /** Where the centre of the group stands in the diorama (metres; x east, z south). */
  x: number;
  z: number;
  /** Uniform scale of the whole group about its centre (the real relative layout and heights are kept). */
  scale: number;
  /** Squashes the distances between the towers along z (1 = as in the map), so the group stays shallow behind the ridge; footprints keep their shape. */
  depth: number;
}

export interface SkylineMesh {
  pos: number[];
  nor: number[];
  col: number[];
  uv: number[];
  idx: number[];
}

export interface Tower {
  /** Real height in metres from OpenStreetMap. */
  h: number;
  /** Footprint in map space, counter-clockwise, already widened like the detailed block's towers. */
  ring: Array<[number, number]>;
  cx: number;
  cy: number;
}

export interface SkylineGeo {
  mesh: SkylineMesh;
  towers: number;
  triangles: number;
  /** Ground-plane box of the drawn towers and the highest roof. */
  extent: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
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

const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
};

/** Cool glass-and-concrete tones of the tall towers (the same family as the detailed block). */
const FACADE = ['#8FB3B8', '#9DB0C2', '#7FA6A0', '#A9B8C4', '#8FA2B4'];
const ROOF = '#7E8A93';

/**
 * The `n` tallest buildings inside the drawn window, tallest first. Ties break on the footprint centre, so the choice is deterministic.
 * Footprints of towers (>= stepTowerAboveM) are widened by towerWiden, exactly like the detailed block.
 */
export function selectTallestTowers(doc: DowntownDoc, pl: DowntownPlacement, n: number): Tower[] {
  const core = doc.core;
  const m = pl.marginM;
  const wx0 = core.x0 - m;
  const wx1 = core.x1 + m;
  const wy0 = core.y0 - m;
  const wy1 = core.y1 + m;
  const out: Tower[] = [];
  for (const b of doc.buildings) {
    const ring = decode(b, 1);
    if (ring.length < 3) continue;
    if (ring.some(([x, y]) => x < wx0 || x > wx1 || y < wy0 || y > wy1)) continue;
    const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
    const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    const k = b[0] >= pl.stepTowerAboveM ? pl.towerWiden : 1;
    const wide = k === 1 ? ring : ring.map(([x, y]): [number, number] => [cx + (x - cx) * k, cy + (y - cy) * k]);
    if (wide.some(([x, y]) => x < wx0 || x > wx1 || y < wy0 || y > wy1)) continue;
    out.push({ h: b[0], ring: area2(wide) < 0 ? [...wide].reverse() : wide, cx, cy });
  }
  out.sort((a, b) => b.h - a.h || a.cx - b.cx || a.cy - b.cy);
  return out.slice(0, Math.max(0, n));
}

export function buildSkyline(doc: DowntownDoc, pl: DowntownPlacement, sk: SkylinePlacement): SkylineGeo {
  const list = selectTallestTowers(doc, pl, sk.towers);
  const core = doc.core;
  const s = pl.scale.xy;
  const ccx = (core.x0 + core.x1) / 2;
  const ccy = (core.y0 + core.y1) / 2;
  // diorama position of a map point before the group is moved: the same mapping as the detailed block
  const bx = (x: number) => (x - ccx) * s;
  const bz = (y: number) => -(y - ccy) * s;
  const mx = list.length ? list.reduce((a, t) => a + bx(t.cx), 0) / list.length : 0;
  const mz = list.length ? list.reduce((a, t) => a + bz(t.cy), 0) / list.length : 0;
  // a footprint point of tower `cur`: the tower's centre is moved (and squashed in z), its outline only scaled about that centre
  let cur: Tower = list[0] ?? { h: 0, ring: [], cx: 0, cy: 0 };
  const X = (x: number) => sk.x + (bx(cur.cx) - mx) * sk.scale + (bx(x) - bx(cur.cx)) * sk.scale;
  const Z = (y: number) => sk.z + (bz(cur.cy) - mz) * sk.scale * sk.depth + (bz(y) - bz(cur.cy)) * sk.scale;
  const heightOf = (hReal: number) => Math.min(pl.scale.maxH, Math.max(pl.scale.minH, hReal * pl.scale.h)) * sk.scale;

  const mesh: SkylineMesh = { pos: [], nor: [], col: [], uv: [], idx: [] };
  const tri = (a: number[], b: number[], c: number[], n: [number, number, number], col: [number, number, number], uvs: number[]) => {
    const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cx * cx + cy * cy + cz * cz < 1e-12) return;
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    const base = mesh.pos.length / 3;
    const pts = flip ? [a, c, b] : [a, b, c];
    const uu = flip ? [uvs[0], uvs[1], uvs[4], uvs[5], uvs[2], uvs[3]] : uvs;
    for (let i = 0; i < 3; i++) {
      mesh.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      mesh.nor.push(n[0], n[1], n[2]);
      mesh.col.push(col[0], col[1], col[2]);
      mesh.uv.push(uu[i * 2], uu[i * 2 + 1]);
    }
    mesh.idx.push(base, base + 1, base + 2);
  };
  let maxY = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const walls = (ring: Array<[number, number]>, y0: number, y1: number, col: [number, number, number], uOff: number) => {
    let run = 0;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ring[i];
      const [px, py] = ring[(i + 1) % n];
      const len = Math.hypot(px - ax, py - ay) || 1;
      const nx = (py - ay) / len;
      const nz = (px - ax) / len;
      const A = [X(ax), y0, Z(ay)];
      const B = [X(px), y0, Z(py)];
      const C = [X(px), y1, Z(py)];
      const D = [X(ax), y1, Z(ay)];
      const wl = Math.hypot(B[0] - A[0], B[2] - A[2]); // wall length in diorama metres
      const u0 = uOff + run;
      const u1 = u0 + wl;
      run += wl;
      const q: [number[], number[], number[], number[]] = [A, B, C, D];
      tri(A, B, C, [nx, 0, nz], col, [u0, y0, u1, y0, u1, y1]);
      tri(A, C, D, [nx, 0, nz], col, [u0, y0, u1, y1, u0, y1]);
      for (const p of q) {
        minX = Math.min(minX, p[0]);
        maxX = Math.max(maxX, p[0]);
        minZ = Math.min(minZ, p[2]);
        maxZ = Math.max(maxZ, p[2]);
      }
    }
  };
  const roof = (ring: Array<[number, number]>, y: number, col: [number, number, number]) => {
    for (const [a, b, c] of triangulate(ring)) tri([X(ring[a][0]), y, Z(ring[a][1])], [X(ring[b][0]), y, Z(ring[b][1])], [X(ring[c][0]), y, Z(ring[c][1])], [0, 1, 0], col, [0, 0, 0, 0, 0, 0]);
    maxY = Math.max(maxY, y);
  };
  const roofCol = hex(ROOF);
  list.forEach((t) => {
    cur = t;
    const r = hash01(t.cx, t.cy);
    const facade = hex(FACADE[Math.min(FACADE.length - 1, Math.floor(r * FACADE.length))]);
    const uOff = Math.floor(hash01(t.cy, t.cx) * 64); // decorrelates which windows are lit from tower to tower
    const hd = heightOf(t.h);
    walls(t.ring, 0, hd, facade, uOff);
    roof(t.ring, hd, roofCol);
    if (t.h >= pl.stepTowerAboveM) {
      const k = 0.62;
      const ring2 = t.ring.map(([x, y]): [number, number] => [t.cx + (x - t.cx) * k, t.cy + (y - t.cy) * k]);
      const y1 = hd + Math.min(5, hd * 0.16) * sk.scale;
      walls(ring2, hd, y1, facade, uOff);
      roof(ring2, y1, roofCol);
    }
  });
  return {
    mesh,
    towers: list.length,
    triangles: mesh.idx.length / 3,
    extent: { minX: list.length ? minX : sk.x, maxX: list.length ? maxX : sk.x, minZ: list.length ? minZ : sk.z, maxZ: list.length ? maxZ : sk.z, maxY },
  };
}
