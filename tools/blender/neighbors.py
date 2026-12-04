"""Neighbour shops, far silhouettes and the mountain backdrop (plan 3.3 items 3-4, M4 step 7).
Neighbours carry generic fictional shop signs only ("Laundromat", "Boba", "Tire & Lube")."""
import math

from textures import sign_uv_rect


def _bounds(fp):
    xs = [p[0] for p in fp]
    ys = [p[1] for p in fp]
    return min(xs), min(ys), max(xs), max(ys)


def building(mb, fp, h, tone, parapet=0.45, cap='adobe:2'):
    mb.extrude(fp, 0.0, h, tone, top=cap)
    n = len(fp)
    mb.extrude([(p[0], p[1]) for p in fp], h, h + 0.12, 'adobe:2', top='ink:5')
    for i in range(n):
        a, b = fp[i], fp[(i + 1) % n]
        d = math.dist(a, b)
        ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        mb.push((a[0], a[1], h), yaw=ang)
        mb.bbox(-0.1, -0.12, 0.0, d + 0.1, 0.12, parapet, tone, bevel=0.03, top='terra:3')
        mb.pop()


def shop(kit, nb):
    mb = kit.mb('SM_neighbors', ao=True, extras={'zone': 'far'})
    sg = kit.mb('SM_neighbor_signs', mat='signs', extras={'zone': 'far'})
    fp = nb['footprint']
    h = nb['height']
    x0, y0, x1, y1 = _bounds(fp)
    building(mb, fp, h, nb.get('tone', 'adobe:4'))
    # south shop front: windows, door, awning, sign band
    fx0, fx1 = x0 + 0.5, x1 - 0.5
    w = fx1 - fx0
    mb.bbox(fx0, y0 - 0.1, 0.0, fx1, y0 + 0.0, 0.45, 'terra:2')
    mid = (fx0 + fx1) / 2
    for (a, b) in ((fx0 + 0.3, mid - 1.0), (mid + 1.2, fx1 - 0.3)):
        mb.bbox(a, y0 - 0.1, 0.6, b, y0 - 0.0, 1.8, 'jade:6')
        mb.bbox(a - 0.1, y0 - 0.14, 0.52, b + 0.1, y0 - 0.02, 0.62, 'jade:3')
        mb.bbox(a - 0.1, y0 - 0.14, 1.8, b + 0.1, y0 - 0.02, 1.9, 'jade:3')
    mb.bbox(mid - 0.9, y0 - 0.12, 0.0, mid + 1.0, y0 - 0.0, 2.1, 'jade:3', bevel=0.03)
    mb.bbox(mid - 0.7, y0 - 0.16, 0.1, mid + 0.8, y0 - 0.02, 1.9, 'jade:6')
    # sign band
    sh = max(0.9, h - 0.2 - 1.95)
    swd = min(w - 0.6, 3 * sh)
    sx = nb.get('sign_x', mid)
    sg.quad((sx - swd / 2, y0 - 0.06, h - 0.2 - sh), (sx + swd / 2, y0 - 0.06, h - 0.2 - sh), (sx + swd / 2, y0 - 0.06, h - 0.2), (sx - swd / 2, y0 - 0.06, h - 0.2), {'rect': sign_uv_rect(nb['sign'])})
    mb.bbox(sx - swd / 2 - 0.08, y0 - 0.08, h - 0.28 - sh, sx + swd / 2 + 0.08, y0 - 0.0, h - 0.12, 'wood:3', bevel=0.03)
    # roof units
    mb.bbox(x0 + 1.2, y0 + 2.0, h + 0.12, x0 + 2.8, y0 + 3.3, h + 0.95, 'cream:5', bevel=0.05, top='ink:5')
    mb.cyl(0.4, 0.05, 'ink:3', seg=9, at=(x0 + 2.0, y0 + 2.65, h + 0.95))
    mb.bbox(x1 - 2.6, y1 - 3.2, h + 0.12, x1 - 1.0, y1 - 1.8, h + 0.75, 'jade:4', bevel=0.05)
    mb.cyl(0.12, 0.8, 'ink:5', seg=6, at=(x0 + 0.8, y1 - 1.0, h + 0.12))
    # small awning over the door
    for k in range(6):
        mb.push((mid - 1.2 + k * 0.45, y0 - 0.1, 2.5), pitch=16)
        mb.bbox(0, -1.2, -0.04, 0.45, 0.0, 0.03, 'red:3' if k % 2 == 0 else 'cream:4')
        mb.pop()
    # ground-level planter
    mb.bbox(fx0 + 0.2, y0 - 0.7, 0.0, fx0 + 1.6, y0 - 0.2, 0.4, 'terra:3', bevel=0.04)
    mb.sphere(0.4, 'sag:3', at=(fx0 + 0.9, y0 - 0.45, 0.65), seg=7, rings=4)


def far_building(kit, fb):
    mb = kit.mb('SM_far_buildings', extras={'zone': 'far'})
    building(mb, fb['footprint'], fb['height'], fb.get('tone', 'adobe:5'), 0.3)
    x0, y0, x1, y1 = _bounds(fb['footprint'])
    # blank windows band on the south face
    mb.bbox(x0 + 0.6, y0 - 0.05, 1.0, x1 - 0.6, y0 + 0.0, 1.7, 'jade:6')


def backdrop(kit, bd):
    mb = kit.mb('SM_backdrop', extras={'zone': 'far'})
    hw = bd['half_width']
    for li, (y, hmax, tone) in enumerate(zip(bd['y'], bd['heights'], bd['tones'])):
        n = 30
        xs = [-hw + 2 * hw * i / n for i in range(n + 1)]
        hs = []
        for i, x in enumerate(xs):
            t = i / n
            v = 0.55 + 0.25 * math.sin(t * 9 + li * 1.7) + 0.2 * math.sin(t * 23 + li * 0.6)
            hs.append(max(0.15, v) * hmax)
        for i in range(n):
            mb.quad((xs[i], y, -1.4), (xs[i + 1], y, -1.4), (xs[i + 1], y, hs[i + 1]), (xs[i], y, hs[i]), tone)
            if i % 3 == 1:  # lit ridge facet
                mb.poly([(xs[i], y - 0.01, hs[i]), (xs[i + 1], y - 0.01, hs[i + 1]), (xs[i + 1] - 1.0, y - 0.01, hs[i + 1] - 4.0), (xs[i] + 1.0, y - 0.01, hs[i] - 4.0)][::-1], 'dusk1:2' if li == 0 else tone.replace(':5', ':6'))
    # distant low city blocks along the north edge
    for k in range(14):
        x = -80 + k * 11.5
        hgt = 3.0 + (k * 7 % 5) * 1.1
        mb.bbox(x, 56.5, 0.0, x + 8.5, 60.0, hgt, 'dusk2:6' if k % 2 else 'dusk2:5', bevel=0.05)


def home(kit, hm, plant_fn=None):
    """v6.1 2.3: the casita Loan Anh and Son walk home to (fictional, invented, not from any map). SM_home is one merged static
    (zone far, <= 1500 tris: walls, flat roof with parapet, a porch with two chairs, a palo verde and a mailbox); the porch light
    is the separate glow node SM_glow_home (off until the closing beat) and SPOT_home marks the porch. Returns nothing."""
    cz = hm['casita']
    x0, y0 = cz['min']
    x1, y1 = cz['max']
    h = cz['h']
    tone = cz.get('tone', 'adobe:4')
    gz = 0.10  # west of the side street the ground slab is at 0.10
    mb = kit.mb('SM_home', ao=True, extras={'zone': 'far'})
    gl = kit.mb('SM_glow_home', mat='glow', extras={'zone': 'far'})
    cx = (x0 + x1) / 2
    mb.push((0, 0, gz))
    mb.extrude([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 0.0, h, tone, top='adobe:2')
    # flat roof with a parapet and a dark roof cap
    for (a, b, c, d) in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)):
        ln = math.dist((a, b), (c, d))
        ang = math.degrees(math.atan2(d - b, c - a))
        mb.push((a, b, h), yaw=ang)
        mb.bbox(-0.1, -0.12, 0.0, ln + 0.1, 0.12, 0.35, tone, bevel=0.03, top='terra:3')
        mb.pop()
    # south face: door, two windows with sills (jade glass, no interior)
    mb.bbox(cx - 0.55, y0 - 0.06, 0.0, cx + 0.55, y0 + 0.02, 2.2, 'terra:2', bevel=0.02)
    for sx in (-2.6, 2.6):
        mb.bbox(cx + sx - 0.7, y0 - 0.06, 1.0, cx + sx + 0.7, y0 + 0.02, 2.1, 'jade:6', bevel=0.02)
        mb.bbox(cx + sx - 0.85, y0 - 0.2, 0.9, cx + sx + 0.85, y0 - 0.02, 1.0, 'wood:3')
    # porch: a low slab, two posts with a shade beam, two chairs and a small table
    mb.slab(cx - 2.3, y0 - 2.6, cx + 2.3, y0, 0.0, 0.12, 'adobe:6')
    for px in (cx - 2.1, cx + 2.1):
        mb.bbox(px - 0.09, y0 - 2.5, 0.12, px + 0.09, y0 - 2.32, 2.7, 'wood:3')
    mb.bbox(cx - 2.4, y0 - 2.55, 2.7, cx + 2.4, y0 - 0.1, 2.85, 'wood:2', bevel=0.02)
    for sx in (-1.1, 1.1):
        mb.bbox(cx + sx - 0.28, y0 - 1.5, 0.12, cx + sx + 0.28, y0 - 0.95, 0.5, 'jade:3', bevel=0.03)
        mb.bbox(cx + sx - 0.28, y0 - 1.0, 0.5, cx + sx + 0.28, y0 - 0.95, 0.95, 'jade:3', bevel=0.02)
    mb.cyl(0.26, 0.4, 'wood:3', seg=6, at=(cx, y0 - 1.2, 0.12))
    # mailbox by the path
    mb.rod((cx + 2.9, y0 - 3.2, 0.0), (cx + 2.9, y0 - 3.2, 1.0), 0.04, 'wood:2', 4)
    mb.bbox(cx + 2.7, y0 - 3.4, 1.0, cx + 3.1, y0 - 3.0, 1.25, 'red:3', bevel=0.03)
    mb.pop()
    if plant_fn:
        plant_fn(mb, 'palo_verde', x1 + 1.6, y0 + 1.0, gz, 20.0, 0.9)
    # porch light: a small warm quad on the wall beside the door (separate glow node, hidden by default)
    lx, lz = cx + 0.95, gz + 2.35
    gl.quad((lx - 0.1, y0 - 0.07, lz - 0.14), (lx + 0.1, y0 - 0.07, lz - 0.14), (lx + 0.1, y0 - 0.07, lz + 0.14), (lx - 0.1, y0 - 0.07, lz + 0.14), 'lantern:3')
    sx, sy = hm['spot']
    kit.spot('SPOT_home', (sx, sy, gz), face=180, hint='home porch', zone='street')
    kit.path('PATH_walk_home', [(px, py, gz) for px, py in hm['path']])
