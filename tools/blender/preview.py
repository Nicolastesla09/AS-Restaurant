"""Render review PNGs of the corner with Cycles on the CPU (not shipped; a look-dev aid for plan 0 / 2 reviews).

    python3 -I tools/blender/preview.py OUT_DIR [--presets center,kitchen,lane] [--times noon,dusk] [--samples 24] [--size 960x640]

The camera mirrors src/diorama/camera.ts: orthographic, pitch 50 degrees, yaw 0, framed from marker bounds.
The toon shading of the app is not reproduced here; this checks composition, colour, density and silhouettes.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_corner as BC  # noqa: E402
import palette as P  # noqa: E402
import common as C  # noqa: E402

PITCH = 50.0


def markers(prefixes):
    return [o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith(prefixes)]


def bounds_from(points, pad, ztop):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return (min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad, ztop)


def preset_bounds(name):
    def loc(n):
        return tuple(bpy.data.objects[n].location)
    if name == 'center':
        pts = [tuple(o.location) for o in markers(('SPOT_', 'SEAT_')) if not o.name.startswith(('SPOT_spawn', 'SPOT_offstage', 'SPOT_roof'))]
        curve = bpy.data.objects['PATH_lane']
        pts += [tuple(p.co.xyz) for p in curve.data.splines[0].points if p.co.y < 30 and p.co.y > -36 and p.co.x > -30]
        return bounds_from(pts, 4.0, 4.0)
    if name == 'kitchen':
        names = ['SPOT_burner_1', 'SPOT_burner_2', 'SPOT_grill', 'SPOT_banhmi_board', 'SPOT_rolls', 'SPOT_drinks', 'SPOT_pack', 'SPOT_window', 'SPOT_counter_staff']
        pts = [loc(n) for n in names]
        pts.append((pts[0][0] - 1.5, 16.8, 0))
        return bounds_from(pts, 2.2, 3.6)
    if name == 'lane':
        # Rule shared with camera.ts: PATH_lane points from 30 m before the order point to 10 m past the window,
        # plus SPOT_order_point, SPOT_window_car and SPOT_menuboard.
        # exported polyline (resampled), converted from three (x, y up, -y) back to Blender coordinates
        import json
        data = json.loads((Path(__file__).resolve().parents[2] / 'public/models/paths.json').read_text())
        path = [(x, -z, y) for x, y, z in data['paths']['PATH_lane']['points']]
        arc = [0.0]
        for a, b in zip(path, path[1:]):
            arc.append(arc[-1] + math.dist(a[:2], b[:2]))

        def s_of(pt):
            return arc[min(range(len(path)), key=lambda i: math.dist(path[i][:2], pt[:2]))]
        so, sw = s_of(loc('SPOT_order_point')), s_of(loc('SPOT_window_car'))
        pts = [p for p, s_ in zip(path, arc) if so - 30 <= s_ <= sw + 10]
        pts += [loc('SPOT_order_point'), loc('SPOT_window_car'), loc('SPOT_menuboard')]
        return bounds_from(pts, 3.0, 2.0)
    raise ValueError(name)


def make_camera(bounds, aspect):
    x0, y0, x1, y1, zt = bounds
    s, c = math.sin(math.radians(PITCH)), math.cos(math.radians(PITCH))
    corners = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (0, zt)]
    sx = [p[0] for p in corners]
    sy = [p[1] * s + p[2] * c for p in corners]
    cx, cy = (min(sx) + max(sx)) / 2, (min(sy) + max(sy)) / 2
    hw, hh = (max(sx) - min(sx)) / 2, (max(sy) - min(sy)) / 2
    half_h = max(hh, hw / aspect)
    target = Vector((cx, cy / s, 0))
    d = Vector((0, math.cos(math.radians(PITCH)), -math.sin(math.radians(PITCH))))
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = 2 * half_h * aspect
    cam.clip_start, cam.clip_end = 1.0, 600.0
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = target - d * 200
    ob.rotation_euler = (math.radians(90 - PITCH), 0, 0)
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


def render(out_dir, presets, times, samples, size):
    w, h = size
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
            make_camera(preset_bounds(preset), w / h)
            # hide non-render helpers
            for ob in bpy.data.objects:
                if ob.get('hidden'):
                    ob.hide_render = True
            for name in ('SM_roof_cutaway',) if preset == 'kitchen' else ():
                bpy.data.objects[name].hide_render = True
            if preset == 'kitchen':
                for name in ('SM_frontwall_cutaway', 'SM_frontwall_glass', 'SM_awning', 'SM_glow_awning'):
                    if name in bpy.data.objects:
                        bpy.data.objects[name].hide_render = True
            sc.render.filepath = str(Path(out_dir) / f'{preset}_{time}.png')
            bpy.ops.render.render(write_still=True)
            print('[preview] wrote', sc.render.filepath)


if __name__ == '__main__':
    argv = sys.argv
    out = argv[1]
    presets = argv[argv.index('--presets') + 1].split(',') if '--presets' in argv else ['center', 'kitchen', 'lane']
    times = argv[argv.index('--times') + 1].split(',') if '--times' in argv else ['noon', 'dusk']
    samples = int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 24
    size = tuple(int(v) for v in argv[argv.index('--size') + 1].split('x')) if '--size' in argv else (960, 640)
    Path(out).mkdir(parents=True, exist_ok=True)
    render(out, presets, times, samples, size)
