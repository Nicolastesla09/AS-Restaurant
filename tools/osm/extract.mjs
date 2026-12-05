#!/usr/bin/env node
// Downtown Phoenix extractor (OpenStreetMap only).
//
//   node tools/osm/extract.mjs [--in tools/osm/raw/downtown_phoenix.osm] [--out public/models/osm_downtown.json]
//
// Reads an OSM XML export (the raw file is large and stays out of git: tools/osm/raw/ is ignored), projects it to local metres
// (equirectangular around the centre of the export's bounding box, x east, y north), simplifies the building footprints and keeps:
//   * buildings (height from `height`, else `building:levels` x 3.5 m, else a deterministic default by footprint area),
//   * the main streets (primary, secondary, tertiary, residential) with their names,
//   * the Valley Metro light-rail line (railway=light_rail),
//   * a few landmark names (civic buildings only; business names found in the data are never copied: AGENTS.md "Maps"),
//   * the "core": the window around the tallest towers that the diorama draws.
// The output is compact (integer metres, delta-coded point lists), sorted by OSM id and has no timestamps, so a re-run on the
// same input is byte-identical. User names, uids and changesets in the export are never read.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). No other map source is used.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ATTRIBUTION = '© OpenStreetMap contributors';
export const LICENSE = 'ODbL 1.0';
export const LICENSE_URL = 'https://www.openstreetmap.org/copyright';

const EARTH_R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;

/** Equirectangular projection around (lat0, lon0): metres east (x) and north (y). */
export function makeProjection(lat0, lon0) {
  const kx = EARTH_R * Math.cos(rad(lat0)) * (Math.PI / 180);
  const ky = EARTH_R * (Math.PI / 180);
  return { lat0, lon0, project: (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * ky] };
}

// ---------------------------------------------------------------------------------------------- tiny OSM XML reader

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m]);
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decode(m[1]) : undefined;
};

function tagsOf(body) {
  const t = {};
  for (const m of body.matchAll(/<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g)) t[decode(m[1])] = decode(m[2]);
  return t;
}

/** Parses the parts of an OSM XML export this tool needs: bounds, nodes (id -> [lat, lon]), ways and multipolygon relations. */
export function parseOsm(xml) {
  const b = /<bounds\b[^>]*>/.exec(xml);
  const bounds = b ? { minLat: +attr(b[0], 'minlat'), minLon: +attr(b[0], 'minlon'), maxLat: +attr(b[0], 'maxlat'), maxLon: +attr(b[0], 'maxlon') } : null;
  const nodes = new Map();
  for (const m of xml.matchAll(/<node\b[^>]*>/g)) {
    const id = attr(m[0], 'id');
    const lat = attr(m[0], 'lat');
    const lon = attr(m[0], 'lon');
    if (id !== undefined && lat !== undefined && lon !== undefined) nodes.set(id, [+lat, +lon]);
  }
  // street trees: nodes tagged natural=tree (their tags sit inside a <node ...> ... </node> element)
  const trees = [];
  for (const m of xml.matchAll(/<node\b([^>]*[^/])>((?:(?!<\/node>)[\s\S])*?)<\/node>/g)) {
    if (!/<tag\s+k="natural"\s+v="tree"\s*\/>/.test(m[2])) continue;
    const id = attr(m[1], 'id');
    const n = id !== undefined ? nodes.get(id) : undefined;
    if (n) trees.push({ id, lat: n[0], lon: n[1] });
  }
  const ways = new Map();
  for (const m of xml.matchAll(/<way\b[^>]*>([\s\S]*?)<\/way>/g)) {
    const id = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'id');
    if (id === undefined) continue;
    const refs = [...m[1].matchAll(/<nd\s+ref="(\d+)"\s*\/>/g)].map((r) => r[1]);
    ways.set(id, { id, refs, tags: tagsOf(m[1]) });
  }
  const relations = [];
  for (const m of xml.matchAll(/<relation\b[^>]*>([\s\S]*?)<\/relation>/g)) {
    const id = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'id');
    const members = [...m[1].matchAll(/<member\s+type="way"\s+ref="(\d+)"\s+role="([^"]*)"\s*\/>/g)].map((r) => ({ ref: r[1], role: r[2] }));
    relations.push({ id, members, tags: tagsOf(m[1]) });
  }
  return { bounds, nodes, ways, relations, trees };
}

// ---------------------------------------------------------------------------------------------- geometry helpers

/** Signed area of a ring of [x, y] points (positive when counter-clockwise). */
export function signedArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

function pointSegDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker for an open polyline (iterative, so a long road never overflows the stack). */
export function simplifyLine(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let worst = -1;
    let at = -1;
    for (let i = s + 1; i < e; i++) {
      const d = pointSegDist(pts[i], pts[s], pts[e]);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > eps) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Simplifies a closed ring (first point not repeated). Splits at the two points farthest apart so both halves are open lines. */
export function simplifyRing(ring, eps) {
  if (ring.length <= 4) return ring.slice();
  let ia = 0;
  let ib = 0;
  let best = -1;
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]);
      if (d > best) {
        best = d;
        ia = i;
        ib = j;
      }
    }
  }
  const first = ring.slice(ia, ib + 1);
  const second = [...ring.slice(ib), ...ring.slice(0, ia + 1)];
  const a = simplifyLine(first, eps);
  const b = simplifyLine(second, eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

// ---------------------------------------------------------------------------------------------- tag interpretation

/** `height` in metres from an OSM value: "116", "116 m", "380 ft", "380'" (feet). NaN when it cannot be read. */
export function parseHeight(v) {
  if (typeof v !== 'string') return NaN;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(m|ft|feet|')?\s*$/i.exec(v);
  if (!m) return NaN;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2] && /^(ft|feet|')$/i.test(m[2]) ? n * 0.3048 : n;
}

export const LEVEL_HEIGHT_M = 3.5;
const SKIP_BUILDING = new Set(['no', 'roof', 'carport', 'shed', 'hut', 'kiosk', 'canopy', 'ruins', 'construction', 'static_caravan', 'container', 'cabin']);

/**
 * Height of a building in metres: `height`, else `building:levels` x 3.5 m, else a deterministic default by footprint area (m2)
 * with a small variation taken from the position, so equal boxes do not all share one height.
 */
export function buildingHeight(tags, areaM2, cx, cy) {
  const h = parseHeight(tags.height);
  if (Number.isFinite(h) && h > 0) return { h, source: 'height' };
  const lv = parseFloat(tags['building:levels']);
  if (Number.isFinite(lv) && lv > 0) return { h: lv * LEVEL_HEIGHT_M, source: 'levels' };
  const base = areaM2 < 250 ? 5 : areaM2 < 700 ? 8 : areaM2 < 1800 ? 12 : 17;
  const jitter = 0.85 + 0.3 * ((Math.abs(Math.round(cx) * 73 + Math.round(cy) * 151) % 100) / 100);
  return { h: base * jitter, source: 'default' };
}

const ROAD_CLASS = { primary: 'p', secondary: 's', tertiary: 't', residential: 'r' };

// ---------------------------------------------------------------------------------------------- the extraction

const q = (n) => Math.round(n);

/** Delta-codes a list of integer [x, y] points: x0, y0, dx1, dy1, ... */
function deltaFlat(pts) {
  const out = [];
  let px = 0;
  let py = 0;
  pts.forEach(([x, y], i) => {
    out.push(i === 0 ? x : x - px, i === 0 ? y : y - py);
    px = x;
    py = y;
  });
  return out;
}

const dedupeInts = (pts) => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);

const STREET_LABELS = [
  { match: /^(?:North |South |East |West )?Central Avenue$/, text: 'Central Ave', ns: true },
  { match: /^(?:East |West )?Washington Street$/, text: 'Washington St' },
  { match: /^(?:East |West )?Jefferson Street$/, text: 'Jefferson St' },
  { match: /^(?:East |West )?Van Buren Street$/, text: 'Van Buren St' },
];

/** Civic buildings that may carry their own name (no business or brand names are ever copied). */
const CIVIC_NAMES = [
  { match: /^Calvin C\. Goode Building$/, text: 'Phoenix City Hall' },
  { match: /^Phoenix Symphony Hall$/, text: 'Symphony Hall' },
  { match: /^Phoenix Convention Center( West Building)?$/, text: 'Convention Center' },
  { match: /^Maricopa County Administration Building$/, text: 'County Administration Building' },
  { match: /^Luhrs Tower$/, text: 'Luhrs Tower' },
];

/** Builds the compact document from a parsed OSM export. Pure: the same input always gives the same output. */
export function extractDowntown(osm, opts = {}) {
  const eps = opts.footprintEps ?? 1.2;
  const minArea = opts.minArea ?? 90;
  const b = osm.bounds;
  if (!b) throw new Error('the OSM export has no <bounds>');
  const lat0 = (b.minLat + b.maxLat) / 2;
  const lon0 = (b.minLon + b.maxLon) / 2;
  const P = makeProjection(lat0, lon0);
  const loc = (ref) => {
    const n = osm.nodes.get(ref);
    return n ? P.project(n[0], n[1]) : null;
  };
  const ringOf = (way) => {
    const pts = way.refs.map(loc);
    if (pts.some((p) => p === null)) return null;
    return pts;
  };
  const ext = (() => {
    const [x0, y0] = P.project(b.minLat, b.minLon);
    const [x1, y1] = P.project(b.maxLat, b.maxLon);
    return { minX: q(x0), maxX: q(x1), minY: q(y0), maxY: q(y1) };
  })();
  const inside = (x, y) => x >= ext.minX && x <= ext.maxX && y >= ext.minY && y <= ext.maxY;

  const wayIds = [...osm.ways.keys()].sort((a, c) => +a - +c);
  const buildings = [];
  const addBuilding = (rawRing, tags) => {
    if (rawRing.length < 4) return;
    let ring = rawRing.slice(0, -1);
    if (signedArea(ring) < 0) ring = ring.reverse();
    ring = simplifyRing(ring, eps).map(([x, y]) => [q(x), q(y)]);
    ring = dedupeInts(ring);
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    if (ring.length < 3) return;
    const area = Math.abs(signedArea(ring));
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    if (!inside(cx, cy)) return;
    const { h, source } = buildingHeight(tags, area, cx, cy);
    if (area < minArea && source === 'default') return;
    if (area < 25) return;
    buildings.push({ h: Math.max(3, Math.round(h * 2) / 2), area, cx, cy, ring, source, name: tags.name });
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
  const roads = [];
  const rail = [];
  for (const id of wayIds) {
    const w = osm.ways.get(id);
    const t = w.tags;
    if (t.building && !SKIP_BUILDING.has(t.building) && !usedAsMember.has(id) && w.refs.length >= 4 && w.refs[0] === w.refs[w.refs.length - 1]) {
      const r = ringOf(w);
      if (r) addBuilding(r, t);
    } else if (ROAD_CLASS[t.highway]) {
      const r = ringOf(w);
      if (r && r.length >= 2) roads.push({ c: ROAD_CLASS[t.highway], name: t.name, pts: r });
    } else if (t.railway === 'light_rail') {
      const r = ringOf(w);
      if (r && r.length >= 2) rail.push(r);
    }
  }

  // ---- the core window: around the tall towers (height-weighted centroid of the 12 tallest), 1 km wide, clamped to the export
  const tall = [...buildings].sort((a, c) => c.h - a.h || a.cx - c.cx || a.cy - c.cy).slice(0, 12);
  const wsum = tall.reduce((s, t) => s + t.h, 0) || 1;
  const gx = tall.reduce((s, t) => s + t.cx * t.h, 0) / wsum;
  const gy = tall.reduce((s, t) => s + t.cy * t.h, 0) / wsum;
  const W = opts.coreW ?? 1000;
  const H = opts.coreH ?? 900;
  const clampWin = (c, size, lo, hi) => Math.max(lo, Math.min(hi - size, c - size / 2));
  const cx0 = q(clampWin(gx, W, ext.minX, ext.maxX));
  const cy0 = q(clampWin(gy, H, ext.minY, ext.maxY));
  const core = { x0: cx0, y0: cy0, x1: cx0 + W, y1: cy0 + H };

  // ---- trees: integer metres, sorted for a stable output, thinned so two never share a metre cell
  const seen = new Set();
  const treePts = [];
  for (const t of [...(osm.trees ?? [])].sort((a, c) => +a.id - +c.id)) {
    const [x, y] = P.project(t.lat, t.lon);
    const key = `${q(x / 2)},${q(y / 2)}`;
    if (!inside(x, y) || seen.has(key)) continue;
    seen.add(key);
    treePts.push([q(x), q(y)]);
  }
  treePts.sort((a, c) => a[0] - c[0] || a[1] - c[1]);

  // ---- names
  const names = [];
  const nameIdx = (n) => {
    let i = names.indexOf(n);
    if (i < 0) {
      names.push(n);
      i = names.length - 1;
    }
    return i;
  };
  roads.sort((a, c) => a.c.localeCompare(c.c)); // stable: keeps id order inside a class
  const roadsOut = roads.map((r) => {
    const pts = dedupeInts(simplifyLine(r.pts, 2).map(([x, y]) => [q(x), q(y)]));
    return { c: r.c, n: r.name ? nameIdx(r.name) : -1, pts };
  }).filter((r) => r.pts.length >= 2);
  const railOut = rail.map((r) => dedupeInts(simplifyLine(r, 1.5).map(([x, y]) => [q(x), q(y)]))).filter((r) => r.length >= 2);

  // ---- street labels: the road point of each named street nearest to the core centre, with the local direction
  const ccx = (core.x0 + core.x1) / 2;
  // spread the names: Central Avenue near the middle of the core (a little north), the east-west streets east of it
  const ty = core.y0 + (core.y1 - core.y0) * 0.62;
  const tx = ccx + (core.x1 - core.x0) * 0.17;
  const labels = [];
  for (const def of STREET_LABELS) {
    let best = null;
    for (const r of roadsOut) {
      if (r.n < 0 || !def.match.test(names[r.n]) || (r.c !== 'p' && r.c !== 's')) continue;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const [ax, ay] = r.pts[i];
        const [bx, by] = r.pts[i + 1];
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        const len = Math.hypot(bx - ax, by - ay);
        if (mx < core.x0 || mx > core.x1 || my < core.y0 || my > core.y1 || len < 40) continue;
        if ((Math.abs(by - ay) > Math.abs(bx - ax)) !== (def.ns === true)) continue; // Central Avenue runs north-south, the others east-west
        const d = (def.ns === true ? Math.abs(my - ty) : Math.abs(mx - tx)) - len * 0.5;
        if (!best || d < best.d) {
          let a = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
          if (a > 90) a -= 180;
          if (a <= -90) a += 180;
          best = { d, n: def.text, x: q(mx), y: q(my), a: q(a) };
        }
      }
    }
    if (best) labels.push({ n: best.n, x: best.x, y: best.y, a: best.a });
  }

  // ---- landmarks: civic names only
  const landmarks = [];
  for (const bd of buildings) {
    const c = bd.name ? CIVIC_NAMES.find((k) => k.match.test(bd.name)) : null;
    if (c) landmarks.push({ n: c.text, x: q(bd.cx), y: q(bd.cy), h: q(bd.h) });
  }
  landmarks.sort((a, c) => a.n.localeCompare(c.n) || a.x - c.x);

  // ---- buildings out: tallest last so a renderer that keeps "the first N" or "the last N" has a stable order; ids are gone
  buildings.sort((a, c) => a.cx - c.cx || a.cy - c.cy || a.h - c.h);
  const buildingsOut = buildings.map((bd) => [bd.h, ...deltaFlat(bd.ring)]);

  return {
    version: 1,
    attribution: ATTRIBUTION,
    license: LICENSE,
    licenseUrl: LICENSE_URL,
    source: 'OpenStreetMap export of downtown Phoenix, AZ (7th Ave to 7th St, Buckeye Rd to Fillmore St)',
    note: 'Metres east (x) and north (y) of the centre of the export; points are delta-coded from the first one. Buildings: [height m, x0, y0, dx1, dy1, ...]. Roads: c = p/s/t/r class, n = index in names or -1. Business names are never kept.',
    projection: { kind: 'equirectangular', lat0: +lat0.toFixed(6), lon0: +lon0.toFixed(6) },
    bounds: b,
    extent: ext,
    core,
    names,
    buildings: buildingsOut,
    roads: roadsOut.map((r) => ({ c: r.c, n: r.n, p: deltaFlat(r.pts) })),
    rail: railOut.map((r) => deltaFlat(r)),
    trees: deltaFlat(treePts),
    labels,
    landmarks,
  };
}

/** Decodes a delta-coded point list (x0, y0, dx1, dy1, ...) back to [[x, y], ...]. */
export function decodePoints(flat, from = 0) {
  const out = [];
  let x = 0;
  let y = 0;
  for (let i = from; i + 1 < flat.length; i += 2) {
    x = i === from ? flat[i] : x + flat[i];
    y = i === from ? flat[i + 1] : y + flat[i + 1];
    out.push([x, y]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- command line

function main() {
  const args = process.argv.slice(2);
  const opt = (name, def) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : def;
  };
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const input = opt('in', `${root}tools/osm/raw/downtown_phoenix.osm`);
  const output = opt('out', `${root}public/models/osm_downtown.json`);
  if (!existsSync(input)) {
    console.error(`missing ${input}\nPut the OSM export of downtown Phoenix there (tools/osm/raw/ is git-ignored) or pass --in <file>.`);
    process.exit(1);
  }
  const doc = extractDowntown(parseOsm(readFileSync(input, 'utf8')));
  mkdirSync(dirname(output), { recursive: true });
  const text = JSON.stringify(doc) + '\n';
  writeFileSync(output, text);
  console.log(`${output}: ${(text.length / 1024).toFixed(1)} KB, ${doc.buildings.length} buildings, ${doc.roads.length} road ways, ${doc.rail.length} rail ways, ${doc.labels.length} labels, ${doc.landmarks.length} landmarks, ${doc.trees.length / 2} trees`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
