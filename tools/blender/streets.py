"""Ground slab, roads, sidewalks, crosswalks, tram rails and lane markings (plan 3.3, 3.4).

Works from a generic context (`ctx['roads']`, `ctx['crosswalks']`), so the same code serves the
hand-authored layout and OSM-derived data. Everything is flat layered ribbons: sidewalks < roads < lanes.
"""
import math

from mathutils import Vector

Z_BASE, Z_LOT, Z_SIDEWALK, Z_ROAD, Z_MEDIAN = 0.0, 0.02, 0.10, 0.12, 0.20


def _dashes(pts, dash, gap):
    """Yield (p0, p1) dash segments along a polyline."""
    out = []
    carry = 0.0
    draw = True
    remaining = dash
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        seg = (b - a).length
        if seg < 1e-6:
            continue
        d = (b - a) / seg
        pos = 0.0
        while pos < seg - 1e-6:
            step = min(remaining, seg - pos)
            if draw:
                out.append((a + d * pos, a + d * (pos + step)))
            pos += step
            remaining -= step
            if remaining <= 1e-6:
                draw = not draw
                remaining = dash if draw else gap
    return out


def _line(g, p0, p1, w, z, c):
    d = p1 - p0
    if d.length < 1e-4:
        return
    n = Vector((-d.y, d.x, 0)).normalized() * (w / 2)
    g.quad((p0.x - n.x, p0.y - n.y, z), (p1.x - n.x, p1.y - n.y, z), (p1.x + n.x, p1.y + n.y, z), (p0.x + n.x, p0.y + n.y, z), c)


def offset_polyline(pts, off):
    pts = [Vector((p[0], p[1], 0)) for p in pts]
    out = []
    for i, p in enumerate(pts):
        if i == 0:
            d = pts[1] - p
            n = Vector((-d.y, d.x, 0)).normalized()
        elif i == len(pts) - 1:
            d = p - pts[i - 1]
            n = Vector((-d.y, d.x, 0)).normalized()
        else:
            d1, d2 = (p - pts[i - 1]).normalized(), (pts[i + 1] - p).normalized()
            n = Vector((-(d1 + d2).y, (d1 + d2).x, 0)).normalized()
            n = n / max(0.5, n.dot(Vector((-d1.y, d1.x, 0))))
        out.append((p.x + n.x * off, p.y + n.y * off))
    return out


def build(kit, ctx):
    g = kit.mb('SM_ground', ao=True, extras={'zone': 'near'})  # plinth, lot parcel
    gf = kit.mb('SM_ground_far', ao=True, extras={'zone': 'far'})  # roads, sidewalks, medians, rails, crosswalks
    sl = ctx['slab']
    (x0, y0), (x1, y1) = sl['min'], sl['max']
    # Toy-diorama plinth: chunky chamfered slab, wood sides, adobe top.
    g.bbox(x0, y0, -1.4, x1, y1, Z_BASE, 'wood:2', bevel=0.45, top='adobe:3', side='wood:2')
    g.slab(x0 + 0.45, y0 + 0.45, x1 - 0.45, y1 - 0.45, Z_BASE - 0.01, Z_BASE + 0.001, 'adobe:3', cell=12, sides=False)

    # Lot parcel (decomposed granite)
    parcel = ctx.get('parcel')
    if parcel:
        (px0, py0), (px1, py1) = parcel['min'], parcel['max']
        g.slab(px0, py0, px1, py1, Z_BASE, Z_LOT, 'adobe:2', cell=3.0, sides=False)

    roads = ctx['roads']
    sw = ctx.get('sidewalk', 4.0)
    for i, r in enumerate(roads):
        gf.ribbon(r['pts'], r['width'] + 2 * sw, Z_BASE, Z_SIDEWALK + 0.0004 * i, 'adobe:5')
    for i, r in enumerate(roads):
        if r.get('median'):
            continue
    for i, r in enumerate(roads):
        z = Z_ROAD + 0.0006 * i
        gf.ribbon(r['pts'], r['width'], Z_BASE, z, 'ink:4')
    # curb lines (cream) either side of each road
    for i, r in enumerate(roads):
        for s in (-1, 1):
            line = offset_polyline(r['pts'], s * (r['width'] / 2 + 0.2))
            gf.ribbon(line, 0.4, Z_BASE, Z_ROAD + 0.012 + 0.0006 * i, 'cream:3')

    # medians with tram rails, centre dashes
    for r in roads:
        m = r.get('median')
        if m:
            c = r['pts']
            gf.ribbon(c, m['width'], Z_BASE, Z_MEDIAN, 'adobe:2')
            gf.ribbon(c, m['width'] - 0.7, Z_BASE, Z_MEDIAN + 0.02, 'adobe:1')
            if m.get('rail'):
                total = sum((Vector(c[k + 1]) - Vector(c[k])).length for k in range(len(c) - 1))
                for off in (-0.72, 0.72):
                    gf.ribbon(offset_polyline(c, off), 0.14, Z_MEDIAN, Z_MEDIAN + 0.12, 'ink:6')
                # ties along the first segment direction
                for k in range(len(c) - 1):
                    a, b = Vector(c[k]), Vector(c[k + 1])
                    L = (b - a).length
                    d = (b - a) / L
                    n = int(L / 1.1)
                    ang = math.degrees(math.atan2(d.y, d.x))
                    for t in range(n):
                        p = a + d * (t * 1.1 + 0.55)
                        gf.push((p.x, p.y, Z_MEDIAN + 0.02), yaw=ang)
                        gf.bbox(-0.14, -1.0, 0, 0.14, 1.0, 0.07, 'wood:2')
                        gf.pop()
        else:
            # lane dashes on the centre line (two-lane streets) in Lantern
            for p0, p1 in _dashes(resample_poly(r['pts']), 2.2, 2.2):
                _line(gf, p0, p1, 0.22, Z_ROAD + 0.02, 'lantern:3')

    for rl in ctx.get('rails', []):  # tram / light-rail lines from OSM: ballast bed, rails and ties
        gf.ribbon(rl, 3.2, Z_BASE, Z_ROAD + 0.01, 'adobe:2')
        for off in (-0.72, 0.72):
            gf.ribbon(offset_polyline(rl, off), 0.14, Z_BASE, Z_ROAD + 0.12, 'ink:6')

    for cw in ctx.get('crosswalks', []):
        cx, cy = cw['at']
        n = cw['bars']
        ang = cw.get('angle', 0.0 if cw.get('dir', 'EW') == 'EW' else 90.0)
        gf.push((cx, cy, Z_ROAD), yaw=ang)  # bars elongated along local x, repeated along local y
        for k in range(n):
            t = (k - (n - 1) / 2) * 1.2
            gf.bbox(-cw['len'] / 2, t - 0.3, 0.0, cw['len'] / 2, t + 0.3, 0.03, 'cream:4')
        gf.pop()


def resample_poly(pts):
    return [tuple(p) for p in pts]
