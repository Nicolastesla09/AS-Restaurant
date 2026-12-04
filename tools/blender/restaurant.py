"""AS restaurant: hero building, cutaway nodes, kitchen stations and the clutter checklist (plan 3.5, M4 steps 3-5).

Camera looks north from the south at 50 degrees, so the visible faces are south faces and tops: the front
(south) facade, the interior of the north wall and everything on the counters carry the detail.
"""
import math

import interior as IN
import props as PR
from common import face_deg_to_vec
from textures import sign_uv_rect


ZB = {'zone': 'building'}  # v5 6.3: every restaurant mesh is a building-zone mesh


def pieces(x0, x1, cuts):
    """Split [x0, x1] around cut intervals [(a, b), ...]; returns the solid intervals."""
    out, cur = [], x0
    for a, b in sorted(cuts):
        if a > cur:
            out.append((cur, a))
        cur = max(cur, b)
    if cur < x1:
        out.append((cur, x1))
    return out


def build(kit, L):
    R = L['restaurant']
    rx0, ry0 = R['min']
    rx1, ry1 = R['max']
    H = R['wall_h']
    T = R['wall_t']
    FZ = R['floor_z']
    door = L['door']
    walk = L['walkup']
    win = L['window']
    st = L['stations']
    ys = L['staff_y']
    inner_n = ry1 - T  # inner face of the north wall

    body = kit.mb('SM_restaurant_body', outline=0.10, file='restaurant', ao=True, extras=ZB)
    front = kit.mb('SM_frontwall_cutaway', outline=0.10, file='restaurant', ao=True, extras=ZB)
    glass = kit.mb('SM_frontwall_glass', mat='glass', file='restaurant', extras={**ZB, 'cutaway': 'frontwall'})
    awning = kit.mb('SM_awning', outline=0.06, file='restaurant', extras={**ZB, 'cutaway': 'frontwall'})
    glow_aw = kit.mb('SM_glow_awning', mat='glow', file='restaurant', extras={**ZB, 'cutaway': 'frontwall'})
    glow_win = kit.mb('SM_glow_window', mat='glow', file='restaurant', extras=ZB)
    roof = kit.mb('SM_roof_cutaway', outline=0.10, file='restaurant', extras=ZB)
    floor = kit.mb('SM_floor_interior', file='restaurant', ao=True, extras=ZB)
    stations = kit.mb('SM_kitchen_stations', outline=0.05, file='restaurant', ao=True, extras=ZB)
    clutter = kit.mb('SM_kitchen_clutter', outline=0.035, file='restaurant', ao=True, extras=ZB)
    wallart = kit.mb('SM_interior_signs', mat='signs', file='restaurant', extras=ZB)
    pass_y = L['interior']['pass_wall']['y']
    cab_y0, cab_y1 = inner_n - 1.4, inner_n
    cab_cy = (cab_y0 + cab_y1) / 2
    top = FZ + 0.95
    rim_z = top + 0.16 + 0.54
    lid1 = kit.mb('SM_lid_1', outline=0.035, file='restaurant', extras=ZB, pivot=(st['burner_1']['x'], cab_cy, rim_z))
    lid2 = kit.mb('SM_lid_2', outline=0.035, file='restaurant', extras=ZB, pivot=(st['burner_2']['x'], cab_cy, rim_z))

    # ------------------------------------------------------------------ floor and foundation
    floor.slab(rx0 + T, pass_y, rx1 - T, ry1 - T, 0.0, FZ, 'cream:5', cell=1.0, checker=['cream:5', 'adobe:5'], sides=False)  # kitchen only; the dining floor is in interior.py
    # terracotta base band on the north, west and east walls (the front band lives on the cutaway wall)
    body.bbox(rx0 - 0.08, ry1 - T - 0.02, 0, rx1 + 0.08, ry1 + 0.08, 0.5, 'terra:2', bevel=0.04)
    body.bbox(rx0 - 0.08, ry0, 0, rx0 + T + 0.02, ry1 + 0.08, 0.5, 'terra:2', bevel=0.04)
    body.bbox(rx1 - T - 0.02, ry0, 0, rx1 + 0.08, ry1 + 0.08, 0.5, 'terra:2', bevel=0.04)

    # ------------------------------------------------------------------ north wall (interior face visible)
    bd = L['back_door']
    bx0, bx1 = bd['x'] - bd['w'] / 2, bd['x'] + bd['w'] / 2
    for a, b in pieces(rx0, rx1, [(bx0, bx1)]):
        body.bbox(a, ry1 - T, 0.5, b, ry1, H, 'adobe:3', bevel=0.04, top='adobe:5')
    body.bbox(bx0, ry1 - T, 2.3, bx1, ry1, H, 'adobe:3')
    body.bbox(bx0 + 0.1, ry1 - T + 0.1, 0.5, bx1 - 0.1, ry1 - T + 0.25, 2.3, 'jade:3', bevel=0.03)  # back door leaf
    body.bbox(bx1 - 0.35, ry1 - T + 0.05, 1.1, bx1 - 0.2, ry1 - T + 0.3, 1.2, 'lantern:3')
    # west and east walls (thin from this camera)
    body.bbox(rx0, ry0 + T, 0.5, rx0 + T, ry1 - T, H, 'adobe:3', bevel=0.04, top='adobe:5')
    wy0, wy1 = win['y'] - win['w'] / 2, win['y'] + win['w'] / 2
    for a, b in pieces(ry0 + T, ry1 - T, [(wy0, wy1)]):
        body.bbox(rx1 - T, a, 0.5, rx1, b, H, 'adobe:3', bevel=0.04, top='adobe:5')
    body.bbox(rx1 - T, wy0, 0.5, rx1, wy1, 1.05, 'adobe:3')
    body.bbox(rx1 - T, wy0, 2.7, rx1, wy1, H, 'adobe:3')
    # pickup window frame, shelf and shutters (jade)
    body.bbox(rx1 - T - 0.02, wy0 - 0.12, 1.0, rx1 + 0.04, wy1 + 0.12, 1.1, 'jade:3', bevel=0.02)
    body.bbox(rx1 - T - 0.02, wy0 - 0.12, 2.65, rx1 + 0.04, wy1 + 0.12, 2.75, 'jade:3', bevel=0.02)
    body.bbox(rx1 - 0.2, wy0 - 0.12, 1.1, rx1 + 0.5, wy1 + 0.12, 1.2, 'wood:4', bevel=0.03)  # outside shelf
    # pickup window: striped canopy that reaches over the lane edge, jade sliding sash, flag sign facing the camera
    ca_y0, ca_y1 = wy0 - 0.5, wy1 + 0.5
    nst = 8
    stw = (ca_y1 - ca_y0) / nst
    reach = 1.35
    for k in range(nst):
        y = ca_y0 + k * stw
        awn = 'red:3' if k % 2 == 0 else 'cream:4'
        body.push((rx1 - 0.05, y, 3.0), roll=0, pitch=0)
        body.bbox(0, 0, 0.0, reach, stw, 0.07, awn, bevel=0.015)
        body.bbox(reach - 0.06, 0, -0.30, reach + 0.02, stw, 0.0, awn)  # valance
        body.pop()
    for yy in (ca_y0 + 0.1, ca_y1 - 0.1):
        body.rod((rx1 - 0.05, yy, 2.55), (rx1 + reach - 0.05, yy, 3.0), 0.04, 'ink:4', 5)
    body.bbox(rx1 + reach - 0.2, ca_y0, 2.62, rx1 + reach - 0.12, ca_y1, 2.68, 'ink:4')  # front rail with the string of lights
    for k in range(5):
        PR.bulb(glow_win, rx1 + reach - 0.14, ca_y0 + 0.5 + k * (ca_y1 - ca_y0 - 1.0) / 4, 2.56, 0.08)
    # sliding sash, half open
    body.bbox(rx1 - 0.06, wy0, 1.1, rx1 - 0.02, (wy0 + wy1) / 2 + 0.2, 2.65, 'jade:3')
    glass.bbox(rx1 - 0.05, wy0 + 0.1, 1.2, rx1 - 0.03, (wy0 + wy1) / 2 + 0.1, 2.55, 'jade:7')
    flag = kit.mb('SM_window_flag', mat='signs', file='restaurant', extras=ZB)
    fl_x0, fl_x1 = rx1 + 0.15, rx1 + 1.75
    body.bbox(fl_x0 - 0.05, wy1 + 0.35, 3.3, fl_x1 + 0.05, wy1 + 0.43, 4.28, 'wood:3', bevel=0.04)
    body.rod((rx1, wy1 + 0.39, 3.55), (fl_x0, wy1 + 0.39, 3.55), 0.04, 'ink:4', 5)
    flag.quad((fl_x0, wy1 + 0.34, 3.36), (fl_x1, wy1 + 0.34, 3.36), (fl_x1, wy1 + 0.34, 4.22), (fl_x0, wy1 + 0.34, 4.22), {'rect': sign_uv_rect('pickup')})
    # corner pilasters
    for cx in (rx0, rx1 - 0.35):
        body.bbox(cx - 0.05, ry1 - 0.35, 0.5, cx + 0.4, ry1 + 0.05, H + 0.05, 'adobe:4', bevel=0.05)

    # ------------------------------------------------------------------ front (south) wall, the cutaway
    fy0, fy1 = ry0, ry0 + T
    gx0, gx1 = door['x'] - door['w'] / 2, door['x'] + door['w'] / 2
    W1 = (rx0 + 0.9, rx0 + 4.9)
    W2 = (rx0 + 5.9, rx0 + 9.2)
    # v5 6.2: the old walk-up window range is now two large shop windows by the cashier
    W3 = (walk['x0'] + 0.1, (walk['x0'] + walk['x1']) / 2 - 0.2)
    W4 = ((walk['x0'] + walk['x1']) / 2 + 0.2, walk['x1'] - 0.1)
    wz0, wz1 = 0.95, 2.75
    cuts = [W1, W2, W3, W4, (gx0, gx1)]
    for a, b in pieces(rx0, rx1, cuts):
        front.bbox(a, fy0, 0.0, b, fy1, H, 'adobe:3', bevel=0.04, top='adobe:5')
    for (a, b) in (W1, W2, W3, W4):
        front.bbox(a, fy0, 0.0, b, fy1, wz0, 'adobe:3', bevel=0.03)
        front.bbox(a, fy0, wz1, b, fy1, H, 'adobe:3', bevel=0.03)
        # jade trim and sill
        front.bbox(a - 0.14, fy0 - 0.06, wz0 - 0.1, b + 0.14, fy0 + 0.05, wz0, 'jade:3', bevel=0.02)
        front.bbox(a - 0.14, fy0 - 0.06, wz1, b + 0.14, fy0 + 0.05, wz1 + 0.12, 'jade:3', bevel=0.02)
        for s, xx in ((-1, a - 0.14), (1, b)):
            front.bbox(xx, fy0 - 0.06, wz0 - 0.1, xx + 0.14, fy0 + 0.05, wz1 + 0.12, 'jade:3', bevel=0.02)
        # mullion
        front.bbox((a + b) / 2 - 0.04, fy0 + 0.1, wz0, (a + b) / 2 + 0.04, fy0 + 0.2, wz1, 'jade:2')
        glass.bbox(a, fy0 + 0.12, wz0, b, fy0 + 0.17, wz1, 'jade:7')
        # shutters (the two cashier windows get none, they sit close together)
        for s, xx in (((-1, a - 0.14 - 0.62), (1, b + 0.14 + 0.02)) if (a, b) in (W1, W2) else ()):
            front.bbox(xx, fy0 - 0.1, wz0 - 0.1, xx + 0.6, fy0 - 0.02, wz1 + 0.12, 'jade:3', bevel=0.03)
            for k in range(5):
                front.bbox(xx + 0.08, fy0 - 0.13, wz0 + 0.1 + k * 0.34, xx + 0.52, fy0 - 0.09, wz0 + 0.22 + k * 0.34, 'jade:2')
    # door opening: lintel, frame, open door leaf
    front.bbox(gx0, fy0, 2.7, gx1, fy1, H, 'adobe:3')
    front.bbox(gx0 - 0.15, fy0 - 0.06, 0.0, gx0, fy0 + 0.05, 2.85, 'jade:3', bevel=0.02)
    front.bbox(gx1, fy0 - 0.06, 0.0, gx1 + 0.15, fy0 + 0.05, 2.85, 'jade:3', bevel=0.02)
    front.bbox(gx0 - 0.15, fy0 - 0.06, 2.7, gx1 + 0.15, fy0 + 0.05, 2.85, 'jade:3', bevel=0.02)
    front.bbox(gx1 - 0.1, fy0 - 1.0, 0.0, gx1 + 0.05, fy0 - 0.0, 2.65, 'jade:4', bevel=0.03)  # door leaf swung open
    glass.bbox(gx1 - 0.08, fy0 - 0.95, 0.9, gx1 + 0.03, fy0 - 0.05, 2.4, 'jade:7')
    # cornice and base band
    front.bbox(rx0 - 0.12, fy0 - 0.14, H - 0.22, rx1 + 0.12, fy0 + 0.1, H + 0.03, 'cream:3', bevel=0.04)
    front.bbox(rx0 - 0.05, fy0 - 0.08, 0.0, rx1 + 0.05, fy0 + 0.02, 0.5, 'terra:2', bevel=0.03)

    # ------------------------------------------------------------------ awning (striped Saigon red)
    ax0, ax1 = rx0 + 0.3, rx1 - 0.1
    nstripe = int((ax1 - ax0) / 0.8)
    sw = (ax1 - ax0) / nstripe
    depth = 2.15
    pitch = math.degrees(math.atan2(0.65, depth))
    for k in range(nstripe):
        x = ax0 + k * sw
        awning.push((x, ry0 - 0.05, 3.05), pitch=pitch)
        awning.bbox(0, -depth, -0.05, sw, 0, 0.04, 'red:3' if k % 2 == 0 else 'cream:4', bevel=0.012)
        awning.bbox(0, -depth - 0.02, -0.34, sw, -depth + 0.07, 0.0, 'red:3' if k % 2 == 0 else 'cream:4')  # valance
        awning.pop()
    awning.bbox(ax0 - 0.05, ry0 - depth - 0.02, 2.4, ax1 + 0.05, ry0 - depth + 0.02, 2.46, 'red:1')
    for xx in (ax0 + 0.1, ax1 - 0.1):
        awning.rod((xx, ry0 - depth + 0.05, 2.4), (xx, ry0 - 0.05, 3.0), 0.04, 'ink:4', 5)
    nb = 7
    for k in range(nb):
        x = ax0 + 0.6 + k * (ax1 - ax0 - 1.2) / (nb - 1)
        PR.bulb(glow_aw, x, ry0 - depth + 0.04, 2.3, 0.1)
        kit.spot(f'LIGHT_awning_{k + 1}', (x, ry0 - depth + 0.04, 2.3), kind='glow', color='#FFD27A', intensity=0.8)

    # ------------------------------------------------------------------ roof (cutaway) with tile eave, parapet, units
    roof.bbox(rx0 - 0.2, ry0 - 0.2, H, rx1 + 0.2, ry1 + 0.2, H + 0.25, 'adobe:2', bevel=0.05, top='ink:5')
    pz0, pz1 = H + 0.25, H + 0.25 + R['parapet']
    roof.bbox(rx0 - 0.2, ry0 - 0.2, pz0, rx1 + 0.2, ry0 + 0.12, pz1, 'adobe:3', bevel=0.04, top='terra:3')
    roof.bbox(rx0 - 0.2, ry1 - 0.12, pz0, rx1 + 0.2, ry1 + 0.2, pz1, 'adobe:3', bevel=0.04, top='terra:3')
    roof.bbox(rx0 - 0.2, ry0 - 0.2, pz0, rx0 + 0.12, ry1 + 0.2, pz1, 'adobe:3', bevel=0.04, top='terra:3')
    roof.bbox(rx1 - 0.12, ry0 - 0.2, pz0, rx1 + 0.2, ry1 + 0.2, pz1, 'adobe:3', bevel=0.04, top='terra:3')
    # mission-tile fascia: ribbed terracotta band on the front parapet
    for k in range(int((rx1 - rx0 + 0.4) / 0.5)):
        roof.bbox(rx0 - 0.1 + k * 0.5, ry0 - 0.26, pz0, rx0 - 0.1 + k * 0.5 + 0.38, ry0 - 0.16, pz1 + 0.12, 'terra:3' if k % 2 else 'terra:4', bevel=0.04)
    # evaporative cooler (jade), AC condenser, vent stack
    roof.bbox(rx0 + 2.5, ry0 + 5.0, H + 0.25, rx0 + 4.3, ry0 + 6.8, H + 1.55, 'jade:3', bevel=0.07, top='jade:2')
    roof.bbox(rx0 + 2.7, ry0 + 4.95, H + 0.55, rx0 + 4.1, ry0 + 5.02, H + 1.35, 'jade:5')
    roof.cyl(0.38, 0.14, 'ink:4', seg=10, at=(rx0 + 3.4, ry0 + 5.9, H + 1.55))
    roof.bbox(rx1 - 4.6, ry0 + 5.6, H + 0.25, rx1 - 3.0, ry0 + 6.9, H + 1.05, 'cream:5', bevel=0.06, top='ink:5')
    roof.cyl(0.4, 0.05, 'ink:3', seg=10, at=(rx1 - 3.8, ry0 + 6.25, H + 1.05))
    roof.cyl(0.14, 1.1, 'ink:5', seg=7, at=(rx0 + 9.0, ry0 + 3.5, H + 0.25), bevel=0.03)
    roof.cyl(0.24, 0.1, 'ink:4', seg=7, at=(rx0 + 9.0, ry0 + 3.5, H + 1.35))

    # ------------------------------------------------------------------ kitchen counters along the north wall
    for key, s in st.items():
        if key.startswith('_'):
            continue
        x0, x1 = s['x'] - s['w'] / 2, s['x'] + s['w'] / 2
        tone = 'ink:3' if key.startswith('burner') or key == 'grill' else 'wood:3'
        stations.bbox(x0 + 0.03, cab_y0, FZ, x1 - 0.03, cab_y1, FZ + 0.95, tone, bevel=0.05, top='cream:5' if tone != 'ink:3' else 'ink:4')
        stations.bbox(x0 + 0.1, cab_y0 - 0.02, FZ + 0.1, x1 - 0.1, cab_y0 + 0.02, FZ + 0.8, 'wood:2' if tone != 'ink:3' else 'ink:2')
    # burners and claypots (lids are their own nodes)
    for key, lid in (('burner_1', lid1), ('burner_2', lid2)):
        s = st[key]
        PR.claypot(stations, lid, (s['x'], cab_cy, top), lid_pivot=tuple(lid.pivot), scale=1.0)
    # charcoal grill with skewers and embers
    s = st['grill']
    gx = s['x']
    stations.bbox(gx - 1.05, cab_y0 + 0.15, top, gx + 1.05, cab_y1 - 0.15, top + 0.32, 'ink:2', bevel=0.04, top='dusk1:2')
    for k in range(9):
        stations.bbox(gx - 0.95 + k * 0.237, cab_y0 + 0.18, top + 0.32, gx - 0.93 + k * 0.237, cab_y1 - 0.18, top + 0.38, 'ink:5')
    for k in range(5):
        x = gx - 0.8 + k * 0.4
        stations.rod((x, cab_y0 + 0.1, top + 0.45), (x, cab_y1 - 0.1, top + 0.45), 0.025, 'wood:5', 4)
        for j in range(3):
            stations.bbox(x - 0.07, cab_y0 + 0.35 + j * 0.25, top + 0.42, x + 0.07, cab_y0 + 0.5 + j * 0.25, top + 0.55, 'terra:2', bevel=0.02)
    # banh mi board: board, bread basket, pickle jars
    s = st['banhmi_board']
    bx = s['x']
    stations.bbox(bx - 1.0, cab_y0 + 0.2, top, bx + 0.1, cab_y1 - 0.2, top + 0.08, 'wood:5', bevel=0.02)
    for k in range(3):
        stations.cyl(0.07, 0.65, 'adobe:4', seg=7, at=(bx - 0.75 + k * 0.28, cab_y0 + 0.5, top + 0.08), bevel=0.02, scale=(1, 1, 1))
        stations.bbox(bx - 0.85 + k * 0.28, cab_y0 + 0.34, top + 0.1, bx - 0.65 + k * 0.28, cab_y0 + 0.4, top + 0.16, 'sag:3')
    stations.cyl(0.36, 0.3, 'adobe:2', seg=9, at=(bx + 0.62, cab_y0 + 0.65, top), r2=0.4, bevel=0.03)
    for k in range(3):
        stations.rod((bx + 0.45 + k * 0.17, cab_y0 + 0.5, top + 0.28), (bx + 0.55 + k * 0.17, cab_y0 + 0.9, top + 0.52), 0.065, 'adobe:4', 6)
    for k, tone in enumerate(('terra:5', 'sag:6', 'terra:6')):
        PR.jar(clutter, bx + 0.25 + k * 0.32, cab_y1 - 0.3, top, tone=tone)
    # v6 10.1: toaster oven on a shelf east of the menu poster, ingredient trays along the bánh mì board
    ov = L['stations_v6']['oven']
    ovx = st[ov['anchor']]['x'] + ov['dx']
    oz = FZ + ov['shelf_z']
    stations.bbox(ovx - 0.6, inner_n - 0.5, oz - 0.06, ovx + 0.6, inner_n, oz, 'wood:2', bevel=0.02)
    for sx in (-0.5, 0.5):
        stations.bbox(ovx + sx - 0.03, inner_n - 0.45, oz - 0.3, ovx + sx + 0.03, inner_n - 0.05, oz - 0.06, 'ink:4')
    PR.toaster_oven(stations, ovx, inner_n - 0.28, oz, 180)
    PR.ingredient_trays(clutter, bx - 0.95, bx - 0.15, cab_y1 - 0.62, top + 0.09)
    # gỏi cuốn station: rice paper, herb bins, fillings
    s = st['rolls']
    rx = s['x']
    stations.bbox(rx - 1.2, cab_y0 + 0.2, top, rx - 0.3, cab_y1 - 0.25, top + 0.06, 'wood:5', bevel=0.02)
    for k in range(3):
        stations.cyl(0.26, 0.03, 'cream:6', seg=12, at=(rx - 0.85, cab_y0 + 0.5, top + 0.06 + k * 0.03))
    for k, tone in enumerate(('sag:3', 'sag:5', 'red:5')):
        stations.bbox(rx + 0.05 + k * 0.38, cab_y1 - 0.75, top, rx + 0.05 + k * 0.38 + 0.34, cab_y1 - 0.15, top + 0.18, 'cream:4', bevel=0.02)
        stations.sphere(0.14, tone, at=(rx + 0.22 + k * 0.38, cab_y1 - 0.45, top + 0.2), seg=6, rings=3, scale=(1, 1.4, 0.7))
    PR.bowl(clutter, rx - 0.6, cab_y1 - 0.45, top, 0.24, 'cream:5', 'jade:3', 'terra:5')
    # drinks: phin drips, glasses, ice bin, kettle
    s = st['drinks']
    dx = s['x']
    for k in range(3):
        x = dx - 0.75 + k * 0.38
        stations.cyl(0.11, 0.12, 'ink:6', seg=8, at=(x, cab_y0 + 0.6, top + 0.17), r2=0.13, bevel=0.015)
        stations.cyl(0.04, 0.05, 'ink:5', seg=6, at=(x, cab_y0 + 0.6, top + 0.29), r2=0.04)
        PR.cup(clutter, x, cab_y0 + 0.6, top, 0.1, 0.17, 'jade:7')
        clutter.cyl(0.075, 0.04, 'wood:2', seg=6, at=(x, cab_y0 + 0.6, top + 0.02))
    stations.bbox(dx + 0.15, cab_y1 - 0.8, top, dx + 1.0, cab_y1 - 0.15, top + 0.5, 'cream:7', bevel=0.05, top='jade:6')
    for k in range(3):
        stations.cyl(0.08, 0.2, 'cream:6', seg=6, at=(dx + 0.3 + k * 0.17, cab_y0 + 0.4, top), r2=0.095)
    PR.radio(clutter, dx - 0.3, cab_y1 - 0.25, top, 180)
    # pack: kraft bags, napkins, sauce cups, tip
    s = st['pack']
    px = s['x']
    for k in range(3):
        clutter.bbox(px - 0.65 + k * 0.28, cab_y0 + 0.2, top, px - 0.4 + k * 0.28, cab_y0 + 0.45, top + 0.38 - k * 0.04, 'adobe:2', bevel=0.02)
    PR.fan(clutter, px + 0.15, cab_y1 - 0.35, top, 180)
    for k in range(3):
        clutter.cyl(0.055, 0.06, 'cream:6', seg=6, at=(px + 0.2 + k * 0.17, cab_y0 + 0.3, top), r2=0.06)

    # ------------------------------------------------------------------ prep island, fridge, crates, sacks
    iy0, iy1 = ys - 3.1, ys - 2.1
    stations.bbox(-8.6, iy0, FZ, -2.6, iy1, FZ + 0.9, 'cream:6', bevel=0.05, top='cream:7')
    stations.bbox(-8.5, iy0 + 0.05, FZ + 0.08, -2.7, iy1 - 0.05, FZ + 0.2, 'ink:5')
    # v6 10.1: two stockpots with a ladle (west), noodle baskets, one bowl, the fryer on the cutting board (east)
    sv6 = L['stations_v6']
    for k in range(sv6['soup']['pots']):
        PR.stockpot(clutter, -8.2 + k * 0.75, iy0 + 0.5, FZ + 0.9, 0.3, 'cream:6' if k == 0 else 'sag:6')
    PR.ladle(clutter, -7.0, iy0 + 0.5, FZ + 0.9, 0)
    PR.noodle_baskets(clutter, -6.75, iy1 - 0.3, FZ + 0.9)
    PR.bowl(clutter, -6.2, iy0 + 0.5, FZ + 0.9, 0.22, 'cream:5', 'jade:3', 'terra:3')
    clutter.bbox(-5.4, iy0 + 0.15, FZ + 0.9, -4.2, iy1 - 0.15, FZ + 0.98, 'wood:5', bevel=0.02)
    PR.fryer(clutter, -4.8, iy0 + 0.5, FZ + 0.98)
    clutter.bbox(-4.0, iy0 + 0.15, FZ + 0.9, -3.0, iy1 - 0.15, FZ + 1.3, 'adobe:2', bevel=0.03)
    fy_ = ys - 0.15  # fridge: north-west corner of the kitchen, beside the back door (v5 6.2)
    stations.bbox(rx0 + T + 0.05, fy_, FZ, rx0 + T + 0.95, fy_ + 0.95, FZ + 2.0, 'cream:6', bevel=0.06, top='ink:5')
    stations.bbox(rx0 + T + 0.95, fy_ + 0.12, FZ + 1.15, rx0 + T + 1.03, fy_ + 0.4, FZ + 1.4, 'ink:5')
    for k, (tone, h_) in enumerate((('adobe:5', 0.5), ('adobe:4', 0.45), ('adobe:5', 0.55))):  # rice sacks by the back door
        clutter.bbox(bx1 + 0.3 + k * 0.55, inner_n - 0.7, FZ, bx1 + 0.8 + k * 0.55, inner_n - 0.05, FZ + h_, tone, bevel=0.08)
    # produce crates by the pickup window (north of its opening, clear of SPOT_window and SPOT_pack), bin and mop bucket in the kitchen
    for k in range(2):  # two crates stacked against the east wall
        cy0 = wy1 + 0.12
        clutter.bbox(rx1 - T - 0.55, cy0, FZ + k * 0.5, rx1 - T - 0.02, cy0 + 0.62, FZ + 0.5 + k * 0.5, 'wood:4', bevel=0.04, top='wood:5')
    for j in range(3):
        clutter.sphere(0.12, 'red:4', at=(rx1 - T - 0.3, cy0 + 0.15 + j * 0.16, FZ + 1.12), seg=6, rings=3)
    clutter.cyl(0.26, 0.6, 'ink:4', seg=9, at=(rx1 - T - 0.45, ys + 0.75, FZ), bevel=0.04, r2=0.29)  # bin
    clutter.cyl(0.3, 0.45, 'jade:4', seg=9, at=(rx0 + T + 0.6, ys - 1.4, FZ), r2=0.33)  # mop bucket
    clutter.rod((rx0 + T + 0.6, ys - 1.4, FZ + 0.4), (rx0 + T + 0.45, ys - 1.55, FZ + 1.6), 0.03, 'wood:4', 5)

    # ------------------------------------------------------------------ pickup window shelf (east wall, inside)
    clutter.bbox(rx1 - T - 0.5, wy0 - 0.1, FZ + 0.95, rx1 - T, wy1 + 0.1, FZ + 1.05, 'wood:5', bevel=0.02)
    PR.lucky_cat(clutter, rx1 - T - 0.28, wy1 - 0.2, FZ + 1.05, 180)
    # bell, ticket rail, tip jar and ticket #001 now live on the cashier counter (interior.py)

    # ------------------------------------------------------------------ wall decor (north wall interior, faces south)
    wy = inner_n - 0.03
    mx0 = st['banhmi_board']['x'] - 1.2
    _sign_quad(wallart, 'wallmenu', mx0, wy, FZ + 1.3, 2.85, 1.9, facing='S')
    clutter.bbox(mx0 - 0.08, wy - 0.06, FZ + 1.22, mx0 + 2.93, wy + 0.0, FZ + 1.3, 'wood:3')  # frame bottom
    _sign_quad(wallart, 'calendar', st['pack']['x'] - 1.8, wy, FZ + 1.75, 0.95, 1.2, facing='S')
    # altar shelf with fruit, incense and a small statue
    ax = st['rolls']['x'] + 0.45
    clutter.bbox(ax - 0.75, wy - 0.38, FZ + 1.85, ax + 0.75, wy, FZ + 1.93, 'wood:2', bevel=0.02)
    for k, (tone, r) in enumerate((('dusk1', 0.1), ('red:4', 0.09), ('dusk1:4', 0.1), ('sag:5', 0.09))):
        clutter.sphere(r, tone, at=(ax - 0.5 + k * 0.17, wy - 0.18, FZ + 1.93 + r), seg=6, rings=4)
    clutter.cyl(0.07, 0.1, 'ink:4', seg=6, at=(ax + 0.35, wy - 0.15, FZ + 1.93))
    for k in range(3):
        clutter.rod((ax + 0.33 + k * 0.02, wy - 0.15, FZ + 2.03), (ax + 0.33 + k * 0.02 + 0.02, wy - 0.15, FZ + 2.35), 0.007, 'red:3', 4)
    clutter.sphere(0.1, 'lantern:3', at=(ax + 0.6, wy - 0.17, FZ + 2.03), seg=6, rings=4, scale=(1, 0.8, 1.1))
    # hanging ladles over the grill, sauce bottle shelf over the burners
    PR.ladle_rack(clutter, st['grill']['x'] - 1.2, st['grill']['x'] + 1.2, wy - 0.12, FZ + 2.55)
    clutter.bbox(rx0 + 0.6, wy - 0.3, FZ + 1.8, rx0 + 3.1, wy, FZ + 1.87, 'wood:3')
    for k, (b, c) in enumerate((('red:3', 'cream:5'), ('terra:4', 'jade:3'), ('red:2', 'ink:4'), ('lantern:3', 'red:3'), ('sag:4', 'cream:5'))):
        PR.bottle(clutter, rx0 + 0.85 + k * 0.45, wy - 0.15, FZ + 1.87, b, c, 0.42)
    # herb window boxes under the big front windows
    for (a, b) in (W1, W2, W3, W4):
        front.bbox(a + 0.1, fy0 - 0.34, wz0 - 0.32, b - 0.1, fy0 - 0.06, wz0 - 0.1, 'wood:3', bevel=0.03)
        for k in range(4):
            PR.herb_pot(front, a + 0.5 + k * (b - a - 1.0) / 3, fy0 - 0.2, wz0 - 0.1, 0.13, 'sag:4' if k % 2 else 'sag:3')
    # chopstick cans and stacked bowls
    PR.chopstick_can(clutter, st['rolls']['x'] + 1.05, cab_y0 + 0.25, top)
    PR.chopstick_can(clutter, st['rolls']['x'] + 1.25, cab_y0 + 0.3, top)
    PR.stacked_bowls(clutter, st['banhmi_board']['x'] - 1.4, cab_y0 + 0.35, top, 5)
    # hanging string of pennants of paper lanterns (red) in the kitchen
    for k in range(4):
        x = rx0 + 2.0 + k * 4.2
        clutter.rod((x, ry1 - 3.1, H + 0.2), (x, ry1 - 3.1, H - 0.45), 0.012, 'ink:4', 4)
        clutter.sphere(0.27, 'red:3', at=(x, ry1 - 3.1, H - 0.7), seg=8, rings=5, scale=(1, 1, 0.85))
        clutter.cyl(0.11, 0.04, 'lantern:3', seg=6, at=(x, ry1 - 3.1, H - 0.98))

    # ------------------------------------------------------------------ main sign on the parapet, flip sign, neon OPEN
    sg = kit.mb('SM_sign_main', mat='signs', file='restaurant', extras=ZB)
    sx0, sx1 = rx0 + 1.6, rx0 + 8.0
    sgh = (sx1 - sx0) * 192 / 512
    sz0 = H + 1.0
    frame = kit.mb('SM_sign_frame', outline=0.07, file='restaurant', extras=ZB)
    glow_sign = kit.mb('SM_glow_sign', mat='glow', file='restaurant', extras=ZB)
    sy = ry1 - 0.6  # rooftop sign stands on the back parapet and faces the camera, so it never hides the kitchen
    frame.bbox(sx0 - 0.18, sy, sz0 - 0.1, sx1 + 0.18, sy + 0.25, sz0 + sgh + 0.14, 'wood:3', bevel=0.07)
    for xx in (sx0 + 0.5, sx1 - 0.5):
        frame.bbox(xx - 0.12, sy + 0.05, H + 0.8, xx + 0.12, sy + 0.2, sz0, 'wood:2')
    sg.quad((sx0, sy - 0.005, sz0), (sx1, sy - 0.005, sz0), (sx1, sy - 0.005, sz0 + sgh), (sx0, sy - 0.005, sz0 + sgh), {'rect': sign_uv_rect('main')})
    for k in range(5):
        PR.bulb(glow_sign, sx0 + 0.6 + k * (sx1 - sx0 - 1.2) / 4, sy - 0.12, sz0 + sgh + 0.3, 0.09)
    kit.spot('SPOT_sign', (-1.5, ry0 - 2.2, 0.0), face=0, hint='flip sign Đóng cửa / Mở cửa')

    # flip sign: board with two faces; node pivot at its centre so the app rotates it 180 degrees about Z
    fcx, fcy, fcz = -1.5, ry0 - 0.2, 1.75
    fw, fh = 0.9, 1.1
    flip = kit.mb('SM_flipsign', mat='signs', file='restaurant', extras=ZB, pivot=(fcx, fcy, fcz))
    flip_frame = kit.mb('SM_flipsign_frame', outline=0.04, file='restaurant', extras=ZB)
    uc = sign_uv_rect('flip_closed')
    uo = sign_uv_rect('flip_open')
    flip.quad((fcx - fw / 2, fcy - 0.04, fcz - fh / 2), (fcx + fw / 2, fcy - 0.04, fcz - fh / 2), (fcx + fw / 2, fcy - 0.04, fcz + fh / 2), (fcx - fw / 2, fcy - 0.04, fcz + fh / 2), {'rect': uc})
    flip.quad((fcx + fw / 2, fcy + 0.04, fcz - fh / 2), (fcx - fw / 2, fcy + 0.04, fcz - fh / 2), (fcx - fw / 2, fcy + 0.04, fcz + fh / 2), (fcx + fw / 2, fcy + 0.04, fcz + fh / 2), {'rect': uo})
    flip_frame.rod((fcx - 0.3, fcy, fcz + fh / 2), (fcx - 0.3, fcy, fcz + fh / 2 + 0.25), 0.02, 'ink:4', 4)
    flip_frame.rod((fcx + 0.3, fcy, fcz + fh / 2), (fcx + 0.3, fcy, fcz + fh / 2 + 0.25), 0.02, 'ink:4', 4)

    neon = kit.mb('SM_neon_open', mat='neon', file='restaurant', extras=ZB, pivot=(rx0 + 7.55, ry0 + 0.1, 1.9))
    nx, nz = rx0 + 7.55, 1.55
    neon.quad((nx - 0.8, ry0 + 0.22, nz), (nx + 0.8, ry0 + 0.22, nz), (nx + 0.8, ry0 + 0.22, nz + 0.6), (nx - 0.8, ry0 + 0.22, nz + 0.6),
              {'rect': (0.0, 0.0, 1.0, 1.0)})
    kit.spot('LIGHT_neon', (nx, ry0 + 0.2, nz + 0.3), kind='glow', color='#FF6A3D', intensity=1.2)

    # photo frame (private): border is ordinary geometry, the picture plane is its own node with no texture
    px0 = 3.4
    clutter.bbox(px0 - 0.07, wy - 0.05, FZ + 1.88, px0 + 0.77, wy + 0.0, FZ + 2.58, 'wood:3', bevel=0.02)
    photo = kit.mb('SM_photo_frame', mat='photo', file='restaurant', extras=ZB)
    photo.quad((px0, wy - 0.052, FZ + 1.95), (px0 + 0.7, wy - 0.052, FZ + 1.95), (px0 + 0.7, wy - 0.052, FZ + 2.51), (px0, wy - 0.052, FZ + 2.51), {'rect': (0, 0, 1, 1)})

    # ------------------------------------------------------------------ markers inside the restaurant
    top_y = ys
    kit.spot('SPOT_burner_1', (st['burner_1']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_burner_2', (st['burner_2']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_stove', ((st['burner_1']['x'] + st['burner_2']['x']) / 2, top_y, FZ), face=0, hint='Anh home slot used by src/sim', zone='kitchen')
    kit.spot('SPOT_burner', ((st['burner_1']['x'] + st['burner_2']['x']) / 2, top_y, FZ), face=0, hint='abstract sim slot for the burner pair', zone='kitchen')
    kit.spot('SPOT_grill', (st['grill']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_banhmi_board', (st['banhmi_board']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_board', (st['banhmi_board']['x'], top_y, FZ), face=0, hint='abstract sim slot alias of SPOT_banhmi_board', zone='kitchen')
    kit.spot('SPOT_rolls', (st['rolls']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_drinks', (st['drinks']['x'], top_y, FZ), face=0, zone='kitchen')
    kit.spot('SPOT_pack', (st['pack']['x'], top_y, FZ), face=0, zone='kitchen')
    iy_stand = iy1 + 0.6  # staff stand on the north side of the prep island and face south
    kit.spot('SPOT_oven', (ovx, top_y, FZ), face=0, zone='kitchen', hint='toaster oven on the wall shelf; staff stand here to toast')
    kit.spot('SPOT_soup', (-7.8, iy_stand, FZ), face=180, zone='kitchen', hint='stockpots on the prep island')
    kit.spot('SPOT_fryer', (-4.8, iy_stand, FZ), face=180, zone='kitchen', hint='fryer on the prep island')
    kit.spot('SPOT_window', (rx1 - T - 1.2, win['y'], FZ), face=270, hint='Son hands bags through the east window', zone='front')
    cx_, q0 = L['interior']['cashier'], L['interior']['queue'][0]
    kit.spot('SPOT_counter_staff', (q0[0], cx_['y1'] + 0.65, FZ), face=180, hint='staff side of the indoor cashier counter; front post home slot', zone='front')
    kit.spot('SPOT_counter', (q0[0], q0[1], FZ), face=0, hint='guest side of the cashier counter, queue head', zone='front')
    kit.spot('SPOT_door', (door['x'], ry0 - 0.6, 0.0), face=0)
    kit.spot('SPOT_offstage_staff', (bd['x'], ry1 + 2.8, 0.0), face=180, hint='behind the back door, off camera for BRB')
    kit.spot('SPOT_cat', (rx1 - T - 0.28, wy1 - 0.2, FZ + 1.5), face=180, hint='lucky cat on the window shelf')
    kit.spot('SPOT_altar', (ax, wy - 0.2, FZ + 2.1), face=180)
    kit.spot('SPOT_photo', (px0 + 0.35, wy - 0.06, FZ + 2.23), face=180, hint='private photo frame, texture loaded only in the gift build')
    # kitchen Collision proxies
    # collision boxes of the outer walls (front wall in pieces around the door): the follow camera and the navmesh checks use them
    col = kit.mb('COL_restaurant', file='restaurant', extras={'hidden': True})
    col.bbox(rx0, ry1 - T, 0, rx1, ry1, H, 'cream')
    col.bbox(rx0, ry0, 0, rx0 + T, ry1, H, 'cream')
    col.bbox(rx1 - T, ry0, 0, rx1, ry1, H, 'cream')
    col.bbox(rx0, fy0, 0, gx0, fy1, H, 'cream')
    col.bbox(gx1, fy0, 0, rx1, fy1, H, 'cream')
    IN.build(kit, L)
    kit.spot('SPOT_roof_centre', ((rx0 + rx1) / 2, (ry0 + ry1) / 2, H), face=0, hint='camera/cutaway reference')


def _sign_quad(mb, key, x, y, z, w, h, facing='S'):
    """Sign quad on a vertical plane at y, normal toward -Y (south)."""
    mb.quad((x, y, z), (x + w, y, z), (x + w, y, z + h), (x, y, z + h), {'rect': sign_uv_rect(key)})
