"""Mesh builder, materials, markers and helpers shared by the Mini Phoenix Blender scripts.

World: metres, Blender Z up (glTF export converts to +Y up). X east, Y north.
Geometry is authored in Python (reproducible) and written into Blender meshes; every mesh is
UV-mapped onto the colour atlas (palette.py) or onto the sign atlas (textures.py).
Names follow plan section 8.3.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector
from mathutils import geometry as mgeom

sys.path.insert(0, str(Path(__file__).resolve().parent))
import palette as P  # noqa: E402
import textures as TX  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / 'assets' / 'build'

OUTLINE_INK = 'ink'


# ----------------------------------------------------------------------------- materials
def _load_image(path):
    img = bpy.data.images.load(str(path), check_existing=True)
    return img


def make_materials():
    """Create the shared materials once. Names are the contract with src/diorama/materials/toon.ts."""
    mats = {}
    tex = TX.OUT

    def principled(name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        for n in list(nt.nodes):
            if n.type != 'OUTPUT_MATERIAL':
                nt.nodes.remove(n)
        out = nt.nodes['Material Output']
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        bsdf.inputs['Roughness'].default_value = 1.0
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        return m, bsdf

    def textured(name, path, closest):
        m, bsdf = principled(name)
        im = m.node_tree.nodes.new('ShaderNodeTexImage')
        im.image = _load_image(path)
        im.interpolation = 'Closest' if closest else 'Linear'
        m.node_tree.links.new(im.outputs['Color'], bsdf.inputs['Base Color'])
        return m, bsdf, im

    m, _, _ = textured('M_atlas', tex / 'palette.png', True)
    mats['atlas'] = m
    m, _, _ = textured('M_signs', tex / 'signs.png', False)
    mats['signs'] = m

    # Outline hull: flat Night ink, back-face-only look comes from flipped normals + culling in the app.
    m, bsdf = principled('M_outline')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('ink', 3))
    mats['outline'] = m

    # Glass (window panes): alpha-blended, jade tint
    m, bsdf = principled('M_glass')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('jade', 7))
    bsdf.inputs['Alpha'].default_value = 0.35
    mats['glass'] = m

    # Shade sail: Saigon-red tinted fabric, partly translucent so the tables under it still read
    m, bsdf = principled('M_sail')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('red', 4))
    bsdf.inputs['Alpha'].default_value = 0.5
    mats['sail'] = m

    # Painted ground lettering: RGBA decal atlas (alpha-tested in the app)
    m, bsdf, im = textured('M_decal', tex / 'decals.png', False)
    m.node_tree.links.new(im.outputs['Alpha'], bsdf.inputs['Alpha'])
    mats['decal'] = m

    # Night-light glow bulbs: lantern colour, emissive (the app scales emissiveIntensity by time of day)
    m, bsdf = principled('M_glow')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('lantern', 3))
    bsdf.inputs['Emission Color'].default_value = _lin(P.tint('lantern', 3))
    bsdf.inputs['Emission Strength'].default_value = 1.0
    mats['glow'] = m

    # Neon OPEN sign: emissive texture
    m, bsdf, im = textured('M_neon', tex / 'neon.png', False)
    m.node_tree.links.new(im.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 1.0
    mats['neon'] = m

    # Private photo frame insert: plain cream, UV 0..1; the app swaps the map from the private bundle only.
    m, bsdf = principled('M_photo')
    bsdf.inputs['Base Color'].default_value = _lin(P.tint('cream', 3))
    mats['photo'] = m
    for key, mat in mats.items():
        mat.use_backface_culling = key not in ('sail', 'glass', 'decal')  # glTF doubleSided = False keeps inverted-hull outlines working
    return mats


def _lin(rgb):
    def c(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(rgb[0]), c(rgb[1]), c(rgb[2]), 1.0)


# ----------------------------------------------------------------------------- mesh builder
class MB:
    """Accumulates faces in world space and turns them into one Blender object.

    Faces carry UVs directly: palette swatches collapse all corners onto the swatch centre,
    sign quads use a rectangle of the sign atlas.
    """

    def __init__(self, name, mat='atlas', outline=0.0, pivot=(0, 0, 0), file='env', ao=False, extras=None, parent=None):
        self.name, self.mat, self.outline, self.pivot = name, mat, outline, Vector(pivot)
        self.file, self.ao, self.extras, self.parent = file, ao, extras or {}, parent
        self.v, self.f, self.uv, self.smooth = [], [], [], []
        self.stack = [Matrix.Identity(4)]
        self.keep_aabb = None

    # -- transform stack
    @property
    def T(self):
        return self.stack[-1]

    def push(self, loc=(0, 0, 0), yaw=0.0, scale=1.0, pitch=0.0, roll=0.0):
        m = Matrix.Translation(Vector(loc)) @ Euler((math.radians(roll), math.radians(pitch), math.radians(yaw)), 'XYZ').to_matrix().to_4x4()
        if scale != 1.0:
            m = m @ Matrix.Scale(scale, 4)
        self.stack.append(self.T @ m)
        return self

    def pop(self):
        self.stack.pop()
        return self

    # -- low level
    def _add(self, pts, faces, cols, smooth=False):
        base = len(self.v)
        T = self.T
        for p in pts:
            self.v.append(tuple(T @ Vector(p)))
        for fc, cl in zip(faces, cols):
            self.f.append(tuple(base + i for i in fc))
            if isinstance(cl, dict):  # sign rect
                u0, v0, u1, v1 = cl['rect']
                quad = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)] if len(fc) == 4 else [(u0, v0)] * len(fc)
                self.uv.append(cl.get('uv', quad))
            else:
                r, c = P.swatch(cl)
                u = P.swatch_uv(r, c)
                self.uv.append([u] * len(fc))
            self.smooth.append(smooth)

    @staticmethod
    def _orient(pts, faces, center):
        out = []
        for fc in faces:
            a, b, c = (Vector(pts[i]) for i in fc[:3])
            n = (b - a).cross(c - a)
            mid = sum((Vector(pts[i]) for i in fc), Vector()) / len(fc)
            out.append(tuple(reversed(fc)) if n.dot(mid - center) < 0 else tuple(fc))
        return out

    # -- primitives
    def bbox(self, x0, y0, z0, x1, y1, z1, c, bevel=0.0, top=None, bottom=None, side=None):
        """Axis-aligned (in the current frame) box from two corners, optional chamfer."""
        cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
        hx, hy, hz = abs(x1 - x0) / 2, abs(y1 - y0) / 2, abs(z1 - z0) / 2
        b = min(bevel, hx * 0.98, hy * 0.98, hz * 0.98) if bevel else 0.0
        top = top or c
        bottom = bottom or c
        side = side or c
        if b <= 1e-6:
            pts = [(cx + sx * hx, cy + sy * hy, cz + sz * hz) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
            # indices: bit0 x, bit1 y, bit2 z
            faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
            cols = [bottom, top, side, side, side, side]
            self._add(pts, self._orient(pts, faces, Vector((cx, cy, cz))), cols)
            return self
        # chamfered box: 24 verts (corner, face axis)
        h = (hx, hy, hz)
        cen = (cx, cy, cz)
        idx = {}
        pts = []
        for corner in range(8):
            s = [(1 if corner & 1 else -1), (1 if corner & 2 else -1), (1 if corner & 4 else -1)]
            for a in range(3):
                p = [0, 0, 0]
                for ax in range(3):
                    p[ax] = cen[ax] + s[ax] * (h[ax] if ax == a else h[ax] - b)
                idx[(corner, a)] = len(pts)
                pts.append(tuple(p))
        faces, cols = [], []
        # big faces
        for a in range(3):
            for sa in (-1, 1):
                cs = [c_ for c_ in range(8) if (1 if (c_ >> a) & 1 else -1) == sa]
                o1, o2 = [ax for ax in range(3) if ax != a]
                order = sorted(cs, key=lambda c_: (((c_ >> o1) & 1), ((c_ >> o2) & 1)))
                q = [order[0], order[1], order[3], order[2]]
                faces.append(tuple(idx[(c_, a)] for c_ in q))
                cols.append(top if (a == 2 and sa == 1) else bottom if (a == 2 and sa == -1) else side)
        # edge strips
        for a in range(3):
            for bax in range(a + 1, 3):
                third = 3 - a - bax
                for sa in (-1, 1):
                    for sb in (-1, 1):
                        def corner_of(st):
                            cc = 0
                            for ax, sv in ((a, sa), (bax, sb), (third, st)):
                                if sv > 0:
                                    cc |= 1 << ax
                            return cc
                        c_lo, c_hi = corner_of(-1), corner_of(1)
                        faces.append((idx[(c_lo, a)], idx[(c_hi, a)], idx[(c_hi, bax)], idx[(c_lo, bax)]))
                        cols.append(top if (bax == 2 and sb == 1) or (a == 2 and sa == 1) else side)
        # corner triangles
        for corner in range(8):
            faces.append((idx[(corner, 0)], idx[(corner, 1)], idx[(corner, 2)]))
            cols.append(top if corner & 4 else side)
        self._add(pts, self._orient(pts, faces, Vector(cen)), cols)
        return self

    def box(self, center, size, c, bevel=0.0, **kw):
        cx, cy, cz = center
        sx, sy, sz = size
        return self.bbox(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, c, bevel, **kw)

    def lathe(self, profile, c, seg=12, at=(0, 0, 0), smooth=True, scale=(1, 1, 1)):
        """Revolve [(r, z), ...] about Z. Traverse bottom centre -> outside -> top centre for outward normals.
        `c` is one colour or a list with one colour per profile segment."""
        n = len(profile)
        cols_seg = c if isinstance(c, list) else [c] * (n - 1)
        pts = []
        ring_idx = []
        for (r, z) in profile:
            if r <= 1e-6:
                ring_idx.append([len(pts)])
                pts.append((0.0, 0.0, z))
            else:
                ring_idx.append(list(range(len(pts), len(pts) + seg)))
                for k in range(seg):
                    a = 2 * math.pi * k / seg
                    pts.append((r * math.cos(a), r * math.sin(a), z))
        faces, cols = [], []
        for i in range(n - 1):
            A, B = ring_idx[i], ring_idx[i + 1]
            for k in range(seg):
                k2 = (k + 1) % seg
                if len(A) == 1 and len(B) == 1:
                    continue
                if len(A) == 1:
                    faces.append((A[0], B[k2], B[k]))
                elif len(B) == 1:
                    faces.append((A[k], A[k2], B[0]))
                else:
                    faces.append((A[k], A[k2], B[k2], B[k]))
                cols.append(cols_seg[i])
        pts = [(p[0] * scale[0] + at[0], p[1] * scale[1] + at[1], p[2] * scale[2] + at[2]) for p in pts]
        self._add(pts, faces, cols, smooth)
        return self

    def cyl(self, r, h, c, seg=12, at=(0, 0, 0), bevel=0.0, r2=None, top=None, smooth=True, scale=(1, 1, 1)):
        """Cylinder / cone (r2 = top radius) standing on `at` (bottom centre)."""
        r2 = r if r2 is None else r2
        top = top or c
        b = min(bevel, r * 0.45, h * 0.3)
        prof = [(0, 0)]
        if b > 1e-4:
            prof += [(max(r - b, 0.001), 0), (r, b), (r2, h - b) if r2 >= r else (r2 + (r - r2) * 0.0, h - b)]
            if r2 > 1e-4:
                prof += [(max(r2 - b, 0.001), h), (0, h)]
            else:
                prof = [(0, 0), (max(r - b, 0.001), 0), (r, b), (0, h)]
        else:
            prof += [(r, 0)]
            if r2 > 1e-4:
                prof += [(r2, h), (0, h)]
            else:
                prof += [(0, h)]
        cols = []
        for i in range(len(prof) - 1):
            cols.append(top if (prof[i + 1][1] >= h - 1e-6 and prof[i][1] >= h - 1e-6) else c)
        return self.lathe(prof, cols, seg, at, smooth, scale)

    def sphere(self, r, c, at=(0, 0, 0), seg=8, rings=5, scale=(1, 1, 1)):
        prof = [(0, -r)]
        for i in range(1, rings):
            a = -math.pi / 2 + math.pi * i / rings
            prof.append((r * math.cos(a), r * math.sin(a)))
        prof.append((0, r))
        return self.lathe(prof, c, seg, at, True, scale)

    def dome(self, r, c, at=(0, 0, 0), seg=10, rings=3, scale=(1, 1, 1), base=True):
        prof = [(0, 0)] if base else []
        prof.append((r, 0))
        for i in range(1, rings + 1):
            a = math.pi / 2 * i / rings
            prof.append((r * math.cos(a), r * math.sin(a)))
        prof[-1] = (0, prof[-1][1])
        if not base:
            prof = [(0, 0.0)] + prof
        return self.lathe(prof, c, seg, at, True, scale)

    def rod(self, p0, p1, r, c, seg=6, caps=True):
        """Cylinder between two points."""
        a, b = Vector(p0), Vector(p1)
        d = b - a
        L = d.length
        if L < 1e-6:
            return self
        q = d.to_track_quat('Z', 'Y')
        m = Matrix.Translation(a) @ q.to_matrix().to_4x4()
        self.stack.append(self.T @ m)
        self.cyl(r, L, c, seg=seg, smooth=False)
        self.stack.pop()
        return self

    def quad(self, p0, p1, p2, p3, c, smooth=False, uv=None):
        pts = [p0, p1, p2, p3]
        if isinstance(c, dict):
            if uv:
                c = dict(c, uv=uv)
            self._add(pts, [(0, 1, 2, 3)], [c], smooth)
        else:
            self._add(pts, [(0, 1, 2, 3)], [c], smooth)
        return self

    def poly(self, pts, c, smooth=False):
        """Single n-gon face (counter-clockwise seen from the normal side), triangulated if concave."""
        self._add(pts, [tuple(range(len(pts)))], [c], smooth)
        return self

    def extrude(self, outline, z0, z1, c, top=None, bevel=0.0, caps=True):
        """Prism over a 2D polygon (any winding, may be concave)."""
        pts2 = [tuple(p) for p in outline]
        area = sum(pts2[i][0] * pts2[(i + 1) % len(pts2)][1] - pts2[(i + 1) % len(pts2)][0] * pts2[i][1] for i in range(len(pts2)))
        if area < 0:
            pts2.reverse()
        n = len(pts2)
        pts = [(p[0], p[1], z0) for p in pts2] + [(p[0], p[1], z1) for p in pts2]
        faces, cols = [], []
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
            cols.append(c)
        tri = mgeom.tessellate_polygon([[Vector((p[0], p[1], 0)) for p in pts2]])
        for t in tri:
            faces.append((n + t[0], n + t[1], n + t[2]))
            cols.append(top or c)
            faces.append((t[2], t[1], t[0]))
            cols.append(c)
        self._add(pts, faces, cols)
        return self

    def ribbon(self, pts2, width, z0, z1, c, top=None):
        """Flat road/lane ribbon along a polyline (mitred joints), z0..z1 thick."""
        n = len(pts2)
        left, right = [], []
        for i in range(n):
            p = Vector((pts2[i][0], pts2[i][1], 0))
            if i == 0:
                d = Vector((pts2[1][0], pts2[1][1], 0)) - p
                nrm = Vector((-d.y, d.x, 0)).normalized()
                k = 1.0
            elif i == n - 1:
                d = p - Vector((pts2[i - 1][0], pts2[i - 1][1], 0))
                nrm = Vector((-d.y, d.x, 0)).normalized()
                k = 1.0
            else:
                d1 = (p - Vector((pts2[i - 1][0], pts2[i - 1][1], 0))).normalized()
                d2 = (Vector((pts2[i + 1][0], pts2[i + 1][1], 0)) - p).normalized()
                n1, n2 = Vector((-d1.y, d1.x, 0)), Vector((-d2.y, d2.x, 0))
                nrm = (n1 + n2).normalized()
                k = 1.0 / max(0.5, nrm.dot(n1))
            left.append(p + nrm * (width / 2) * k)
            right.append(p - nrm * (width / 2) * k)
        pts = [(q.x, q.y, z0) for q in left] + [(q.x, q.y, z0) for q in right] + [(q.x, q.y, z1) for q in left] + [(q.x, q.y, z1) for q in right]
        faces, cols = [], []
        for i in range(n - 1):
            L0, L1, R0, R1 = i, i + 1, n + i, n + i + 1
            TL0, TL1, TR0, TR1 = 2 * n + i, 2 * n + i + 1, 3 * n + i, 3 * n + i + 1
            faces += [(TL0, TL1, TR1, TR0), (L0, R0, R1, L1), (L0, L1, TL1, TL0), (R1, R0, TR0, TR1)]
            cols += [top or c, c, c, c]
        faces += [(0, 2 * n, 3 * n, n), (n - 1, 2 * n - 1, 4 * n - 1, 3 * n - 1)]
        cols += [c, c]
        # orient: tops up
        fixed = []
        for fc in faces:
            a, b, c3 = (Vector(pts[i]) for i in fc[:3])
            fixed.append(fc)
        self._add(pts, self._orient(pts, faces, Vector((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts), (z0 + z1) / 2 - 0.0))), cols)
        return self


    def slab(self, x0, y0, x1, y1, z0, z1, c, cell=None, top=None, checker=None, sides=True):
        """Ground slab with an optionally tessellated top (so vertex AO has something to bake into)."""
        top = top or c
        if sides:
            for pts in (
                [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
                [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
                [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
                [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            ):
                self._add(pts, [(0, 1, 2, 3)], [c])
        nx = max(1, int(round((x1 - x0) / cell))) if cell else 1
        ny = max(1, int(round((y1 - y0) / cell))) if cell else 1
        for i in range(nx):
            for j in range(ny):
                xa, xb = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
                ya, yb = y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny
                col = checker[(i + j) % len(checker)] if checker else top
                self._add([(xa, ya, z1), (xb, ya, z1), (xb, yb, z1), (xa, yb, z1)], [(0, 1, 2, 3)], [col])
        return self

    # -- finish
    def empty(self):
        return not self.f

    def build(self, mats, collection):
        if not self.f:
            return None
        me = bpy.data.meshes.new('geo_' + self.name)  # distinct from the node name: GLTFLoader would otherwise suffix the node with _1
        piv = self.pivot
        verts = [(x - piv.x, y - piv.y, z - piv.z) for (x, y, z) in self.v]
        me.from_pydata(verts, [], self.f)
        me.update()
        uv = me.uv_layers.new(name='UVMap')
        data = []
        for fc, uvs in zip(self.f, self.uv):
            data.extend(uvs)
        uv.data.foreach_set('uv', [x for p in data for x in p])
        me.polygons.foreach_set('use_smooth', self.smooth)
        me.materials.append(mats[self.mat])
        if self.outline > 0:
            me.materials.append(mats['outline'])
        ob = bpy.data.objects.new(self.name, me)
        ob.location = piv
        collection.objects.link(ob)
        for k, v in self.extras.items():
            ob[k] = v
        if self.outline > 0:
            bpy.context.view_layer.objects.active = ob
            mod = ob.modifiers.new('Outline', 'SOLIDIFY')
            mod.thickness = self.outline
            mod.offset = 1.0
            mod.use_flip_normals = True
            mod.use_rim = False
            mod.use_even_offset = False
            mod.material_offset = 1
            bpy.context.view_layer.update()
            for o in bpy.context.selected_objects:
                o.select_set(False)
            ob.select_set(True)
            bpy.ops.object.modifier_apply(modifier=mod.name)
            ob.select_set(False)
        return ob


class Kit:
    """Collection of MB objects for the scene, addressed by name."""

    def __init__(self):
        self.mbs = {}
        self.markers = []  # dicts: name, loc, yaw (facing in degrees), kind, extras
        self.paths = {}  # name -> list of (x, y, z)

    def mb(self, name, **kw):
        if name not in self.mbs:
            self.mbs[name] = MB(name, **kw)
        return self.mbs[name]

    # markers --------------------------------------------------------------
    def spot(self, name, loc, face=None, **extras):
        """Interaction point. `face` is a compass-ish facing in degrees: 0 = +Y (north), 90 = -X (west)? No:
        degrees counter-clockwise from +Y seen from above, i.e. 0 north, 90 west, 180 south, 270 east."""
        self.markers.append({'name': name, 'loc': tuple(loc), 'face': face, 'extras': extras})

    def path(self, name, pts):
        self.paths[name] = [tuple(p) for p in pts]


def face_deg_to_vec(deg):
    a = math.radians(deg)
    return (-math.sin(a), math.cos(a))


# ----------------------------------------------------------------------------- scene setup
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 1.0
    return sc


def get_collection(name):
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def bezier_points(p0, p1, p2, n=10):
    """Quadratic bezier, inclusive of end points."""
    out = []
    for i in range(n + 1):
        t = i / n
        a = (1 - t) ** 2
        b = 2 * (1 - t) * t
        c = t * t
        out.append(tuple(a * p0[k] + b * p1[k] + c * p2[k] for k in range(len(p0))))
    return out


def resample(pts, step):
    """Resample a polyline at roughly uniform arc length."""
    pts = [Vector(p) for p in pts]
    total = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
    n = max(2, int(math.ceil(total / step)) + 1)
    out = []
    seg = 0
    acc = 0.0
    segs = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
    for k in range(n):
        d = total * k / (n - 1)
        while seg < len(segs) - 1 and acc + segs[seg] < d:
            acc += segs[seg]
            seg += 1
        t = 0 if segs[seg] == 0 else (d - acc) / segs[seg]
        out.append(tuple(pts[seg].lerp(pts[seg + 1], min(1, max(0, t)))))
    return out


def fillet(pts, r, n=8):
    """Round the interior corners of a polyline with quadratic beziers of radius ~r."""
    pts = [Vector(p) for p in pts]
    out = [tuple(pts[0])]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        da, dc = (a - b), (c - b)
        ra = min(r, da.length * 0.5)
        rc = min(r, dc.length * 0.5)
        rr = min(ra, rc)
        p0 = b + da.normalized() * rr
        p2 = b + dc.normalized() * rr
        for q in bezier_points(tuple(p0), tuple(b), tuple(p2), n):
            out.append(q)
    out.append(tuple(pts[-1]))
    return out
