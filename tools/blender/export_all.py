"""Build the corner, validate names, export glTF + paths.json + spots.json (plan 8.4, M1 step 4, M4 step 11).

    python3 -I tools/blender/export_all.py
    bash tools/gltf/optimize.sh        # then compress into public/models/

Raw exports go to assets/build/ (gitignored): env_corner.glb, restaurant.glb, props.glb.
public/models/paths.json and spots.json are written directly (small, committed).
The script prints triangles, a draw-call estimate and file sizes per glb.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_corner as BC  # noqa: E402
import common as C  # noqa: E402
import validate_names as VN  # noqa: E402

ROOT = C.ROOT
OUT_RAW = ROOT / 'assets' / 'build'
OUT_PUBLIC = ROOT / 'public' / 'models'
STEP = 0.25


def to_gltf(p):
    """Blender (x east, y north, z up) to glTF/three (x east, y up, z south)."""
    return [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]


def sample_curve(ob):
    pts = [tuple(ob.matrix_world @ Vector(p.co.xyz)) for p in ob.data.splines[0].points]
    res = C.resample(pts, STEP)
    length = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    # recompute length over the resampled polyline (what the app will walk along)
    length = sum(math.dist(a, b) for a, b in zip(res, res[1:]))
    return res, length


def facing_of(ob):
    d = ob.get('face_deg')
    if d is None:
        return None
    a = math.radians(d)
    fx, fz = -math.sin(a), -math.cos(a)  # three-space facing (x, z) of Blender facing (-sin d, cos d)
    return fx, fz


def write_json_data():
    paths = {}
    for ob in sorted((o for o in bpy.data.objects if o.type == 'CURVE' and o.name.startswith('PATH_')), key=lambda o: o.name):
        pts, length = sample_curve(ob)
        paths[ob.name] = {'length': round(length, 3), 'points': [to_gltf(p) for p in pts]}
    spots = {}
    for ob in sorted((o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith(('SPOT_', 'SEAT_'))), key=lambda o: o.name):
        f = facing_of(ob)
        entry = {'pos': to_gltf(tuple(ob.matrix_world.translation))}
        if f:
            entry['rotY'] = round(math.atan2(f[0], f[1]), 5)
            entry['facing'] = [round(f[0], 5), round(f[1], 5)]
        hint = ob.get('hint')
        if hint:
            entry['hint'] = hint
        # extras the app reads (v5 6.3): table area, waypoint links, camera pitch / fov / pivot
        for key in ('area', 'links', 'pitch', 'fov', 'pivot', 'zone'):
            v = ob.get(key)
            if v is not None:
                entry[key] = v if isinstance(v, str) else round(float(v), 3)
        spots[ob.name] = entry
    OUT_PUBLIC.mkdir(parents=True, exist_ok=True)
    (OUT_PUBLIC / 'paths.json').write_text(json.dumps({'version': 1, 'unit': 'm', 'step': STEP, 'axes': 'glTF +Y up', 'paths': paths}, separators=(',', ':')) + '\n')
    (OUT_PUBLIC / 'spots.json').write_text(json.dumps({'version': 1, 'unit': 'm', 'axes': 'glTF +Y up; rotY = yaw so that local +Z faces `facing` [x, z]', 'spots': spots}, indent=1) + '\n')
    return paths, spots


def select(objs):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def export_glb(path, objs):
    select(objs)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
        export_extras=True, export_cameras=False, export_lights=False, export_animations=False,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='AUTO',
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_attributes=False,
    )


def collect(file):
    names = {'env': 'ENV', 'restaurant': 'RESTAURANT', 'props': 'PROPS'}
    return [o for o in bpy.data.collections[names[file]].objects]


def stats(objs):
    tris, draws = 0, 0
    for o in objs:
        if o.type != 'MESH' or o.get('hidden'):
            continue
        used = {p.material_index for p in o.data.polygons}
        draws += len(used)
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return tris, draws


def main():
    OUT_RAW.mkdir(parents=True, exist_ok=True)
    kit, ctx = BC.build(save=True)
    errors = VN.validate()
    if errors:
        print('[export_all] name validation FAILED')
        for e in errors:
            print('  -', e)
        sys.exit(1)
    paths, spots = write_json_data()
    markers = [o for o in bpy.data.collections['MARKERS'].objects if o.type == 'EMPTY']
    curves = [o for o in bpy.data.collections['MARKERS'].objects if o.type == 'CURVE']

    # glTF cannot hold curves: for the export each PATH_ curve is swapped for an empty with the same name
    # (extras: length and the point count, the points live in paths.json), then swapped back.
    swapped = []
    for cu in curves:
        name = cu.name
        cu.name = 'CRV_' + name
        e = bpy.data.objects.new(name, None)
        e.empty_display_type = 'PLAIN_AXES'
        e.location = cu.matrix_world @ Vector(cu.data.splines[0].points[0].co.xyz)
        e['length'] = paths[name]['length']
        e['points'] = len(paths[name]['points'])
        e['file'] = 'paths.json'
        bpy.data.collections['MARKERS'].objects.link(e)
        swapped.append((cu, e, name))
    report = {}
    env = collect('env') + [o for o in bpy.data.collections['MARKERS'].objects if o.type == 'EMPTY']
    export_glb(OUT_RAW / 'env_corner.glb', env)
    export_glb(OUT_RAW / 'restaurant.glb', collect('restaurant'))
    export_glb(OUT_RAW / 'props.glb', collect('props'))
    for cu, e, name in swapped:
        bpy.data.objects.remove(e)
        cu.name = name
    for key, objs, fn in (('env_corner', collect('env'), 'env_corner.glb'), ('restaurant', collect('restaurant'), 'restaurant.glb'), ('props', collect('props'), 'props.glb')):
        t, d = stats(objs)
        report[fn] = {'triangles': t, 'draw_calls_est': d, 'bytes': (OUT_RAW / fn).stat().st_size}
    print('[export_all] raw export report (before optimize):')
    for fn, r in report.items():
        print(f"  {fn}: {r['triangles']} tris, ~{r['draw_calls_est']} draw calls, {r['bytes'] / 1024:.0f} KiB")
    print(f"  total (env_corner + restaurant, what a frame draws): {report['env_corner.glb']['triangles'] + report['restaurant.glb']['triangles']} tris,"
          f" ~{report['env_corner.glb']['draw_calls_est'] + report['restaurant.glb']['draw_calls_est']} draw calls")
    print(f"[export_all] markers: {len(markers)} empties, {len(curves)} paths, {len(spots)} spots/seats in spots.json")
    (OUT_RAW / 'export_report.json').write_text(json.dumps(report, indent=1) + '\n')


if __name__ == '__main__':
    main()
