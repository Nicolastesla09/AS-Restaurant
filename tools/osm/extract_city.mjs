#!/usr/bin/env node
// v7 city extractor: the WHOLE OpenStreetMap export of Downtown Phoenix at real scale, in the diorama's world frame.
//
//   node tools/osm/extract_city.mjs [--in tools/osm/raw/downtown_phoenix.osm] [--out public/models/osm_city.json]
//
// World frame: metres, x east, z south (north is -z), 1 unit = 1 m. The corner (lot, nav, markers) keeps its coordinates; the OSM data is
// translated (no rotation: Phoenix's grid is north-aligned) so the real junction chosen by tools/osm/pick_corner.mjs
// (src/content/scene.config.json "corner") lands on the layout's side street (x = side centre) and main street (z = -main centre).
//   world x = osm x - junction x + layout side centre
//   world z = -(osm y - junction y) - layout main centre   (layout main centre is negative: the main street is at z = +40)
// Removed or cut where the hand-built corner already has content: buildings overlapping the lot parcel, the hand-built main and side street
// bands and the home path; roads and rail inside those areas are clipped away, and the two streets of the junction taper from the layout's
// widths to their real widths just beyond the slab so they blend.
// Kept: buildings (real height; the runtime draws 60 %), roads with widths, light rail, street trees, street-name plates (every named street, merged, a plate every few blocks), attribution.
// Business names found in the data are never copied (AGENTS.md "Maps"); only street names and the names tools/osm/place_names.mjs allows (civic,
// arts, historic, faith, school, park and tower names as OpenStreetMap writes them, no brand) are kept. Points are integer decimetres.
// Output is deterministic: no timestamps, ids, user names or changesets.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). No other map source is used.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayName, placeKind, selectPlaces } from './place_names.mjs';
import { ATTRIBUTION, LICENSE, LICENSE_URL, buildingHeight, makeProjection, parseOsm, signedArea, simplifyLine, simplifyRing } from './osm_lib.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SKIP_BUILDING = new Set(['no', 'roof', 'carport', 'shed', 'hut', 'kiosk', 'canopy', 'ruins', 'construction', 'static_caravan', 'container', 'cabin']);
const UNIT = 10; // stored integers are decimetres
const dm = (v) => Math.round(v * UNIT);

// ---------------------------------------------------------------------------------------------- geometry helpers (world metres)

function segInRect(a, b, r) {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.x0], [dx, r.x1 - a[0]], [-dz, a[1] - r.z0], [dz, r.z1 - a[1]]]) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 < t1 ? [t0, t1] : null;
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The parts of a polyline that lie outside every rectangle. */
export function subtractRects(line, rects) {
  let pieces = [line];
  for (const r of rects) {
    const next = [];
    for (const pl of pieces) {
      let cur = [];
      for (let i = 0; i + 1 < pl.length; i++) {
        const a = pl[i];
        const b = pl[i + 1];
        const hit = segInRect(a, b, r);
        if (!hit) {
          if (!cur.length) cur.push(a);
          cur.push(b);
          continue;
        }
        const [t0, t1] = hit;
        if (t0 > 1e-6) {
          if (!cur.length) cur.push(a);
          cur.push(lerp2(a, b, t0));
        }
        if (cur.length >= 2) next.push(cur);
        cur = [];
        if (t1 < 1 - 1e-6) cur.push(lerp2(a, b, t1), b);
      }
      if (cur.length >= 2) next.push(cur);
    }
    pieces = next;
  }
  return pieces.filter((p) => p.length >= 2);
}

/** The parts of a polyline that lie inside the rectangle (the export's ways reach past its edge: some light rail runs for kilometres). */
export function clipToRect(line, r) {
  const out = [];
  let cur = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i];
    const b = line[i + 1];
    const hit = segInRect(a, b, r);
    if (!hit) {
      if (cur.length >= 2) out.push(cur);
      cur = [];
      continue;
    }
    const [t0, t1] = hit;
    if (!cur.length || t0 > 1e-6) {
      if (cur.length >= 2) out.push(cur);
      cur = [lerp2(a, b, t0)];
    }
    cur.push(lerp2(a, b, t1));
    if (t1 < 1 - 1e-6) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) out.push(cur);
  return out;
}

const inPoly = (x, z, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (ring[i][1] > z !== ring[j][1] > z && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c;
  }
  return c;
};
const ringHitsRect = (ring, r) => {
  if (ring.some((p) => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.z0 && p[1] <= r.z1)) return true;
  if (inPoly((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, ring) || inPoly(r.x0, r.z0, ring)) return true;
  return ring.some((p, i) => segInRect(p, ring[(i + 1) % ring.length], r) !== null);
};
const distPointSeg = (p, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
};

function deltaFlat(pts) {
  const out = [];
  let px = 0;
  let pz = 0;
  pts.forEach(([x, z], i) => {
    const qx = dm(x);
    const qz = dm(z);
    out.push(i === 0 ? qx : qx - px, i === 0 ? qz : qz - pz);
    px = qx;
    pz = qz;
  });
  return out;
}
const dedupe = (pts) => pts.filter((p, i) => i === 0 || dm(p[0]) !== dm(pts[i - 1][0]) || dm(p[1]) !== dm(pts[i - 1][1]));

// ---------------------------------------------------------------------------------------------- roads

const ROAD_CLASS = { primary: 'p', secondary: 's', tertiary: 't', residential: 'r', unclassified: 'r', service: 'v' };
const baseName = (n) => (n ?? '').replace(/^(North|South|East|West) /, '');
const shortName = (n) => baseName(n).replace(/ Street$/, ' St').replace(/ Avenue$/, ' Ave').replace(/ Road$/, ' Rd');

/** Road width in metres (carriageway plus parking): lanes when mapped, else by class. */
export function roadWidth(tags) {
  const lanes = parseInt(tags.lanes, 10);
  switch (tags.highway) {
    case 'primary':
    case 'secondary':
      return Math.max(9, Math.min(22, (Number.isFinite(lanes) && lanes > 0 ? lanes : 3) * 3.3 + 2));
    case 'tertiary':
      return Math.max(8, Math.min(12, (Number.isFinite(lanes) && lanes > 0 ? lanes : 2) * 3.3 + 2));
    case 'service':
      return 4.5;
    default:
      return 7.5;
  }
}


// ---------------------------------------------------------------------------------------------- street name plates

/** Street plates every PLATE_EVERY_M along a street (a few blocks); the city runs on a grid of about 100 x 200 m blocks. */
export const PLATE_EVERY_M = 150;
const PLATE_JUNCTION_M = 17; // a plate stays this far from any other street (the crossings are busy)
const PLATE_STRAIGHT_DEG = 18; // and sits on a stretch that does not bend more than this over 28 m

const distPtSeg = (p, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
};
const stableHash = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
};
const lengthOf = (pts) => pts.reduce((a, p, i) => (i === 0 ? 0 : a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])), 0);

/** Joins pieces of one street that touch end to end (within 2 m) into the longest chains. Deterministic. */
export function mergeChains(pieces) {
  const chains = pieces.map((p) => p.slice());
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
  let again = true;
  while (again) {
    again = false;
    outer: for (let i = 0; i < chains.length; i++) {
      for (let j = i + 1; j < chains.length; j++) {
        const a = chains[i];
        const c = chains[j];
        let m = null;
        if (near(a[a.length - 1], c[0])) m = [...a, ...c.slice(1)];
        else if (near(a[a.length - 1], c[c.length - 1])) m = [...a, ...c.slice(0, -1).reverse()];
        else if (near(a[0], c[c.length - 1])) m = [...c, ...a.slice(1)];
        else if (near(a[0], c[0])) m = [...c.slice().reverse(), ...a.slice(1)];
        if (m) {
          chains[i] = m;
          chains.splice(j, 1);
          again = true;
          break outer;
        }
      }
    }
  }
  return chains.sort((p, q) => lengthOf(q) - lengthOf(p) || p[0][0] - q[0][0] || p[0][1] - q[0][1]);
}

/** The point at arc length s along a polyline, with the local direction (radians, world, z south). */
function pointAt(pts, s) {
  let acc = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (acc + len >= s && len > 0) {
      const t = (s - acc) / len;
      return { p: lerp2(pts[i], pts[i + 1], t), ang: Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) };
    }
    acc += len;
  }
  const n = pts.length;
  return { p: pts[n - 1], ang: Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0]) };
}
const angDiffDeg = (a, b) => {
  let d = ((a - b) * 180) / Math.PI;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return Math.abs(d);
};

/**
 * Street name plates for the whole export. Every highway with a name counts (primary, secondary, tertiary, residential, unclassified; no
 * footways, steps, service or parking aisles), pieces of one street are merged, and a plate sits every PLATE_EVERY_M along each chain on
 * a straight stretch away from the crossings, once per street (the two carriageways of a divided road share one). Rank 1 is a main avenue
 * or street (primary, secondary, tertiary), rank 2 a residential one. `pieces`: [{ c, name, pts }] in world metres, already cut away from
 * the hand-built corner.
 */
export function streetPlates(pieces) {
  const named = pieces.filter((r) => r.name && ['p', 's', 't', 'r'].includes(r.c));
  const byKey = new Map();
  for (const r of named) {
    const k = shortName(r.name);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const keys = [...byKey.keys()].sort();
  const segsOf = new Map(); // key -> [[a, b]] for the junction test
  for (const k of keys) {
    const segs = [];
    for (const r of byKey.get(k)) for (let i = 0; i + 1 < r.pts.length; i++) segs.push([r.pts[i], r.pts[i + 1]]);
    segsOf.set(k, segs);
  }
  const clearOfOthers = (key, p) => {
    for (const k of keys) {
      if (k === key || k.startsWith(`${key} `) || key.startsWith(`${k} `)) continue; // a frontage road runs beside its street
      for (const [a, b] of segsOf.get(k)) if (distPtSeg(p, a, b) < PLATE_JUNCTION_M) return false;
    }
    return true;
  };
  const out = [];
  const placedBy = new Map(); // key -> [[x, z]]
  for (const key of keys) {
    const group = byKey.get(key);
    const rank = group.some((r) => r.c !== 'r') ? 1 : 2;
    const chains = mergeChains(group.map((r) => r.pts));
    const placed = [];
    placedBy.set(key, placed);
    for (const chain of chains) {
      const total = lengthOf(chain);
      if (total < 24) continue;
      const phase = (stableHash(key) % PLATE_EVERY_M) + 20;
      for (let s0 = Math.min(phase, total / 2); s0 < total - 12; s0 += PLATE_EVERY_M) {
        // slide along the street (up to 45 % of the spacing) to the nearest good spot
        let chosen = null;
        for (let k = 0; k <= 9 && !chosen; k++) {
          for (const sign of k === 0 ? [1] : [1, -1]) {
            const s = s0 + sign * k * (PLATE_EVERY_M * 0.45) / 9;
            if (s < 12 || s > total - 12) continue;
            const here = pointAt(chain, s);
            const a = pointAt(chain, s - 14).ang;
            const c = pointAt(chain, s + 14).ang;
            if (angDiffDeg(a, c) > PLATE_STRAIGHT_DEG) continue;
            if (!clearOfOthers(key, here.p)) continue;
            // the other carriageway of the same street, or an earlier chain, already has a plate close by
            if (placed.some((q) => Math.hypot(q[0] - here.p[0], q[1] - here.p[1]) < PLATE_EVERY_M * 0.7)) continue;
            chosen = here;
            break;
          }
        }
        if (!chosen) continue;
        placed.push(chosen.p);
        let ang = (chosen.ang * 180) / Math.PI;
        if (ang > 90) ang -= 180;
        if (ang <= -90) ang += 180;
        out.push({ n: key, x: dm(chosen.p[0]), z: dm(chosen.p[1]), a: Math.round(ang), r: rank });
      }
    }
    // a street that found no good spot (short, bent, or all crossings) still gets one plate, in the middle of its longest chain
    if (placed.length === 0 && chains.length > 0 && lengthOf(chains[0]) >= 12) {
      const mid = pointAt(chains[0], lengthOf(chains[0]) / 2);
      let ang = (mid.ang * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang <= -90) ang += 180;
      placed.push(mid.p);
      out.push({ n: key, x: dm(mid.p[0]), z: dm(mid.p[1]), a: Math.round(ang), r: rank });
    }
  }
  return out.sort((p, q) => p.r - q.r || (p.n < q.n ? -1 : p.n > q.n ? 1 : 0) || p.x - q.x || p.z - q.z);
}

// ---------------------------------------------------------------------------------------------- the extraction

/** Builds the document from a parsed export, the corner config and the hand-built layout. Pure. */
export function extractCity(osm, cfg, layout) {
  const b = osm.bounds;
  const o = cfg.corner.export_origin;
  const P = makeProjection(o.lat0, o.lon0);
  const J = cfg.corner.junction_export_m;
  const sideX = layout.streets.side.center;
  const mainZ = -layout.streets.main.center;
  const toWorld = (lat, lon) => {
    const [x, y] = P.project(lat, lon);
    return [x - J.x + sideX, -(y - J.y) + mainZ];
  };
  const loc = (ref) => {
    const n = osm.nodes.get(ref);
    return n ? toWorld(n[0], n[1]) : null;
  };
  const ringOf = (way) => {
    const pts = way.refs.map(loc);
    return pts.some((p) => p === null) ? null : pts;
  };
  const [bx0, bz1] = toWorld(b.minLat, b.minLon);
  const [bx1, bz0] = toWorld(b.maxLat, b.maxLon);
  const bounds = { minX: Math.round(bx0), maxX: Math.round(bx1), minZ: Math.round(bz0), maxZ: Math.round(bz1) };
  const edge = { x0: bounds.minX - 10, x1: bounds.maxX + 10, z0: bounds.minZ - 10, z1: bounds.maxZ + 10 };

  // ---- the hand-built corner: what the real city must not overlap (world metres, layout y flipped to z)
  const lot = layout.lot;
  const slab = layout.slab;
  const sx0 = slab.min[0];
  const sx1 = slab.max[0];
  const sz0 = -slab.max[1];
  const sz1 = -slab.min[1];
  const side = layout.streets.side;
  const main = layout.streets.main;
  const band = layout.streets.sidewalk + 5; // hand-built sidewalk and kerb on each side of a street
  const parcel = { x0: lot.parcel.min[0] - 2.5, x1: lot.parcel.max[0] + 2.5, z0: -lot.parcel.max[1] - 2.5, z1: -lot.parcel.min[1] + 2.5 };
  const mainBand = { x0: sx0, x1: sx1, z0: mainZ - main.width / 2 - band + 5, z1: mainZ + main.width / 2 + band - 5 };
  const sideBand = { x0: sideX - side.width / 2 - band + 5, x1: sideX + side.width / 2 + band - 5, z0: sz0, z1: sz1 };
  const casita = layout.home.casita;
  const homeRect = { x0: casita.min[0] - 3, x1: casita.max[0] + 3, z0: -casita.max[1] - 3, z1: -casita.min[1] + 3 };
  const homePath = layout.home.path.map(([x, y]) => [x, -y]);
  const clearRects = [parcel, mainBand, sideBand, homeRect];
  const hitsHome = (ring) => ring.some((p, i) => {
    const q = ring[(i + 1) % ring.length];
    return homePath.some((a, k) => k + 1 < homePath.length && (distPointSeg(p, a, homePath[k + 1]) < 3.5 || distPointSeg(a, p, q) < 3.5));
  });

  // ---- buildings
  const buildings = [];
  const placeCands = []; // named civic, arts, historic, faith, school, park and tower features (tools/osm/place_names.mjs decides what may be shown)
  let dropped = 0;
  const addBuilding = (rawRing, tags) => {
    if (rawRing.length < 4) return;
    let ring = rawRing.slice(0, -1);
    if (signedArea(ring) > 0) ring = ring.reverse(); // z is mirrored: keep the ring counter-clockwise in the x-east, y-north view like the old extractor
    ring = simplifyRing(ring, 0.9).map(([x, z]) => [Math.round(x * UNIT) / UNIT, Math.round(z * UNIT) / UNIT]);
    ring = dedupe(ring);
    if (ring.length < 3) return;
    const area = Math.abs(signedArea(ring));
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    if (cx < bounds.minX || cx > bounds.maxX || cz < bounds.minZ || cz > bounds.maxZ) return;
    const { h, source } = buildingHeight(tags, area, cx, -cz);
    if (area < 30 || (area < 70 && source === 'default')) return;
    if (clearRects.some((r) => ringHitsRect(ring, r)) || hitsHome(ring)) {
      dropped++;
      return;
    }
    buildings.push({ h: Math.max(3, Math.round(h * 2) / 2), cx, cz, ring });
    const kind = placeKind(tags, h);
    if (kind) placeCands.push({ name: displayName(tags.name), kind, x: cx, z: cz, h, area });
  };
  const usedAsMember = new Set();
  for (const rel of osm.relations) {
    if (rel.tags.type !== 'multipolygon' || !rel.tags.building || SKIP_BUILDING.has(rel.tags.building)) continue;
    for (const m of rel.members) {
      if (m.role !== 'outer') continue;
      const w = osm.ways.get(m.ref);
      if (!w || w.refs.length < 4 || w.refs[0] !== w.refs[w.refs.length - 1]) continue;
      const r = ringOf(w);
      if (!r) continue;
      usedAsMember.add(w.id);
      addBuilding(r, rel.tags);
    }
  }

  const roadsRaw = [];
  const railRaw = [];
  const wayIds = [...osm.ways.keys()].sort((a, c) => +a - +c);
  for (const id of wayIds) {
    const w = osm.ways.get(id);
    const t = w.tags;
    if (t.building && !SKIP_BUILDING.has(t.building) && !usedAsMember.has(id) && w.refs.length >= 4 && w.refs[0] === w.refs[w.refs.length - 1]) {
      const r = ringOf(w);
      if (r) addBuilding(r, t);
    } else if (!t.building && !t.highway && t.name && w.refs.length >= 4 && w.refs[0] === w.refs[w.refs.length - 1] && placeKind(t, 0) === 'park') {
      const r = ringOf(w);
      if (r) {
        const ring = r.slice(0, -1);
        const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
        const cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
        if (cx >= bounds.minX && cx <= bounds.maxX && cz >= bounds.minZ && cz <= bounds.maxZ && !clearRects.some((q) => cx >= q.x0 && cx <= q.x1 && cz >= q.z0 && cz <= q.z1)) placeCands.push({ name: displayName(t.name), kind: 'park', x: cx, z: cz, h: 0, area: Math.abs(signedArea(ring)) });
      }
    } else if (ROAD_CLASS[t.highway] && !t.tunnel && !(t.highway === 'service' && /parking_aisle|driveway|drive-through/.test(t.service ?? ''))) {
      const r = ringOf(w);
      if (r && r.length >= 2) for (const pc of clipToRect(r, edge)) roadsRaw.push({ c: ROAD_CLASS[t.highway], name: t.name, w: roadWidth(t), pts: pc });
    } else if (t.railway === 'light_rail' && !t.tunnel) {
      const r = ringOf(w);
      if (r && r.length >= 2) railRaw.push(...clipToRect(r, edge));
    }
  }

  // ---- roads: clipped away inside the hand-built areas; the two streets of the junction taper from the layout's width to their real one
  const mainName = baseName(cfg.corner.main.replace(/ \(.*$/, ''));
  const sideName = baseName(cfg.corner.side.replace(/ \(.*$/, ''));
  const TAPER_M = 70;
  const taperWidth = (name, mid, real) => {
    if (baseName(name) === mainName && Math.abs(mid[1] - mainZ) < 12) {
      const d = mid[0] < sx0 ? sx0 - mid[0] : mid[0] > sx1 ? mid[0] - sx1 : 0;
      return d < TAPER_M ? main.width + (real - main.width) * Math.min(1, d / TAPER_M) : real;
    }
    if (baseName(name) === sideName && Math.abs(mid[0] - sideX) < 12) {
      const d = mid[1] < sz0 ? sz0 - mid[1] : mid[1] > sz1 ? mid[1] - sz1 : 0;
      return d < TAPER_M ? side.width + (real - side.width) * Math.min(1, d / TAPER_M) : real;
    }
    return real;
  };
  // the two streets of the junction on the hand-built corner: small signs on the sidewalks (rank 0, the default view and closer) and a plate on
  // the carriageway of each (rank 1, mid zoom and the city view: the hand-built bands are cleared of OSM roads, so no other plate can sit there)
  const cornerSigns = () => {
    const w = layout.streets.sidewalk;
    const mainEdge = mainZ - main.width / 2 - w / 2; // the sidewalk north of the main street
    const sideEdge = sideX + side.width / 2 + w / 2; // the sidewalk east of the side street
    const mainN = shortName(cfg.corner.main.replace(/ \(.*$/, ''));
    const sideN = shortName(cfg.corner.side.replace(/ \(.*$/, ''));
    return [
      { n: mainN, x: dm(sideX + 14), z: dm(mainEdge), a: 0, r: 0 },
      { n: sideN, x: dm(sideEdge), z: dm(mainZ - main.width / 2 - w - 11), a: 90, r: 0 },
      { n: mainN, x: dm(sideX + 20), z: dm(mainZ - main.width / 2 + 3.3), a: 0, r: 1 },
      { n: sideN, x: dm(sideX), z: dm(mainZ - main.width / 2 - w - 40), a: 90, r: 1 },
    ];
  };
  const roads = [];
  const clipped = []; // the same roads before the taper cut, for the labels
  for (const r of roadsRaw.sort((a, c) => a.c.localeCompare(c.c))) {
    for (const piece of subtractRects(r.pts, [parcel, mainBand, sideBand, homeRect])) {
      const simple = dedupe(simplifyLine(piece, 1.2));
      if (simple.length < 2) continue;
      clipped.push({ c: r.c, name: r.name, pts: simple });
      // the tapering streets are cut into 12 m pieces near the slab so the width can step
      const isTaper = (baseName(r.name) === mainName || baseName(r.name) === sideName);
      if (isTaper) {
        for (let i = 0; i + 1 < simple.length; i++) {
          const a = simple[i];
          const c2 = simple[i + 1];
          const len = Math.hypot(c2[0] - a[0], c2[1] - a[1]);
          const n = Math.max(1, Math.ceil(len / 12));
          for (let k = 0; k < n; k++) {
            const p0 = lerp2(a, c2, k / n);
            const p1 = lerp2(a, c2, (k + 1) / n);
            const w = taperWidth(r.name, lerp2(p0, p1, 0.5), r.w);
            roads.push({ c: r.c, name: r.name, w: Math.round(w * 2) / 2, pts: [p0, p1] });
          }
        }
      } else roads.push({ c: r.c, name: r.name, w: r.w, pts: simple });
    }
  }
  // rail: clipped like the roads; long diagonal links (OSM draws the track switches across blocks) are dropped
  const rail = [];
  for (const r of railRaw) {
    for (const piece of subtractRects(r, [parcel, mainBand, sideBand, homeRect])) {
      const simple = dedupe(simplifyLine(piece, 1));
      const keep = [];
      let cur = [simple[0]];
      for (let i = 0; i + 1 < simple.length; i++) {
        const a = simple[i];
        const c2 = simple[i + 1];
        const ang = (Math.atan2(Math.abs(c2[1] - a[1]), Math.abs(c2[0] - a[0])) * 180) / Math.PI;
        const off = Math.min(ang, 90 - ang);
        if (off > 15 && Math.hypot(c2[0] - a[0], c2[1] - a[1]) > 60) {
          if (cur.length >= 2) keep.push(cur);
          cur = [c2];
        } else cur.push(c2);
      }
      if (cur.length >= 2) keep.push(cur);
      rail.push(...keep);
    }
  }

  // ---- names, labels
  const names = [];
  const nameIdx = (n) => {
    const k = shortName(n);
    let i = names.indexOf(k);
    if (i < 0) {
      names.push(k);
      i = names.length - 1;
    }
    return i;
  };
  const roadsOut = roads.map((r) => ({ c: r.c, n: r.name ? nameIdx(r.name) : -1, w: r.w, p: deltaFlat(r.pts) }));
  // labels: every named street (merged, a plate every few blocks), plus the two small signs of the hand-built corner (rank 0)
  const labels = [
    ...cornerSigns(),
    ...streetPlates(clipped),
  ];

  // ---- building and place names: only what the policy allows (no business, no brand)
  const places = selectPlaces(placeCands);

  // ---- trees
  const seen = new Set();
  const treePts = [];
  for (const t of [...(osm.trees ?? [])].sort((a, c) => +a.id - +c.id)) {
    const [x, z] = toWorld(t.lat, t.lon);
    const key = `${Math.round(x / 2)},${Math.round(z / 2)}`;
    if (seen.has(key) || x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
    if (clearRects.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)) continue;
    seen.add(key);
    treePts.push([x, z]);
  }
  treePts.sort((a, c) => a[0] - c[0] || a[1] - c[1]);

  buildings.sort((a, c) => a.cx - c.cx || a.cz - c.cz || a.h - c.h);
  return {
    version: 2,
    attribution: ATTRIBUTION,
    license: LICENSE,
    licenseUrl: LICENSE_URL,
    source: 'OpenStreetMap export of downtown Phoenix, AZ (7th Ave to 7th St, Buckeye Rd to Fillmore St)',
    note: 'World frame of the diorama: metres east (x) and south (z), the corner at the origin side of the real Washington St x 1st Ave junction. Stored as integer decimetres, delta-coded from the first point. Buildings: [real height m, x0, z0, dx1, dz1, ...]. Roads: c = p/s/t/r/v class, n = index in names or -1, w = width m. Places: named civic, arts, historic, faith, school, park and tower features, name as in OSM, tier 1 = big landmark, tier 2 = smaller. Business and brand names are never kept.',
    unit: UNIT / 1,
    frame: { junctionExport: J, layoutSide: sideX, layoutMainZ: mainZ, origin: o, rotationDeg: 0 },
    bounds,
    slab: { x0: sx0, x1: sx1, z0: sz0, z1: sz1 },
    cleared: { parcel, mainBand, sideBand, home: homeRect },
    names,
    buildings: buildings.map((bd) => [bd.h, ...deltaFlat(bd.ring)]),
    roads: roadsOut,
    rail: rail.map((r) => deltaFlat(r)),
    trees: deltaFlat(treePts),
    labels,
    places: places.map((p) => ({ n: p.name, k: p.kind, t: p.tier, x: dm(p.x), z: dm(p.z), h: Math.round(p.h) })),
    stats: { buildingsDroppedByCorner: dropped },
  };
}

// ---------------------------------------------------------------------------------------------- command line

function main() {
  const args = process.argv.slice(2);
  const opt = (name, def) => (args.indexOf(`--${name}`) >= 0 ? args[args.indexOf(`--${name}`) + 1] : def);
  const input = opt('in', `${root}tools/osm/raw/downtown_phoenix.osm`);
  const output = opt('out', `${root}public/models/osm_city.json`);
  if (!existsSync(input)) {
    console.error(`missing ${input}\nPut the OSM export of downtown Phoenix there (tools/osm/raw/ is git-ignored) or pass --in <file>.`);
    process.exit(1);
  }
  const cfg = JSON.parse(readFileSync(`${root}src/content/scene.config.json`, 'utf8'));
  const layout = JSON.parse(readFileSync(`${root}tools/osm/corner.layout.json`, 'utf8'));
  const doc = extractCity(parseOsm(readFileSync(input, 'utf8')), cfg, layout);
  mkdirSync(dirname(output), { recursive: true });
  const text = JSON.stringify(doc) + '\n';
  writeFileSync(output, text);
  console.log(`${output}: ${(text.length / 1024).toFixed(1)} KB, ${doc.buildings.length} buildings (${doc.stats.buildingsDroppedByCorner} removed by the corner), ${doc.roads.length} road pieces, ${doc.rail.length} rail pieces, ${doc.labels.length} labels [${doc.labels.map((l) => l.n).join(', ')}], ${doc.trees.length / 2} trees`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
