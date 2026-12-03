"""Render review PNGs of the corner with Cycles on the CPU (not shipped; a look-dev aid for plan 0 / 2 reviews).

    python3 -I tools/blender/preview.py OUT_DIR [--presets center,kitchen,lane] [--times noon,dusk] [--samples 24] [--size 960x640]

The camera is the app camera (src/diorama/camera.ts): orthographic, pitch 50 degrees above the ground, yaw 0, framed with the
same preset rules (center / kitchen / lane) from public/models/spots.json + paths.json. `top` (straight down) is an optional extra.
Extras: --zoom N and --at SPOT_name for close-ups (the app zoom range is 0.7x-2.5x).
The toon shading of the app is not reproduced here; this checks composition, colour, density and silhouettes.
"""
import json
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_corner as BC  # noqa: E402
import palette as P  # noqa: E402
import common as C  # noqa: E402

PITCH = 50.0  # plan 2.6 / src/diorama/camera.ts CAMERA_PITCH_DEG: elevation of the camera above the ground
MODELS = Path(__file__).resolve().parents[2] / 'public' / 'models'

# Preset rules copied from src/diorama/camera.ts (RULES, KITCHEN_SPOTS, CENTER_EXCLUDE, laneStretch, presetBounds, fitBounds).
# Everything is read from public/models/spots.json and paths.json, i.e. the same data the app uses (three space: x east, y up, z south).
RULES = {'center': ((4, 4, 4, 4), 4.0), 'kitchen': ((3, 2.2, 2.2, 3.2), 3.6), 'lane': ((3, 3, 3, 3), 2.0)}  # pad: west, east, south, north
KITCHEN_SPOTS = ['SPOT_burner_1', 'SPOT_burner_2', 'SPOT_grill', 'SPOT_banhmi_board', 'SPOT_rolls', 'SPOT_drinks', 'SPOT_pack', 'SPOT_window', 'SPOT_counter_staff']
LANE_BEFORE_ORDER_M, LANE_AFTER_WINDOW_M = 30, 10


def load_data():
    spots = json.loads((MODELS / 'spots.json').read_text())['spots']
    paths = json.loads((MODELS / 'paths.json').read_text())['paths']
    return spots, paths


def lane_stretch(lane, order, window):
    pts = lane['points']
    arc = [0.0]
    for a, b in zip(pts, pts[1:]):
        arc.append(arc[-1] + math.dist(a, b))

    def nearest(p):
        return min(range(len(pts)), key=lambda i: math.hypot(pts[i][0] - p[0], pts[i][2] - p[2]))
    so, sw = arc[nearest(order)], arc[nearest(window)]
    return [p for p, s_ in zip(pts, arc) if so - LANE_BEFORE_ORDER_M <= s_ <= sw + LANE_AFTER_WINDOW_M]


def preset_bounds(name, spots, paths):
    """Returns (minX, maxX, minZ, maxZ, height) in three space, exactly like presetBounds() in camera.ts."""
    get = lambda n: spots[n]['pos'] if n in spots else None  # noqa: E731
    lane = paths.get('PATH_lane')
    order, win = get('SPOT_order_point'), get('SPOT_window_car')
    stretch = lane_stretch(lane, order, win) if lane and order and win else []
    pts = []
    if name == 'center':
        for n, sp in spots.items():
            if not re.match(r'^SPOT_(spawn_|offstage|roof)', n):
                pts.append(sp['pos'])
        pts += stretch
    elif name == 'kitchen':
        pts += [get(n) for n in KITCHEN_SPOTS if get(n)]
    else:
        pts += stretch
        pts += [get(n) for n in ('SPOT_order_point', 'SPOT_window_car', 'SPOT_menuboard') if get(n)]
    pad, height = RULES[name]
    xs, zs = [p[0] for p in pts], [p[2] for p in pts]
    return (min(xs) - pad[0], max(xs) + pad[1], min(zs) - pad[3], max(zs) + pad[2], height)


def fit_bounds(b, aspect, pitch=PITCH):
    """fitBounds() from camera.ts: returns (x, z, halfH) of the screen centre on the ground and half the frustum height."""
    s, c = math.sin(math.radians(pitch)), math.cos(math.radians(pitch))
    min_x, max_x, min_z, max_z, h = b
    us, vs = [], []
    for x in (min_x, max_x):
        for z in (min_z, max_z):
            for y in (0, h):
                us.append(x)
                vs.append(y * c + -z * s)
    half_w, half_v = (max(us) - min(us)) / 2, (max(vs) - min(vs)) / 2
    cv = (min(vs) + max(vs)) / 2
    return ((min(us) + max(us)) / 2, -cv / s, max(half_v, half_w / aspect))


def make_camera(fit, aspect, zoom=1.0, at=None, top=False):
    x, z, half_h = fit
    if at is not None:
        x, z = at[0], at[2]
    half_h = half_h / zoom
    pitch = 90.0 if top else PITCH
    target = Vector((x, -z, 0))  # three (x, z) -> Blender (x, -z)
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = 2 * half_h * aspect
    cam.clip_start, cam.clip_end = 1.0, 900.0
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    d = Vector((0, -math.cos(math.radians(pitch)), math.sin(math.radians(pitch))))  # towards the camera, south and up
    ob.location = target + d * 300
    ob.rotation_euler = (math.radians(90 - pitch), 0, 0)
    bpy.context.scene.camera = ob
    return ob


def make_room_camera(spots, aspect, dolly=1.0, yaw_deg=0.0):
    """The interior view camera of the app (views.ts): SPOT_cam_room looking at SPOT_room_centre, 42 degree vertical FOV on wide
    screens, widened on portrait screens so the horizontal FOV stays near 60 degrees (capped at 75)."""
    cam_s, piv_s = spots['SPOT_cam_room'], spots['SPOT_room_centre']
    cp, pp = cam_s['pos'], piv_s['pos']
    to_b = lambda p: Vector((p[0], -p[2], p[1]))  # noqa: E731  three (x, y, z) -> Blender (x, -z, y)
    piv = to_b(pp)
    off = (to_b(cp) - piv) * dolly
    if yaw_deg:
        off.rotate(__import__('mathutils').Euler((0, 0, math.radians(yaw_deg))))
    base = float(cam_s.get('fov', 42))
    vfov = min(75.0, max(base, math.degrees(2 * math.atan(math.tan(math.radians(30)) / aspect)))) if aspect < 1 else base
    cam = bpy.data.cameras.new('cam')
    cam.type = 'PERSP'
    cam.sensor_fit = 'VERTICAL'
    cam.angle_y = math.radians(vfov)
    cam.clip_start, cam.clip_end = 0.3, 900.0
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = piv + off
    d = (piv - ob.location).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


def preview_materials():
    """Swap export materials for look-dev ones: vertex AO multiplied in, outline hull hidden when back-facing."""
    for m in bpy.data.materials:
        nt = m.node_tree
        if not nt:
            continue
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        if m.name == 'M_outline':
            geo = nt.nodes.new('ShaderNodeNewGeometry')
            tr = nt.nodes.new('ShaderNodeBsdfTransparent')
            mix = nt.nodes.new('ShaderNodeMixShader')
            # visible only to camera rays and only where front-facing (the rim); shadow/other rays pass through
            lp = nt.nodes.new('ShaderNodeLightPath')
            inv = nt.nodes.new('ShaderNodeMath')
            inv.operation = 'SUBTRACT'
            inv.inputs[0].default_value = 1.0
            nt.links.new(lp.outputs['Is Camera Ray'], inv.inputs[1])
            mx = nt.nodes.new('ShaderNodeMath')
            mx.operation = 'MAXIMUM'
            nt.links.new(geo.outputs['Backfacing'], mx.inputs[0])
            nt.links.new(inv.outputs['Value'], mx.inputs[1])
            nt.links.new(mx.outputs['Value'], mix.inputs['Fac'])
            nt.links.new(bsdf.outputs['BSDF'], mix.inputs[1])
            nt.links.new(tr.outputs['BSDF'], mix.inputs[2])
            nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
        elif m.name in ('M_atlas',):
            col = nt.nodes.new('ShaderNodeVertexColor')
            col.layer_name = 'Col'
            tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
            mul = nt.nodes.new('ShaderNodeMix')
            mul.data_type = 'RGBA'
            mul.blend_type = 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1.0
            nt.links.new(tex.outputs['Color'], mul.inputs[6])
            nt.links.new(col.outputs['Color'], mul.inputs[7])
            nt.links.new(mul.outputs[2], bsdf.inputs['Base Color'])
        if bsdf is not None:
            for key in ('Specular IOR Level', 'Specular'):
                if key in bsdf.inputs:
                    bsdf.inputs[key].default_value = 0.0


def ensure_vertex_colors():
    for o in bpy.data.objects:
        if o.type == 'MESH' and not o.data.color_attributes and any(m and m.name == 'M_atlas' for m in o.data.materials):
            a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', [1.0, 1.0, 1.0, 1.0] * len(o.data.vertices))


def setup_world(time, sc):
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    sun = bpy.data.lights.new('sun', 'SUN')
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    if time == 'noon':
        bg.inputs['Color'].default_value = C._lin(P.tint('cream', 5))
        bg.inputs['Strength'].default_value = 1.35
        sun.energy = 3.2
        sun.color = (1.0, 0.95, 0.85)
        so.rotation_euler = (math.radians(38), math.radians(0), math.radians(-30))
    else:
        bg.inputs['Color'].default_value = C._lin(P.tint('dusk1', 4))
        bg.inputs['Strength'].default_value = 0.8
        sun.energy = 3.0
        sun.color = C._lin(P.tint('dusk1', 3))[:3]
        so.rotation_euler = (math.radians(80), math.radians(0), math.radians(-70))
        for m in bpy.data.materials:
            if m.name in ('M_glow', 'M_neon') and m.node_tree:
                b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
                b.inputs['Emission Strength'].default_value = 8.0
    sun.angle = math.radians(4)


def render(out_dir, presets, times, samples, size, zoom=1.0, at=None):
    w, h = size
    spots, paths = load_data()
    for time in times:
        for preset in presets:
            kit, ctx = BC.build(save=False)
            sc = bpy.context.scene
            preview_materials()
            ensure_vertex_colors()
            sc.render.engine = 'CYCLES'
            sc.cycles.device = 'CPU'
            sc.cycles.samples = samples
            sc.cycles.use_denoising = True
            sc.render.resolution_x, sc.render.resolution_y = w, h
            sc.render.resolution_percentage = 100
            sc.view_settings.view_transform = 'Standard'
            sc.view_settings.look = 'None'
            sc.cycles.max_bounces = 3
            setup_world(time, sc)
            top = preset == 'top'
            base = 'center' if top else preset
            room = preset == 'room'
            if room:
                make_room_camera(spots, w / h, 1.0 / zoom)
            else:
                fit = fit_bounds(preset_bounds('center' if base == 'room' else base, spots, paths), w / h)
                make_camera(fit, w / h, zoom, spots[at]['pos'] if at else None, top)
            # hide non-render helpers
            for ob in bpy.data.objects:
                if ob.get('hidden'):
                    ob.hide_render = True
            if preset in ('kitchen', 'room'):
                for name in ('SM_roof_cutaway', 'SM_frontwall_cutaway', 'SM_frontwall_glass', 'SM_awning', 'SM_glow_awning', 'SM_sign_main', 'SM_sign_frame', 'SM_glow_sign'):
                    if name in bpy.data.objects:
                        bpy.data.objects[name].hide_render = True
            if room:  # the interior view hides the far zone (v5 6.5)
                for ob in bpy.data.objects:
                    if ob.get('zone') == 'far':
                        ob.hide_render = True
            tag = f'{preset}_{time}' + (f'_{at}' if at else '') + (f'_x{zoom:g}' if zoom != 1.0 else '')
            sc.render.filepath = str(Path(out_dir) / f'{tag}.png')
            bpy.ops.render.render(write_still=True)
            print('[preview] wrote', sc.render.filepath)


if __name__ == '__main__':
    argv = sys.argv
    out = argv[1]
    presets = argv[argv.index('--presets') + 1].split(',') if '--presets' in argv else ['center', 'kitchen', 'lane']
    times = argv[argv.index('--times') + 1].split(',') if '--times' in argv else ['noon', 'dusk']
    samples = int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 24
    size = tuple(int(v) for v in argv[argv.index('--size') + 1].split('x')) if '--size' in argv else (960, 640)
    zoom = float(argv[argv.index('--zoom') + 1]) if '--zoom' in argv else 1.0
    at = argv[argv.index('--at') + 1] if '--at' in argv else None
    Path(out).mkdir(parents=True, exist_ok=True)
    render(out, presets, times, samples, size, zoom, at)
