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


# ----------------------------------------------------------------------------- dining room (M12, v5 6.4)
# Low-poly on purpose (v5 6.4 budget: restaurant.glb <= +15k triangles, and every outlined mesh is drawn twice): no bevels on
# furniture, 4-6 sided cylinders, chopsticks as thin 3-sided rods.
def dining_chair(mb, x, y, yaw, z=0.0, wood='wood:3', seat='terra:3'):
    """Cafe chair with a back. Same local frame as stool_chair (back on local +Y, away from the table)."""
    mb.push((x, y, z), yaw)
    mb.bbox(-0.30, -0.30, 0.46, 0.30, 0.30, 0.55, seat)
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.bbox(sx * 0.25 - 0.035, sy * 0.25 - 0.035, 0, sx * 0.25 + 0.035, sy * 0.25 + 0.035, 0.46, wood)
    mb.bbox(-0.30, 0.25, 0.55, 0.30, 0.31, 1.02, wood, top=seat)  # one solid back panel
    mb.pop()


def table_clutter(mb, x, y, z):
    """Chopstick can, napkin holder and chili jar on a table top at height z."""
    mb.cyl(0.1, 0.22, 'jade:3', seg=6, at=(x - 0.12, y + 0.08, z))
    for k in range(3):
        a = k * 2.1
        mb.rod((x - 0.12 + math.cos(a) * 0.03, y + 0.08 + math.sin(a) * 0.03, z + 0.12), (x - 0.12 + math.cos(a) * 0.07, y + 0.08 + math.sin(a) * 0.07, z + 0.46 + (k % 2) * 0.04), 0.014, 'wood:5', 3)
    mb.bbox(x + 0.08, y - 0.02, z, x + 0.22, y + 0.06, z + 0.16, 'jade:3')
    mb.cyl(0.055, 0.12, 'red:3', seg=6, at=(x + 0.02, y - 0.2, z))


def dining_table(mb, x, y, seats, z=0.0):
    """Indoor table: round 2-top (diameter 0.8 m) or square 4-top (1.1 m) in wood:3 with jade trim, plus the table clutter.
    Returns the chair seats [(x, y, yaw_deg_facing_table)] in a stable order (4-top: N, E, S, W; 2-top: E, W)."""
    top_z = z + 0.78
    mb.push((x, y, z))
    if seats <= 2:
        mb.cyl(0.05, 0.70, 'ink:3', seg=6)
        mb.cyl(0.26, 0.04, 'ink:3', seg=8)
        mb.cyl(0.40, 0.06, 'wood:3', seg=12, at=(0, 0, 0.72), top='wood:4')
        mb.cyl(0.41, 0.025, 'jade:3', seg=12, at=(0, 0, 0.72))
    else:
        for sx in (-1, 1):
            for sy in (-1, 1):
                mb.bbox(sx * 0.46 - 0.04, sy * 0.46 - 0.04, 0, sx * 0.46 + 0.04, sy * 0.46 + 0.04, 0.72, 'wood:2')
        mb.bbox(-0.55, -0.55, 0.72, 0.55, 0.55, 0.78, 'wood:3', top='wood:4')
        mb.bbox(-0.57, -0.57, 0.72, 0.57, 0.57, 0.745, 'jade:3')
    mb.pop()
    table_clutter(mb, x, y, top_z)
    out = []
    spots = [(-0.86, 0.0), (0.86, 0.0)] if seats <= 2 else [(0.0, 1.0), (1.0, 0.0), (0.0, -1.0), (-1.0, 0.0)]
    for sx, sy in spots[:max(seats, 1)]:
        cx, cy = x + sx, y + sy
        dining_chair(mb, cx, cy, math.degrees(math.atan2(sy, sx)) - 90, z=z)
        out.append((cx, cy, math.degrees(math.atan2(-(x - cx), y - cy))))
    return out


def indoor_plant(mb, x, y, z=0.0, h=0.5, s=1.0):
    mb.cyl(0.32 * s, h, 'terra:3', seg=7, at=(x, y, z), r2=0.26 * s, top='terra:2')
    for k, (dx, dy, dz, r) in enumerate(((0, 0, 0.62, 0.36), (0.2, 0.1, 1.0, 0.27), (-0.18, -0.08, 0.92, 0.28))):
        mb.sphere(r * s, 'sag:3' if k % 2 == 0 else 'sag:4', at=(x + dx * s, y + dy * s, z + h + dz * s), seg=6, rings=3)


def high_chair(mb, x, y, yaw, z=0.0):
    mb.push((x, y, z), yaw)
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.bbox(sx * 0.22 - 0.03, sy * 0.2 - 0.03, 0, sx * 0.22 + 0.03, sy * 0.2 + 0.03, 0.55, 'wood:3')
    mb.bbox(-0.26, -0.24, 0.55, 0.26, 0.24, 0.62, 'terra:3')
    mb.bbox(-0.26, 0.2, 0.62, 0.26, 0.26, 1.0, 'wood:3')
    mb.bbox(-0.30, -0.3, 0.84, 0.30, -0.24, 0.9, 'wood:4')  # tray
    mb.pop()


def water_dispenser(mb, x, y, z=0.0, yaw=0):
    mb.push((x, y, z), yaw)
    mb.bbox(-0.22, -0.2, 0, 0.22, 0.2, 0.9, 'cream:5', top='cream:6')
    mb.cyl(0.17, 0.42, 'jade:7', seg=7, at=(0, 0, 0.9))
    mb.cyl(0.04, 0.05, 'jade:3', seg=5, at=(0, -0.2, 0.7))
    mb.pop()


def host_stand(mb, x, y, yaw=0, z=0.0):
    mb.push((x, y, z), yaw)
    mb.bbox(-0.32, -0.25, 0, 0.32, 0.25, 0.98, 'wood:3', top='wood:4')
    mb.bbox(-0.36, -0.29, 0.98, 0.36, 0.29, 1.04, 'wood:4')
    mb.bbox(-0.2, -0.05, 1.04, 0.2, 0.15, 1.2, 'cream:6')  # reservation book
    mb.pop()


def coat_hook(mb, x, y, z, hat=True):
    """Wall hook rail on a wall facing +X (rotate with MB.push for the other walls); x is the wall face."""
    mb.bbox(x, y - 0.35, z, x + 0.05, y + 0.35, z + 0.1, 'wood:3')
    for k in (-1, 0, 1):
        mb.sphere(0.03, 'ink:4', at=(x + 0.1, y + k * 0.22, z + 0.05), seg=5, rings=2)
    if hat:  # straw hat
        mb.cyl(0.24, 0.03, 'adobe:3', seg=8, at=(x + 0.14, y, z - 0.18), scale=(0.5, 1, 1))
        mb.cyl(0.12, 0.13, 'adobe:4', seg=6, at=(x + 0.12, y, z - 0.15), r2=0.1, scale=(0.6, 1, 1))


# ----------------------------------------------------------------------------- v6 kitchen and bar (M17, v6 10.3)
# Palette swatches only, generic shapes, no brand marks. Every function writes into the mesh builders it is given, so the
# statics merge into the existing groups (+0 draw calls).
def toaster_oven(mb, x, y, z, yaw=180):
    """Two-slot countertop oven (staff stand on the south side, the door faces south)."""
    mb.push((x, y, z), yaw)
    mb.bbox(-0.45, -0.3, 0.0, 0.45, 0.3, 0.36, 'ink:4', bevel=0.03, top='ink:5')
    mb.bbox(-0.38, -0.305, 0.06, 0.1, -0.29, 0.3, 'jade:7')  # glass door, a lit tint
    mb.bbox(-0.4, -0.33, 0.28, 0.12, -0.3, 0.31, 'cream:5')  # door handle bar
    for k in range(3):
        mb.cyl(0.03, 0.03, 'red:3' if k == 0 else 'cream:6', seg=6, at=(0.27, -0.305, 0.1 + k * 0.09), r2=0.03)
    mb.pop()


def ingredient_trays(mb, x0, x1, y, z):
    """Pâté tub, butter, five filling pans in distinct colours, cucumber, pickle jar, herbs, chili dish, soy bottle."""
    n = 11
    step = (x1 - x0) / (n - 1)
    tones = ('terra:4', 'adobe:3', 'lantern:4', 'terra:2', 'sag:5', 'sag:3', 'cream:5', 'red:4', 'cream:6', 'ink:4', 'sag:4')
    for k in range(n):
        xx = x0 + k * step
        mb.bbox(xx - 0.16, y - 0.13, z, xx + 0.16, y + 0.13, z + 0.07, 'cream:7', bevel=0.012)
        mb.bbox(xx - 0.13, y - 0.1, z + 0.04, xx + 0.13, y + 0.1, z + 0.1, tones[k], bevel=0.015)
    jar(mb, x1 + 0.3, y, z, 0.1, 0.26, 'terra:5')
    bottle(mb, x1 + 0.55, y, z, 'ink:3', 'red:3', 0.26, 0.045)


def stockpot(mb, x, y, z, r=0.3, lid_tone='cream:6'):
    mb.cyl(r, 0.46, 'cream:7', seg=10, at=(x, y, z), r2=r * 1.02, bevel=0.025)
    mb.cyl(r * 1.06, 0.04, 'ink:4', seg=10, at=(x, y, z + 0.46))
    mb.cyl(r * 1.0, 0.05, lid_tone, seg=10, at=(x, y, z + 0.5), r2=r * 0.9, bevel=0.02)
    mb.sphere(0.04, 'ink:3', at=(x, y, z + 0.58), seg=5, rings=3)
    for s in (-1, 1):
        mb.bbox(x + s * (r + 0.04) - 0.025, y - 0.03, z + 0.3, x + s * (r + 0.04) + 0.025, y + 0.03, z + 0.36, 'ink:3')


def ladle(mb, x, y, z, yaw=0):
    mb.push((x, y, z), yaw)
    mb.rod((0, 0, 0), (0.0, 0.0, 0.4), 0.012, 'wood:3', 4)
    mb.cyl(0.045, 0.035, 'ink:4', seg=6, at=(0, 0, 0.4))
    mb.pop()


def fryer(mb, x, y, z):
    mb.bbox(x - 0.32, y - 0.28, z, x + 0.32, y + 0.28, z + 0.36, 'ink:4', bevel=0.03, top='ink:5')
    mb.bbox(x - 0.26, y - 0.2, z + 0.34, x + 0.26, y + 0.22, z + 0.37, 'lantern:3')  # oil
    mb.bbox(x - 0.22, y - 0.18, z + 0.37, x + 0.22, y + 0.18, z + 0.46, 'ink:6', bevel=0.01)  # basket
    mb.rod((x + 0.22, y, z + 0.44), (x + 0.5, y, z + 0.52), 0.016, 'wood:2', 4)  # basket handle


def noodle_baskets(mb, x, y, z):
    for k in range(3):
        mb.cyl(0.1, 0.13, 'cream:5', seg=8, at=(x + k * 0.24, y, z), r2=0.12, bevel=0.01)
        mb.rod((x + k * 0.24 + 0.1, y, z + 0.1), (x + k * 0.24 + 0.24, y, z + 0.22), 0.012, 'ink:5', 4)


def drink_fridge(mb, glow, x, y, z, w=0.7, h=1.7, d=0.62, door_south=True):
    """Fridge with a lit tinted door panel (south face). The inner light is one quad in the shared glow mesh."""
    mb.bbox(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + h, 'cream:6', bevel=0.05, top='ink:5')
    fy = y - d / 2 - 0.004
    mb.bbox(x - w / 2 + 0.06, fy - 0.02, z + 0.12, x + w / 2 - 0.06, fy, z + h - 0.1, 'jade:6')  # door, tinted panel
    for k in range(3):  # shelf lines with bottles seen through the door
        zz = z + 0.35 + k * 0.45
        mb.bbox(x - w / 2 + 0.08, fy - 0.025, zz, x + w / 2 - 0.08, fy - 0.02, zz + 0.02, 'cream:4')
        for j in range(3):
            mb.cyl(0.035, 0.2, ('terra:4', 'sag:4', 'lantern:4')[(j + k) % 3], seg=5, at=(x - 0.2 + j * 0.2, fy - 0.03, zz + 0.02))
    mb.bbox(x + w / 2 - 0.1, fy - 0.04, z + 0.5, x + w / 2 - 0.07, fy - 0.02, z + 1.2, 'ink:4')  # handle
    glow.quad((x - w / 2 + 0.1, fy - 0.035, z + 0.2), (x + w / 2 - 0.1, fy - 0.035, z + 0.2), (x + w / 2 - 0.1, fy - 0.035, z + h - 0.18), (x - w / 2 + 0.1, fy - 0.035, z + h - 0.18), 'lantern:6')


def beer_tower(mb, x, y, z):
    """Generic two-tap tower, plain colour handles, no marks."""
    mb.cyl(0.1, 0.05, 'ink:4', seg=8, at=(x, y, z))
    mb.cyl(0.045, 0.5, 'cream:7', seg=8, at=(x, y, z + 0.05), r2=0.05, bevel=0.01)
    for s in (-1, 1):
        mb.rod((x + s * 0.03, y, z + 0.46), (x + s * 0.12, y, z + 0.52), 0.02, 'ink:3', 4)
        mb.cyl(0.02, 0.1, 'terra:4' if s < 0 else 'sag:4', seg=5, at=(x + s * 0.06, y, z + 0.5))
    mb.cyl(0.14, 0.02, 'ink:5', seg=8, at=(x, y, z + 0.0), r2=0.14)


def fruit_basket(mb, x, y, z):
    mb.cyl(0.2, 0.12, 'wood:4', seg=9, at=(x, y, z), r2=0.24, bevel=0.015)
    for k, (tone, r, dx, dy) in enumerate((('dusk1', 0.08, -0.07, 0.0), ('dusk1:4', 0.08, 0.08, 0.04), ('lantern:4', 0.075, 0.0, -0.08), ('sag:5', 0.07, 0.04, 0.09))):
        mb.sphere(r, tone, at=(x + dx, y + dy, z + 0.14 + 0.02 * k), seg=5, rings=3)
    mb.sphere(0.1, 'lantern:3', at=(x - 0.06, y - 0.06, z + 0.2), seg=6, rings=3, scale=(0.8, 0.8, 1.3))  # pineapple


def sugarcane(mb, x, y, z):
    for k in range(5):
        a = (k - 2) * 0.05
        mb.rod((x + a, y, z), (x + a * 3, y + 0.04 * (k % 2), z + 0.9), 0.03, 'sag:4' if k % 2 else 'sag:5', 5)
    mb.bbox(x - 0.12, y - 0.1, z + 0.35, x + 0.12, y + 0.1, z + 0.4, 'wood:3')  # tie


def blender(mb, x, y, z):
    mb.cyl(0.1, 0.12, 'ink:4', seg=8, at=(x, y, z), r2=0.11, bevel=0.015)
    mb.cyl(0.09, 0.3, 'jade:7', seg=8, at=(x, y, z + 0.12), r2=0.075, bevel=0.01)
    mb.cyl(0.08, 0.03, 'ink:3', seg=8, at=(x, y, z + 0.42))


def wine_rack(mb, x, y, z, yaw=90):
    """Four unlabelled bottles lying in a small wooden rack."""
    mb.push((x, y, z), yaw)
    mb.bbox(-0.35, -0.12, 0.0, 0.35, 0.12, 0.04, 'wood:3', bevel=0.01)
    mb.bbox(-0.35, -0.12, 0.0, -0.31, 0.12, 0.42, 'wood:3', bevel=0.01)
    mb.bbox(0.31, -0.12, 0.0, 0.35, 0.12, 0.42, 'wood:3', bevel=0.01)
    for k in range(4):
        zz = 0.08 + (k // 2) * 0.17
        xx = -0.22 + (k % 2) * 0.22 + (k // 2) * 0.11
        mb.rod((xx, -0.12, zz + 0.05), (xx, 0.14, zz + 0.05), 0.045, 'sag:6' if k % 2 else 'red:6', 6)
    mb.pop()


def glass_rack(mb, x0, x1, y, z):
    mb.bbox(x0, y - 0.15, z, x1, y + 0.15, z + 0.03, 'wood:3', bevel=0.008)
    n = max(2, int((x1 - x0) / 0.16))
    for k in range(n):
        xx = x0 + 0.1 + k * (x1 - x0 - 0.2) / (n - 1)
        mb.cyl(0.045, 0.1, 'cream:7', seg=6, at=(xx, y, z + 0.03), r2=0.06)
