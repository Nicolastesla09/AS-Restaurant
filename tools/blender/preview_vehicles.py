"""Cycles-CPU look-dev render of the vehicle set (not shipped).

    python3 -I tools/blender/preview_vehicles.py OUT_DIR [--samples 24] [--view 3q|side|game]

Back-face culling is emulated (back-facing triangles are transparent) so the inverted-hull outline looks as in the app.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_vehicles as BV  # noqa: E402
import preview_chars as PC  # noqa: E402


def emulate_culling():
    ink = BV.P.swatch_uv(*BV.P.swatch(BV.INK))
    for m in bpy.data.materials:
        if not m.use_nodes or not m.use_backface_culling:
            continue
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        src = out.inputs['Surface'].links[0].from_node
        geo = nt.nodes.new('ShaderNodeNewGeometry')
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        mix = nt.nodes.new('ShaderNodeMixShader')
        lp = nt.nodes.new('ShaderNodeLightPath')
        at = nt.nodes.new('ShaderNodeAttribute')
        at.attribute_name = 'hull'
        at.attribute_type = 'GEOMETRY'
        hs = nt.nodes.new('ShaderNodeMath')
        hs.operation = 'MULTIPLY'
        nt.links.new(lp.outputs['Is Shadow Ray'], hs.inputs[0])
        nt.links.new(at.outputs['Fac'], hs.inputs[1])
        mx = nt.nodes.new('ShaderNodeMath')
        mx.operation = 'MAXIMUM'
        nt.links.new(geo.outputs['Backfacing'], mx.inputs[0])
        nt.links.new(hs.outputs['Value'], mx.inputs[1])
        nt.links.new(mx.outputs['Value'], mix.inputs['Fac'])
        nt.links.new(src.outputs[0], mix.inputs[1])
        nt.links.new(tr.outputs['BSDF'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    # mark the hull polygons (ink swatch UV, flipped normals) with a face attribute so they cast no shadow
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        me = ob.data
        if not me.uv_layers:
            continue
        uv = me.uv_layers[0].data
        at = me.attributes.new('hull', 'FLOAT', 'POINT')
        vals = [0.0] * len(me.vertices)
        n_orig = len(me.polygons) // 2
        # hulls are appended as the second half of the polygon list in build_vehicles.add_hull
        for p in me.polygons[n_orig:]:
            u = uv[p.loop_start].uv
            if abs(u[0] - ink[0]) < 1e-4 and abs(u[1] - ink[1]) < 1e-4:
                for v in p.vertices:
                    vals[v] = 1.0
        at.data.foreach_set('value', vals)


def main(out, samples, view='3q', cols=6, sp=6.4):
    roots, _ = BV.build(arrange=0.0)
    # hull detection needs the polygon halves intact: wheel/body/etc. each carry their own hull
    for i, r in enumerate(roots):
        c, rw = i % cols, i // cols
        r.location = (c * sp, -rw * sp * 0.95, 0)
        r.rotation_euler = (0, 0, math.radians(145 if view == "3q" else 180))
    rows = math.ceil(len(roots) / cols)
    PC.ground(-3.5, cols * sp, -rows * sp * 0.95 - 1.0, 4.0)
    w, h = 2000, 1100
    PC.setup_scene(w, h, samples)
    emulate_culling()
    PC.camera(((cols - 1) * sp / 2, -(rows - 1) * sp * 0.48, 0.8), cols * sp / 2 + 0.5, w / h, 28, 0)
    PC.render(Path(out) / 'vehicles_lineup.png')


if __name__ == '__main__':
    argv = sys.argv
    main(argv[1], int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 24)
