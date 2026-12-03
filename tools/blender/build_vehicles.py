"""Procedural toy vehicles for the drive-thru and the street (phase B part 1): vehicles.glb.

    python3 -I tools/blender/build_vehicles.py [--no-export]

Models (two colourways each): pickup_a (crew cab), pickup_b (single cab with rack), suv, sedan, compact, minivan,
van (delivery, plain stripe, no branding), taxi (generic, no lettering), moto. Nothing is copied from a kit.

Contract with the app (src/diorama/actors/vehicle.ts)
  - every model is an Empty `VEH_<model>_<n>` at the origin, ground level under the footprint centre.
    The car faces +Y in Blender (-Z in three.js). Driver seat on the left (-X), US traffic.
  - children are named `<root>__<part>`: body, glass, WHEEL_FL/FR/RL/RR (pivot on the axle, spin about local X; the bike has WHEEL_F/R),
    LIGHT_head (both headlamps, M_glow), LIGHT_tail (both tail lamps, M_brake), SPOT_driver (empty).
  - outlines are an inverted hull inside each mesh (ink swatch, back-face culled), so every part is a single draw call.
  - root extras: model, colour, length, width, height, wheelRadius, wheelbase, track, seat (driver anchor).
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import palette as P  # noqa: E402
from common import BUILD, MB, _lin, make_materials, reset_scene  # noqa: E402

HULL = 0.03
INK = 'ink:2'
TIRE = 'ink:1'


# ----------------------------------------------------------------------------- materials
def vehicle_materials():
    mats = make_materials()
    m = bpy.data.materials.new('M_brake')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('red', 4))
    bsdf.inputs['Emission Color'].default_value = _lin(P.tint('red', 4))
    bsdf.inputs['Emission Strength'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 1.0
    m.use_backface_culling = True
    mats['brake'] = m
    return mats


# ----------------------------------------------------------------------------- hull
def add_hull(mb, t=HULL):
    n0, f0 = len(mb.v), len(mb.f)
    acc = [Vector() for _ in range(n0)]
    for fc in mb.f[:f0]:
        a, b, c = (Vector(mb.v[i]) for i in fc[:3])
        n = (b - a).cross(c - a)
        for i in fc:
            acc[i] += n
    bucket = {}
    key = lambda v: (round(v[0], 3), round(v[1], 3), round(v[2], 3))  # noqa: E731
    for i, v in enumerate(mb.v[:n0]):
        bucket[key(v)] = bucket.get(key(v), Vector()) + acc[i]
    ink = P.swatch_uv(*P.swatch(INK))
    for v in mb.v[:n0]:
        n = bucket[key(v)]
        n = n.normalized() if n.length > 1e-9 else Vector()
        mb.v.append(tuple(Vector(v) + n * t))
    for fc in list(mb.f[:f0]):
        mb.f.append(tuple(n0 + i for i in reversed(fc)))
        mb.uv.append([ink] * len(fc))
        mb.smooth.append(True)


# ----------------------------------------------------------------------------- generic car
def cabin(b, g, hw, y0, y1, zb, zt, sf, sr, roof, belt=0.1, pillar=True):
    """Tapered greenhouse: side profile (y, z) extruded across X, plus sloped glass panels (own mesh `g`).
    sf / sr are the horizontal run of the windscreen / rear window."""
    zb0 = zb - 0.04
    A, B, C, D = (y0, zb0), (y0 + sf, zt), (y1 - sr, zt), (y1, zb0)
    cen = Vector((0, (y0 + y1) / 2, (zb0 + zt) / 2))

    def quad(pts, col, mesh=b):
        mesh._add(pts, mesh._orient(pts, [(0, 1, 2, 3)], cen), [col])

    for sx in (-1, 1):  # side faces
        pts = [(sx * hw, y, z) for (y, z) in (A, B, C, D)]
        b._add(pts, b._orient(pts, [(0, 1, 2, 3)], cen), [roof])
    quad([(-hw, A[0], A[1]), (hw, A[0], A[1]), (hw, B[0], B[1]), (-hw, B[0], B[1])], roof)
    quad([(-hw, B[0], B[1]), (hw, B[0], B[1]), (hw, C[0], C[1]), (-hw, C[0], C[1])], roof)
    quad([(-hw, C[0], C[1]), (hw, C[0], C[1]), (hw, D[0], D[1]), (-hw, D[0], D[1])], roof)

    gz0, gz1 = zb + belt, zt - 0.1

    def on(P0, P1, z):  # y on the segment P0-P1 at height z
        return P0[0] + (P1[0] - P0[0]) * (z - P0[1]) / (P1[1] - P0[1])

    yf0, yf1 = on(A, B, gz0) + (0.1 if sf > 0.05 else 0.05), on(A, B, gz1) + 0.05
    yr0, yr1 = on(D, C, gz0) - (0.1 if sr > 0.05 else 0.05), on(D, C, gz1) - 0.05
    mid = (yf0 + yr0) / 2
    long_cab = pillar and (y1 - y0) > 2.3
    for sx in (-1, 1):
        x = sx * (hw + 0.012)
        wins = [((yf0, gz0), (mid - 0.05, gz0), (mid - 0.05, gz1), (yf1, gz1)), ((mid + 0.05, gz0), (yr0, gz0), (yr1, gz1), (mid + 0.05, gz1))] if long_cab else [((yf0, gz0), (yr0, gz0), (yr1, gz1), (yf1, gz1))]
        for w in wins:
            g._add([(x, y, z) for (y, z) in w], [(0, 1, 2, 3)], ['jade:7'])
    inset = 0.13
    for (P0, P1, off) in ((A, B, -0.012), (D, C, 0.012)):
        ya, yb = on(P0, P1, gz0) + off, on(P0, P1, gz1) + off
        g._add([(-hw + inset, ya, gz0), (hw - inset, ya, gz0), (hw - inset, yb, gz1), (-hw + inset, yb, gz1)], [(0, 1, 2, 3)], ['jade:7'])


def car(root, spec, body, accent, roof, mats, col, objs):
    """Build one four-wheeler into collection `col`; `spec` is the geometry table, `body`/`accent`/`roof` swatches."""
    L, W, wr = spec['L'], spec['W'], spec['wr']
    z0, zb = spec['z0'], spec['zb']  # underside, top of the lower body
    wb = spec['wb']
    trk = W / 2 - 0.05
    parts = {}

    def new(part, mat='atlas', **kw):
        mb = MB(f'{root}__{part}', mat=mat, file='vehicles', **kw)
        parts[part] = mb
        return mb

    b = new('body')
    g = new('glass', mat='glass')
    kind = spec['kind']
    if kind == 'pickup':
        ycab0, ycab1 = spec['cab']
        b.bbox(-W / 2, -L / 2, z0, W / 2, L / 2, zb, body, bevel=0.14, top=body)
        # cabin
        cabin(b, g, W / 2 - 0.06, ycab0, ycab1, zb, spec['zt'], spec['slope'][0], spec['slope'][1], roof)
        # bed: floor liner, side walls, tailgate
        bed0 = ycab0 - 0.08
        zt = zb + 0.26
        b.bbox(-W / 2, -L / 2, zb - 0.05, -W / 2 + 0.13, bed0, zt, body, bevel=0.05)
        b.bbox(W / 2 - 0.13, -L / 2, zb - 0.05, W / 2, bed0, zt, body, bevel=0.05)
        b.bbox(-W / 2, -L / 2, zb - 0.05, W / 2, -L / 2 + 0.13, zt, accent, bevel=0.05)
        b.bbox(-W / 2 + 0.13, -L / 2 + 0.13, zb - 0.02, W / 2 - 0.13, bed0, zb + 0.02, 'ink:3')
        if spec.get('rack'):
            for sx in (-1, 1):
                b.rod((sx * (W / 2 - 0.2), ycab0 + 0.05, spec['zt'] + 0.02), (sx * (W / 2 - 0.2), ycab0 + 0.05, spec['zt'] + 0.2), 0.035, 'ink:4')
                b.rod((sx * (W / 2 - 0.2), ycab1 - 0.1, spec['zt'] + 0.02), (sx * (W / 2 - 0.2), ycab1 - 0.1, spec['zt'] + 0.2), 0.035, 'ink:4')
            b.rod((-(W / 2 - 0.2), ycab0 + 0.05, spec['zt'] + 0.2), (W / 2 - 0.2, ycab0 + 0.05, spec['zt'] + 0.2), 0.04, 'ink:4')
            b.rod((-(W / 2 - 0.2), ycab1 - 0.1, spec['zt'] + 0.2), (W / 2 - 0.2, ycab1 - 0.1, spec['zt'] + 0.2), 0.04, 'ink:4')
        if spec.get('rollbar'):
            for sx in (-1, 1):
                b.rod((sx * (W / 2 - 0.2), bed0 - 0.02, zt), (sx * (W / 2 - 0.2), bed0 - 0.02, zt + 0.5), 0.045, 'cream:2')
            b.rod((-(W / 2 - 0.2), bed0 - 0.02, zt + 0.5), (W / 2 - 0.2, bed0 - 0.02, zt + 0.5), 0.045, 'cream:2')
        gy0, gy1 = ycab0, ycab1
    else:
        cy0, cy1 = spec['cab']
        b.bbox(-W / 2, -L / 2, z0, W / 2, L / 2, zb, body, bevel=spec.get('bevel', 0.16), top=body)
        cabin(b, g, W / 2 - spec.get('inset', 0.1), cy0, cy1, zb, spec['zt'], spec['slope'][0], spec['slope'][1], roof)
        gy0, gy1 = cy0, cy1
        if kind == 'van':
            # sliding-door seam, waist stripe (colour only, no lettering)
            b.bbox(-W / 2 - 0.01, -L / 2 + 0.05, zb - 0.55, W / 2 + 0.01, L / 2 - 0.05, zb - 0.38, accent, bevel=0.03)
        if kind == 'taxi':
            for i in range(10):
                if i % 2 == 0:
                    y = -L / 2 + 0.45 + i * (L - 0.9) / 10
                    b.bbox(-W / 2 - 0.012, y, zb - 0.5, W / 2 + 0.012, y + (L - 0.9) / 10, zb - 0.36, 'ink:3')
            b.bbox(-0.28, (cy0 + cy1) / 2 - 0.18, spec['zt'] - 0.02, 0.28, (cy0 + cy1) / 2 + 0.18, spec['zt'] + 0.16, 'lantern:3', bevel=0.05)
    # bumpers, grille, fender flares
    b.bbox(-W / 2 - 0.02, L / 2 - 0.12, z0 + 0.02, W / 2 + 0.02, L / 2 + 0.07, z0 + 0.3, 'cream:2', bevel=0.05)
    b.bbox(-W / 2 - 0.02, -L / 2 - 0.07, z0 + 0.02, W / 2 + 0.02, -L / 2 + 0.12, z0 + 0.3, 'cream:2', bevel=0.05)
    b.bbox(-W / 2 + 0.35, L / 2 - 0.02, z0 + 0.34, W / 2 - 0.35, L / 2 + 0.05, z0 + 0.52, 'ink:3', bevel=0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.bbox(sx * (W / 2 - 0.11) - 0.17, sy * wb / 2 - wr - 0.05, wr * 1.45, sx * (W / 2 - 0.11) + 0.17, sy * wb / 2 + wr + 0.05, wr * 1.45 + 0.1, 'ink:3', bevel=0.03)
    # mirrors
    for sx in (-1, 1):
        cyc = (gy0 + gy1) / 2 + (gy1 - gy0) * 0.36
        b.bbox(sx * (W / 2 + 0.04) - 0.05, cyc - 0.07, zb + 0.18, sx * (W / 2 + 0.04) + 0.05, cyc + 0.07, zb + 0.32, 'ink:3', bevel=0.02)

    h = new('LIGHT_head', mat='glow')
    t = new('LIGHT_tail', mat='brake')
    for sx in (-1, 1):
        h.bbox(sx * (W / 2 - 0.45) - 0.17, L / 2 - 0.04, z0 + 0.5, sx * (W / 2 - 0.45) + 0.17, L / 2 + 0.05, z0 + 0.7, 'lantern:3', bevel=0.03)
        t.bbox(sx * (W / 2 - 0.4) - 0.14, -L / 2 - 0.05, z0 + 0.5, sx * (W / 2 - 0.4) + 0.14, -L / 2 + 0.04, z0 + 0.7, 'red:4', bevel=0.03)

    # hulls on solid parts only
    add_hull(b)
    out = {}
    for name, mb in parts.items():
        out[name] = mb.build(mats, col)
    # wheels (one mesh each, pivot on the axle)
    hub = 'cream:2'
    for tag, (sx, sy) in {'FL': (-1, 1), 'FR': (1, 1), 'RL': (-1, -1), 'RR': (1, -1)}.items():
        piv = (sx * trk, sy * wb / 2, wr)
        mb = MB(f'{root}__WHEEL_{tag}', pivot=piv, file='vehicles')
        wheel_geom(mb, piv, sx, wr, spec.get('ww', 0.26), hub)
        add_hull(mb, 0.025)
        out['WHEEL_' + tag] = mb.build(mats, col)
    return out, parts


def wheel_geom(mb, piv, side, r, w, hub):
    """Tyre + hub as a cylinder along X centred on `piv`, built in world coordinates."""
    px, py, pz = piv
    mb.push(loc=(px - w / 2, py, pz), pitch=90)
    # pitch 90 about Y turns local +Z into +X: the cylinder spans px-w/2 .. px+w/2
    mb.cyl(r, w, TIRE, seg=12, bevel=0.07, smooth=True)
    mb.pop()
    mb.push(loc=(px + side * (w / 2 - 0.01) - 0.015, py, pz), pitch=90)
    mb.cyl(r * 0.52, 0.03, hub, seg=8, smooth=False)
    mb.pop()


SPECS = {
    'pickup_a': dict(slope=(0.55, 0.12), kind='pickup', L=5.2, W=2.0, wr=0.40, z0=0.30, zb=1.02, wb=3.1, zt=1.72, cab=(0.35, 2.55), ww=0.3),
    'pickup_b': dict(slope=(0.5, 0.1), kind='pickup', L=4.9, W=1.95, wr=0.44, z0=0.38, zb=1.08, wb=2.9, zt=1.78, cab=(0.75, 2.3), rack=True, rollbar=False, ww=0.32),
    'suv': dict(slope=(0.7, 0.25), kind='suv', L=4.7, W=1.95, wr=0.38, z0=0.28, zb=0.98, wb=2.85, zt=1.74, cab=(-2.05, 1.15), inset=0.09, ww=0.28),
    'sedan': dict(slope=(0.8, 0.7), kind='sedan', L=4.5, W=1.85, wr=0.34, z0=0.24, zb=0.88, wb=2.7, zt=1.5, cab=(-1.2, 0.9), inset=0.14, ww=0.25),
    'compact': dict(slope=(0.6, 0.35), kind='compact', L=3.7, W=1.75, wr=0.32, z0=0.24, zb=0.9, wb=2.35, zt=1.55, cab=(-1.65, 0.95), inset=0.1, ww=0.24),
    'minivan': dict(slope=(0.9, 0.3), kind='minivan', L=4.9, W=1.95, wr=0.34, z0=0.26, zb=0.95, wb=2.95, zt=1.85, cab=(-2.2, 1.45), inset=0.08, ww=0.26),
    'van': dict(slope=(0.55, 0.0), kind='van', L=5.4, W=2.05, wr=0.36, z0=0.3, zb=1.05, wb=3.3, zt=2.45, cab=(-2.65, 1.5), inset=0.04, cbevel=0.18, ww=0.28),
    'taxi': dict(slope=(0.8, 0.7), kind='taxi', L=4.5, W=1.85, wr=0.34, z0=0.24, zb=0.88, wb=2.7, zt=1.5, cab=(-1.2, 0.9), inset=0.14, ww=0.25),
}

COLOURS = {
    'pickup_a': [('terra', 'terra:3', 'ink:4', 'terra:5'), ('jade', 'jade:3', 'cream:2', 'jade:5')],
    'pickup_b': [('sand', 'adobe:3', 'ink:4', 'adobe:5'), ('sage', 'sag:3', 'cream:2', 'sag:5')],
    'suv': [('plum', 'dusk2:3', 'ink:4', 'dusk2:5'), ('cream', 'cream:2', 'ink:4', 'cream:3')],
    'sedan': [('red', 'red:3', 'ink:4', 'red:5'), ('jade', 'jade:5', 'ink:4', 'jade:6')],
    'compact': [('orange', 'dusk1:3', 'ink:4', 'dusk1:5'), ('sage', 'sag:5', 'ink:4', 'sag:6')],
    'minivan': [('teal', 'jade:4', 'cream:3', 'jade:6'), ('adobe', 'adobe:4', 'ink:4', 'adobe:6')],
    'van': [('white_red', 'cream:3', 'red:3', 'cream:3'), ('white_jade', 'cream:3', 'jade:3', 'cream:3')],
    'taxi': [('yellow', 'lantern:3', 'ink:3', 'lantern:4')],
}


# ----------------------------------------------------------------------------- motorbike
def moto(root, colour, mats, col):
    body, accent = colour
    L, wr = 2.0, 0.34
    parts = {}

    def new(part, mat='atlas'):
        mb = MB(f'{root}__{part}', mat=mat, file='vehicles')
        parts[part] = mb
        return mb

    b = new('body')
    b.bbox(-0.14, -0.35, 0.42, 0.14, 0.45, 0.78, body, bevel=0.08)  # tank + engine block
    b.bbox(-0.15, -0.95, 0.62, 0.15, -0.05, 0.78, 'ink:4', bevel=0.06)  # seat
    b.bbox(-0.09, -1.0, 0.36, 0.09, -0.2, 0.62, accent, bevel=0.05)  # tail fairing
    b.rod((0, 0.5, 0.8), (0, 0.78, 0.35), 0.05, 'ink:4')  # fork
    b.rod((-0.45, 0.58, 1.02), (0.45, 0.58, 1.02), 0.04, 'ink:3')  # handlebar
    b.bbox(-0.1, 0.52, 0.86, 0.1, 0.7, 1.02, 'ink:3', bevel=0.03)
    b.bbox(-0.08, 0.25, 0.12, 0.08, 0.5, 0.45, 'cream:2', bevel=0.03)  # exhaust
    b.bbox(-0.1, 0.3, 0.2, 0.1, 0.62, 0.34, 'ink:4', bevel=0.03)
    b.bbox(-0.17, 0.62, wr + 0.14, 0.17, 1.02, wr + 0.2, body, bevel=0.03)  # mudguard
    add_hull(b, 0.025)
    h = new('LIGHT_head', 'glow')
    h.bbox(-0.1, 0.68, 0.84, 0.1, 0.78, 1.0, 'lantern:3', bevel=0.03)
    t = new('LIGHT_tail', 'brake')
    t.bbox(-0.08, -1.04, 0.46, 0.08, -0.96, 0.56, 'red:4', bevel=0.02)
    out = {n: mb.build(mats, col) for n, mb in parts.items()}
    for tag, y in (('F', 0.78), ('R', -0.78)):
        piv = (0, y, wr)
        mb = MB(f'{root}__WHEEL_{tag}', pivot=piv, file='vehicles')
        mb.push(loc=(-0.07, y, wr), pitch=90)
        mb.cyl(wr, 0.14, TIRE, seg=12, bevel=0.05, smooth=True)
        mb.pop()
        mb.push(loc=(0.07, y, wr), pitch=90)
        mb.cyl(wr * 0.5, 0.02, 'cream:2', seg=8, smooth=False)
        mb.pop()
        add_hull(mb, 0.022)
        out['WHEEL_' + tag] = mb.build(mats, col)
    return out, dict(L=L, W=0.9, H=1.1, wr=wr, wb=1.56, trk=0.0, seat=(0.0, -0.3, 0.8))


# ----------------------------------------------------------------------------- driver
def build(arrange=0.0):
    """Build every vehicle; `arrange` > 0 spaces the roots on X for previews (the export always keeps them at the origin)."""
    reset_scene()
    mats = vehicle_materials()
    col = bpy.data.collections.new('VEHICLES')
    bpy.context.scene.collection.children.link(col)
    roots = []
    table = {}
    for model, spec in SPECS.items():
        for n, (cname, body, accent, roof) in enumerate(COLOURS[model], 1):
            root = f'VEH_{model}_{n}'
            out, parts = car(root, spec, body, accent, roof, mats, col, {})
            seat = (-spec['W'] / 4, (spec['cab'][0] + spec['cab'][1]) / 2 + 0.2, spec['zb'] + 0.35)
            finish(root, model, cname, spec['L'], spec['W'], spec['zt'] + (0.16 if model == 'taxi' else 0.0), spec['wr'], spec['wb'], spec['W'] / 2 - 0.05, seat, out, col, roots)
            table[root] = dict(model=model, colour=cname)
    for n, cname_body in enumerate((('red', ('red:3', 'ink:4')), ('jade', ('jade:3', 'cream:2'))), 1):
        root = f'VEH_moto_{n}'
        out, d = moto(root, cname_body[1], mats, col)
        finish(root, 'moto', cname_body[0], d['L'], d['W'], d['H'], d['wr'], d['wb'], 0.0, d['seat'], out, col, roots)
        table[root] = dict(model='moto', colour=cname_body[0])
    if arrange:
        for i, r in enumerate(roots):
            r.location = ((i % 8) * arrange, -(i // 8) * arrange * 1.5, 0)
    return roots, table


def finish(root, model, colour, L, W, H, wr, wb, trk, seat, out, col, roots):
    e = bpy.data.objects.new(root, None)
    e.empty_display_type = 'PLAIN_AXES'
    e.empty_display_size = 0.4
    col.objects.link(e)
    for k, v in dict(model=model, colour=colour, length=L, width=W, height=H, wheelRadius=wr, wheelbase=wb, track=trk * 2).items():
        e[k] = v
    e['seat'] = json.dumps([round(x, 3) for x in seat])
    e['forward'] = '+Y (blender), -Z (three)'
    for ob in out.values():
        if ob:
            ob.parent = e
    sp = bpy.data.objects.new(f'{root}__SPOT_driver', None)
    sp.empty_display_type = 'ARROWS'
    sp.empty_display_size = 0.25
    sp.location = seat
    col.objects.link(sp)
    sp.parent = e
    roots.append(e)


def stats(roots):
    rows = {}
    for r in roots:
        t = d = 0
        for ob in r.children:
            if ob.type == 'MESH':
                t += sum(len(p.vertices) - 2 for p in ob.data.polygons)
                d += max(1, len({p.material_index for p in ob.data.polygons}))
        rows[r.name] = (t, d)
    return rows


def export(roots, table):
    BUILD.mkdir(parents=True, exist_ok=True)
    objs = []
    for r in roots:
        objs.append(r)
        objs.extend(r.children)
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    path = BUILD / 'vehicles.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_extras=True, export_cameras=False,
                              export_lights=False, export_animations=False, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='AUTO')
    rows = stats(roots)
    rep = {k: {'triangles': v[0], 'drawCalls': v[1], **table[k]} for k, v in rows.items()}
    (BUILD / 'vehicles_report.json').write_text(json.dumps(rep, indent=1) + '\n')
    print(f'[build_vehicles] {path.name}: {path.stat().st_size / 1024:.0f} KiB, {len(roots)} models, max {max(v[0] for v in rows.values())} tris')
    return rep


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]
    roots, table = build()
    rows = stats(roots)
    for k, (t, d) in rows.items():
        print(f'  {k}: {t} tris, {d} draws')
    if '--no-export' not in argv:
        export(roots, table)


if __name__ == '__main__':
    main()
