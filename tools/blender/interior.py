"""AS restaurant dining room (v5 6.2-6.4, M12 step 3): the front half of the deepened building.

build(kit, L) is called from restaurant.py with the lot block of tools/osm/corner.layout.json (L['interior'] has every
position). Palette swatches only; outlines on furniture and counters, none on the floor. Mesh names follow v5 6.3, every mesh
is a "building" zone mesh. Nothing here is copied or traced from any game, restaurant or photo.
"""
import math

import props as PR
from textures import menu_items, sign_uv_rect

ZB = {'zone': 'building'}
# v6 10.2: the walk zone of every waypoint (tap to move clamps to these)
WAY_ZONE = {'kitchen_w': 'kitchen', 'kitchen_e': 'kitchen', 'gate': 'kitchen', 'handoff': 'kitchen', 'back': 'kitchen', 'cashier': 'front', 'door_in': 'floor', 'floor_n': 'floor', 'floor_c': 'floor', 'floor_w': 'floor', 'door_out': 'street'}
COUNTER_H = 1.05


def _strips(mb, x0, x1, y, z0, z1, tones=('jade:3', 'jade:4'), step=0.32):
    """Tongue-and-groove panel: vertical boards on the south face (normal -Y) of a wall at `y`."""
    n = max(1, int(round((x1 - x0) / step)))
    w = (x1 - x0) / n
    for k in range(n):
        a = x0 + k * w
        mb.quad((a, y, z0), (a + w, y, z0), (a + w, y, z1), (a, y, z1), tones[k % 2])


def build(kit, L):
    R, I = L['restaurant'], L['interior']
    rx0, ry0 = R['min']
    rx1, ry1 = R['max']
    H, T, FZ = R['wall_h'], R['wall_t'], R['floor_z']
    X0, X1 = rx0 + T, rx1 - T  # inner faces of the west and east walls
    Y0 = ry0 + T  # inner face of the front wall

    floor = kit.mb('SM_dining_floor', file='restaurant', ao=True, extras=ZB)
    passw = kit.mb('SM_pass_wall', outline=0.04, file='restaurant', ao=True, extras=ZB)
    cnt = kit.mb('SM_cashier_counter', outline=0.04, file='restaurant', ao=True, extras=ZB)
    furn = kit.mb('SM_dining_furniture', outline=0.035, file='restaurant', ao=True, extras=ZB)
    decor = kit.mb('SM_dining_decor', outline=0.03, file='restaurant', ao=True, extras=ZB)
    glow = kit.mb('SM_glow_lanterns', mat='glow', file='restaurant', extras=ZB)
    signs = kit.mb('SM_interior_signs', mat='signs', file='restaurant', extras=ZB)
    col = kit.mb('COL_interior', file='restaurant', extras={'hidden': True})

    pw = I['pass_wall']
    py = pw['y']
    floor_end = py  # the kitchen floor (restaurant.py) starts here

    # ------------------------------------------------------------------ floor: warm wood planks, 0.3 m boards, alternating tones
    nb = max(1, int(round((floor_end - Y0) / 0.3)))
    for j in range(nb):
        ya = Y0 + (floor_end - Y0) * j / nb
        yb = Y0 + (floor_end - Y0) * (j + 1) / nb
        tone = 'wood:5' if j % 2 == 0 else 'wood:6'
        floor.slab(X0, ya, X1, yb, 0.0, FZ, tone, cell=1.6, top=tone, sides=False)

    # ------------------------------------------------------------------ pass half-wall with a shelf (plates wait on it)
    thick = 0.3
    top_wall = FZ + pw['h']
    shelf_top = FZ + pw['shelf_h']
    passw.bbox(pw['x0'], py - thick / 2, FZ, pw['x1'], py + thick / 2, top_wall, 'jade:3')
    _strips(passw, pw['x0'] + 0.04, pw['x1'] - 0.04, py - thick / 2 - 0.004, FZ + 0.2, top_wall - 0.03)
    passw.bbox(pw['x0'] - 0.02, py - thick / 2 - 0.02, FZ, pw['x1'] + 0.02, py - thick / 2 + 0.02, FZ + 0.2, 'terra:2', bevel=0.02)
    passw.bbox(pw['x0'] - 0.06, py - thick / 2 - 0.12, top_wall, pw['x1'] + 0.06, py + thick / 2 + 0.16, shelf_top, 'wood:4', bevel=0.025, top='wood:5')
    passw.bbox(pw['x1'] - 0.12, py - thick / 2 - 0.1, FZ, pw['x1'] + 0.12, py + thick / 2 + 0.12, shelf_top + 0.25, 'jade:2', bevel=0.03)  # end post by the gate
    col.bbox(pw['x0'], py - 0.2, 0.0, pw['x1'], py + 0.2, H, 'cream')

    # plates and bowls waiting on the shelf, bell by the gate end
    for k in range(3):
        PR.bowl(passw, 0.2 - 0.34 * k, py + 0.02, shelf_top, 0.19, 'cream:4' if k % 2 else 'cream:6', 'jade:3', 'terra:5')
    PR.stacked_bowls(passw, -1.5, py + 0.03, shelf_top, 4)
    # Wi-Fi chalk sign on a small easel on the shelf (no network name)
    wx = -4.4
    passw.bbox(wx - 0.34, py - 0.06, shelf_top, wx + 0.34, py - 0.02, shelf_top + 0.5, 'wood:3', bevel=0.015)
    signs.quad((wx - 0.30, py - 0.065, shelf_top + 0.05), (wx + 0.30, py - 0.065, shelf_top + 0.05), (wx + 0.30, py - 0.065, shelf_top + 0.45), (wx - 0.30, py - 0.065, shelf_top + 0.45), {'rect': sign_uv_rect('wifi')})
    # hanging herb pots on a rail above the pass (the cook stays visible below it)
    rail_z = shelf_top + 1.15
    for xx in (-6.2, -1.0):
        decor.bbox(xx - 0.04, py - 0.04, shelf_top, xx + 0.04, py + 0.04, rail_z, 'wood:3')
    decor.rod((-6.2, py, rail_z), (-1.0, py, rail_z), 0.03, 'wood:3', 5)
    for k in range(5):
        x = -5.7 + k * 1.0
        decor.rod((x, py, rail_z), (x, py, rail_z - 0.3), 0.01, 'ink:4', 3)
        PR.herb_pot(decor, x, py, rail_z - 0.62, 0.14, 'sag:4' if k % 2 else 'sag:3')

    # kitchen gate: a post on each side and a half door swung open toward the kitchen
    gate = I['kitchen_gate']
    passw.bbox(gate['x1'] - 0.06, py - 0.12, FZ, gate['x1'] + 0.06, py + 0.12, FZ + 1.15, 'jade:2', bevel=0.02)
    passw.bbox(gate['x1'] - 0.14, py + 0.14, FZ + 0.1, gate['x1'] - 0.08, py + 0.92, FZ + 1.0, 'jade:4', bevel=0.02)

    # ------------------------------------------------------------------ cashier counter and its return
    c = I['cashier']
    ctop = FZ + COUNTER_H
    cnt.bbox(c['x0'], c['y0'], FZ, c['x1'], c['y1'], ctop - 0.06, 'jade:3')
    _strips(cnt, c['x0'] + 0.04, c['x1'] - 0.04, c['y0'] - 0.004, FZ + 0.18, ctop - 0.09)
    cnt.bbox(c['x0'] - 0.02, c['y0'] - 0.02, FZ, c['x1'] + 0.0, c['y0'] + 0.02, FZ + 0.18, 'terra:2', bevel=0.02)
    cnt.bbox(c['x0'] - 0.06, c['y0'] - 0.14, ctop - 0.07, c['x1'], c['y1'] + 0.06, ctop, 'cream:5', bevel=0.02)
    ret = c['return']
    cnt.bbox(ret['x0'], c['y1'], FZ, ret['x1'], ret['y1'], ctop - 0.06, 'jade:3')
    cnt.bbox(ret['x0'] - 0.05, c['y1'], ctop - 0.07, ret['x1'] + 0.02, ret['y1'], ctop, 'cream:5', bevel=0.02)
    col.bbox(c['x0'], c['y0'], 0.0, c['x1'], c['y1'], ctop, 'cream')
    col.bbox(ret['x0'], c['y1'], 0.0, ret['x1'], ret['y1'], ctop, 'cream')
    # register: boxes in ink, a little screen, a drawer
    cnt.bbox(4.4, 6.18, ctop, 5.05, 6.55, ctop + 0.18, 'ink:4', bevel=0.03)
    cnt.bbox(4.55, 6.3, ctop + 0.18, 4.95, 6.38, ctop + 0.5, 'ink:3', bevel=0.02)
    cnt.bbox(4.6, 6.255, ctop + 0.24, 4.9, 6.29, ctop + 0.44, 'jade:7')
    # lucky-money stand (generic red envelopes, no text), napkins, tip jar, bell
    cnt.bbox(3.35, 6.2, ctop, 3.75, 6.5, ctop + 0.05, 'wood:3')
    for k in range(3):
        cnt.bbox(3.4 + k * 0.1, 6.34 - k * 0.02, ctop + 0.05, 3.48 + k * 0.1, 6.38 - k * 0.02, ctop + 0.3, 'red:3')
    cnt.bbox(5.5, 6.2, ctop, 5.75, 6.4, ctop + 0.2, 'jade:3', bevel=0.02)
    PR.tip_jar(cnt, 6.9, 6.35, ctop)
    PR.bell(cnt, 6.35, 6.25, ctop)
    kit.spot('SPOT_bell', (6.35, 6.25, ctop + 0.18), face=180, hint='service bell on the cashier counter')
    # ticket rail: two posts and a rod over the staff side, ticket #001 rests on the counter below
    for xx in (3.15, 4.0):
        cnt.rod((xx, 6.55, ctop), (xx, 6.55, ctop + 0.5), 0.02, 'ink:4', 4)
    cnt.rod((3.15, 6.55, ctop + 0.5), (4.0, 6.55, ctop + 0.5), 0.02, 'ink:4', 4)
    for k in range(4):
        cnt.bbox(3.22 + k * 0.2, 6.53, ctop + 0.2 - (k % 2) * 0.04, 3.34 + k * 0.2, 6.57, ctop + 0.48, 'cream:5' if k else 'lantern:5')
    kit.spot('SPOT_ticket_001', (3.7, 6.3, ctop + 0.02), face=180, hint='first ticket rests on the counter by the rail')

    # ------------------------------------------------------------------ v6 drinks bar (cashier zone, staff side; v6 10.1, 10.3)
    bv = L['stations_v6']['bar']
    bc = bv['counter']
    btop = FZ + 1.0
    cnt.bbox(bc['x0'], bc['y0'], FZ, bc['x1'], bc['y1'], btop - 0.05, 'jade:3')
    _strips(cnt, bc['x0'] + 0.04, bc['x1'] - 0.04, bc['y0'] - 0.004, FZ + 0.15, btop - 0.08)
    cnt.bbox(bc['x0'] - 0.04, bc['y0'] - 0.06, btop - 0.06, bc['x1'] + 0.04, bc['y1'] + 0.04, btop, 'cream:5', bevel=0.02)
    col.bbox(bc['x0'], bc['y0'], 0.0, bc['x1'], bc['y1'], btop, 'cream')
    PR.drink_fridge(cnt, glow, bv['fridge']['x'], bv['fridge']['y'], FZ, bv['fridge']['w'])
    col.bbox(bv['fridge']['x'] - bv['fridge']['w'] / 2, bv['fridge']['y'] - 0.31, 0.0, bv['fridge']['x'] + bv['fridge']['w'] / 2, bv['fridge']['y'] + 0.31, 1.9, 'cream')
    tx_, ty_ = bv['tower']['x'], bv['tower']['y']
    PR.beer_tower(cnt, tx_, ty_, btop)
    PR.blender(cnt, bc['x0'] + 0.3, ty_ + 0.05, btop)
    PR.fruit_basket(cnt, bc['x0'] + 0.62, ty_ + 0.2, btop)
    PR.sugarcane(decor, bc['x1'] - 0.2, bc['y1'] - 0.2, btop)
    PR.glass_rack(decor, tx_ + 0.3, bc['x1'] - 0.25, bc['y0'] + 0.25, btop)
    PR.wine_rack(decor, 5.9, bc['y1'] - 0.02, btop + 0.0, 0)
    kit.spot('SPOT_bar', ((bc['x0'] + bc['x1']) / 2, bc['y0'] - 0.55, FZ), face=0, zone='front', hint='drinks bar in the cashier zone, staff side: fridge, beer tower, juice and wine')

    # ------------------------------------------------------------------ indoor menu board (hangs over the cashier, faces south)
    mbd = I['menu_board']
    by = mbd['y']
    beam_z0 = H - 0.34
    cnt.bbox(mbd['x0'] - 0.5, by - 0.18, beam_z0, X1, by + 0.18, H - 0.04, 'wood:3', bevel=0.03)  # ceiling beam over the cashier
    for xx in (mbd['x0'] + 0.3, mbd['x1'] - 0.3):
        cnt.rod((xx, by, mbd['z1']), (xx, by, beam_z0), 0.02, 'ink:4', 4)
    # the follow camera of the cashier stands right behind this beam and board: they are solid for it (otherwise it ends up inside them)
    col.bbox(mbd['x0'] - 0.5, by - 0.18, beam_z0, X1, by + 0.18, H - 0.04, 'cream')
    col.bbox(mbd['x0'] - 0.08, by - 0.04, mbd['z0'] - 0.08, mbd['x1'] + 0.08, by + 0.1, mbd['z1'] + 0.08, 'cream')
    cnt.bbox(mbd['x0'] - 0.08, by - 0.02, mbd['z0'] - 0.08, mbd['x1'] + 0.08, by + 0.1, mbd['z1'] + 0.08, 'wood:2', bevel=0.03)
    signs.quad((mbd['x0'], by - 0.025, mbd['z0']), (mbd['x1'], by - 0.025, mbd['z0']), (mbd['x1'], by - 0.025, mbd['z1']), (mbd['x0'], by - 0.025, mbd['z1']), {'rect': sign_uv_rect('menu_indoor')})
    kit.spot('SPOT_menu_indoor', ((mbd['x0'] + mbd['x1']) / 2, by - 0.05, (mbd['z0'] + mbd['z1']) / 2), face=180, hint='indoor menu board, opens the Thực đơn panel')

    # ------------------------------------------------------------------ tables, chairs, seats
    for t in I['tables']:
        tx, ty = t['pos']
        seats = PR.dining_table(furn, tx, ty, t['seats'], z=FZ)
        for j, (sx, sy, fdeg) in enumerate(seats):
            kit.spot(f"SEAT_T{t['id']}_{j + 1}", (sx, sy, FZ), face=fdeg, area='indoor')
        kit.spot(f"SPOT_table_{t['id']}", (tx, ty, FZ), face=0, area='indoor')
    kit.spot('SPOT_dining', (-5.0, 6.0, FZ), face=0, hint='dining room centre for abstract slots')

    # ------------------------------------------------------------------ lanterns: paper lanterns over every table, glow quads kept in one mesh
    for k, (lx, ly) in enumerate(I['lanterns']):
        zc = 2.9
        decor.rod((lx, ly, H - 0.05), (lx, ly, zc + 0.3), 0.012, 'ink:4', 3)  # short cord, the roof is hidden in the interior view
        decor.cyl(0.1, 0.06, 'red:3', seg=6, at=(lx, ly, zc + 0.24))
        decor.cyl(0.1, 0.06, 'red:3', seg=6, at=(lx, ly, zc - 0.3))
        glow.sphere(0.25, 'lantern', at=(lx, ly, zc), seg=8, rings=4, scale=(1, 1, 1.05))
        kit.spot(f'LIGHT_lantern_{k + 1}', (lx, ly, zc), kind='glow', color='#FFD27A', intensity=0.9)

    # ------------------------------------------------------------------ host stand, plants, décor checklist (v5 6.4)
    hx, hy = I['host_stand']
    PR.host_stand(furn, hx, hy, 0, z=FZ)
    for (px_, py_) in I['plants']:
        PR.indoor_plant(decor, px_, py_, z=FZ)
    # three framed prints on the west wall (generic still lifes: claypot, banh mi, phin; no photos)
    for k, (kind, ya) in enumerate((('claypot', 4.0), ('banhmi', 5.6), ('phin', 7.2))):
        decor.bbox(X0, ya - 0.04, FZ + 1.55, X0 + 0.05, ya + 0.62, FZ + 2.36, 'wood:3', bevel=0.02)
        signs.quad((X0 + 0.055, ya, FZ + 1.6), (X0 + 0.055, ya + 0.58, FZ + 1.6), (X0 + 0.055, ya + 0.58, FZ + 2.31), (X0 + 0.055, ya, FZ + 2.31), {'rect': sign_uv_rect('print_' + kind)})
    # wall shelf with a fruit plate and a small fan
    decor.bbox(X0, 4.2, FZ + 2.5, X0 + 0.34, 6.8, FZ + 2.57, 'wood:2', bevel=0.02)
    decor.cyl(0.2, 0.03, 'cream:5', seg=10, at=(X0 + 0.19, 4.9, FZ + 2.57))
    for k, (tone, r) in enumerate((('dusk1', 0.09), ('red:4', 0.08), ('sag:5', 0.08), ('dusk1:4', 0.085))):
        decor.sphere(r, tone, at=(X0 + 0.12 + 0.07 * (k % 2) + 0.06, 4.78 + 0.1 * k, FZ + 2.6 + r), seg=5, rings=3)
    PR.fan(decor, X0 + 0.19, 6.2, FZ + 2.57, 90)
    # coat hook with a straw hat and a water dispenser with cups by the east wall, a kid's high chair stacked by the west wall
    decor.push((X1, 2.9, 0), 180)
    PR.coat_hook(decor, 0.0, 0.0, FZ + 1.6)
    decor.pop()
    PR.water_dispenser(furn, X1 - 0.45, 5.1, FZ, 0)
    for k in range(3):  # paper cups stacked beside the dispenser
        PR.cup(furn, X1 - 0.45, 4.62, FZ + 0.9 + k * 0.05, 0.06, 0.1)
    PR.high_chair(furn, X0 + 0.45, 9.0, 90, z=FZ)

    # ------------------------------------------------------------------ markers
    pwx, pwy = I['pickup_wait']
    wix, wiy = I['wait_inside']
    kit.spot('SPOT_pickup_wait', (pwx, pwy, FZ), face=0, hint='take-away guests wait here for their bag')
    kit.spot('SPOT_wait_inside', (wix, wiy, FZ), face=180, hint='dine-in guests wait here to be seated (ring placement)')
    kit.spot('SPOT_host', (hx, hy + 0.7, FZ), face=180, hint='host stand, the owner greets here')
    kit.spot('SPOT_pass', (0.2, py + 0.6, FZ), face=180, hint='plates wait on the pass shelf; staff pick up from the kitchen side')
    wp = I['waypoints']
    nbrs = {k: [] for k in wp}
    for a, b in I['links']:
        nbrs[a].append(b)
        nbrs[b].append(a)
    for k, (x, y) in wp.items():
        z = 0.09 if k == 'door_out' else FZ
        kit.spot(f'SPOT_way_{k}', (x, y, z), face=0, links=','.join(f'SPOT_way_{n}' for n in sorted(nbrs[k])), hint='walking waypoint, see links', zone=WAY_ZONE[k])
    hx_, hy_ = wp['handoff']
    kit.spot('SPOT_handoff', (hx_, hy_, FZ), face=0, hint='rotation meeting point by the kitchen gate')
    kit.path('PATH_cashier_queue', [(x, y, FZ) for x, y in I['queue']])

    # ------------------------------------------------------------------ cameras and the interior light (v5 6.3, 6.5)
    rc = (-2.2, 6.6, 1.0)
    kit.spot('SPOT_room_centre', rc, face=0, hint='orbit pivot of the interior camera')
    # interior view camera: 19 m from the pivot at a 34 degree elevation, looking north
    dist, pitch = 19.0, 34.0
    cam = (rc[0], rc[1] - dist * math.cos(math.radians(pitch)), rc[2] + dist * math.sin(math.radians(pitch)))
    kit.spot('SPOT_cam_room', cam, face=0, pitch=pitch, fov=42, pivot='SPOT_room_centre', hint='interior view camera anchor')
    # fixed zone cameras for the reduced-motion follow mode (M14); position + yaw + pitch + fov
    kit.spot('SPOT_cam_kitchen', (-2.5, 4.0, 6.2), face=0, pitch=38, fov=42, hint='zone camera: kitchen line')
    kit.spot('SPOT_cam_front', (4.5, -1.0, 5.2), face=0, pitch=32, fov=42, hint='zone camera: cashier and door')
    kit.spot('SPOT_cam_floor', (-4.0, -3.5, 7.0), face=0, pitch=36, fov=42, hint='zone camera: dining floor')
    kit.spot('SPOT_cam_patio', (-8.0, -23.0, 8.0), face=0, pitch=32, fov=42, hint='zone camera: patio')
    kit.spot('SPOT_cam_lane', (1.0, 2.0, 4.6), face=270, pitch=24, fov=42, hint='zone camera: drive-thru lane, looks east')
    kit.spot('SPOT_room_light', (rc[0], rc[1] - 0.5, 3.0), face=0, hint='anchor of the single interior point light')
