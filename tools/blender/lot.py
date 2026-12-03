"""The restaurant lot (plan 3.4): patio, lane, parking, street furniture, lights, markers, nav source."""
import math

import drivethru as DT
import props as PR
import streets as ST
from common import bezier_points, fillet, resample, face_deg_to_vec
from textures import sign_uv_rect


def build(kit, ctx, L):
    near, far = {'zone': 'near'}, {'zone': 'far'}  # v5 6.3: lot, lane, patio, parking are near; sidewalk furniture is far
    g = kit.mb('SM_ground', extras=near)  # shared with streets.build
    lotp = kit.mb('SM_lot_props', outline=0.07, ao=True, extras=near)
    furn = kit.mb('SM_street_furniture', outline=0.06, ao=True, extras=far)
    glow_s = kit.mb('SM_glow_string', mat='glow', extras=near)
    glow_l = kit.mb('SM_glow_street', mat='glow', extras=far)
    sail = kit.mb('SM_shadesail', mat='sail', extras=near)
    lotsign = kit.mb('SM_lot_signs', mat='signs', extras=near)
    cars = kit.mb('SM_parked_cars', outline=0.07, ao=True, extras=near)

    R = L['restaurant']
    rx0, ry0 = R['min']
    rx1, ry1 = R['max']
    patio = L['patio']
    (px0, py0), (px1, py1) = patio['min'], patio['max']

    # ------------------------------------------------------------------ gravel beds (DG with rocks)
    for b in L.get('gravel_beds', []):
        (bx0, by0), (bx1, by1) = b['min'], b['max']
        g.slab(bx0, by0, bx1, by1, 0.0, 0.06, 'adobe:2', top='adobe:1', cell=3.0)
        n = int((bx1 - bx0) * (by1 - by0) / 9)
        for k in range(n):  # deterministic scatter of pebbles
            u = ((k * 0.61803) % 1.0)
            v = ((k * 0.43267 + 0.31) % 1.0)
            g.sphere(0.12 + 0.05 * ((k * 7) % 3) / 2, 'adobe:%d' % (2 + k % 3), at=(bx0 + 0.3 + u * (bx1 - bx0 - 0.6), by0 + 0.3 + v * (by1 - by0 - 0.6), 0.07), seg=5, rings=3, scale=(1, 1, 0.6))

    # ------------------------------------------------------------------ patio, front apron and path
    g.slab(px0, py0, px1, py1, 0.0, 0.08, 'terra:4', checker=['terra:5', 'terra:6'], cell=1.5)
    g.slab(rx0, py1, rx1 + 0.4, ry0, 0.0, 0.085, 'adobe:5', checker=['adobe:5', 'adobe:6'], cell=1.0, sides=False)
    fp = L['front_path']
    g.slab(fp['x'] - fp['w'] / 2, ctx['sidewalk_edge_y'], fp['x'] + fp['w'] / 2, py1, 0.0, 0.095, 'adobe:6', checker=['adobe:6', 'adobe:5'], cell=1.1)
    # low planter wall around the patio (gaps for the path)
    gx0, gx1 = fp['x'] - fp['w'] / 2 - 0.1, fp['x'] + fp['w'] / 2 + 0.1
    lotp.bbox(px0 - 0.25, py0 - 0.25, 0.0, px1 + 0.25, py0, 0.38, 'terra:3', bevel=0.05, top='terra:4')
    lotp.bbox(px0 - 0.25, py0, 0.0, px0, py1, 0.38, 'terra:3', bevel=0.05, top='terra:4')
    lotp.bbox(px1, py0, 0.0, px1 + 0.25, py1, 0.38, 'terra:3', bevel=0.05, top='terra:4')
    # (south side is the lot front, open towards the path; the south wall above is split around the path)
    # ------------------------------------------------------------------ parking
    pk = L['parking']
    sx0, sy0, sw, sd, n = pk['x0'], pk['y0'], pk['stall_w'], pk['stall_d'], pk['count']
    g.slab(sx0 - 0.4, sy0 - 0.2, sx0 + n * sw + 0.4, sy0 + sd + 5.4, 0.0, 0.12, 'ink:4', cell=2.5)
    for k in range(n + 1):
        g.bbox(sx0 + k * sw - 0.06, sy0, 0.12, sx0 + k * sw + 0.06, sy0 + sd, 0.135, 'cream:3')
    for k in range(n):
        lotp.bbox(sx0 + k * sw + 0.4, sy0 + sd - 0.55, 0.12, sx0 + (k + 1) * sw - 0.4, sy0 + sd - 0.3, 0.3, 'adobe:4', bevel=0.03)  # wheel stop
    # drive aisle connector to the main street (parking entry)
    ex = sx0 + 3.5 * sw
    g.slab(ex - 2.2, ctx['sidewalk_edge_y'] - 4.2, ex + 2.2, sy0, 0.0, 0.125, 'ink:4', cell=2.2, sides=False)
    for idx, kind in pk.get('parked', {}).items():
        i = int(idx)
        car(cars, sx0 + (i + 0.5) * sw, sy0 + sd / 2, 90 + 0, kind)
    kit.spot('SPOT_parking_entry', (ex, sy0 - 4.5, 0.12), face=0)
    for i in range(n):
        kit.spot(f'SPOT_parking_{i + 1}', (sx0 + (i + 0.5) * sw, sy0 + sd / 2, 0.12), face=0)

    # ------------------------------------------------------------------ drive-thru lane (see drivethru.py)
    ln = L['lane']
    pts = fillet([(p[0], p[1], 0) for p in ln['pts']], ln['corner_radius'], 10)
    kit.path('PATH_lane', [(p[0], p[1], 0.135) for p in pts])
    lx = ln['pts'][1][0]
    oy, wyy = ln['order_y'], ln['window_y']
    kit.spot('SPOT_order_point', (lx, oy, 0.135), face=0, hint='car stops here, speaker post to the west')
    kit.spot('SPOT_window_car', (lx, wyy, 0.135), face=0, hint='car stops here for pickup')
    DT.build(kit, ctx, L, g, lotp, lotsign, kit.mb('SM_lane_curbs', outline=0.04, ao=True, extras=near), kit.mb('SM_lane_paint', extras=near), kit.mb('SM_lane_decals', mat='decal', extras=near), glow_l)
    mb_ = L['menuboard']['pos']
    kit.spot('SPOT_menuboard', (mb_[0], mb_[1] - 0.6, 0.0), face=270 - 0, hint='drive-thru menu board; the car at SPOT_order_point reads it')

    # ------------------------------------------------------------------ patio furniture
    seat_n = {}
    for t in patio['tables']:
        tx, ty = t['pos']
        seats = PR.table_set(lotp, tx, ty, t['seats'])
        for j, (sx_, sy_, fdeg) in enumerate(seats):
            kit.spot(f"SEAT_T{t['id']}_{j + 1}", (sx_, sy_, 0.08), face=fdeg, area='patio')
        kit.spot(f"SPOT_table_{t['id']}", (tx, ty, 0.08), face=0, area='patio')
    kit.spot('SPOT_patio', ((px0 + px1) / 2, (py0 + py1) / 2, 0.08), face=0, hint='abstract sim slot: patio centre')
    # chalkboard menu (A-frame) near the entrance
    cbx, cby = fp['x'] + 2.3, py1 - 0.8
    lotp.push((cbx, cby, 0), -12)
    for s in (-1, 1):
        lotp.rod((s * 0.45, 0.0, 0.0), (s * 0.3, 0.35, 1.45), 0.04, 'wood:3', 5)
    lotp.bbox(-0.6, -0.12, 0.28, 0.6, -0.02, 1.7, 'wood:3', bevel=0.04)
    lotp.pop()
    lotsign.push((cbx, cby, 0), -12)
    lotsign.quad((-0.5, -0.03, 0.34), (0.5, -0.03, 0.34), (0.5, -0.03, 1.66), (-0.5, -0.03, 1.66), {'rect': sign_uv_rect('chalkboard')})
    lotsign.pop()
    # bougainvillea pots (Saigon-red tints, not magenta)
    for (bx, by) in L.get('bougainvillea_pots', []):
        PR.pot_plant(lotp, bx, by, 0.34, 'red:6', 'sag:3', 0.55)
    # shade sail on four poles: tinted, partly translucent fabric over the empty east end of the patio, with tension lines
    s0 = patio['sail']
    for (x, y, z) in s0:
        lotp.cyl(0.09, z, 'ink:4', seg=6, at=(x, y, 0.08))
        lotp.sphere(0.12, 'lantern:3', at=(x, y, z + 0.05), seg=6, rings=3)  # ring bolt on top of each pole
    order = [s0[0], s0[1], s0[2], s0[3]]
    top_q = [tuple(p) for p in order]
    sail.poly(top_q, 'red:4')
    sail.poly([(p[0], p[1], p[2] - 0.012) for p in reversed(order)], 'red:4')
    cx = sum(p[0] for p in s0) / 4
    cy_ = sum(p[1] for p in s0) / 4
    # tension cables: each corner to the pole top, plus a hem of cable around the edge and two seams
    for a, b in zip(order, order[1:] + order[:1]):
        lotp.rod((a[0], a[1], a[2] + 0.03), (b[0], b[1], b[2] + 0.03), 0.028, 'ink:5', 4)
    for a, b in ((order[0], order[2]), (order[1], order[3])):
        lotp.rod((a[0], a[1], a[2] + 0.025), (b[0], b[1], b[2] + 0.025), 0.016, 'ink:6', 4)
    my = patio['mist_y']
    for xx in (px0 - 0.2, (px0 + px1) / 2 - 3, px1 - 0.4):
        lotp.cyl(0.06, 2.8, 'ink:5', seg=6, at=(xx, my, 0.08))
    lotp.rod((px0 - 0.2, my, 2.8), (px1 - 0.4, my, 2.8), 0.03, 'ink:6', 5)
    nn = 12
    for k in range(nn):
        x = px0 + 0.4 + k * (px1 - px0 - 1.2) / (nn - 1)
        lotp.cyl(0.04, 0.12, 'cream:5', seg=4, at=(x, my, 2.66))
    for k, x in enumerate((px0 + 4, (px0 + px1) / 2, px1 - 4)):
        kit.spot(f'SPOT_mist_{k + 1}', (x, my, 2.66), face=0, hint='misting nozzle cluster, spray on hot days')
    # string lights between six poles (glow geometry merged; LIGHT_string_* anchors)
    poles = [(px0 - 0.2, py1 - 0.3), ((px0 + px1) / 2 - 1.5, py1 - 0.3), (px1 + 0.0, py1 - 0.3)]
    south = [(px0 - 0.2, my + 0.3), ((px0 + px1) / 2 - 1.5, my + 0.3), (px1 - 0.4, my + 0.3)]
    for (x, y) in poles + south:
        lotp.cyl(0.07, 3.6, 'wood:2', seg=6, at=(x, y, 0.08))
    strands = []
    for row in (poles, south):
        for a, b in zip(row, row[1:]):
            strands.append(((a[0], a[1], 3.55), (b[0], b[1], 3.55)))
    for a, b in zip(poles, south):
        strands.append(((a[0], a[1], 3.55), (b[0], b[1], 3.55)))
    li = 0
    for (a, b) in strands:
        L_ = math.dist(a, b)
        m = max(3, int(L_ / 1.5))
        prev = a
        for k in range(1, m + 1):
            t = k / m
            sag = 0.45 * math.sin(math.pi * t)
            p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] - sag)
            lotp.rod(prev, p, 0.012, 'ink:5', 3)
            if k < m:
                PR.bulb(glow_s, p[0], p[1], p[2] - 0.1, 0.09)
                if li % 4 == 0:
                    kit.spot(f'LIGHT_string_{li // 4 + 1}', (p[0], p[1], p[2] - 0.1), kind='glow', color='#FFD27A', intensity=0.6)
                li += 1
            prev = p

    # ------------------------------------------------------------------ mailbox with the pink carnation (v2 rule)
    mx, my_ = L['mailbox']['pos']
    PR.mailbox(lotp, mx, my_)  # the mailbox stands on the lot's front path (near zone), not on the far sidewalk
    PR.carnation(lotp, mx + 0.85, my_ - 0.1)
    kit.spot('SPOT_mailbox', (mx, my_ - 0.8, 0.0), face=0, hint='wooden mailbox; letter is loaded only in the private gift build')
    kit.spot('SPOT_carnation', (mx + 0.85, my_ - 0.4, 0.0), face=0)

    # ------------------------------------------------------------------ street furniture
    sf = L['street_furniture']
    PR.hydrant(furn, *sf['hydrant'])
    PR.newspaper_box(furn, *sf['newspaper_box'])
    PR.bike_rack(furn, sf['bike_rack'][0], sf['bike_rack'][1], 0)
    PR.bench(furn, sf['bench'][0], sf['bench'][1], 0)
    PR.trash_can(furn, *sf['trash'])
    for k, (x, y) in enumerate(sf['streetlights']):
        PR.streetlight(furn, x, y, 0 if y < -20 else (-90 if x < 0 else 90), glow=glow_l)
        kit.spot(f'LIGHT_street_{k + 1}', (x, y + (1.35 if y < -20 else 0), 4.7), kind='glow', color='#FFD27A', intensity=1.0)
    PR.traffic_light(furn, *sf['traffic_light'])
    kit.spot('SPOT_hydrant', (sf['hydrant'][0], sf['hydrant'][1] - 0.6, 0.0), face=0)
    kit.spot('SPOT_bench', (sf['bench'][0], sf['bench'][1] - 0.7, 0.1), face=0)
    kit.spot('SPOT_bike_rack', (sf['bike_rack'][0], sf['bike_rack'][1] - 0.7, 0.0), face=0)
    kit.spot('SPOT_newspaper', (sf['newspaper_box'][0], sf['newspaper_box'][1] - 0.7, 0.0), face=0)
    # bus / light-rail stop: shelter, bench, sign
    stx, sty = L['stop']['pos']
    furn.bbox(stx - 2.6, sty + 0.5, 0.1, stx + 2.6, sty + 0.62, 2.5, 'jade:7', bevel=0.02)
    for xx in (stx - 2.6, stx + 2.6):
        furn.bbox(xx - 0.07, sty - 0.7, 0.1, xx + 0.07, sty + 0.62, 2.6, 'ink:4', bevel=0.02)
    furn.bbox(stx - 2.9, sty - 0.9, 2.55, stx + 2.9, sty + 0.8, 2.78, 'jade:3', bevel=0.06, top='jade:2')
    PR.bench(furn, stx, sty + 0.1, 0, 2.6)
    furn.cyl(0.05, 2.5, 'ink:4', seg=6, at=(stx + 4.1, sty - 0.4, 0.1))
    furn.cyl(0.38, 0.06, 'jade:3', seg=12, at=(stx + 4.1, sty - 0.44, 2.35))
    kit.spot('SPOT_stop', (stx, sty - 0.8, 0.1), face=0, hint='bus / light-rail stop, passengers wait here')

    # walk spawn and exit markers on the sidewalks
    sl = ctx['slab']
    kit.spot('SPOT_spawn_walk_E', (sl['max'][0] - 2.5, ctx['sidewalk_y'], 0.1), face=90)
    kit.spot('SPOT_spawn_walk_W', (sl['min'][0] + 2.5, ctx['sidewalk_y'], 0.1), face=270)
    # patio run: window hand-off to the tables
    # (v5 6.2: the food leaves through the front door now, the route follows the door waypoints of lot.interior)
    wp = L['interior']['waypoints']
    kit.path('PATH_patio_run', fillet([(rx1 - 2.0, 12.2, 0.12), (4.6, 10.0, 0.12), (wp['floor_n'][0], wp['floor_n'][1], 0.12), (wp['door_in'][0], wp['door_in'][1], 0.12), (wp['door_out'][0], wp['door_out'][1], 0.09), (fp['x'], py1 - 0.5, 0.085), (-3.0, py1 - 2.5, 0.085), (-9.5, py1 - 5.5, 0.085)], 1.5, 6))

    # ------------------------------------------------------------------ navmesh source and collision proxies
    nav = kit.mb('NAV_walkable', extras={'hidden': True})
    for (a, b, c_, d) in ctx['nav_rects']:
        nav.slab(a, b, c_, d, 0.0, 0.1, 'cream', sides=False)
    nav.slab(px0, py0, px1, py1, 0.0, 0.085, 'cream', sides=False)
    nav.slab(rx0, py1, rx1, ry0, 0.0, 0.09, 'cream', sides=False)
    # the dining floor, the door and the queue area (not the kitchen or the cashier zone: staff walk the waypoint graph)
    I, FZ = L['interior'], R['floor_z']
    iy0 = ry0 + R['wall_t'] + 0.2
    pass_y = I['pass_wall']['y'] - 0.45
    split = I['cashier']['y0'] - 0.3
    dx0, dx1 = rx0 + R['wall_t'] + 0.25, rx1 - R['wall_t'] - 0.25
    nav.slab(dx0, iy0, dx1, split, 0.0, FZ, 'cream', sides=False)
    nav.slab(dx0, split, I['cashier']['x0'] - 0.3, pass_y, 0.0, FZ, 'cream', sides=False)
    dxa, dxb = L['door']['x'] - L['door']['w'] / 2 + 0.2, L['door']['x'] + L['door']['w'] / 2 - 0.2
    nav.slab(dxa, ry0 - 0.3, dxb, iy0 + 0.1, 0.0, 0.1, 'cream', sides=False)
    nav.slab(fp['x'] - fp['w'] / 2, ctx['sidewalk_edge_y'], fp['x'] + fp['w'] / 2, py1, 0.0, 0.1, 'cream', sides=False)
    nav.slab(sx0, sy0 + sd, sx0 + n * sw, sy0 + sd + 5.2, 0.0, 0.125, 'cream', sides=False)
    col = kit.mb('COL_props', extras={'hidden': True})
    for t in patio['tables']:
        col.cyl(1.0, 1.0, 'cream', seg=8, at=(t['pos'][0], t['pos'][1], 0.08))


def car(mb, x, y, yaw, kind='sedan'):
    """Simple chunky stylized car in palette colours; wheels are separate primitives of the same mesh."""
    body = {'sedan': 'jade:4', 'stationwagon': 'terra:4', 'hatchback': 'red:4'}.get(kind, 'jade:4')
    mb.push((x, y, 0.12), yaw)
    L_ = 4.4 if kind != 'stationwagon' else 4.7
    mb.bbox(-L_ / 2, -0.95, 0.35, L_ / 2, 0.95, 1.0, body, bevel=0.18)
    cab = (-0.55, 0.9) if kind == 'sedan' else (-0.55, 1.3)
    mb.bbox(cab[0] - 0.55, -0.85, 1.0, cab[1] + 0.2 if kind == 'sedan' else 1.7, 0.85, 1.62, 'cream:5', bevel=0.16, top=body)
    mb.bbox(cab[0] - 0.5, -0.9, 1.05, cab[1] + 0.15 if kind == 'sedan' else 1.65, 0.9, 1.5, 'jade:7', bevel=0.05)
    for sx in (-1.4, 1.4):
        for sy in (-0.95, 0.95):
            mb.push((sx, sy, 0.42), 0, 1.0, 90)
            mb.cyl(0.42, 0.28 if True else 0, 'ink:2', seg=10, at=(0, 0, -0.14), bevel=0.04)
            mb.pop()
    for sy in (-0.7, 0.7):
        mb.bbox(L_ / 2 - 0.06, sy - 0.2, 0.62, L_ / 2 + 0.02, sy + 0.2, 0.8, 'lantern:3')
        mb.bbox(-L_ / 2 - 0.02, sy - 0.2, 0.62, -L_ / 2 + 0.06, sy + 0.2, 0.78, 'red:2')
    mb.pop()
