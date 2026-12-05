#!/usr/bin/env node
// The OpenStreetMap helpers the tools share (OpenStreetMap only): a tiny XML reader, the projection, footprint simplification and the
// building height rule. extract_city.mjs builds public/models/osm_city.json from them and pick_corner.mjs chooses the corner.
// User names, uids and changesets in an export are never read.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). No other map source is used.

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
