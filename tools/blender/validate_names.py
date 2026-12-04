"""Fail if a required node name is missing or duplicated (plan 8.3, M1 step 3).

    python3 -I tools/blender/validate_names.py [FILE.blend]

Without an argument it validates assets/build/corner_base.blend. export_all.py calls validate() on the live scene.
The list of required names is tools/blender/required_names.json (shared with src/diorama/markers.ts).
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
REQ = json.loads((ROOT / 'tools' / 'blender' / 'required_names.json').read_text())
EXPORT_COLLECTIONS = ('ENV', 'RESTAURANT', 'PROPS', 'MARKERS')


# v6 10.2: the walk zones, and the station spots that carry one next to every waypoint
ZONES = ('kitchen', 'front', 'floor', 'patio', 'street')
ZONE_SPOTS = {'SPOT_burner_1', 'SPOT_burner_2', 'SPOT_burner', 'SPOT_stove', 'SPOT_grill', 'SPOT_banhmi_board', 'SPOT_board', 'SPOT_rolls', 'SPOT_drinks', 'SPOT_pack',
              'SPOT_counter_staff', 'SPOT_counter', 'SPOT_window', 'SPOT_home', 'SPOT_oven', 'SPOT_soup', 'SPOT_fryer', 'SPOT_bar'}


def exported_objects():
    out = []
    for name in EXPORT_COLLECTIONS:
        col = bpy.data.collections.get(name)
        if col:
            out.extend(col.objects)
    return out


def validate():
    objs = exported_objects()
    names = [o.name for o in objs]
    present = set(names)
    errors = []
    for n, c in Counter(names).items():
        if c > 1:
            errors.append(f'duplicate name: {n} x{c}')
    for n in names:
        if re.search(r'\.\d{3}$', n):
            errors.append(f'name collided with another object (Blender suffix): {n}')
        if not n.startswith(tuple(REQ['prefixes'])):
            errors.append(f'name without a plan 8.3 prefix: {n}')
    for n in REQ['spots'] + REQ['paths'] + REQ['lights'] + REQ['nodes']:
        if n not in present:
            errors.append(f'missing required name: {n}')
    for t in range(1, REQ['seats']['tables'] + 1):
        seats = sorted(n for n in names if re.fullmatch(rf'SEAT_T{t}_\d+', n))
        if len(seats) < REQ['seats']['minPerTable']:
            errors.append(f'table {t} has {len(seats)} seats (need {REQ["seats"]["minPerTable"]}): {seats}')
        for i, n in enumerate(seats, 1):
            if n != f'SEAT_T{t}_{i}':
                errors.append(f'seat numbering gap at table {t}: {seats}')
                break
    indoor = set(REQ.get('indoorTables', []))
    for o in objs:
        m = re.fullmatch(r'SEAT_T(\d+)_\d+', o.name)
        if m:
            want = 'indoor' if int(m.group(1)) in indoor else 'patio'
            if o.get('area') != want:
                errors.append(f'{o.name} must carry area "{want}" (found {o.get("area")!r})')
    for o in objs:
        if o.name.startswith('SPOT_way_') and not o.get('links'):
            errors.append(f'{o.name} has no links')
        if o.name.startswith('SPOT_way_') or o.name in ZONE_SPOTS:
            if o.get('zone') not in ZONES:
                errors.append(f'{o.name} needs a zone ({"/".join(ZONES)}), found {o.get("zone")!r}')
        if o.name.startswith('SPOT_cam_') and (o.get('pitch') is None or o.get('fov') is None):
            errors.append(f'{o.name} needs pitch and fov')
    for p in REQ['lightPrefixes']:
        if not any(n.startswith(p) for n in names):
            errors.append(f'no node with prefix {p}')
    # curves must be PATH_ and meshes must not be named PATH_
    for o in objs:
        if o.name.startswith('PATH_') and o.type != 'CURVE':
            errors.append(f'{o.name} must be a curve')
        if o.name.startswith(('SPOT_', 'SEAT_', 'LIGHT_')) and o.type not in ('EMPTY', 'MESH'):
            errors.append(f'{o.name} must be an empty or a mesh')
    return errors


def main(argv):
    if len(argv) > 1:
        bpy.ops.wm.open_mainfile(filepath=argv[1])
    else:
        bpy.ops.wm.open_mainfile(filepath=str(ROOT / 'assets' / 'build' / 'corner_base.blend'))
    errors = validate()
    if errors:
        print('[validate_names] FAILED')
        for e in errors:
            print('  -', e)
        sys.exit(1)
    print(f'[validate_names] OK: {len(exported_objects())} nodes, all required names present, none duplicated')


if __name__ == '__main__':
    main(sys.argv)
