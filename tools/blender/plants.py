"""Desert planting (plan 3.4, M4 step 6): saguaro in three sizes, palo verde, ocotillo, prickly pear, two palms."""
import math


def _arm(mb, r, x_off, z_low, z_high, out, tone_a, tone_b):
    sgn = 1 if x_off >= 0 else -1
    mb.rod((sgn * r * 0.6, 0, z_low), (sgn * (r + out), 0, z_low), r * 0.62, tone_a, 7)
    mb.sphere(r * 0.62, tone_a, at=(sgn * (r + out), 0, z_low), seg=7, rings=4)
    mb.rod((sgn * (r + out), 0, z_low), (sgn * (r + out), 0, z_high), r * 0.6, tone_b, 7)
    mb.sphere(r * 0.6, tone_b, at=(sgn * (r + out), 0, z_high), seg=7, rings=4)


def saguaro(mb, h, arms=2, r=None):
    r = r or max(0.26, h * 0.075)
    mb.cyl(r, h - r, 'sag:3', seg=8, bevel=0.0, smooth=True)
    mb.sphere(r, 'sag:3', at=(0, 0, h - r), seg=8, rings=4)
    # shade stripes (ribs)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        mb.rod((math.cos(a) * r * 0.95, math.sin(a) * r * 0.95, 0.2), (math.cos(a) * r * 0.95, math.sin(a) * r * 0.95, h - r), r * 0.1, 'sag:2', 4)
    if arms >= 1:
        _arm(mb, r, 1, h * 0.45, h * 0.72, r * 1.7, 'sag:3', 'sag:4')
    if arms >= 2:
        _arm(mb, r, -1, h * 0.6, h * 0.86, r * 1.5, 'sag:4', 'sag:3')
    mb.sphere(r * 0.22, 'lantern:5', at=(0, -r * 0.9, h - r * 0.6), seg=5, rings=3)  # blossom


def palo_verde(mb, s=1.0):
    mb.rod((0, 0, 0), (0.1 * s, 0, 1.6 * s), 0.17 * s, 'sag:2', 6)
    mb.rod((0.1 * s, 0, 1.4 * s), (-0.7 * s, 0.1 * s, 2.5 * s), 0.1 * s, 'sag:2', 6)
    mb.rod((0.1 * s, 0, 1.5 * s), (0.9 * s, -0.1 * s, 2.6 * s), 0.1 * s, 'sag:2', 6)
    for (x, y, z, r, t) in ((-0.8, 0.1, 2.9, 0.85, 'sag:4'), (0.9, -0.1, 3.0, 0.9, 'lantern:6'), (0.1, 0.2, 3.4, 1.0, 'sag:5'),
                            (-0.2, -0.5, 2.7, 0.7, 'lantern:5'), (0.4, 0.5, 2.8, 0.7, 'sag:5')):
        mb.sphere(r * s, t, at=(x * s, y * s, z * s), seg=7, rings=4, scale=(1, 1, 0.78))


def ocotillo(mb, s=1.0):
    n = 9
    for k in range(n):
        a = k * 2.399
        out = 0.5 + 0.4 * ((k * 5) % 3) / 2
        h = (2.9 + 0.7 * ((k * 3) % 4) / 3) * s
        p1 = (math.cos(a) * out * s, math.sin(a) * out * s, h)
        mb.rod((math.cos(a) * 0.06, math.sin(a) * 0.06, 0), p1, 0.04 * s, 'sag:2' if k % 2 else 'wood:3', 4)
        mb.sphere(0.11 * s, 'red:3', at=(p1[0], p1[1], p1[2] + 0.05), seg=5, rings=3)
    mb.cyl(0.12 * s, 0.35, 'wood:3', seg=6, r2=0.15)


def prickly_pear(mb, s=1.0):
    pads = [(0, 0, 0.45, 0.55, 0.12, 0.5), (0.55, 0, 0.8, 0.5, 0.11, 0.45), (-0.5, 0.05, 0.85, 0.5, 0.11, 0.4), (0.05, 0.1, 1.15, 0.45, 0.1, 0.4), (0.95, -0.05, 1.3, 0.38, 0.1, 0.35)]
    for (x, y, z, rx, ry, rz) in pads:
        mb.sphere(1.0, 'sag:4' if x >= 0 else 'sag:3', at=(x * s, y * s, z * s), seg=8, rings=4, scale=(rx * s, ry * s * 1.4, rz * s))
    for (x, z) in ((0.2, 1.4), (-0.6, 1.2), (1.05, 1.55)):
        mb.sphere(0.09 * s, 'red:4', at=(x * s, -0.12 * s, z * s), seg=5, rings=3)


def palm(mb, h=5.5, kind='A'):
    segs = 6
    for k in range(segs):
        z0 = h * k / segs
        mb.cyl(0.3 - k * 0.015, h / segs + 0.05, 'wood:4' if k % 2 else 'wood:3', seg=7, at=(math.sin(k * 0.12) * 0.1, 0, z0), r2=0.28 - k * 0.015)
    n = 9 if kind == 'A' else 7
    for i in range(n):
        mb.push((0, 0, h), yaw=i * 360 / n + (12 if kind == 'B' else 0))
        prev = 0.0
        for (L_, w, pit, tone) in ((1.3, 0.5, 42, 'sag:3'), (1.2, 0.42, 6, 'sag:4'), (1.0, 0.3, -28, 'sag:3')):
            mb.push((0, prev, 0), pitch=pit)
            mb.bbox(-w / 2, 0, -0.03, w / 2, L_, 0.03, tone)
            prev = L_
        for _ in range(3):
            mb.pop()
        mb.pop()
    for i in range(5):
        mb.sphere(0.13, 'lantern:5', at=(math.cos(i * 1.3) * 0.3, math.sin(i * 1.3) * 0.3, h - 0.25), seg=5, rings=3)


def plant(mb, kind, x, y, z=0.05, yaw=0.0, s=1.0):
    mb.push((x, y, z), yaw=yaw, scale=s)
    if kind == 'saguaro_S':
        saguaro(mb, 2.2, 1)
    elif kind == 'saguaro_M':
        saguaro(mb, 3.6, 2)
    elif kind == 'saguaro_L':
        saguaro(mb, 5.2, 2)
    elif kind == 'palo_verde':
        palo_verde(mb)
    elif kind == 'ocotillo':
        ocotillo(mb)
    elif kind == 'prickly_pear':
        prickly_pear(mb)
    elif kind == 'palm_A':
        palm(mb, 5.6, 'A')
    elif kind == 'palm_B':
        palm(mb, 4.2, 'B')
    else:
        raise ValueError('unknown plant ' + kind)
    mb.pop()


KINDS = ['saguaro_S', 'saguaro_M', 'saguaro_L', 'palo_verde', 'ocotillo', 'prickly_pear', 'palm_A', 'palm_B']
