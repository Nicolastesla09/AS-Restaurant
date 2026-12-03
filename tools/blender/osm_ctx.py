"""Turn tools/osm/corner.osm.json (Overpass JSON) into the build context used by build_corner.py (M1 step 2).

Projection: equirectangular around the configured lat / lon, rotated by rotation_deg. Buildings are simplified with
Douglas-Peucker (0.5 m), squared where nearly right-angled and extruded at 60 % of real height. Roads get widths by
highway type. Business names in the data are ignored; neighbours get generic fictional shop signs.

Alignment: the restaurant lot prefab (corner.layout.json "lot") has its own main street (east-west) and side street
(north-south). The OSM context is rotated and shifted so that the longest nearby road becomes that main street and
the best crossing road becomes the side street; the lot is therefore placed by markers and no code edits are needed
when scene.config.json changes. This alignment is best effort and has been exercised only with a synthetic fixture
(Overpass is not reachable from the build machine); Son should review the first real result.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

WIDTHS = {'motorway': 14, 'trunk': 14, 'primary': 14, 'secondary': 11, 'tertiary': 9, 'residential': 8, 'unclassified': 8,
          'living_street': 6, 'service': 5, 'motorway_link': 6, 'primary_link': 6, 'secondary_link': 6, 'tertiary_link': 6}
SHOP_SIGNS = ['laundromat', 'boba', 'tire']


def project(lat, lon, lat0, lon0):
    return ((lon - lon0) * math.cos(math.radians(lat0)) * 111320.0, (lat - lat0) * 110540.0)


def rotate(p, deg):
    a = math.radians(deg)
    return (p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a))


def dp(points, tol):
    """Douglas-Peucker for an open polyline."""
    if len(points) < 3:
        return points
    a, b = points[0], points[-1]
    dmax, idx = 0.0, 0
    for i in range(1, len(points) - 1):
        d = _dist_seg(points[i], a, b)
        if d > dmax:
            dmax, idx = d, i
    if dmax > tol:
        return dp(points[:idx + 1], tol)[:-1] + dp(points[idx:], tol)
    return [a, b]


def _dist_seg(p, a, b):
    ax, ay, bx, by = a[0], a[1], b[0], b[1]
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy
    if L2 == 0:
        return math.dist(p, a)
    t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2))
    return math.dist(p, (ax + t * dx, ay + t * dy))


def simplify_ring(ring, tol=0.5):
    pts = ring[:-1] if ring[0] == ring[-1] else ring[:]
    if len(pts) < 4:
        return pts
    # split ring at the two farthest points so DP is stable on closed shapes
    i0 = 0
    i1 = max(range(len(pts)), key=lambda i: math.dist(pts[i], pts[i0]))
    a = pts[i0:i1 + 1]
    b = pts[i1:] + pts[:i0 + 1]
    out = dp(a, tol)[:-1] + dp(b, tol)[:-1]
    return out if len(out) >= 3 else pts


def square(ring, threshold_deg=12, iters=12):
    """Nudge near-right-angle corners to 90 degrees (simplified iD-style orthogonalize)."""
    pts = [list(p) for p in ring]
    n = len(pts)
    if n < 4:
        return [tuple(p) for p in pts]
    for _ in range(iters):
        moved = False
        for i in range(n):
            a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
            v1 = (a[0] - b[0], a[1] - b[1])
            v2 = (c[0] - b[0], c[1] - b[1])
            l1, l2 = math.hypot(*v1), math.hypot(*v2)
            if l1 < 1e-6 or l2 < 1e-6:
                continue
            ang = math.degrees(math.acos(max(-1, min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)))))
            if abs(ang - 90) < threshold_deg and abs(ang - 90) > 0.3:
                # rotate the two neighbours slightly about the corner
                diff = math.radians(90 - ang) / 2
                cross = v1[0] * v2[1] - v1[1] * v2[0]
                s = -1 if cross > 0 else 1
                for q, v in ((a, v1), (c, v2)):
                    sign = 1 if q is a else -1
                    r = rotate(v, math.degrees(diff) * s * sign * -1)
                    q[0], q[1] = b[0] + r[0], b[1] + r[1]
                moved = True
        if not moved:
            break
    return [tuple(p) for p in pts]


def area(ring):
    return abs(sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1] for i in range(len(ring)))) / 2


def centroid(ring):
    return (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))


def ctx_from_osm(osm, cfg, layout):
    from build_corner import ctx_from_layout  # late import: shared helpers for the lot-side constants
    base = ctx_from_layout(layout)
    lat0, lon0 = cfg['lat'], cfg['lon']
    rot = cfg.get('rotation_deg', 0)
    radius = float(cfg['radius_m'])

    def prj(g):
        return rotate(project(g['lat'], g['lon'], lat0, lon0), rot)

    ways = [e for e in osm.get('elements', []) if e.get('type') == 'way' and e.get('geometry')]
    roads, buildings, rails = [], [], []
    for w in ways:
        t = w.get('tags', {})
        pts = [prj(g) for g in w['geometry']]
        if 'building' in t and len(pts) >= 4:
            buildings.append((pts, t))
        elif 'highway' in t and t['highway'] in WIDTHS:
            roads.append({'name': '', 'kind': t['highway'], 'pts': dp(pts, 1.0), 'width': float(WIDTHS[t['highway']])})
        elif t.get('railway') in ('tram', 'light_rail'):
            rails.append(dp(pts, 1.0))

    # --- align the OSM frame to the lot prefab: longest nearby road -> main street (y = main centre), lot to its north
    ctx = dict(base)
    ctx['source'] = 'osm'
    shift = (0.0, 0.0)
    ang = 0.0
    mc = layout['streets']['main']['center']
    sc = layout['streets']['side']['center']
    near = [r for r in roads if min(_dist_seg((0, 0), r['pts'][i], r['pts'][i + 1]) for i in range(len(r['pts']) - 1)) < 70]
    if near:
        def seg_len(r):
            return sum(math.dist(r['pts'][i], r['pts'][i + 1]) for i in range(len(r['pts']) - 1))
        main = max(near, key=seg_len)
        # direction of the segment of `main` closest to the origin
        i = min(range(len(main['pts']) - 1), key=lambda k: _dist_seg((0, 0), main['pts'][k], main['pts'][k + 1]))
        d = (main['pts'][i + 1][0] - main['pts'][i][0], main['pts'][i + 1][1] - main['pts'][i][1])
        ang = -math.degrees(math.atan2(d[1], d[0]))
        pr = [rotate(p, ang) for p in main['pts']]
        my = sum(p[1] for p in pr) / len(pr)
        if rotate((0, 0), ang)[1] < my:  # the point must lie north of the main street; otherwise turn by 180 degrees
            ang += 180.0
            pr = [rotate(p, 180.0) for p in pr]
            my = sum(p[1] for p in pr) / len(pr)
        shift = (0.0, mc - my + (0.0))
        # side street: a crossing road close to the origin
        cross = [r for r in near if r is not main]
        if cross:
            best = None
            for r in cross:
                rr = [rotate(p, ang) for p in r['pts']]
                dx = rr[-1][0] - rr[0][0]
                dy = rr[-1][1] - rr[0][1]
                if abs(dy) > abs(dx) * 1.5:
                    xm = sum(p[0] for p in rr) / len(rr)
                    if best is None or abs(xm) < abs(best):
                        best = xm
            if best is not None:
                shift = (sc - best, shift[1])

    def tf(p):
        q = rotate(p, ang)
        return (q[0] + shift[0], q[1] + shift[1])

    parcel = layout['lot']['parcel']
    clear = (parcel['min'][0] - 6, parcel['min'][1] - 6, parcel['max'][0] + 6, parcel['max'][1] + 6)
    lane = layout['lot']['lane']
    slab_r = radius
    ctx['slab'] = {'min': [-slab_r, -slab_r], 'max': [slab_r, slab_r]}
    ctx['roads'] = [{'name': r['name'], 'kind': r['kind'], 'pts': [tf(p) for p in r['pts']], 'width': r['width']} for r in roads]
    ctx['rails'] = [[tf(p) for p in r] for r in rails]
    trees = []
    for e in osm.get('elements', []):
        if e.get('type') == 'node' and e.get('tags', {}).get('natural') == 'tree' and 'lat' in e:
            x, y = tf(prj(e))
            if not (clear[0] < x < clear[2] and clear[1] < y < clear[3]) and abs(x) < slab_r and abs(y) < slab_r:
                trees.append((round(x, 2), round(y, 2)))
    ctx['trees'] = trees[:80]
    # buildings: footprints inside the parcel are dropped; the nearest few get shop signs, the rest are far silhouettes
    neighbours, far = [], []
    scored = []
    for pts, tags in buildings:
        ring = square(simplify_ring([tf(p) for p in pts[:-1] if True], 0.5))
        if len(ring) < 3 or area(ring) < 15:
            continue
        cx, cy = centroid(ring)
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        if not (xs and (max(xs) < clear[0] or min(xs) > clear[2] or max(ys) < clear[1] or min(ys) > clear[3])):
            continue
        levels = 1
        try:
            levels = max(1, int(float(tags.get('building:levels', 1))))
        except ValueError:
            levels = 1
        h = max(2.8, levels * 4.0 * 0.6)
        scored.append((math.hypot(cx, cy), ring, h, area(ring)))
    scored.sort(key=lambda s: s[0])
    for k, (dist, ring, h, a) in enumerate(scored):
        if len(neighbours) < 3 and a >= 60 and dist < 60:
            x0, x1 = min(p[0] for p in ring), max(p[0] for p in ring)
            neighbours.append({'id': f'N{k}', 'footprint': ring, 'height': h, 'sign': SHOP_SIGNS[len(neighbours) % 3], 'sign_x': (x0 + x1) / 2, 'tone': 'adobe:%d' % (4 + len(neighbours) % 2)})
        else:
            far.append({'footprint': ring, 'height': h, 'tone': ['adobe:5', 'terra:5', 'dusk2:6', 'adobe:4'][k % 4]})
    ctx['neighbors'] = neighbours or base['neighbors']
    ctx['far_buildings'] = far[:60]
    ctx['osm_stats'] = {'roads': len(roads), 'buildings': len(buildings), 'neighbours': len(neighbours), 'far': len(far), 'rotation_applied_deg': ang, 'shift': shift}
    print('[osm_ctx]', ctx['osm_stats'])
    return ctx
