#!/usr/bin/env node
// Picks the real street corner for the shop (v7: the shop sits INSIDE Downtown Phoenix, OpenStreetMap only).
//
//   node tools/osm/pick_corner.mjs [--in tools/osm/raw/downtown_phoenix.osm] [--write]
//
// Candidates are the junctions of an east-west street with light rail in it (Washington St, Jefferson St) and a north-south street.
// The lot prefab (tools/osm/corner.layout.json) sits north-east of its junction: main street (east-west) south of the lot, side street
// (north-south) west of it, so the lot must fit in the north-east quadrant block of the real junction.
// Hard rules: both streets run straight (within 6 m) across the span of the hand-built slab, so the real streets continue the layout's; rail runs in the main street at the junction; no named civic landmark and no building above 40 m on the lot block; the lot
// parcel fits the block (a small overshoot over the far streets is tolerated, those buildings and roads are cut); the junction is at
// least 400 m from the edge of the export (the city must continue in every direction).
// Soft score: nearness to Central Ave, real road widths close to the layout's (main 18 m, side 10 m), few and low buildings to replace on the
// parcel, towers (40 m+) in view 150-450 m away for a downtown feel.
// --write records the winner in src/content/scene.config.json. No business names are printed or stored.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildingHeight, makeProjection, parseOsm, signedArea } from './extract.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(`--${n}`) >= 0 ? args[args.indexOf(`--${n}`) + 1] : d);
const input = opt('in', `${root}tools/osm/raw/downtown_phoenix.osm`);
if (!existsSync(input)) {
  console.error(`missing ${input} (tools/osm/raw/ is git-ignored)`);
  process.exit(1);
}
const layout = JSON.parse(readFileSync(`${root}tools/osm/corner.layout.json`, 'utf8'));
const L = layout.lot.parcel; // layout metres: x east, y north, origin = lot reference point
const mainY = layout.streets.main.center;
const sideX = layout.streets.side.center;
// the junction in layout coordinates is (sideX, mainY); the parcel relative to it:
const need = {
  x0: L.min[0] - sideX, // east of the side street centreline
  x1: L.max[0] - sideX,
  y0: L.min[1] - mainY, // north of the main street centreline
  y1: L.max[1] - mainY,
};
const halfSide = layout.streets.side.width / 2;
const halfMain = layout.streets.main.width / 2;

const osm = parseOsm(readFileSync(input, 'utf8'));
const b = osm.bounds;
const P = makeProjection((b.minLat + b.maxLat) / 2, (b.minLon + b.maxLon) / 2);
const loc = (ref) => {
  const n = osm.nodes.get(ref);
  return n ? P.project(n[0], n[1]) : null;
};
const ext = { minX: P.project(b.minLat, b.minLon)[0], maxX: P.project(b.maxLat, b.maxLon)[0], minY: P.project(b.minLat, b.minLon)[1], maxY: P.project(b.maxLat, b.maxLon)[1] };

// ---- roads (no service roads, paths or links), rail, buildings
const ROAD = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);
const roads = [];
const rails = [];
const buildings = [];
for (const w of osm.ways.values()) {
  const t = w.tags;
  const pts = w.refs.map(loc);
  if (pts.some((p) => !p)) continue;
  if (ROAD.has(t.highway) && !t.tunnel && !t.bridge && !/Frontage/.test(t.name ?? '')) roads.push({ pts, t, lanes: parseInt(t.lanes, 10) || 0 });
  else if (t.railway === 'light_rail' && !t.tunnel) rails.push(pts);
  else if (t.building && t.building !== 'no' && pts.length >= 4) {
    const ring = pts.slice(0, -1);
    const area = Math.abs(signedArea(ring));
    if (area < 25) continue;
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    buildings.push({ ring, area, cx, cy, h: buildingHeight(t, area, cx, cy).h, t });
  }
}
const segs = (r) => r.pts.slice(0, -1).map((a, i) => [a, r.pts[i + 1]]);
const isEW = ([a, c]) => Math.abs(c[1] - a[1]) < 0.35 * Math.abs(c[0] - a[0]);
const isNS = ([a, c]) => Math.abs(c[0] - a[0]) < 0.35 * Math.abs(c[1] - a[1]);

function crossing(s1, s2) {
  const [p, p2] = s1;
  const [q, q2] = s2;
  const r = [p2[0] - p[0], p2[1] - p[1]];
  const s = [q2[0] - q[0], q2[1] - q[1]];
  const d = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(d) < 1e-9) return null;
  const tt = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / d;
  const u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / d;
  return tt >= 0 && tt <= 1 && u >= 0 && u <= 1 ? [p[0] + tt * r[0], p[1] + tt * r[1]] : null;
}
const yAt = (s, x) => s[0][1] + ((x - s[0][0]) / (s[1][0] - s[0][0])) * (s[1][1] - s[0][1]);
const xAt = (s, y) => s[0][0] + ((y - s[0][1]) / (s[1][1] - s[0][1])) * (s[1][0] - s[0][0]);
const inPoly = (x, y, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c;
  }
  return c;
};
const overlapRect = (ring, x0, y0, x1, y1) => ring.some((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) || inPoly((x0 + x1) / 2, (y0 + y1) / 2, ring) || ring.some((p, i) => {
  const q = ring[(i + 1) % ring.length];
  return [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]].some((e) => crossing([p, q], e));
});

// ---- the main-street candidates: Washington St and Jefferson St, east-west
const ewRoads = roads.filter((r) => /(Washington|Jefferson) Street$/.test(r.t.name ?? ''));
const nsRoads = roads.filter((r) => r.t.name && !/(Washington|Jefferson) Street$/.test(r.t.name));
const found = [];
for (const er of ewRoads) {
  for (const es of segs(er).filter(isEW)) {
    for (const nr of nsRoads) {
      for (const ns of segs(nr).filter(isNS)) {
        const x = crossing(es, ns);
        if (x && !found.some((f) => Math.hypot(f.x - x[0], f.y - x[1]) < 12)) found.push({ x: x[0], y: x[1], ew: er, ns: nr });
      }
    }
  }
}

// every east-west / north-south road segment (all of them, for the next streets around the block)
const allEW = roads.flatMap((r) => segs(r).filter(isEW));
const allNS = roads.flatMap((r) => segs(r).filter(isNS));
const centralX = (() => {
  const c = nsRoads.filter((r) => /Central Avenue$/.test(r.t.name));
  const xs = c.flatMap((r) => r.pts.map((p) => p[0])).sort((a, d) => a - d);
  return xs.length ? xs[Math.floor(xs.length / 2)] : 0;
})();
const washingtonY = (() => {
  const ys = ewRoads.filter((r) => /Washington Street$/.test(r.t.name)).flatMap((r) => r.pts.map((p) => p[1])).sort((a, d) => a - d);
  return ys.length ? ys[Math.floor(ys.length / 2)] : 0;
})();

const LANDMARK_AMENITY = new Set(['townhall', 'theatre', 'library', 'courthouse', 'place_of_worship', 'arts_centre', 'community_centre', 'university', 'hospital']);
const LANDMARK_BUILDING = new Set(['civic', 'government', 'cathedral', 'church', 'stadium', 'hospital', 'train_station', 'transportation']);
const CIVIC = /(City Hall|Calvin C\. Goode|Symphony Hall|Convention Center|Administration Building|Luhrs|Courthouse|Cathedral|Stadium|Arena)/i;
const isLandmark = (t) => !!(t.historic || t.tourism === 'museum' || t.tourism === 'attraction' || LANDMARK_AMENITY.has(t.amenity) || LANDMARK_BUILDING.has(t.building) || (t.name && CIVIC.test(t.name)));

/** Largest sideways drift of a street (all ways with its name) from the straight line through the junction, over the slab span the hand-built streets cover. */
function drift(f, axis) {
  const slab = layout.slab; // layout metres around the lot reference point; the junction sits at (sideX, mainY)
  const from = axis === 'EW' ? slab.min[0] - sideX : slab.min[1] - mainY;
  const to = axis === 'EW' ? slab.max[0] - sideX : slab.max[1] - mainY;
  const base = (n) => (n ?? '').replace(/^(North|South|East|West) /, '');
  const name = base((axis === 'EW' ? f.ew : f.ns).t.name);
  const mine = roads.filter((r) => base(r.t.name) === name).flatMap((r) => segs(r)).filter(axis === 'EW' ? isEW : isNS);
  let worst = 0;
  let gap = false;
  for (let d = from; d <= to; d += 6) {
    const at = axis === 'EW' ? f.x + d : f.y + d;
    const hit = mine.filter((sg) => {
      const k = axis === 'EW' ? 0 : 1;
      return at >= Math.min(sg[0][k], sg[1][k]) && at <= Math.max(sg[0][k], sg[1][k]);
    });
    const dev = hit.map((sg) => Math.abs((axis === 'EW' ? yAt(sg, at) - f.y : xAt(sg, at) - f.x)));
    if (!dev.length) gap = true;
    else worst = Math.max(worst, Math.min(...dev));
  }
  return { worst, gap };
}

const rows = [];
for (const f of found) {
  const reasons = [];
  const reject = [];
  const mainName = f.ew.t.name.replace(/^(East|West) /, '');
  const sideName = f.ns.t.name.replace(/^(North|South) /, '');
  // rail running in the main street: light-rail points within 14 m (sideways) of the road line, 60 m either side of the junction
  const near = rails.flatMap((r) => r.filter((p) => Math.abs(p[0] - f.x) < 60 && Math.abs(p[1] - f.y) < 16));
  if (near.length < 2) reject.push('no light rail in the main street');
  // the next streets: first north-south road east of the junction (crossing y in [y+25, y+70]) and first east-west road north of it
  const eastX = Math.min(...allNS.filter((s) => { const y = f.y + 45; const [lo, hi] = [Math.min(s[0][1], s[1][1]), Math.max(s[0][1], s[1][1])]; return y >= lo && y <= hi && xAt(s, y) > f.x + 30; }).map((s) => xAt(s, f.y + 45)));
  const northY = Math.min(...allEW.filter((s) => { const x = f.x + 45; const [lo, hi] = [Math.min(s[0][0], s[1][0]), Math.max(s[0][0], s[1][0])]; return x >= lo && x <= hi && yAt(s, x) > f.y + 30; }).map((s) => yAt(s, f.x + 45)));
  if (!Number.isFinite(eastX) || !Number.isFinite(northY)) continue;
  const blockW = eastX - f.x;
  const blockH = northY - f.y;
  const slackE = blockW - 7 - need.x1 - 3; // minus the far street's half width and sidewalk
  const slackN = blockH - 7 - need.y1 - 3;
  if (slackE < -12) reject.push(`block too narrow (${Math.round(blockW)} m, lot needs ${need.x1 + 10})`);
  if (slackN < -12) reject.push(`block too shallow (${Math.round(blockH)} m, lot needs ${need.y1 + 10})`);
  const dE = drift(f, 'EW');
  const dN = drift(f, 'NS');
  if (dE.worst > 6 || dE.gap) reject.push(`${mainName} is not straight across the hand-built slab (drifts ${dE.worst.toFixed(0)} m${dE.gap ? ', gap' : ''})`);
  if (dN.worst > 6 || dN.gap) reject.push(`${sideName} is not straight across the hand-built slab (drifts ${dN.worst.toFixed(0)} m${dN.gap ? ', gap' : ''})`);
  // buildings of the lot block
  const bx0 = f.x + halfSide + 3;
  const bx1 = eastX - 7;
  const by0 = f.y + halfMain + 3;
  const by1 = northY - 7;
  const inBlock = buildings.filter((bd) => bd.cx > bx0 && bd.cx < bx1 && bd.cy > by0 && bd.cy < by1);
  const lands = inBlock.filter((bd) => isLandmark(bd.t));
  const towers = inBlock.filter((bd) => bd.h > 40);
  if (lands.length) reject.push(`${lands.length} landmark(s) on the lot block`);
  if (towers.length) reject.push(`${towers.length} building(s) above 40 m on the lot block (tallest ${Math.round(Math.max(...towers.map((t) => t.h)))} m)`);
  // the lot parcel in OSM metres
  const px0 = f.x + need.x0;
  const px1 = f.x + need.x1;
  const py0 = f.y + need.y0;
  const py1 = f.y + need.y1;
  const hit = buildings.filter((bd) => overlapRect(bd.ring, px0, py0, px1, py1));
  const hitArea = hit.reduce((s, bd) => s + bd.area, 0);
  const hitMaxH = hit.length ? Math.max(...hit.map((bd) => bd.h)) : 0;
  // road widths: lanes x 3.4 m (one-way pairs) + 3 m parking/shoulder; the rail beside the main street adds 6 m
  const mainW = (f.ew.lanes || 3) * 3.4 + 3 + 6;
  const sideW = (f.ns.lanes || 2) * 3.4 + 3;
  const wDiff = Math.abs(mainW - layout.streets.main.width) + Math.abs(sideW - layout.streets.side.width);
  // towers (40 m+) 150-450 m away
  const skyline = buildings.filter((bd) => bd.h > 40 && Math.hypot(bd.cx - f.x, bd.cy - f.y) > 150 && Math.hypot(bd.cx - f.x, bd.cy - f.y) < 450).length;
  const edge = Math.min(f.x - ext.minX, ext.maxX - f.x, f.y - ext.minY, ext.maxY - f.y);
  if (edge < 400) reject.push(`only ${Math.round(edge)} m from the edge of the export`);
  const dCentral = Math.hypot(f.x - centralX, f.y - washingtonY);
  let score = 0;
  score += Math.min(edge, 700) / 60; // room for the city to continue in every direction
  score -= dCentral / 25; // 100 m away costs 4 points
  score -= wDiff * 0.8;
  score -= Math.min(hit.length, 12) * 0.6 + hitArea / 2500;
  score -= Math.max(0, hitMaxH - 20) * 0.1;
  score += Math.min(skyline, 8) * 0.6;
  score -= Math.max(0, -slackE) * 0.3 + Math.max(0, -slackN) * 0.3;
  score += Math.min(slackE, 25) * 0.05 + Math.min(slackN, 25) * 0.05;
  reasons.push(
    `${mainName} x ${sideName}, ${Math.round(dCentral)} m from Central/Washington`,
    `lot block ${Math.round(blockW)} x ${Math.round(blockH)} m (lot needs ${Math.round(need.x1 + 10)} x ${Math.round(need.y1 + 10)}; slack E ${Math.round(slackE)} N ${Math.round(slackN)} m)`,
    `lot block holds ${inBlock.length} buildings, none above 40 m, no civic landmark` + (inBlock.length ? ` (tallest ${Math.round(Math.max(...inBlock.map((x) => x.h)))} m)` : ''),
    `${hit.length} building(s) / ${Math.round(hitArea)} m2 overlap the lot parcel and are replaced`,
    `both streets run straight across the hand-built slab (drift main ${dE.worst.toFixed(1)} m, side ${dN.worst.toFixed(1)} m)`,
    `road widths: main about ${mainW.toFixed(0)} m (layout ${layout.streets.main.width}), side about ${sideW.toFixed(0)} m (layout ${layout.streets.side.width}); rail ${near.length} points within 60 m`,
    `${skyline} towers above 40 m between 150 and 450 m away; ${Math.round(edge)} m from the export edge`,
  );
  rows.push({ f, score, reasons, reject, mainName, sideName, mainCls: f.ew.t.highway, sideCls: f.ns.t.highway });
}

const ok = rows.filter((r) => r.reject.length === 0).sort((a, c) => c.score - a.score);
// the top three: the junctions that pass every hard rule first, then the near misses (fewest failed rules, then score)
const ranked = [...ok, ...rows.filter((r) => r.reject.length).sort((a, c) => a.reject.length - c.reject.length || c.score - a.score)];
console.log(`${found.length} junctions of Washington/Jefferson Street with a north-south street; ${rows.length} with a block to the north-east; ${ok.length} pass every hard rule.\n`);
ranked.slice(0, 3).forEach((r, i) => {
  console.log(`#${i + 1}  ${r.reject.length ? 'NEAR MISS' : 'PASSES EVERY RULE'}  score ${r.score.toFixed(1)}  (${r.f.x.toFixed(0)}, ${r.f.y.toFixed(0)}) in export metres`);
  r.reasons.forEach((t) => console.log(`    - ${t}`));
  r.reject.forEach((t) => console.log(`    ! ${t}`));
});

if (args.includes('--write') && ok.length) {
  const w = ok[0];
  const proj = P;
  const lat = proj.lat0 + w.f.y / (6371008.8 * (Math.PI / 180));
  const lon = proj.lon0 + w.f.x / (6371008.8 * Math.cos((proj.lat0 * Math.PI) / 180) * (Math.PI / 180));
  const cfgPath = `${root}src/content/scene.config.json`;
  const old = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const cfg = {
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    radius_m: old.radius_m,
    rotation_deg: 0,
    name: 'Downtown Phoenix corner (OpenStreetMap)',
    corner: {
      main: `${w.mainName} (east-west, light rail)`,
      side: `${w.sideName} (north-south)`,
      quadrant: 'north-east of the junction (the lot is north of the main street and east of the side street)',
      junction_export_m: { x: +w.f.x.toFixed(1), y: +w.f.y.toFixed(1) },
      export_origin: { lat0: +proj.lat0.toFixed(6), lon0: +proj.lon0.toFixed(6) },
      attribution: '© OpenStreetMap contributors',
    },
  };
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`\nwrote ${cfgPath}`);
}
