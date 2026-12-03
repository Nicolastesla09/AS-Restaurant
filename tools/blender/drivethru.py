"""Drive-thru lane as real geometry (plan 3.4, 5.2; phase B part 0a).

Everything follows PATH_lane: asphalt strip with raised curbs inside the lot, painted chevrons and stop bars,
ground lettering (decal atlas), ORDER / PICK UP boxes, speaker pedestal, menu board, pickup window canopy and
the entry / exit signs. Dimensions are enlarged on purpose: at the default camera 1 m is about 7 px.
"""
import math

from mathutils import Vector

import streets as ST
from textures import decal_uv_rect, sign_uv_rect

Z_ROAD = 0.135
Z_PAINT = 0.143


def _tangent_at(pts, s):
    """Point and unit tangent at arc length s of a polyline [(x, y, z)]."""
    acc = 0.0
    for a, b in zip(pts, pts[1:]):
        seg = math.dist(a[:2], b[:2])
        if acc + seg >= s and seg > 1e-9:
            t = (s - acc) / seg
            p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            d = ((b[0] - a[0]) / seg, (b[1] - a[1]) / seg)
            return p, d
        acc += seg
    a, b = pts[-2], pts[-1]
    seg = max(1e-9, math.dist(a[:2], b[:2]))
    return (b[0], b[1]), ((b[0] - a[0]) / seg, (b[1] - a[1]) / seg)


def arrow(mb, x, y, dx, dy, length=2.6, width=1.35, col='cream:5'):
    """Painted chevron arrow pointing along (dx, dy); flat on the lane."""
    nx, ny = -dy, dx
    hw = width / 2
    head = length * 0.45
    shaft_w = width * 0.22
    z = Z_PAINT

    def P(f, l_):  # f along, l_ lateral
        return (x + dx * f + nx * l_, y + dy * f + ny * l_, z)
    mb.poly([P(-length / 2, -shaft_w), P(length / 2 - head, -shaft_w), P(length / 2 - head, shaft_w), P(-length / 2, shaft_w)], col)
    mb.poly([P(length / 2 - head, -hw), P(length / 2, 0), P(length / 2 - head, hw)], col)
    # second chevron tail for a bolder read
    mb.poly([P(-length / 2, -shaft_w), P(-length / 2, shaft_w), P(-length / 2 - 0.0, shaft_w)], col) if False else None


def ground_text(mb, key, xc, y0, y1, h):
    """Decal quad on the ground, baseline running north (+y), letter tops pointing west (-x)."""
    u0, v0, u1, v1 = decal_uv_rect(key)
    z = Z_PAINT + 0.002
    mb.quad((xc + h / 2, y0, z), (xc + h / 2, y1, z), (xc - h / 2, y1, z), (xc - h / 2, y0, z), {'rect': (u0, v0, u1, v1)})


def painted_box(mb, xc, y0, y1, w, col, thick=0.12):
    z = Z_PAINT - 0.001
    for (ax, ay, bx, by) in ((xc - w / 2, y0, xc + w / 2, y0 + thick), (xc - w / 2, y1 - thick, xc + w / 2, y1),
                             (xc - w / 2, y0, xc - w / 2 + thick, y1), (xc + w / 2 - thick, y0, xc + w / 2, y1)):
        mb.quad((ax, ay, z), (bx, ay, z), (bx, by, z), (ax, by, z), col)


def build(kit, ctx, L, g, lotp, lotsign, curbs, paint, decal, glow):
    ln = L['lane']
    from common import fillet, resample
    pts = fillet([(p[0], p[1], 0) for p in ln['pts']], ln['corner_radius'], 10)
    pts2 = [(p[0], p[1]) for p in pts]
    W = ln['width']
    lx = ln['pts'][1][0]
    oy, wyy = ln['order_y'], ln['window_y']
    se = ctx['sidewalk_edge_y']

    # --- asphalt (a touch lighter and warmer than the street so the lane reads as its own surface)
    g.ribbon(pts2, W, 0.0, Z_ROAD, 'ink:4')
    # driveway apron where the lane crosses the sidewalk: cream concrete wings either side
    for xs in (-1, 1):
        x = lx + xs * (W / 2 + 0.9)
        g.quad((x - 0.9, se - 4.2, 0.1), (x + 0.9, se - 4.2, 0.1), (x + 0.9, se, 0.1), (x - 0.9, se, 0.1), 'cream:5') if False else None
    # --- raised curbs along the lot part of the lane
    dense = [(p[0], p[1]) for p in resample([(p[0], p[1], 0) for p in pts], 0.5)]
    run, runs = [], []
    for p in dense:
        if p[1] > se - 0.3 and p[0] > ctx['parcel']['min'][0] + 0.2:
            run.append(p)
        else:
            if len(run) > 2:
                runs.append(run)
            run = []
    if len(run) > 2:
        runs.append(run)
    for r in runs:
        for s in (-1, 1):
            off = ST.offset_polyline(r, s * (W / 2 + 0.17))
            curbs.ribbon(off, 0.34, 0.0, 0.30, 'adobe:5', top='cream:4')
    # --- painted edge lines (lantern yellow, inside the curb) and a dashed jade centre line is too busy: edge only
    for r in runs:
        for s in (-1, 1):
            paint.ribbon(ST.offset_polyline(r, s * (W / 2 - 0.34)), 0.16, Z_ROAD, Z_PAINT, 'lantern:3')

    # --- chevron arrows along the N-S stretch (every 7 m), none inside the order / window boxes
    full = [(p[0], p[1], Z_ROAD) for p in resample([(p[0], p[1], Z_ROAD) for p in pts], 0.5)]
    arc = [0.0]
    for a, b in zip(full, full[1:]):
        arc.append(arc[-1] + math.dist(a[:2], b[:2]))

    def s_of_y(y):
        i = min((i for i in range(len(full)) if abs(full[i][0] - lx) < 0.6), key=lambda i: abs(full[i][1] - y))
        return arc[i]
    s_se = s_of_y(se + 1.0)
    s_end = s_of_y(24.0)
    keep_out = [(oy - 7.8, oy + 1.8), (wyy - 7.6, wyy + 1.8), (-24.5, -6.5)]  # ground text stays clear of arrows
    s = s_se + 3.0
    while s < s_end:
        p, d = _tangent_at(full, s)
        if not any(a <= p[1] <= b for a, b in keep_out):
            arrow(paint, p[0], p[1], d[0], d[1], 2.8, 1.5, 'cream:5')
        s += 6.5

    # --- ground lettering
    ground_text(decal, 'drivethru', lx, -23.0, -8.0, 2.9)
    ground_text(decal, 'order', lx, oy - 7.6, oy - 3.6, 1.5)
    ground_text(decal, 'pickup', lx, wyy - 7.4, wyy - 3.8, 1.35)
    # stop bars and painted boxes at the order point and the window
    paint.quad((lx - W / 2 + 0.5, oy - 3.2, Z_PAINT), (lx + W / 2 - 0.5, oy - 3.2, Z_PAINT), (lx + W / 2 - 0.5, oy - 2.9, Z_PAINT), (lx - W / 2 + 0.5, oy - 2.9, Z_PAINT), 'cream:5')
    painted_box(paint, lx, oy - 2.4, oy + 2.4, W - 1.4, 'lantern:3', 0.14)
    painted_box(paint, lx, wyy - 2.4, wyy + 2.4, W - 1.4, 'jade:5', 0.14)
    paint.quad((lx - W / 2 + 0.5, wyy - 3.5, Z_PAINT), (lx + W / 2 - 0.5, wyy - 3.5, Z_PAINT), (lx + W / 2 - 0.5, wyy - 3.2, Z_PAINT), (lx - W / 2 + 0.5, wyy - 3.2, Z_PAINT), 'cream:5')
    # thank-you lettering on the exit stretch (reads from the camera: baseline east-west)
    u0, v0, u1, v1 = decal_uv_rect('thanks')
    ex_y = 26.0
    decal.quad((-18.0, ex_y - 1.0, Z_PAINT + 0.002), (-6.0, ex_y - 1.0, Z_PAINT + 0.002), (-6.0, ex_y + 1.0, Z_PAINT + 0.002), (-18.0, ex_y + 1.0, Z_PAINT + 0.002), {'rect': (u0, v0, u1, v1)})
    # exit direction arrows (west)
    for xx in (-1.0, -24.0, -30.0):
        arrow(paint, xx, ex_y, -1.0, 0.0, 2.8, 1.5, 'cream:5')

    # --- markers
    kit.spot('SPOT_speaker', (lx - W / 2 - 0.55, oy, 0.0), face=270, hint='speaker pedestal west of the order point')

    # --- speaker pedestal: ink post, speaker box, ORDER blade, little canopy
    sx, sy = lx - W / 2 - 0.55, oy
    lotp.cyl(0.32, 0.22, 'ink:4', seg=10, at=(sx, sy, 0.0), bevel=0.05)
    lotp.bbox(sx - 0.14, sy - 0.14, 0.2, sx + 0.14, sy + 0.14, 1.7, 'ink:3', bevel=0.04)
    lotp.bbox(sx - 0.34, sy - 0.30, 1.05, sx + 0.36, sy + 0.30, 1.7, 'wood:3', bevel=0.06, top='wood:4')
    lotp.cyl(0.2, 0.06, 'ink:6', seg=10, at=(sx + 0.37, sy, 1.18), scale=(1, 1, 1))
    for k in range(3):
        lotp.bbox(sx + 0.36, sy - 0.2 + k * 0.17, 1.4, sx + 0.4, sy - 0.1 + k * 0.17, 1.5, 'ink:6')
    lotp.bbox(sx - 0.5, sy - 0.4, 1.7, sx + 0.5, sy + 0.4, 1.78, 'red:3', bevel=0.03)
    lotsign.push((sx, sy, 0), 0)
    # blade sign facing the camera (south) and the driver (east) on two faces
    lotsign.quad((-0.5, -0.41, 1.76), (0.5, -0.41, 1.76), (0.5, -0.41, 2.18), (-0.5, -0.41, 2.18), {'rect': sign_uv_rect('speaker')})
    lotsign.quad((-0.5, 0.41, 1.76), (-0.5, 0.41, 2.18), (0.5, 0.41, 2.18), (0.5, 0.41, 1.76), {'rect': sign_uv_rect('speaker')}) if False else None
    lotsign.pop()
    lotp.bbox(sx - 0.5, sy - 0.42, 1.74, sx + 0.5, sy - 0.38, 2.2, 'red:3', bevel=0.02)
    lotp.bbox(sx - 0.5, sy - 0.4, 2.18, sx + 0.5, sy + 0.4, 2.24, 'red:2', bevel=0.02)

    # --- bollards at the order point and window (protect the speaker and the wall)
    for (bx, by) in ((lx - W / 2 - 0.15, oy - 1.3), (lx - W / 2 - 0.15, oy + 1.3)):
        lotp.cyl(0.11, 0.8, 'red:3', seg=8, at=(bx, by, 0.0), bevel=0.03)
        lotp.cyl(0.115, 0.08, 'cream:5', seg=8, at=(bx, by, 0.5))

    # --- entry and exit signs
    ent_x, ent_y = lx + W / 2 + 1.6, se + 1.6
    lotp.cyl(0.07, 2.6, 'ink:4', seg=6, at=(ent_x, ent_y, 0.1))
    lotp.bbox(ent_x - 1.3, ent_y - 0.1, 2.5, ent_x + 1.3, ent_y + 0.06, 3.5, 'ink:3', bevel=0.04)
    lotsign.quad((ent_x - 1.2, ent_y - 0.105, 2.56), (ent_x + 1.2, ent_y - 0.105, 2.56), (ent_x + 1.2, ent_y - 0.105, 3.44), (ent_x - 1.2, ent_y - 0.105, 3.44), {'rect': sign_uv_rect('enter')})
    kit.spot('SPOT_lane_entry_sign', (ent_x, ent_y, 0.0), face=0)
    ex_x, ex_y2 = -36.5, 24.4
    lotp.cyl(0.07, 2.6, 'ink:4', seg=6, at=(ex_x, ex_y2, 0.1))
    lotp.bbox(ex_x - 1.3, ex_y2 - 0.1, 2.5, ex_x + 1.3, ex_y2 + 0.06, 3.5, 'ink:3', bevel=0.04)
    lotsign.quad((ex_x - 1.2, ex_y2 - 0.105, 2.56), (ex_x + 1.2, ex_y2 - 0.105, 2.56), (ex_x + 1.2, ex_y2 - 0.105, 3.44), (ex_x - 1.2, ex_y2 - 0.105, 3.44), {'rect': sign_uv_rect('exit')})
    kit.spot('SPOT_lane_exit_sign', (ex_x, ex_y2, 0.0), face=0)

    # --- menu board on two posts, enlarged and angled toward the camera and the driver
    mx, my = L['menuboard']['pos']
    ang = 38.0
    lotp.push((mx, my, 0), ang)
    for sxp in (-0.95, 0.95):
        lotp.bbox(sxp - 0.08, -0.08, 0.0, sxp + 0.08, 0.12, 2.5, 'ink:4', bevel=0.02)
    lotp.bbox(-1.25, -0.12, 0.45, 1.25, 0.14, 2.7, 'wood:3', bevel=0.07)
    lotp.bbox(-1.35, -0.16, 2.62, 1.35, 0.18, 2.78, 'red:3', bevel=0.04)  # little cornice
    lotp.pop()
    lotsign.push((mx, my, 0), ang)
    lotsign.quad((-1.15, -0.125, 0.55), (1.15, -0.125, 0.55), (1.15, -0.125, 2.6), (-1.15, -0.125, 2.6), {'rect': sign_uv_rect('menuboard')})
    lotsign.pop()
    # gooseneck lamps over the board (glow bulbs, night)
    lotp.push((mx, my, 0), ang)
    for sxp in (-0.7, 0.7):
        lotp.rod((sxp, 0.0, 2.7), (sxp, -0.45, 2.95), 0.025, 'ink:5', 4)
        lotp.rod((sxp, -0.45, 2.95), (sxp, -0.5, 2.85), 0.025, 'ink:5', 4)
    lotp.pop()
    for k, sxp in enumerate((-0.7, 0.7)):
        a = math.radians(ang)
        wx = mx + sxp * math.cos(a) + 0.5 * math.sin(a) * -1 * -1
        wy = my + sxp * math.sin(a) - 0.5 * math.cos(a)
        glow.sphere(0.1, 'lantern:3', at=(wx, wy, 2.82), seg=6, rings=4)
        kit.spot(f'LIGHT_menuboard_{k + 1}', (wx, wy, 2.82), kind='glow', color='#FFD27A', intensity=0.6)
