"""Small reusable prop builders for the diorama (plan 3.4, 3.5, M4 steps 4-5).

Every function draws into the MB it is handed, at the current transform (see MB.push).
Dimensions follow plan 2.4: props are enlarged ~1.5x relative to characters so food reads from the camera.
"""
import math


def bulb(mb, x, y, z, r=0.11):
    mb.sphere(r, 'lantern', at=(x, y, z), seg=6, rings=3)


def claypot(mb, lid_mb, at, lid_pivot=None, scale=1.0):
    """Cơm niêu claypot on a burner. Body into `mb`, removable lid into `lid_mb` (pivot at rim centre)."""
    x, y, z = at
    s = scale
    # burner ring and flame
    mb.cyl(0.62 * s, 0.1, 'ink:2', seg=12, at=(x, y, z), bevel=0.03)
    for k in range(8):
        a = k * math.pi / 4
        mb.cyl(0.05 * s, 0.14 * s, 'dusk1', seg=4, at=(x + 0.5 * s * math.cos(a), y + 0.5 * s * math.sin(a), z + 0.08), r2=0.0)
    # pot: squat bowl with rim
    prof = [(0, 0.0), (0.34 * s, 0.0), (0.5 * s, 0.1 * s), (0.62 * s, 0.38 * s), (0.6 * s, 0.5 * s), (0.64 * s, 0.54 * s), (0.5 * s, 0.54 * s), (0.0, 0.5 * s)]
    mb.lathe(prof, ['terra:1', 'terra:2', 'terra:3', 'terra:3', 'terra:4', 'ink:2', 'ink:3'], seg=12, at=(x, y, z + 0.16))
    # handles
    for sx in (-1, 1):
        mb.bbox(x + sx * 0.6 * s - 0.07, y - 0.1, z + 0.5 * s, x + sx * 0.6 * s + 0.07 + sx * 0.1, y + 0.1, z + 0.58 * s, 'terra:1')
    # lid (separate node so the app can lift it)
    p = lid_pivot or (x, y, z + 0.16 + 0.54 * s)
    ldx, ldy, ldz = (x - p[0], y - p[1], z + 0.16 + 0.54 * s - p[2])
    lid_prof = [(0, 0.0), (0.66 * s, 0.0), (0.62 * s, 0.07 * s), (0.42 * s, 0.2 * s), (0.0, 0.26 * s)]
    lid_mb.lathe(lid_prof, ['terra:4', 'terra:3', 'terra:3', 'terra:4'], seg=12, at=(p[0] + ldx, p[1] + ldy, p[2] + ldz))
    lid_mb.sphere(0.07 * s, 'ink:2', at=(p[0] + ldx, p[1] + ldy, p[2] + ldz + 0.29 * s), seg=6, rings=3)


def stool_chair(mb, x, y, yaw, wood='wood:3', seat='terra:3'):
    mb.push((x, y, 0), yaw)
    mb.bbox(-0.34, -0.34, 0.46, 0.34, 0.34, 0.58, seat, bevel=0.04)
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.bbox(sx * 0.27 - 0.04, sy * 0.27 - 0.04, 0, sx * 0.27 + 0.04, sy * 0.27 + 0.04, 0.46, wood)
    mb.bbox(-0.34, 0.28, 0.58, 0.34, 0.36, 1.0, wood, bevel=0.03)
    mb.pop()


def table_set(mb, x, y, seats, napkin=True, umbrella=False):
    """Round patio table with chairs. Returns seat positions [(x, y, yaw)] (yaw: degrees, facing the table)."""
    mb.push((x, y, 0))
    mb.cyl(0.06, 0.78, 'ink:3', seg=6)
    mb.cyl(0.38, 0.05, 'ink:3', seg=8)
    mb.cyl(0.95, 0.09, 'cream:4', seg=14, at=(0, 0, 0.78), bevel=0.03, top='cream:5')
    if napkin:
        mb.bbox(-0.13, -0.08, 0.87, 0.13, 0.08, 1.0, 'jade:3', bevel=0.02)
        mb.bbox(-0.09, -0.04, 1.0, 0.09, 0.04, 1.07, 'cream:6')
        mb.cyl(0.07, 0.17, 'red:4', seg=6, at=(0.42, 0.2, 0.87))
    mb.pop()
    out = []
    n = seats
    for k in range(n):
        a = (k + (0.5 if n == 4 else 0)) * 2 * math.pi / n if n == 4 else (math.pi / 2 + k * math.pi)
        r = 1.5
        sx, sy = x + r * math.cos(a), y + r * math.sin(a)
        stool_chair(mb, sx, sy, math.degrees(a) - 90)
        # seat marker: facing = toward table; "face" in marker convention (0=+Y north, CCW)
        fx, fy = x - sx, y - sy
        out.append((sx, sy, math.degrees(math.atan2(-fx, fy))))
    return out


def bench(mb, x, y, yaw=0, w=2.2):
    mb.push((x, y, 0), yaw)
    for sx in (-1, 1):
        mb.bbox(sx * (w / 2 - 0.15) - 0.06, -0.3, 0, sx * (w / 2 - 0.15) + 0.06, 0.3, 0.45, 'ink:3')
    for k in range(4):
        mb.bbox(-w / 2, -0.32 + k * 0.17, 0.45, w / 2, -0.32 + k * 0.17 + 0.14, 0.52, 'wood:4', bevel=0.02)
    mb.bbox(-w / 2, 0.3, 0.52, w / 2, 0.38, 1.0, 'wood:3', bevel=0.02)
    mb.pop()


def hydrant(mb, x, y):
    mb.cyl(0.26, 0.15, 'red:2', seg=8, at=(x, y, 0))
    mb.cyl(0.2, 0.7, 'red:3', seg=8, at=(x, y, 0.15))
    mb.dome(0.22, 'red:3', at=(x, y, 0.85), seg=8, rings=2)
    mb.cyl(0.07, 0.1, 'ink:4', seg=6, at=(x, y, 1.06))
    for s in (-1, 1):
        mb.cyl(0.09, 0.22, 'red:2', seg=6, at=(x + s * 0.3, y, 0.55)).bbox(x + s * 0.2, y - 0.04, 0.6, x + s * 0.34, y + 0.04, 0.64, 'red:1')


def newspaper_box(mb, x, y, yaw=0):
    mb.push((x, y, 0), yaw)
    mb.bbox(-0.4, -0.35, 0.0, 0.4, 0.35, 1.0, 'jade:3', bevel=0.05)
    mb.bbox(-0.3, -0.36, 0.5, 0.3, -0.34, 0.9, 'jade:7')
    mb.bbox(-0.4, -0.35, 1.0, 0.4, 0.35, 1.06, 'ink:4', bevel=0.02)
    mb.pop()


def trash_can(mb, x, y):
    mb.cyl(0.4, 0.95, 'ink:4', seg=10, at=(x, y, 0), bevel=0.05, r2=0.44, top='ink:5')
    mb.cyl(0.46, 0.08, 'ink:3', seg=10, at=(x, y, 0.95), bevel=0.02)
    mb.bbox(x - 0.4, y - 0.02, 0.55, x + 0.4, y + 0.02, 0.62, 'jade:3')


def bike_rack(mb, x, y, yaw=0):
    mb.push((x, y, 0), yaw)
    for k in range(4):
        px = -1.2 + k * 0.8
        mb.rod((px, 0, 0.0), (px, 0, 0.7), 0.05, 'ink:5', 6)
        mb.rod((px, 0, 0.7), (px + 0.4, 0, 0.7), 0.05, 'ink:5', 6)
        mb.rod((px + 0.4, 0, 0.7), (px + 0.4, 0, 0.0), 0.05, 'ink:5', 6)
    mb.pop()


def streetlight(mb, x, y, yaw=0, h=4.6, glow=None):
    mb.push((x, y, 0), yaw)
    mb.cyl(0.18, 0.5, 'ink:3', seg=8, bevel=0.04)
    mb.cyl(0.09, h, 'ink:4', seg=8)
    mb.rod((0, 0, h - 0.1), (0, 1.3, h + 0.2), 0.07, 'ink:4', 6)
    mb.bbox(-0.22, 1.0, h + 0.12, 0.22, 1.7, h + 0.3, 'ink:3', bevel=0.05)
    if glow is not None:
        glow.push((x, y, 0), yaw)
        glow.sphere(0.2, 'lantern', at=(0, 1.35, h + 0.1), seg=6, rings=3)
        glow.pop()
    mb.pop()


def traffic_light(mb, x, y, arm=7.0, h=5.0, glow=None):
    mb.cyl(0.14, h, 'ink:4', seg=8, at=(x, y, 0))
    mb.rod((x, y, h - 0.4), (x, y - arm, h - 0.2), 0.08, 'ink:4', 6)
    for k, dy in enumerate((arm * 0.55, arm)):
        mb.bbox(x - 0.22, y - dy - 0.2, h - 1.35, x + 0.22, y - dy + 0.2, h - 0.35, 'ink:3', bevel=0.04)
        for j, col in enumerate(('red:3', 'lantern:3', 'sag:3')):
            mb.sphere(0.12, col, at=(x, y - dy - 0.2, h - 0.55 - j * 0.3), seg=6, rings=3)


def mailbox(mb, x, y):
    mb.bbox(x - 0.08, y - 0.08, 0, x + 0.08, y + 0.08, 1.1, 'wood:2')
    mb.bbox(x - 0.4, y - 0.22, 1.1, x + 0.4, y + 0.22, 1.5, 'wood:4', bevel=0.06)
    mb.dome(0.22, 'wood:4', at=(x, y - 0.2, 1.5), seg=8, rings=2, scale=(1.8, 1, 0.5))
    mb.bbox(x + 0.4, y - 0.06, 1.28, x + 0.52, y + 0.06, 1.62, 'red:3')  # flag
    mb.bbox(x - 0.1, y - 0.23, 1.2, x + 0.1, y - 0.2, 1.4, 'cream:5')


def carnation(mb, x, y):
    mb.cyl(0.17, 0.2, 'terra:3', seg=8, at=(x, y, 0), r2=0.14)
    mb.rod((x, y, 0.2), (x + 0.02, y, 0.75), 0.02, 'sag:3', 4)
    mb.sphere(0.12, 'red:6', at=(x + 0.02, y, 0.82), seg=7, rings=4)
    mb.sphere(0.08, 'red:5', at=(x + 0.02, y, 0.88), seg=6, rings=3)


def pot_plant(mb, x, y, r=0.3, flower='red:6', foliage='sag:3', h=0.5):
    mb.cyl(r, h, 'terra:3', seg=8, at=(x, y, 0), r2=r * 0.8, bevel=0.03)
    mb.sphere(r * 1.5, foliage, at=(x, y, h + r * 0.9), seg=7, rings=4)
    for k in range(7):
        a = k * 2.4
        mb.sphere(r * 0.38, flower, at=(x + math.cos(a) * r * 1.2, y + math.sin(a) * r * 1.2, h + r * (0.9 + 0.5 * math.sin(a * 2))), seg=5, rings=3)


def herb_pot(mb, x, y, z=0, r=0.14, tone='sag:4'):
    mb.cyl(r, r * 1.2, 'terra:3', seg=7, at=(x, y, z), r2=r * 0.8)
    mb.sphere(r * 1.1, tone, at=(x, y, z + r * 1.6), seg=6, rings=3)


def bottle(mb, x, y, z, body='red:3', cap='cream:5', h=0.42, r=0.07):
    mb.cyl(r, h * 0.62, body, seg=7, at=(x, y, z), bevel=0.015)
    mb.cyl(r * 0.45, h * 0.26, body, seg=6, at=(x, y, z + h * 0.62), r2=r * 0.35)
    mb.cyl(r * 0.5, h * 0.12, cap, seg=6, at=(x, y, z + h * 0.88))
    mb.bbox(x - r * 0.9, y - r - 0.004, z + h * 0.15, x + r * 0.9, y - r + 0.004, z + h * 0.45, 'cream:5')  # generic blank label


def bowl(mb, x, y, z, r=0.2, body='cream:4', rim='jade:3', food=None):
    prof = [(0, 0), (r * 0.5, 0), (r, r * 0.8), (r * 0.96, r * 0.85), (r * 0.85, r * 0.8), (0, r * 0.55)]
    mb.lathe(prof, [rim, body, rim, body, food or body], seg=10, at=(x, y, z))


def lucky_cat(mb, x, y, z, yaw=180):
    mb.push((x, y, z), yaw)
    mb.bbox(-0.22, -0.18, 0, 0.22, 0.18, 0.3, 'cream:5', bevel=0.05)
    mb.sphere(0.2, 'cream:5', at=(0, 0, 0.42), seg=8, rings=4, scale=(1, 0.8, 1.1))
    mb.sphere(0.17, 'cream:5', at=(0, 0, 0.7), seg=8, rings=4)
    for sx in (-1, 1):
        mb.cyl(0.05, 0.11, 'cream:5', seg=4, at=(sx * 0.11, 0, 0.82), r2=0.0)
        mb.sphere(0.022, 'ink:3', at=(sx * 0.07, -0.15, 0.73), seg=4, rings=2)
    mb.bbox(-0.1, -0.17, 0.57, 0.1, -0.13, 0.62, 'red:3')  # collar
    mb.sphere(0.04, 'lantern', at=(0, -0.17, 0.55), seg=5, rings=3)
    mb.bbox(0.14, -0.14, 0.5, 0.24, -0.06, 0.88, 'cream:5', bevel=0.03)  # raised paw
    mb.pop()


def stacked_bowls(mb, x, y, z, n=4):
    for k in range(n):
        bowl(mb, x, y, z + k * 0.09, 0.22 - k * 0.01, 'cream:4' if k % 2 else 'cream:6', 'jade:3')


def jar(mb, x, y, z, r=0.14, h=0.34, tone='terra:5', lid='jade:3'):
    mb.cyl(r, h, tone, seg=8, at=(x, y, z), bevel=0.02)
    mb.cyl(r * 1.05, 0.05, lid, seg=8, at=(x, y, z + h))


def cup(mb, x, y, z, r=0.09, h=0.18, tone='cream:6'):
    mb.cyl(r * 0.8, h, tone, seg=7, at=(x, y, z), r2=r)
    mb.cyl(r * 0.78, 0.01, 'wood:2', seg=7, at=(x, y, z + h - 0.02))


def radio(mb, x, y, z, yaw=180):
    mb.push((x, y, z), yaw)
    mb.bbox(-0.28, -0.1, 0, 0.28, 0.1, 0.24, 'terra:3', bevel=0.03)
    mb.cyl(0.07, 0.01, 'cream:5', seg=8, at=(-0.14, -0.1, 0.12), r2=0.07)
    mb.bbox(0.04, -0.11, 0.08, 0.22, -0.1, 0.18, 'ink:5')
    mb.rod((0.2, 0.05, 0.24), (0.34, 0.05, 0.62), 0.012, 'ink:5', 4)
    mb.pop()


def fan(mb, x, y, z, yaw=180):
    mb.push((x, y, z), yaw)
    mb.cyl(0.14, 0.05, 'ink:4', seg=8)
    mb.rod((0, 0, 0.05), (0, 0, 0.35), 0.03, 'ink:4', 6)
    mb.cyl(0.2, 0.08, 'jade:4', seg=10, at=(0, -0.05, 0.45), r2=0.2)
    mb.pop()


def chopstick_can(mb, x, y, z):
    mb.cyl(0.11, 0.24, 'jade:3', seg=8, at=(x, y, z), bevel=0.015)
    for k in range(7):
        a = k * 0.9
        mb.rod((x + math.cos(a) * 0.04, y + math.sin(a) * 0.04, z + 0.1), (x + math.cos(a) * 0.08, y + math.sin(a) * 0.08, z + 0.5 + (k % 3) * 0.04), 0.013, 'wood:5', 4)


def ladle_rack(mb, x0, x1, y, z):
    mb.bbox(x0, y - 0.04, z, x1, y + 0.04, z + 0.07, 'ink:4')
    n = max(2, int((x1 - x0) / 0.55))
    for k in range(n):
        x = x0 + 0.3 + k * ((x1 - x0 - 0.6) / max(1, n - 1))
        mb.rod((x, y - 0.1, z), (x, y - 0.1, z - 0.7), 0.025, 'ink:5', 4)
        mb.cyl(0.11, 0.1, 'ink:5' if k % 2 else 'wood:4', seg=7, at=(x, y - 0.1, z - 0.84), r2=0.12)


def tip_jar(mb, x, y, z):
    mb.cyl(0.17, 0.34, 'jade:7', seg=9, at=(x, y, z), bevel=0.02)
    for k in range(6):
        mb.cyl(0.05, 0.015, 'lantern', seg=6, at=(x + math.cos(k * 1.3) * 0.07, y + math.sin(k * 1.3) * 0.07, z + 0.02 + k * 0.025))
    mb.cyl(0.18, 0.05, 'red:3', seg=9, at=(x, y, z + 0.34))


def bell(mb, x, y, z):
    mb.cyl(0.13, 0.03, 'ink:5', seg=8, at=(x, y, z))
    mb.dome(0.12, 'lantern', at=(x, y, z + 0.03), seg=8, rings=3)
    mb.sphere(0.025, 'lantern', at=(x, y, z + 0.16), seg=4, rings=2)


def barrel_cactus_pot(mb, x, y, z):
    mb.cyl(0.15, 0.15, 'terra:3', seg=7, at=(x, y, z), r2=0.12)
    mb.sphere(0.13, 'sag:4', at=(x, y, z + 0.25), seg=7, rings=4)
