"""Chibi character kit: skeleton, skinned body, face patch, hair / top / bottom / accessory parts, hero parts, hand props.

World: metres, Blender Z up, the character faces -Y (glTF +Z after export), right side is -X, left side is +X.
2.5 heads tall: 1.2 m total, head 0.48 m, mitten hands, short legs (plan 2.4).
Every part is one Blender object, UV-mapped onto the shared character atlas (char_atlas.py) by CHANNEL cells, and
skinned to the one shared armature with procedural, position-based weights (smooth blends at shoulders, elbows,
hips, knees and the neck; no auto-weights, so results are deterministic).
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import char_atlas as CA  # noqa: E402
from common import MB, _lin  # noqa: E402

V = Vector
HEAD_H = 0.48
TOTAL_H = 1.2

# ----------------------------------------------------------------------------- skeleton
# name: (parent, head, tail). Right side is -X.
def _side(name, parent_r, parent_l, head, tail):
    out = {}
    for s, sx, par in (('R', -1, parent_r), ('L', 1, parent_l)):
        out[f'{name}_{s}'] = (par.replace('@', s) if par else None, (head[0] * sx, head[1], head[2]), (tail[0] * sx, tail[1], tail[2]))
    return out


ARM_DIR = V((math.sin(math.radians(24)), 0.0, -math.cos(math.radians(24))))
SHOULDER = V((0.20, 0.0, 0.635))
ELBOW = SHOULDER + ARM_DIR * 0.165
WRIST = ELBOW + ARM_DIR * 0.155
HAND_END = WRIST + ARM_DIR * 0.11

BONES = {'root': (None, (0, 0, 0), (0, 0, 0.1)),
         'hips': ('root', (0, 0, 0.36), (0, 0, 0.43)),
         'spine': ('hips', (0, 0, 0.43), (0, 0, 0.55)),
         'chest': ('spine', (0, 0, 0.55), (0, 0, 0.69)),
         'neck': ('chest', (0, 0, 0.69), (0, 0, 0.74)),
         'head': ('neck', (0, 0, 0.74), (0, 0, 1.2))}
BONES.update(_side('upper_arm', 'chest', 'chest', tuple(SHOULDER), tuple(ELBOW)))
BONES.update(_side('forearm', 'upper_arm_@', 'upper_arm_@', tuple(ELBOW), tuple(WRIST)))
BONES.update(_side('hand', 'forearm_@', 'forearm_@', tuple(WRIST), tuple(HAND_END)))
BONES.update(_side('thigh', 'hips', 'hips', (0.085, 0, 0.36), (0.085, 0, 0.205)))
BONES.update(_side('shin', 'thigh_@', 'thigh_@', (0.085, 0, 0.205), (0.085, 0, 0.075)))
BONES.update(_side('foot', 'shin_@', 'shin_@', (0.085, 0, 0.075), (0.085, -0.12, 0.03)))
# attachment sockets (non-deforming): hands, head, back
BONES['socket_hand_R'] = ('hand_R', tuple(V((-WRIST.x, 0, WRIST.z)) + V((-ARM_DIR.x, 0, ARM_DIR.z)) * 0.07), tuple(V((-WRIST.x, 0, WRIST.z)) + V((-ARM_DIR.x, 0, ARM_DIR.z)) * 0.12))
BONES['socket_hand_L'] = ('hand_L', tuple(WRIST + ARM_DIR * 0.07), tuple(WRIST + ARM_DIR * 0.12))
BONES['socket_head'] = ('head', (0, 0, 1.2), (0, 0, 1.28))
BONES['socket_back'] = ('chest', (0, 0.16, 0.58), (0, 0.22, 0.58))
DEFORM = [b for b in BONES if not b.startswith('socket_') and b != 'root']


def make_armature(name='Armature'):
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, (par, h, t) in BONES.items():
        b = arm.edit_bones.new(n)
        b.head, b.tail = V(h), V(t)
        b.roll = 0.0
        eb[n] = b
    for n, (par, h, t) in BONES.items():
        if par:
            eb[n].parent = eb[par]
            eb[n].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type = 'OCTAHEDRAL'
    for n in BONES:
        arm.bones[n].use_deform = n in DEFORM
    ob['armature'] = 'shared chibi rig'
    return ob


# ----------------------------------------------------------------------------- weights
def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def _chain(p, bones, joints):
    """Blend along a chain: joints = [(J, d, halfwidth)] between consecutive bones; returns {bone: w}."""
    s = [smooth(0.5 + (V(p) - J).dot(d) / (2 * hw)) for (J, d, hw) in joints]
    w = {bones[0]: 1.0 - s[0]}
    for i in range(1, len(bones) - 1):
        w[bones[i]] = s[i - 1] * (1.0 - s[i])
    w[bones[-1]] = s[-1]
    return w


UP, DOWN = V((0, 0, 1)), V((0, 0, -1))


def weights_for(region, p):
    """Skin weights for a point of `region`: head, torso, arm_R/L, hand_R/L, leg_R/L, foot_R/L, hips, chest."""
    if region == 'head':
        return {'head': 1.0}
    if region == 'torso':  # hips | spine | chest | neck | head along z
        return _chain(p, ['hips', 'spine', 'chest', 'neck', 'head'], [(V((0, 0, 0.43)), UP, 0.07), (V((0, 0, 0.55)), UP, 0.07), (V((0, 0, 0.69)), UP, 0.05), (V((0, 0, 0.74)), UP, 0.04)])
    if region == 'hips':
        return {'hips': 1.0}
    if region == 'chest':
        return {'chest': 1.0}
    if region.startswith('arm_') or region.startswith('hand_'):
        s = region[-1]
        sx = -1 if s == 'R' else 1
        d = V((ARM_DIR.x * sx, 0, ARM_DIR.z))
        sh, el, wr = V((SHOULDER.x * sx, 0, SHOULDER.z)), V((ELBOW.x * sx, 0, ELBOW.z)), V((WRIST.x * sx, 0, WRIST.z))
        if region.startswith('hand_'):
            return {f'hand_{s}': 1.0}
        return _chain(p, ['chest', f'upper_arm_{s}', f'forearm_{s}', f'hand_{s}'], [(sh, d, 0.05), (el, d, 0.07), (wr, d, 0.045)])
    if region.startswith('leg_'):
        s = region[-1]
        sx = -1 if s == 'R' else 1
        x = 0.085 * sx
        return _chain(p, ['hips', f'thigh_{s}', f'shin_{s}', f'foot_{s}'], [(V((x, 0, 0.36)), DOWN, 0.045), (V((x, 0, 0.205)), DOWN, 0.07), (V((x, 0, 0.075)), DOWN, 0.03)])
    if region.startswith('foot_'):
        return {f'foot_{region[-1]}': 1.0}
    if region == 'skirt':  # hips with thigh influence toward the hem
        s = 0.6 * smooth((0.42 - p[2]) / 0.16)
        sl = smooth(0.5 + p[0] / 0.12)
        return {'hips': 1.0 - s, 'thigh_L': s * sl, 'thigh_R': s * (1.0 - sl)}
    raise KeyError(region)


# ----------------------------------------------------------------------------- mesh builder
class CMB(MB):
    """MB whose colour specs are character-atlas swatches: 'CH_TOP.main', 'jade:3', 'skin_tan:3' or a dict with uv."""

    def _spec_uv(self, spec):
        if isinstance(spec, dict):
            return None
        if spec.startswith('CH_'):
            ch, key = spec.split('.')
            return CA.swatch_uv(*CA.channel_cell(ch, key))
        return CA.swatch_uv(*CA.swatch_cell(spec))

    cur_region = 'head'

    def _add(self, pts, faces, cols, smooth=False):
        base = len(self.v)
        T = self.T
        if not hasattr(self, 'vregion'):
            self.vregion = []
        for p in pts:
            self.v.append(tuple(T @ V(p)))
            self.vregion.append(self.cur_region)
        for fc, cl in zip(faces, cols):
            self.f.append(tuple(base + i for i in fc))
            if isinstance(cl, dict):
                u0, v0, u1, v1 = cl['rect']
                self.uv.append(cl.get('uv', [(u0, v0), (u1, v0), (u1, v1), (u0, v1)][:len(fc)]))
            else:
                self.uv.append([self._spec_uv(cl)] * len(fc))
            self.smooth.append(smooth)


def tube(mb, p0, p1, prof, seg, col, smooth_=True, skip=None, caps=(True, True), shift=None, frame_x=None):
    """Ring tube from p0 to p1. prof = [(t, rx, ry)] with t in 0..1; rx along `frame_x` (default world X), ry the other axis."""
    a, b = V(p0), V(p1)
    d = (b - a)
    L = d.length
    d = d / L
    ux = V(frame_x) if frame_x else V((1, 0, 0))
    u = (ux - d * ux.dot(d))
    if u.length < 1e-6:
        u = V((0, 1, 0)) - d * d.y
    u.normalize()
    w = d.cross(u)
    rings = []
    pts = []
    for (t, rx, ry) in prof:
        c = a + d * (t * L) + (V(shift(t)) if shift else V((0, 0, 0)))
        ring = []
        for k in range(seg):
            ang = 2 * math.pi * k / seg
            ring.append(len(pts))
            pts.append(tuple(c + u * (rx * math.cos(ang)) + w * (ry * math.sin(ang))))
        rings.append(ring)
    faces, cols = [], []
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for k in range(seg):
            k2 = (k + 1) % seg
            f = (A[k], A[k2], B[k2], B[k])
            if skip:
                cen = sum((V(pts[j]) for j in f), V()) / 4
                if skip(cen):
                    continue
            faces.append(f)
            cols.append(col)
    if caps[0]:
        c = len(pts)
        pts.append(tuple(a + (V(shift(prof[0][0])) if shift else V()) + d * (prof[0][0] * L - 0.0)))
        for k in range(seg):
            f = (rings[0][(k + 1) % seg], rings[0][k], c)
            if skip and skip(sum((V(pts[j]) for j in f), V()) / 3):
                continue
            faces.append(f)
            cols.append(col)
    if caps[1]:
        c = len(pts)
        pts.append(tuple(a + (V(shift(prof[-1][0])) if shift else V()) + d * (prof[-1][0] * L)))
        for k in range(seg):
            f = (rings[-1][k], rings[-1][(k + 1) % seg], c)
            if skip and skip(sum((V(pts[j]) for j in f), V()) / 3):
                continue
            faces.append(f)
            cols.append(col)
    mb._add(pts, faces, cols, smooth_)
    return mb


def blob(mb, c, rx, ry, rz, col, seg=7, rings=4, smooth_=True, yaw=0.0):
    """Ellipsoid (lathe about Z) centred on c."""
    mb.push(c, yaw)
    mb.sphere(1.0, col, at=(0, 0, 0), seg=seg, rings=rings, scale=(rx, ry, rz)) if False else None
    prof = [(0, -1)]
    for i in range(1, rings):
        a = -math.pi / 2 + math.pi * i / rings
        prof.append((math.cos(a), math.sin(a)))
    prof.append((0, 1))
    mb.lathe(prof, col, seg, (0, 0, 0), smooth_, (rx, ry, rz))
    mb.pop()
    return mb


# ----------------------------------------------------------------------------- body
SEG_B = 8   # head, torso
SEG_L = 6   # limbs


def head_profile(inflate=0.0, z0=0.72, z1=1.2):
    """Egg-shaped head: (z, rx) pairs; ry = 0.9 rx."""
    zs = [(0.72, 0.075), (0.745, 0.15), (0.79, 0.222), (0.87, 0.258), (0.96, 0.268), (1.04, 0.258), (1.115, 0.222), (1.17, 0.15), (1.2, 0.05)]
    return [(z, r + (inflate if 0.74 < z < 1.19 else 0.0)) for (z, r) in zs]


def build_head(mb, col='CH_SKIN.base', inflate=0.0, shift=None, skip=None, ry_k=0.9, zmin=None, caps=(True, True)):
    prof = head_profile(inflate)
    if zmin is not None:
        prof = [(z, r) for (z, r) in prof if z >= zmin]
    z0, z1 = prof[0][0], prof[-1][0]
    p = [((z - z0) / (z1 - z0), r, r * ry_k) for (z, r) in prof]
    tube(mb, (0, 0, z0), (0, 0, z1), p, SEG_B, col, True, skip, caps, shift)
    return mb


def build_body(mb):
    """Head, ears, neck+torso, arms, hands, legs and shoes in the A-pose rest position. Returns {region: [faces range]} not needed."""
    parts = {}

    def mark(region, fn):
        n0 = len(mb.f)
        mb.cur_region = region
        fn()
        parts[region] = (n0, len(mb.f))

    mb.cur_region = 'head'
    mark('head', lambda: build_head(mb))
    mark('head', lambda: [blob(mb, (sx * 0.262, 0.0, 0.955), 0.04, 0.05, 0.065, 'CH_SKIN.ear', 5, 3) for sx in (-1, 1)])
    # neck + torso as one tube (smooth chibi body)
    tprof = [(0.31, 0.07, 0.06), (0.335, 0.14, 0.11), (0.40, 0.17, 0.125), (0.50, 0.178, 0.13), (0.60, 0.172, 0.125), (0.665, 0.12, 0.095), (0.70, 0.062, 0.055), (0.745, 0.06, 0.055)]
    z0, z1 = tprof[0][0], tprof[-1][0]
    mark('torso', lambda: tube(mb, (0, 0, z0), (0, 0, z1), [((z - z0) / (z1 - z0), rx, ry) for (z, rx, ry) in tprof], SEG_B, 'CH_SKIN.base'))
    for s, sx in (('R', -1), ('L', 1)):
        sh, el, wr = V((SHOULDER.x * sx, 0, SHOULDER.z)), V((ELBOW.x * sx, 0, ELBOW.z)), V((WRIST.x * sx, 0, WRIST.z))
        mark(f'arm_{s}', lambda sh=sh, wr=wr: tube(mb, sh, wr, [(0, 0.05, 0.05), (0.1, 0.057, 0.057), (0.5, 0.05, 0.05), (0.62, 0.05, 0.05), (1.0, 0.043, 0.043)], SEG_L, 'CH_SKIN.base'))
        hc = wr + V((ARM_DIR.x * sx, 0, ARM_DIR.z)) * 0.055
        mark(f'hand_{s}', lambda hc=hc: blob(mb, tuple(hc), 0.07, 0.065, 0.075, 'CH_SKIN.base', SEG_L + 1, 4))
        x = 0.085 * sx
        mark(f'leg_{s}', lambda x=x: tube(mb, (x, 0, 0.375), (x, 0, 0.085), [(0, 0.085, 0.085), (0.12, 0.08, 0.08), (0.45, 0.07, 0.07), (0.6, 0.066, 0.066), (1.0, 0.058, 0.058)], SEG_L, 'CH_SKIN.base'))
        mark(f'foot_{s}', lambda x=x: mb.bbox(x - 0.062, -0.155, 0.0, x + 0.062, 0.05, 0.085, 'CH_SHOE.main', bevel=0.03, bottom='CH_SHOE.sole', side='CH_SHOE.main'))
    return parts


def build_face(mb):
    """Curved patch in front of the face, 4 x 3 quads, with UVs of the default face cell ('neutral')."""
    u0, v0, u1, v1 = CA.face_rect_uv('neutral')
    cols_, rows_ = 8, 3
    xs = [-0.2 + 0.40 * i / cols_ for i in range(cols_ + 1)]
    zs = [0.865 + 0.21 * j / rows_ for j in range(rows_ + 1)]
    pts = []
    uvs = []
    for j, z in enumerate(zs):
        for i, x in enumerate(xs):
            # head cross-section at z: rx from the profile (interpolated), ry = 0.9 rx; sit 5 mm outside
            rx = _head_r(z) + 0.006
            ry = rx * 0.9
            ang = math.asin(max(-1, min(1, x / rx)))
            pts.append((rx * math.sin(ang), -ry * math.cos(ang), z))
            uvs.append((u0 + (u1 - u0) * i / cols_, v0 + (v1 - v0) * j / rows_))
    faces, fuv = [], []
    for j in range(rows_):
        for i in range(cols_):
            a = j * (cols_ + 1) + i
            f = (a, a + 1, a + cols_ + 2, a + cols_ + 1)
            faces.append(f)
            fuv.append([uvs[k] for k in f])
    base = len(mb.v)
    mb.v.extend(pts)
    for f, uv in zip(faces, fuv):
        mb.f.append(tuple(base + k for k in f))
        mb.uv.append(uv)
        mb.smooth.append(True)
    return mb


def _head_r(z):
    prof = head_profile()
    for (za, ra), (zb, rb) in zip(prof, prof[1:]):
        if za <= z <= zb:
            return ra + (rb - ra) * (z - za) / (zb - za)
    return prof[-1][1]


# ----------------------------------------------------------------------------- hair (rigid on the head)
def _front(c):
    return c.y < -0.10 and c.z < 1.07


def hair_part(mb, style):
    """Build one hair style into mb (channel CH_HAIR)."""
    B, Lt, D = 'CH_HAIR.base', 'CH_HAIR.light', 'CH_HAIR.dark'
    if style == 'crop':  # short neat cap with a fringe
        build_head(mb, B, 0.014, shift=lambda t: (0, 0.0, 0), skip=lambda c: c.z < 1.0 or (c.y < -0.06 and c.z < 1.07), zmin=0.95, caps=(False, True))
    elif style == 'sidepart':  # neat short cut with a swept tuft
        build_head(mb, B, 0.014, skip=lambda c: c.z < 1.0 or (c.y < -0.06 and c.z < 1.07), zmin=0.95, caps=(False, True))
        mb.bbox(-0.215, -0.23, 1.02, -0.16, -0.12, 1.1, B, bevel=0.015)
    elif style == 'buzz':
        build_head(mb, B, 0.007, skip=lambda c: c.z < 1.02 or (c.y < -0.05 and c.z < 1.1), zmin=0.95, caps=(False, True))
    elif style == 'bob':
        build_head(mb, B, 0.02, shift=lambda t: (0, 0.012, 0), skip=lambda c: (c.y < -0.08 and c.z < 1.07) or c.z < 0.83, zmin=0.8, caps=(False, True))
    elif style == 'long':
        build_head(mb, B, 0.02, shift=lambda t: (0, 0.02, 0), skip=lambda c: (c.y < -0.08 and c.z < 1.07) or c.z < 0.66, zmin=0.66 if False else 0.8, caps=(False, True))
        tube(mb, (0, 0.12, 0.82), (0, 0.15, 0.58), [(0, 0.22, 0.09), (0.5, 0.235, 0.09), (1, 0.19, 0.07)], SEG_L + 2, B, True, None, (False, True))
    elif style == 'ponytail':
        build_head(mb, B, 0.014, skip=lambda c: c.z < 1.0 or (c.y < -0.06 and c.z < 1.07), zmin=0.95, caps=(False, True))
        blob(mb, (0, 0.235, 1.12), 0.055, 0.05, 0.05, D, 6, 3)
        tube(mb, (0, 0.26, 1.1), (0, 0.33, 0.8), [(0, 0.06, 0.05), (0.4, 0.075, 0.06), (1, 0.03, 0.03)], SEG_L, B, True)
    elif style == 'bun':  # high bun (used by Anh with the headscarf)
        build_head(mb, B, 0.014, skip=lambda c: c.z < 0.99 or (c.y < -0.06 and c.z < 1.07), zmin=0.95, caps=(False, True))
        blob(mb, (0, 0.08, 1.285), 0.115, 0.115, 0.1, B, 7, 4)
        blob(mb, (0, 0.08, 1.37), 0.06, 0.06, 0.04, Lt, 6, 3)
    elif style == 'curly':  # big soft curls
        for (x, y, z, r) in ((0, 0.0, 1.17, 0.19), (-0.15, 0.0, 1.09, 0.13), (0.15, 0.0, 1.09, 0.13), (0, 0.13, 1.02, 0.16), (-0.12, 0.12, 0.93, 0.1), (0.12, 0.12, 0.93, 0.1), (-0.09, -0.15, 1.16, 0.09), (0.09, -0.15, 1.16, 0.09)):
            blob(mb, (x, y, z), r, r, r * 0.95, B if (x + y) % 0.2 > 0.1 else Lt, 6, 3)
    elif style == 'curly_short':  # Son (v6 9): the hat-safe part: tapered cap, a ring of curls at the hairline, nape and sides
        build_head(mb, B, 0.014, skip=lambda c: c.z < 1.0 or (c.y < -0.06 and c.z < 1.07) or (abs(c.x) > 0.2 and c.z < 1.04), zmin=0.95, caps=(False, True))
        rng = random.Random(1995)
        pattern = (B, Lt, B, D, Lt, B, Lt, D)
        n = 11  # ring just above the hat rim line, back and sides only (the front stays free for the fringe or a cap brim)
        for k in range(n):
            th = math.radians(-100 + 380 * k / n)  # from the right side, round the back, to the left side
            x, y = math.sin(th), math.cos(th)
            if y < -0.35:
                continue
            r = rng.uniform(0.034, 0.042)
            blob(mb, (x * 0.262, y * 0.236, 1.0 + (0.012 if k % 2 else 0.0)), r, r, r * 0.9, pattern[k % len(pattern)], 5, 3)
    elif style == 'curly_short_top':  # Son: the crown curls; hidden by the app under any hat (character.ts hides this part)
        rng = random.Random(1994)
        golden = math.pi * (3.0 - math.sqrt(5.0))
        n = 150
        pattern = (B, Lt, B, D, Lt, B, Lt, D)
        placed = 0
        for i in range(n):
            zz = 1.0 - 2.0 * (i + 0.5) / n
            rr = math.sqrt(max(0.0, 1.0 - zz * zz))
            th = golden * i
            ux, uy = math.cos(th) * rr, math.sin(th) * rr
            c = V((ux * 0.285, uy * 0.262, 0.99 + zz * 0.255))
            if c.z < 1.06 or (c.y < -0.10 and c.z < 1.10):
                continue
            if placed >= 31:
                break
            r = rng.uniform(0.032, 0.048)
            out = rng.uniform(0.004, 0.02)
            d = V((ux, uy, zz)).normalized()
            blob(mb, (c.x + d.x * out, c.y + d.y * out, c.z + d.z * out), r, r, r * 0.9, pattern[placed % len(pattern)], 5, 3)
            placed += 1
    elif style == 'curly_short_fringe':  # Son: the fringe along the front hairline; hidden under the front cap only
        rng = random.Random(1996)
        pattern = (B, Lt, B, D, Lt, B, Lt, D)
        for k, fx in enumerate((-0.15, -0.075, 0.0, 0.075, 0.15)):
            r = rng.uniform(0.034, 0.044)
            blob(mb, (fx, -0.225 - 0.02, 1.105 + (0.012 if k % 2 else 0.0)), r, r, r * 0.9, pattern[(k * 3) % len(pattern)], 5, 3)
    elif style == 'topknot_short':  # dad-cut with a small upsweep
        build_head(mb, B, 0.016, skip=lambda c: c.z < 1.0 or (c.y < -0.06 and c.z < 1.07), zmin=0.95, caps=(False, True))
    elif style == 'bald_gray':  # thin grey rim of hair at the sides and back (grandparents)
        build_head(mb, B, 0.012, skip=lambda c: c.z > 1.03 or c.z < 0.9 or c.y < -0.04, zmin=0.88, caps=(False, False))
    else:
        raise KeyError(style)
    return mb


HAIR_STYLES = ['crop', 'sidepart', 'buzz', 'bob', 'long', 'ponytail', 'bun', 'curly', 'curly_short', 'curly_short_top', 'curly_short_fringe', 'topknot_short', 'bald_gray']


# ----------------------------------------------------------------------------- tops, bottoms
def _torso_shell(mb, col, inflate=0.017, z_lo=0.33, z_hi=0.70, hem=None, neck=0.0, accent=None):
    mb.cur_region = 'torso'
    prof = [(0.31, 0.075, 0.065), (0.335, 0.145, 0.115), (0.40, 0.17, 0.125), (0.50, 0.178, 0.13), (0.60, 0.172, 0.125), (0.665, 0.12, 0.095), (0.695, 0.085, 0.075)]
    pts = [(z, rx + inflate, ry + inflate) for (z, rx, ry) in prof if z >= z_lo - 0.03]
    z0, z1 = pts[0][0], pts[-1][0]
    tube(mb, (0, 0, z0), (0, 0, z1), [((z - z0) / (z1 - z0), rx, ry) for (z, rx, ry) in pts], SEG_B, col, True, None, (False, False))


def _sleeve(mb, side, col, length=0.5, r=0.062, cuff=None):
    sx = -1 if side == 'R' else 1
    prev_region = mb.cur_region
    mb.cur_region = f'arm_{side}'
    sh = V((SHOULDER.x * sx, 0, SHOULDER.z + 0.005))
    wr = V((WRIST.x * sx, 0, WRIST.z))
    d = (wr - sh)
    end = sh + d * length
    tube(mb, sh - d * 0.02, end, [(0, r, r), (0.15, r + 0.008, r + 0.008), (0.85, r, r), (1.0, r - 0.003, r - 0.003)], SEG_L, col, True, None, (False, False))
    if cuff:
        tube(mb, end - d * 0.08, end + d * 0.005, [(0, r + 0.004, r + 0.004), (1, r + 0.004, r + 0.004)], SEG_L, cuff, True, None, (False, False))
    mb.cur_region = prev_region


def top_part(mb, style):
    mb.cur_region = 'torso'
    M, T, S, A = 'CH_TOP.main', 'CH_TOP.trim', 'CH_TOP.shade', 'CH_TOP.accent'
    if style == 'tshirt':
        _torso_shell(mb, M)
        for s in 'RL':
            _sleeve(mb, s, M, 0.42, 0.064)
    elif style == 'longsleeve':
        _torso_shell(mb, M)
        for s in 'RL':
            _sleeve(mb, s, M, 0.9, 0.06, cuff=T)
    elif style == 'hoodie':
        _torso_shell(mb, M, 0.02)
        for s in 'RL':
            _sleeve(mb, s, M, 0.92, 0.066, cuff=S)
        blob(mb, (0, 0.11, 0.7), 0.15, 0.09, 0.07, M, 7, 3)  # hood bunched behind the neck
        mb.bbox(-0.09, -0.17, 0.36, 0.09, -0.12, 0.47, S, bevel=0.025)  # kangaroo pocket
    elif style == 'polo':
        _torso_shell(mb, M)
        for s in 'RL':
            _sleeve(mb, s, M, 0.42, 0.064, cuff=T)
        tube(mb, (0, 0, 0.675), (0, 0, 0.705), [(0, 0.1, 0.085), (1, 0.085, 0.075)], SEG_B, T, True, None, (False, False))  # collar
        mb.bbox(-0.012, -0.125, 0.55, 0.012, -0.112, 0.665, S)  # placket
    elif style == 'tank':
        _torso_shell(mb, M, 0.013, z_hi=0.66)
        mb.cur_region = 'torso'
        for sx in (-1, 1):
            mb.bbox(sx * 0.1 - 0.025, -0.1, 0.62, sx * 0.1 + 0.025, 0.1, 0.72, M, bevel=0.01)  # straps
    elif style == 'scrubs':  # V-neck tunic with a chest pocket
        _torso_shell(mb, M, 0.016)
        for s in 'RL':
            _sleeve(mb, s, M, 0.4, 0.066)
        mb.bbox(0.04, -0.148, 0.47, 0.11, -0.128, 0.54, S, bevel=0.01)
        mb.poly([(-0.045, -0.126, 0.69), (0.045, -0.126, 0.69), (0.0, -0.138, 0.6)], T)
    elif style == 'jacket':  # open work jacket with a contrasting liner at the front
        _torso_shell(mb, M, 0.022)
        for s in 'RL':
            _sleeve(mb, s, M, 0.93, 0.068, cuff=S)
        mb.bbox(-0.04, -0.152, 0.36, 0.04, -0.14, 0.69, T, bevel=0.008)
    elif style == 'rolled':  # work shirt, sleeves rolled to the elbow with a folded cuff
        _torso_shell(mb, M)
        for s in 'RL':
            _sleeve(mb, s, M, 0.5, 0.064, cuff=T)
        tube(mb, (0, 0, 0.675), (0, 0, 0.705), [(0, 0.1, 0.085), (1, 0.085, 0.075)], SEG_B, T, True, None, (False, False))
        mb.bbox(-0.012, -0.125, 0.5, 0.012, -0.112, 0.665, S)
    elif style == 'blouse':  # soft long-line blouse, slightly longer hem
        _torso_shell(mb, M, 0.015, z_lo=0.3)
        for s in 'RL':
            _sleeve(mb, s, M, 0.55, 0.066)
        tube(mb, (0, 0, 0.675), (0, 0, 0.7), [(0, 0.115, 0.09), (1, 0.09, 0.078)], SEG_B, T, True, None, (False, False))
    else:
        raise KeyError(style)
    return mb


TOP_STYLES = ['tshirt', 'longsleeve', 'hoodie', 'polo', 'tank', 'scrubs', 'jacket', 'blouse', 'rolled']


def _leg_tube(mb, side, col, z_top, z_bot, r_top, r_bot):
    prev_region = mb.cur_region
    mb.cur_region = f'leg_{side}'
    x = 0.085 * (-1 if side == 'R' else 1)
    tube(mb, (x, 0, z_top), (x, 0, z_bot), [(0, r_top, r_top), (1, r_bot, r_bot)], SEG_L, col, True, None, (False, False))
    mb.cur_region = prev_region


def bottom_part(mb, style):
    mb.cur_region = 'torso'
    M, T, S = 'CH_BOT.main', 'CH_BOT.trim', 'CH_BOT.shade'
    hip = [(0.31, 0.15, 0.11), (0.35, 0.168, 0.125), (0.395, 0.175, 0.13)]
    def hips(z0=0.31, z1=0.42, infl=0.007):
        tube(mb, (0, 0, z0), (0, 0, z1), [(0, 0.15 + infl, 0.11 + infl), (0.35, 0.168 + infl, 0.125 + infl), (1, 0.178 + infl, 0.13 + infl)], SEG_B, M, True, None, (False, False))
    if style == 'pants':
        hips()
        for s in 'RL':
            _leg_tube(mb, s, M, 0.36, 0.09, 0.093, 0.075)
        mb.bbox(-0.185, -0.14, 0.4, 0.185, 0.14, 0.43, T, bevel=0.01) if False else None
    elif style == 'shorts':
        hips()
        for s in 'RL':
            _leg_tube(mb, s, M, 0.36, 0.2, 0.094, 0.088)
    elif style == 'skirt':
        mb.cur_region = 'skirt'
        tube(mb, (0, 0, 0.43), (0, 0, 0.22), [(0, 0.18, 0.135), (0.4, 0.21, 0.16), (1, 0.265, 0.2)], SEG_B + 2, M, True, None, (False, False))
        tube(mb, (0, 0, 0.225), (0, 0, 0.205), [(0, 0.265, 0.2), (1, 0.265, 0.2)], SEG_B + 2, T, True, None, (False, False))
    elif style == 'cargo':
        hips(infl=0.011)
        for s in 'RL':
            _leg_tube(mb, s, M, 0.36, 0.1, 0.1, 0.092)
            x = 0.085 * (-1 if s == 'R' else 1)
            _leg_tube(mb, s, T, 0.115, 0.085, 0.094, 0.094)  # cuff
            mb.cur_region = f'leg_{s}'
            mb.bbox(x + (0.07 if s == 'L' else -0.115), -0.04, 0.2, x + (0.115 if s == 'L' else -0.07), 0.04, 0.29, S, bevel=0.01)  # pocket
    elif style == 'overalls':  # dungarees: pants + bib and straps in the shade colour
        hips()
        for s in 'RL':
            _leg_tube(mb, s, M, 0.36, 0.09, 0.093, 0.076)
        mb.bbox(-0.1, -0.15, 0.43, 0.1, -0.12, 0.58, S, bevel=0.012)
        for sx in (-1, 1):
            mb.bbox(sx * 0.09 - 0.012, -0.135, 0.58, sx * 0.09 + 0.012, 0.1, 0.7, S)
    else:
        raise KeyError(style)
    return mb


BOTTOM_STYLES = ['pants', 'shorts', 'skirt', 'cargo', 'overalls']
BOTTOM_REGION = {'pants': 'legs', 'shorts': 'legs', 'skirt': 'skirt', 'cargo': 'legs', 'overalls': 'legs'}


# ----------------------------------------------------------------------------- accessories
def acc_part(mb, name):
    mb.cur_region = ACC_REGION[name]
    M, S, Mt, G = 'CH_ACC.main', 'CH_ACC.second', 'CH_ACC.metal', 'CH_ACC.glass'
    if name == 'sunhat':  # wide brim straw hat
        tube(mb, (0, 0, 1.115), (0, 0, 1.2), [(0, 0.285, 0.262), (0.6, 0.3, 0.275), (1.0, 0.2, 0.18)], SEG_B + 2, M, True, None, (False, True))
        tube(mb, (0, 0, 1.115), (0, 0, 1.125), [(0, 0.43, 0.4), (1, 0.43, 0.4)], SEG_B + 4, M, True, None, (True, True))
        tube(mb, (0, 0, 1.125), (0, 0, 1.15), [(0, 0.29, 0.265), (1, 0.29, 0.265)], SEG_B + 2, S, True, None, (False, False))  # band
    elif name == 'cap':  # baseball cap
        build_head(mb, M, 0.018, skip=lambda c: c.z < 1.03, zmin=0.98, caps=(False, True))
        mb.bbox(-0.15, -0.37, 1.06, 0.15, -0.2, 1.09, S, bevel=0.015)
        blob(mb, (0, 0.0, 1.21), 0.03, 0.03, 0.02, S, 5, 2)
    elif name == 'hardhat':  # site hard hat: dome, ridge and short brim
        build_head(mb, M, 0.03, skip=lambda c: c.z < 1.04, zmin=0.98, caps=(False, True))
        tube(mb, (0, 0, 1.035), (0, 0, 1.05), [(0, 0.3, 0.29), (1, 0.3, 0.29)], SEG_B + 2, M, True, None, (True, True))
        mb.bbox(-0.03, -0.2, 1.2, 0.03, 0.2, 1.25, S, bevel=0.01)
    elif name == 'helmet':  # cycling helmet with vents
        build_head(mb, M, 0.03, skip=lambda c: c.z < 1.0 or (c.y < -0.05 and c.z < 1.04), zmin=0.95, caps=(False, True))
        for k in range(3):
            mb.bbox(-0.2 + k * 0.2, -0.2, 1.16, -0.12 + k * 0.2, 0.2, 1.185, S, bevel=0.01)
        mb.bbox(-0.17, -0.27, 1.02, 0.17, -0.235, 1.06, Mt, bevel=0.012)
    elif name == 'glasses':
        for sx in (-1, 1):
            tube(mb, (sx * 0.095, -0.262, 0.99), (sx * 0.095, -0.28, 0.99), [(0, 0.06, 0.055), (1, 0.06, 0.055)], 8, Mt, False, None, (False, False), frame_x=(1, 0, 0))
        mb.bbox(-0.03, -0.285, 0.985, 0.03, -0.272, 0.995, Mt)
        mb.bbox(-0.16, -0.27, 0.985, -0.152, -0.12, 0.995, Mt) if False else None
    elif name == 'backpack':
        mb.bbox(-0.14, 0.12, 0.38, 0.14, 0.27, 0.68, M, bevel=0.04, top=S)
        mb.bbox(-0.1, 0.25, 0.43, 0.1, 0.285, 0.52, S, bevel=0.02)
        for sx in (-1, 1):
            mb.bbox(sx * 0.1 - 0.02, -0.12, 0.43, sx * 0.1 + 0.02, 0.14, 0.7, S, bevel=0.008)
    elif name == 'hivis':  # hi-vis vest: bright shell with two reflective bands
        _torso_shell(mb, M, 0.026, z_lo=0.34, z_hi=0.67)
        for z in (0.45, 0.57):
            tube(mb, (0, 0, z), (0, 0, z + 0.035), [(0, 0.2, 0.152), (1, 0.2, 0.152)], SEG_B, S, False, None, (False, False))
    elif name == 'headscarf':  # tied band with a knot and short tails at the back
        tube(mb, (0, 0, 1.02), (0, 0, 1.115), [(0, 0.268, 0.242), (0.5, 0.275, 0.248), (1, 0.262, 0.236)], SEG_B + 2, M, True, None, (False, False))
        blob(mb, (0, 0.235, 1.07), 0.05, 0.04, 0.045, M, 6, 3)
        for sx in (-1, 1):
            mb.bbox(sx * 0.035 - 0.018, 0.23, 0.97, sx * 0.035 + 0.018, 0.262, 1.06, S, bevel=0.008)
    elif name == 'lanyard':
        tube(mb, (0, -0.12, 0.69), (0, -0.14, 0.52), [(0, 0.1, 0.012), (1, 0.01, 0.01)], 4, M, False, None, (False, False)) if False else None
        mb.bbox(-0.05, -0.15, 0.46, 0.05, -0.138, 0.56, S, bevel=0.01)
        mb.bbox(-0.1, -0.15, 0.55, -0.095, -0.12, 0.7, M)
        mb.bbox(0.095, -0.15, 0.55, 0.1, -0.12, 0.7, M)
    elif name == 'towel':  # kitchen towel over the shoulder
        mb.bbox(0.07, -0.1, 0.5, 0.15, 0.11, 0.7, M, bevel=0.012)
        mb.bbox(0.07, -0.108, 0.46, 0.15, -0.098, 0.6, S)
    else:
        raise KeyError(name)
    return mb


ACC_NAMES = ['sunhat', 'cap', 'hardhat', 'helmet', 'glasses', 'backpack', 'hivis', 'headscarf', 'lanyard', 'towel']
ACC_REGION = {'sunhat': 'head', 'cap': 'head', 'hardhat': 'head', 'helmet': 'head', 'glasses': 'head', 'backpack': 'chest', 'hivis': 'torso', 'headscarf': 'head', 'lanyard': 'chest', 'towel': 'chest'}


def apron_part(mb, kind):
    """Hero aprons. 'anh' = long Saigon-red bib apron to the knees; 'son' = jade / navy bistro waist apron with rolled strap."""
    M, T, S = 'CH_APRON.main', 'CH_APRON.trim', 'CH_APRON.ties'
    mb.cur_region = 'torso'
    if kind == 'anh':
        mb.bbox(-0.11, -0.168, 0.5, 0.11, -0.152, 0.66, M, bevel=0.012)           # bib
        mb.cur_region = 'skirt'
        tube(mb, (0, 0, 0.5), (0, 0, 0.19), [(0, 0.212, 0.168), (0.45, 0.235, 0.19), (1, 0.285, 0.23)], SEG_B + 2, M, True, caps=(False, False))
        mb.bbox(-0.1, -0.235, 0.33, 0.1, -0.215, 0.4, T, bevel=0.01)             # pocket
        mb.cur_region = 'torso'
        for sx in (-1, 1):
            mb.bbox(sx * 0.09 - 0.012, -0.155, 0.66, sx * 0.09 + 0.012, 0.0, 0.7, S)  # neck straps
        tube(mb, (0, 0, 0.45), (0, 0, 0.49), [(0, 0.213, 0.17), (1, 0.213, 0.17)], SEG_B, S, True, None, (False, False))
    else:
        mb.cur_region = 'skirt'
        tube(mb, (0, 0, 0.47), (0, 0, 0.27), [(0, 0.21, 0.168), (0.5, 0.225, 0.182), (1, 0.245, 0.2)], SEG_B + 2, M, True, caps=(False, False))
        mb.cur_region = 'torso'
        tube(mb, (0, 0, 0.45), (0, 0, 0.49), [(0, 0.213, 0.17), (1, 0.213, 0.17)], SEG_B, T, True, None, (False, False))
        mb.cur_region = 'skirt'
        mb.bbox(-0.09, -0.215, 0.31, 0.09, -0.195, 0.39, T, bevel=0.01)
        mb.bbox(-0.16, -0.04, 0.455, -0.1, 0.17, 0.485, S) if False else None
    return mb


# ----------------------------------------------------------------------------- hand props (static, rigid in a socket)
def prop_part(mb, name):
    """Props are authored in armature-aligned space at the right hand grip (-X side); extras give the attach transform."""
    W = 'CH_ACC.main'
    S = 'CH_ACC.second'
    if name == 'tray':
        mb.bbox(-0.2, -0.17, -0.012, 0.2, 0.17, 0.012, 'wood:3', bevel=0.01, top='wood:5')
        mb.bbox(-0.205, -0.175, 0.0, 0.205, -0.165, 0.035, 'wood:2')
        mb.bbox(-0.205, 0.165, 0.0, 0.205, 0.175, 0.035, 'wood:2')
        mb.cyl(0.06, 0.1, 'cream:6', seg=8, at=(-0.07, 0.0, 0.012), r2=0.075, bevel=0.01)
        mb.cyl(0.04, 0.12, 'jade:7', seg=6, at=(0.1, 0.04, 0.012), r2=0.045)
    elif name == 'bag':
        mb.bbox(-0.075, -0.05, -0.15, 0.075, 0.05, 0.05, 'adobe:4', bevel=0.012, top='adobe:3')
        mb.bbox(-0.07, -0.052, 0.04, 0.07, 0.052, 0.075, 'adobe:2', bevel=0.01)
        mb.bbox(-0.03, -0.054, -0.1, 0.03, -0.052, -0.04, 'red:3')
    elif name == 'cup':
        mb.cyl(0.04, 0.12, 'cream:6', seg=8, at=(0, 0, -0.06), r2=0.048, bevel=0.008)
        mb.cyl(0.05, 0.02, 'jade:3', seg=8, at=(0, 0, 0.06), bevel=0.005)
        mb.rod((0.015, 0, 0.07), (0.03, 0, 0.17), 0.01, 'red:3', 4)
    elif name == 'bowl':
        mb.cyl(0.06, 0.07, 'cream:5', seg=8, at=(0, 0, -0.035), r2=0.09, bevel=0.008)
        mb.cyl(0.085, 0.014, 'terra:5', seg=8, at=(0, 0, 0.03))
    elif name == 'chopsticks':
        for k in (-1, 1):
            mb.rod((k * 0.008, 0, -0.1), (k * 0.015, 0, 0.1), 0.007, 'wood:4', 4)
    elif name == 'phone':
        mb.bbox(-0.035, -0.006, -0.065, 0.035, 0.006, 0.065, 'ink:3', bevel=0.006, top='ink:3')
        mb.bbox(-0.03, -0.008, -0.058, 0.03, -0.006, 0.058, 'jade:6')
    elif name == 'spatula':
        mb.rod((0, 0, -0.1), (0, 0, 0.1), 0.012, 'wood:3', 5)
        mb.bbox(-0.04, -0.006, 0.1, 0.04, 0.006, 0.17, 'ink:6', bevel=0.004)
    elif name == 'rag':
        mb.bbox(-0.06, -0.05, -0.012, 0.06, 0.05, 0.012, 'cream:5', bevel=0.008)
    elif name == 'selfiestick':
        mb.rod((0, 0, -0.12), (0, 0, 0.32), 0.01, 'ink:5', 4)
        mb.bbox(-0.035, -0.006, 0.32, 0.035, 0.006, 0.45, 'ink:3', bevel=0.006)
    elif name == 'baguette':
        mb.rod((-0.1, 0, 0), (0.1, 0, 0.0), 0.04, 'adobe:2', 6)
    elif name == 'bell':
        mb.cyl(0.05, 0.04, 'lantern:3', seg=8, at=(0, 0, 0.0), r2=0.025, bevel=0.01)
    elif name == 'bottle':
        mb.cyl(0.032, 0.17, 'jade:3', seg=8, at=(0, 0, -0.04), r2=0.034, bevel=0.006)
        mb.cyl(0.014, 0.08, 'jade:3', seg=6, at=(0, 0, 0.085), r2=0.02)
        mb.cyl(0.017, 0.016, 'lantern:3', seg=6, at=(0, 0, 0.135))
    elif name == 'can':
        mb.cyl(0.033, 0.12, 'cream:6', seg=8, at=(0, 0, -0.03), r2=0.033, bevel=0.004)
        mb.cyl(0.034, 0.03, 'red:4', seg=8, at=(0, 0, -0.03))
    elif name == 'glass_wine':
        mb.cyl(0.035, 0.07, 'cream:7', seg=8, at=(0, 0, 0.03), r2=0.045, bevel=0.004)
        mb.cyl(0.035, 0.03, 'red:3', seg=8, at=(0, 0, 0.02))
        mb.rod((0, 0, -0.1), (0, 0, -0.005), 0.006, 'cream:6', 4)
        mb.cyl(0.04, 0.008, 'cream:6', seg=8, at=(0, 0, -0.1))
    elif name == 'glass_beer':
        mb.cyl(0.04, 0.13, 'cream:7', seg=8, at=(0, 0, -0.05), r2=0.05, bevel=0.006)
        mb.cyl(0.042, 0.1, 'lantern:3', seg=8, at=(0, 0, -0.065), r2=0.048)
        mb.cyl(0.05, 0.02, 'cream:5', seg=8, at=(0, 0, 0.0))
        mb.rod((0.05, 0, -0.08), (0.075, 0, -0.03), 0.009, 'cream:6', 4)
    elif name == 'juice_cup':
        mb.cyl(0.04, 0.12, 'cream:7', seg=8, at=(0, 0, -0.06), r2=0.046, bevel=0.008)
        mb.cyl(0.04, 0.09, 'adobe:3', seg=8, at=(0, 0, -0.075), r2=0.045)
        mb.rod((0.012, 0, 0.0), (0.03, 0, 0.12), 0.007, 'jade:4', 4)
    elif name == 'id_card':
        mb.bbox(-0.05, -0.004, -0.03, 0.05, 0.004, 0.03, 'cream:6', bevel=0.004, top='cream:6')
        mb.bbox(-0.04, -0.006, -0.02, -0.01, -0.004, 0.015, 'ink:5')
        mb.bbox(0.0, -0.006, -0.005, 0.04, -0.004, 0.0, 'ink:5')
    elif name == 'banhmi_wrapped':
        mb.rod((-0.11, 0, 0), (0.11, 0, 0.0), 0.042, 'adobe:2', 6)
        mb.bbox(-0.05, -0.048, -0.046, 0.05, 0.048, 0.046, 'cream:4', bevel=0.008)
    elif name == 'soup_bowl':
        mb.cyl(0.07, 0.08, 'cream:5', seg=8, at=(0, 0, -0.04), r2=0.105, bevel=0.008)
        mb.cyl(0.098, 0.014, 'lantern:3', seg=8, at=(0, 0, 0.032))
    elif name == 'ladle':
        mb.rod((0, 0, -0.14), (0, 0, 0.12), 0.011, 'ink:5', 5)
        mb.cyl(0.04, 0.035, 'ink:6', seg=8, at=(0, 0, 0.14), r2=0.05, bevel=0.006)
    elif name == 'basket':
        mb.bbox(-0.09, -0.07, -0.05, 0.09, 0.07, 0.03, 'ink:6', bevel=0.006)
        mb.rod((0, 0, -0.1), (0, 0, 0.0), 0.011, 'wood:3', 4)
    elif name == 'leash':
        mb.rod((0, 0, 0.0), (0.0, -0.1, -0.12), 0.006, 'ink:4', 4)
    elif name == 'hat_cook':  # Son: cream low toque (head-space, origin at the armature origin)
        tube(mb, (0, 0, 1.08), (0, 0, 1.18), [(0, 0.25, 0.23), (1, 0.245, 0.225)], SEG_B, 'cream:5', True, None, (False, True))  # closed top: no dark gap under the puff
        blob(mb, (0, 0.0, 1.215), 0.2, 0.19, 0.1, 'cream:6', 8, 4)
    elif name == 'scarf_cook':  # Loan Anh: Saigon-red headscarf, tied at the back
        tube(mb, (0, 0, 1.02), (0, 0, 1.115), [(0, 0.268, 0.242), (0.5, 0.275, 0.248), (1, 0.262, 0.236)], SEG_B, 'red:5', True, None, (False, False))
        blob(mb, (0, 0.235, 1.07), 0.05, 0.04, 0.045, 'red:5', 6, 3)
        for sx in (-1, 1):
            mb.bbox(sx * 0.035 - 0.018, 0.23, 0.97, sx * 0.035 + 0.018, 0.262, 1.06, 'red:3', bevel=0.0)
    elif name == 'cap_front':  # front of house: jade cap with a cream brim
        build_head(mb, 'jade:5', 0.018, skip=lambda c: c.z < 1.03, zmin=0.98, caps=(False, True))
        mb.bbox(-0.15, -0.37, 1.06, 0.15, -0.2, 1.09, 'cream:5', bevel=0.0)
        blob(mb, (0, 0.0, 1.21), 0.03, 0.03, 0.02, 'cream:5', 5, 2)
    else:
        raise KeyError(name)
    return mb


PROP_NAMES = ['tray', 'bag', 'cup', 'bowl', 'chopsticks', 'phone', 'spatula', 'rag', 'selfiestick', 'baguette', 'bell', 'bottle', 'can', 'glass_wine', 'glass_beer', 'juice_cup', 'id_card', 'banhmi_wrapped', 'soup_bowl', 'ladle', 'basket', 'hat_cook', 'scarf_cook', 'cap_front']
HAT_NAMES = ('hat_cook', 'scarf_cook', 'cap_front')
