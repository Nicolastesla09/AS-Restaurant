// Where the four street shops stand in the real city (v7): a wall of a real OpenStreetMap building near the corner, facing a street.
// Pure (no three, no DOM). Nothing of the building but its outline is used; the shop's name, sign and facade are generic and invented.
import { decode, type CityDoc } from './osmCityGeo.ts';

export type SiteKind = 'jewelry' | 'phones' | 'cinema' | 'pub';

export interface StoreSite {
  kind: SiteKind;
  /** Middle of the wall on the ground (world metres). */
  x: number;
  z: number;
  /** Outward unit normal of the wall (towards the street). */
  nx: number;
  nz: number;
  /** Width of the shop front along the wall (metres). */
  w: number;
  /** Index of the building in the city document (the shop front is drawn on its wall; the building itself is kept). */
  building: number;
  /** Drawn height of that building (metres), so the sign stays under the roof. */
  roofY: number;
}

interface Cand {
  b: number;
  x: number;
  z: number;
  nx: number;
  nz: number;
  len: number;
  roofY: number;
  d: number;
  road: number;
}

/** Distance from a point to the nearest drivable road centre-line piece and that road's width. */
function roadIndex(doc: CityDoc) {
  const segs: Array<[number, number, number, number, number]> = [];
  for (const r of doc.roads) {
    if (r.c === 'v' || r.c === 'r') continue;
    const p = decode(r.p, doc.unit);
    for (let i = 0; i + 1 < p.length; i++) segs.push([p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], r.w]);
  }
  return (x: number, z: number): { d: number; w: number } => {
    let best = 1e9;
    let w = 0;
    for (const [ax, az, bx, bz, rw] of segs) {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t)) - rw / 2;
      if (d < best) {
        best = d;
        w = rw;
      }
    }
    return { d: best, w };
  };
}

/**
 * Picks one wall per kind. Rules, in order: a wall facing south (the camera looks north and sees only those) that no taller building in front of it hides, of at least 14 m on a building whose drawn height is 6 to 30 m, facing a street within
 * 9 m of the wall (a sidewalk away); the shop at 90 to 420 m from the corner; two shops east of the corner and two west, so the walk along the
 * street passes them in turn; at least 70 m between two shops. Nearest first, so the choice is stable and the shops are close.
 */
export function pickStoreSites(doc: CityDoc, anchor: { x: number; z: number }, heightScale: number): StoreSite[] {
  const near = roadIndex(doc);
  const cands: Cand[] = [];
  // boxes of every building (drawn height included): a taller building to the south hides what stands behind it from the camera
  const boxes = doc.buildings.map((bd) => {
    const r = decode(bd, doc.unit, 1);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of r) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    return { x0, x1, z0, z1, h: Math.max(2.8, bd[0] * heightScale) };
  });
  const hidden = (x: number, z: number, w: number, self: number): boolean => {
    for (let i = 0; i < boxes.length; i++) {
      if (i === self) continue;
      const q = boxes[i];
      if (q.x1 < x - w / 2 || q.x0 > x + w / 2 || q.z0 <= z) continue; // not in front of the wall (south of it)
      if (q.z0 - z < 0.84 * (q.h - 3.5) + 1.5) return true; // the pitch is 50 degrees: its roof line hides this much ground behind it
    }
    return false;
  };
  doc.buildings.forEach((bd, b) => {
    const ring = decode(bd, doc.unit, 1);
    if (ring.length < 3) return;
    const roofY = Math.max(2.8, bd[0] * heightScale);
    if (roofY < 6 || roofY > 30) return;
    let a2 = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x0, z0] = ring[i];
      const [x1, z1] = ring[(i + 1) % ring.length];
      a2 += x0 * z1 - x1 * z0;
    }
    const r = a2 > 0 ? [...ring].reverse() : ring; // clockwise in (x, z): the outward normal of a -> b is (-dz, dx)
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i];
      const [bx, bz] = r[(i + 1) % r.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 14) continue;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      if (nz < 0.8) continue; // the camera looks north: only walls facing south show their shop front
      const x = (ax + bx) / 2;
      const z = (az + bz) / 2;
      const rd = near(x + nx * 4, z + nz * 4);
      const own = near(x - nx * 2, z - nz * 2);
      if (rd.d > 9 || rd.d >= own.d + 3) continue; // the street is on the outside of this wall
      const d = Math.hypot(x - anchor.x, z - anchor.z);
      if (d < 90 || d > 420) continue;
      if (hidden(x, z, Math.min(26, len - 2), b)) continue;
      cands.push({ b, x, z, nx, nz, len, roofY, d, road: rd.w });
    }
  });
  cands.sort((p, q) => p.d - q.d || p.b - q.b);
  const kinds: SiteKind[] = ['cinema', 'pub', 'jewelry', 'phones'];
  const want: Array<{ kind: SiteKind; east: boolean }> = [
    { kind: kinds[0], east: true },
    { kind: kinds[1], east: false },
    { kind: kinds[2], east: true },
    { kind: kinds[3], east: false },
  ];
  const out: StoreSite[] = [];
  for (const w of want) {
    const c = cands.find((k) => (k.x > anchor.x) === w.east && !out.some((o) => o.building === k.b || Math.hypot(o.x - k.x, o.z - k.z) < 70));
    if (!c) continue;
    out.push({ kind: w.kind, x: c.x, z: c.z, nx: c.nx, nz: c.nz, w: Math.min(26, c.len - 2), building: c.b, roofY: c.roofY });
  }
  return out;
}
