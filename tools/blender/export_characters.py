"""glTF export for the character kit (plan 8.4): chars_base.glb (rig + every part + props) and anims.glb (rig + all clips).

Called by build_characters.py. Raw files go to assets/build/; tools/gltf/optimize.sh compresses them into public/models/.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import anims as AN  # noqa: E402
import char_atlas as CA  # noqa: E402
import characters as CH  # noqa: E402
from common import BUILD  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public' / 'models'


def select(objs):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def export_glb(path, objs, anims):
    select(objs)
    kw = dict(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_extras=True, export_cameras=False, export_lights=False,
              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_image_format='AUTO', export_skins=True, export_def_bones=False,
              export_leaf_bone=False, export_influence_nb=4, export_all_influences=False, export_animations=anims)
    if anims:
        kw.update(export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=False, export_anim_single_armature=True,
                  export_reset_pose_bones=True, export_negative_frame='SLIDE', export_bake_animation=False)
    bpy.ops.export_scene.gltf(**kw)


def patch_glb(path, fn):
    """Rewrite the JSON chunk of a GLB in place (fn edits the dict)."""
    data = Path(path).read_bytes()
    magic, ver, length = struct.unpack('<III', data[:12])
    jlen, jtype = struct.unpack('<II', data[12:20])
    js = json.loads(data[20:20 + jlen])
    rest = data[20 + jlen:]
    fn(js)
    raw = json.dumps(js, separators=(',', ':')).encode()
    raw += b' ' * ((4 - len(raw) % 4) % 4)
    out = struct.pack('<III', magic, ver, 12 + 8 + len(raw) + len(rest)) + struct.pack('<II', len(raw), jtype) + raw + rest
    Path(path).write_bytes(out)


def export(arm, objs, tris):
    BUILD.mkdir(parents=True, exist_ok=True)
    parts = [objs[k] for k in objs]
    # rig-level extras: clip table, sit constants, face atlas, palette-swap contract
    arm['clips'] = json.dumps({n: {'frames': c['frames'], 'loop': c['loop'], 'fps': AN.FPS} for n, c in AN.CLIPS.items()})
    arm['rig'] = json.dumps({'sitHipsDrop': AN.SIT_DROP, 'heightM': CH.TOTAL_H, 'headM': CH.HEAD_H, 'faces': 'SK_face.extras.faceAtlas', 'layout': 'chars_layout.json'})
    export_glb(BUILD / 'chars_base.glb', [arm] + parts, anims=False)
    # anims.glb: the armature alone (no meshes) carrying every action
    for o in objs.values():
        o.hide_set(True)
    export_glb(BUILD / 'anims.glb', [arm], anims=True)
    for o in objs.values():
        o.hide_set(False)
    # rig + sit constants into the shared layout file
    layout = json.loads((PUBLIC / 'chars_layout.json').read_text())
    layout['rig'] = {'sitHipsDrop': AN.SIT_DROP, 'heightM': CH.TOTAL_H, 'headM': CH.HEAD_H, 'fps': AN.FPS,
                     'hairStyles': CH.HAIR_STYLES, 'tops': CH.TOP_STYLES, 'bottoms': CH.BOTTOM_STYLES, 'accessories': CH.ACC_NAMES, 'props': CH.PROP_NAMES,
                     'aprons': ['anh', 'son'], 'sockets': ['socket_hand_R', 'socket_hand_L', 'socket_head', 'socket_back']}
    layout['clips'] = {n: {'frames': c['frames'], 'loop': c['loop']} for n, c in AN.CLIPS.items()}
    (PUBLIC / 'chars_layout.json').write_text(json.dumps(layout, indent=1) + '\n')
    report = {'tris': tris, 'clips': len(AN.CLIPS)}
    (BUILD / 'characters_report.json').write_text(json.dumps(report, indent=1) + '\n')
    print('[export_characters] wrote chars_base.glb and anims.glb;', len(AN.CLIPS), 'clips')
