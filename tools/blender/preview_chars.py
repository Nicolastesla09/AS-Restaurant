"""Cycles-CPU look-dev renders of the characters and vehicles (not shipped).

    python3 -I tools/blender/preview_chars.py OUT_DIR [--what lineup,game,clips,vehicles] [--samples 24]

lineup   heroes + one look per guest archetype, 3/4 orthographic view
game     the same crowd seen through the app camera (orthographic, 50 degree pitch), at 2.5x zoom
clips    contact sheet of every clip (mid-pose) on one character, with the hand props attached
vehicles vehicle lineup (needs build_vehicles.py)
The palette swap here uses the same UV remap rule as src/diorama/actors/palette.ts.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import anims as AN  # noqa: E402
import build_characters as BC  # noqa: E402
import char_atlas as CA  # noqa: E402
import characters as CH  # noqa: E402
import palette as P  # noqa: E402
from common import _lin  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
LOOKS = json.loads((ROOT / 'src' / 'content' / 'guestLooks.json').read_text())
V = Vector


def look_maps(look):
    s = look['skin']
    maps = {
        'body': {'CH_SKIN': {'base': f'{s}:3', 'shade': f'{s}:1', 'blush': f'{s}:7', 'lip': 'red:4', 'ear': f'{s}:2'}, 'CH_SHOE': look['shoes']},
        'hair': {'CH_HAIR': {'base': look['hair']['color'] + ':3', 'light': look['hair']['color'] + ':5', 'dark': look['hair']['color'] + ':1'}},
        'top': {'CH_TOP': {k: v for k, v in look['top'].items() if k != 'style'}},
        'bottom': {'CH_BOT': {k: v for k, v in look['bottom'].items() if k != 'style'}},
    }
    return maps


def set_face(ob, state):
    r0 = CA.face_rect_uv('neutral')
    r1 = CA.face_rect_uv(state)
    uv = ob.data.uv_layers['UVMap'].data
    for l in uv:
        u, v = l.uv
        l.uv = (r1[0] + (u - r0[0]) / (r0[2] - r0[0]) * (r1[2] - r1[0]), r1[1] + (v - r0[1]) / (r0[3] - r0[1]) * (r1[3] - r1[1]))


def dup(ob, arm2=None):
    o = ob.copy()
    o.data = ob.data.copy()
    if ob.get('tris_hull'):
        nv = len(o.data.vertices) // 2
        at = o.data.attributes.new('hull', 'FLOAT', 'POINT')
        at.data.foreach_set('value', [0.0] * nv + [1.0] * nv)
    bpy.context.scene.collection.objects.link(o)
    o.hide_render = False
    o.hide_viewport = False
    if arm2 is not None:
        for m in o.modifiers:
            if m.type == 'ARMATURE':
                m.object = arm2
        o.parent = arm2
    return o


def spawn(base_arm, objs, look, loc, yaw=0.0, clip=None, frame=0, face='neutral', hero=None, hat=None):
    arm2 = base_arm.copy()
    arm2.data = base_arm.data.copy()
    arm2.animation_data_clear() if hasattr(arm2, 'animation_data_clear') else None
    bpy.context.scene.collection.objects.link(arm2)
    arm2.location = loc
    arm2.rotation_euler = (0, 0, math.radians(yaw))
    sc = look.get('scale', 1.0)
    w = look.get('wide', 1.0)
    arm2.scale = (sc * w, sc * w, sc)
    maps = look_maps(look)
    made = {}

    def add(name, key):
        o = dup(objs[name], arm2)
        if key:
            BC.remap_object(o, BC.palette_map(maps[key]))
        made[name] = o
        return o

    add('SK_body', 'body')
    f = dup(objs['SK_face'], arm2)
    set_face(f, face)
    BC.remap_object(f, {})
    made['SK_face'] = f
    add(f"SK_hair_{look['hair']['style']}", 'hair')
    if look['hair']['style'] == 'curly_short':  # the app hides these under hats (character.ts): the crown under any hat, the fringe under the cap
        if not hat:
            add('SK_hair_curly_short_top', 'hair')
        if hat != 'cap_front':
            add('SK_hair_curly_short_fringe', 'hair')
    add(f"SK_top_{look['top']['style']}", 'top')
    add(f"SK_bottom_{look['bottom']['style']}", 'bottom')
    for a in look.get('acc', []):
        o = dup(objs[f"SK_acc_{a['name']}"], arm2)
        BC.remap_object(o, BC.palette_map({'CH_ACC': {k: v for k, v in a.items() if k != 'name'}, 'CH_TOP': {'main': a.get('main', 'ink:3'), 'accent': a.get('second', 'ink:3')}}))
        made['SK_acc_' + a['name']] = o
    if hero and 'apron' in look:
        ap = look['apron']
        o = dup(objs[f"SK_apron_{ap['kind']}"], arm2)
        BC.remap_object(o, BC.palette_map({'CH_APRON': {'main': ap['main'], 'trim': ap['trim'], 'ties': ap['ties']}}))
        made['apron'] = o
    if clip:
        AN.pose_at(arm2, clip, frame)
    return arm2, made


def attach_prop(arm2, objs, prop, side='R', yaw=0.0):
    o = dup(objs[f'SM_prop_{prop}'])
    att = json.loads(o['attach'])[side]
    bone = arm2.data.bones[att['socket']]
    q = att['quat']
    from mathutils import Quaternion
    rel = Matrix.Translation(att['pos']) @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4() @ Matrix.Scale(att['scale'], 4)
    o.parent = arm2
    o.parent_type = 'BONE'
    o.parent_bone = att['socket']
    rest_world = arm2.matrix_world @ bone.matrix_local @ rel
    o.matrix_parent_inverse = (arm2.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))).inverted() @ rest_world
    return o


def setup_scene(w, h, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w')
    sc.world = wd
    wd.use_nodes = True
    bg = wd.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = _lin(P.tint('cream', 5))
    bg.inputs['Strength'].default_value = 1.35
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.2
    sun.color = (1.0, 0.95, 0.85)
    sun.angle = math.radians(5)
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(45), math.radians(0), math.radians(-35))
    # emulate the app's back-face culling in Cycles: back-facing triangles are transparent (so the inverted hull only
    # shows where it peeks out around the silhouette), and the face region alpha-tests like alphaTest in three
    for m in bpy.data.materials:
        if m.name == 'M_char':
            nt = m.node_tree
            bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            geo = nt.nodes.new('ShaderNodeNewGeometry')
            tr = nt.nodes.new('ShaderNodeBsdfTransparent')
            mix = nt.nodes.new('ShaderNodeMixShader')
            # the hull never casts shadows in the preview (the app's shadow pass skips what it cannot see either)
            lp = nt.nodes.new('ShaderNodeLightPath')
            at = nt.nodes.new('ShaderNodeAttribute')
            at.attribute_name = 'hull'
            hs = nt.nodes.new('ShaderNodeMath')
            hs.operation = 'MULTIPLY'
            nt.links.new(lp.outputs['Is Shadow Ray'], hs.inputs[0])
            nt.links.new(at.outputs['Fac'], hs.inputs[1])
            mx = nt.nodes.new('ShaderNodeMath')
            mx.operation = 'MAXIMUM'
            nt.links.new(geo.outputs['Backfacing'], mx.inputs[0])
            nt.links.new(hs.outputs['Value'], mx.inputs[1])
            nt.links.new(mx.outputs['Value'], mix.inputs['Fac'])
            nt.links.new(bsdf.outputs['BSDF'], mix.inputs[1])
            nt.links.new(tr.outputs['BSDF'], mix.inputs[2])
            nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    for m in bpy.data.materials:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
        if b:
            for key in ('Specular IOR Level', 'Specular'):
                if key in b.inputs:
                    b.inputs[key].default_value = 0.0
    return sc


def ground(x0, x1, y0, y1, col='adobe:4'):
    me = bpy.data.meshes.new('ground')
    me.from_pydata([(x0, y0, -0.001), (x1, y0, -0.001), (x1, y1, -0.001), (x0, y1, -0.001)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('ground', me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('gm')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = _lin(P.tint(*col.split(':')[:1], int(col.split(':')[1])))
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1.0
    me.materials.append(m)


def camera(center, half_w, aspect, pitch, yaw=0.0, dist=40):
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = 2 * half_w
    cam.clip_start, cam.clip_end = 0.5, 200
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    d = V((math.sin(math.radians(yaw)) * -math.cos(math.radians(pitch)), -math.cos(math.radians(yaw)) * math.cos(math.radians(pitch)), math.sin(math.radians(pitch))))
    ob.location = V(center) + d * dist
    ob.rotation_euler = (math.radians(90 - pitch), 0, math.radians(yaw))
    bpy.context.scene.camera = ob
    return ob


def hide_originals(arm, objs):
    arm.hide_render = True
    arm.hide_viewport = True
    for o in objs.values():
        o.hide_render = True
        o.hide_viewport = True


def render(path):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    print('[preview_chars] wrote', path)


def lineup(base, objs, out, samples, game=False):
    heroes = [('anh', LOOKS['heroes']['anh']), ('son', LOOKS['heroes']['son'])]
    guests = []
    for aid, variants in LOOKS['archetypes'].items():
        guests.append((aid, variants[0]))
    items = heroes + guests
    cols = 10
    sp = 1.05
    rows = math.ceil(len(items) / cols)
    faces = ['smile', 'neutral', 'big_smile', 'focus', 'neutral', 'smile', 'tired', 'surprised', 'neutral', 'smile']
    for i, (nm, lk) in enumerate(items):
        r, c = divmod(i, cols)
        spawn(base, objs, lk, (c * sp, -r * 2.6, 0), 0.0, clip='idle', frame=0, face=faces[i % len(faces)], hero=nm in ('anh', 'son'))
    ground(-1.5, cols * sp, -rows * 2.6 - 0.5, 1.2)
    hide_originals(base, objs)
    w, h = 1800, 1000
    setup_scene(w, h, samples)
    ctr = (cols * sp / 2 - 0.5, -(rows - 1) * 1.3, 0.6)
    camera(ctr, cols * sp / 2 + 0.2, w / h, 22)
    render(Path(out) / 'characters_lineup.png')


def turntable(base, objs, out, samples):
    items = [('anh', 0), ('anh', 35), ('anh', 90), ('anh', 180), ('son', 0), ('son', 35), ('son', 90), ('son', 180)]
    for i, (nm, yaw) in enumerate(items):
        r, c = divmod(i, 4)
        spawn(base, objs, LOOKS['heroes'][nm], (c * 1.1, -r * 2.8, 0), yaw, clip='idle', frame=0, face='smile', hero=True)
    ground(-0.8, 4 * 1.1, -3.6, 1.0)
    hide_originals(base, objs)
    w, h = 1500, 1000
    setup_scene(w, h, samples)
    camera((1.65, -1.4, 0.55), 2.6, w / h, 26)
    render(Path(out) / 'heroes_turntable.png')


def game_view(base, objs, out, samples):
    heroes = [LOOKS['heroes']['anh'], LOOKS['heroes']['son']]
    items = [('hero', h) for h in heroes] + [('g', v[0]) for v in LOOKS['archetypes'].values()]
    cols = 9
    sp = 1.4
    for i, (k, lk) in enumerate(items):
        r, c = divmod(i, cols)
        spawn(base, objs, lk, (c * sp, -r * 2.2, 0), 0.0, clip='idle', frame=0, hero=k == 'hero')
    ground(-1.5, cols * sp, -3 * 2.2 - 0.5, 1.4, 'adobe:4')
    hide_originals(base, objs)
    w, h = 1400, 640
    setup_scene(w, h, samples)
    # the app camera: pitch 50, yaw 0, at 2.5x zoom the visible half height is baseHalfH/2.5; here framed on the crowd
    camera((cols * sp / 2 - 0.5, -2.0, 0.5), cols * sp / 2 + 0.2, w / h, 50)
    render(Path(out) / 'characters_game_camera.png')


CLIP_PROPS = {'walk_carry_tray': [('tray', 'R')], 'flip_grill': [('spatula', 'R')], 'pack_bag': [('bag', 'R')], 'hand_off': [('bag', 'R')], 'pour_coffee': [('cup', 'R')], 'eat_chopsticks': [('bowl', 'L'), ('chopsticks', 'R')],
              'eat_hand': [('baguette', 'R')], 'drink': [('cup', 'R')], 'check_phone': [('phone', 'R')], 'wipe_table': [('rag', 'R')], 'ring_bell': [('bell', 'R')], 'stir': [('spatula', 'R')], 'cheers_cup': [('glass_beer', 'R')], 'show_id': [('id_card', 'R')], 'ladle_soup': [('ladle', 'R')], 'fry_basket': [('basket', 'R')], 'drive_idle': []}
MID = {'lift_lid': 21, 'hand_off': 25, 'ring_bell': 9, 'bow': 25, 'nod': 9, 'high_five': 17, 'wipe_brow': 18, 'take_payment': 14, 'pour_coffee': 36, 'pat_shoulder': 12, 'cheers_cup': 14, 'hug': 18, 'cheek_kiss': 12, 'show_id': 10, 'sit': 20, 'walk': 7, 'walk_carry_tray': 7, 'leave_happy': 7, 'leave_annoyed': 7}


def clips_sheet(base, objs, out, samples, name='anh'):
    names = list(AN.CLIPS)
    cols = 8
    sp = 1.5
    for i, nm in enumerate(names):
        c = AN.CLIPS[nm]
        fr = MID.get(nm, c['frames'] // 4)
        lk = LOOKS['heroes'][name]
        r, col = divmod(i, cols)
        face = {'laugh': 'big_smile', 'cheer': 'big_smile', 'wave': 'smile', 'leave_annoyed': 'focus', 'wipe_brow': 'tired', 'high_five': 'big_smile', 'bow': 'smile'}.get(nm, 'neutral')
        arm2, made = spawn(base, objs, lk, (col * sp, 0, (4 - r) * 1.55), 0.0, clip=nm, frame=fr, face=face, hero=True)
        for prop, side in CLIP_PROPS.get(nm, []):
            attach_prop(arm2, objs, prop, side)
    rows = math.ceil(len(names) / cols)
    ground(-1.2, cols * sp, -2.0, 1.3)
    hide_originals(base, objs)
    w, h = 2000, 1250
    setup_scene(w, h, samples)
    camera((cols * sp / 2 - 0.6, 0, 3.9), cols * sp / 2 + 0.1, w / h, 0, 0)
    render(Path(out) / f'clips_{name}.png')


def fit_hat(arm2, objs, kind, fit):
    """A post hat on the head at rest, with the look's hatFit (scale about the hat base centre, then lift) like character.ts."""
    o = dup(objs[f'SM_prop_{kind}'])
    o.parent = arm2
    bb = [V(c) for c in o.bound_box]
    base = V(((min(v.x for v in bb) + max(v.x for v in bb)) / 2, (min(v.y for v in bb) + max(v.y for v in bb)) / 2, min(v.z for v in bb)))
    own = fit.get(kind) if fit else None
    s_, lift = (own['scale'], own['lift']) if own else ((fit['scale'], fit['lift']) if fit else (1.0, 0.0))
    o.matrix_parent_inverse = Matrix.Translation(base + V((0, 0, lift))) @ Matrix.Scale(s_, 4) @ Matrix.Translation(-base)
    return o


def son_views(base, objs, out, samples, zoom='close', only=None):
    """Son (curly_short) front / 3/4 / back, bare, with the cook toque and with the front cap (v6 9 checks).
    zoom 'close' is follow-camera distance (perspective-free ortho close-up), 'overview' the default overview pitch."""
    look = LOOKS['heroes']['son']
    fit = look.get('hatFit')
    variants = [('bare', None), ('toque', 'hat_cook'), ('cap', 'cap_front')]
    views = [('front', 0), ('three_quarter', 35), ('back', 180)]
    close = zoom == 'close'
    sp = 0.9 if close else 1.3
    row = 0.7 if close else 2.0
    w, h = 1500, 1000
    if close:  # one render per variant so the rows do not overlap in the frame
        for hat_name, hat in variants:
            if only and hat_name != only:
                continue
            for wi, (_, yaw) in enumerate(views):
                arm2, _ = spawn(base, objs, look, (wi * sp, 0, 0), yaw, clip='idle', frame=0, face='smile', hero=True, hat=hat)
                if hat:
                    fit_hat(arm2, objs, hat, fit)
            ground(-1.5, 4 * sp, -1.5, 1.4)
            hide_originals(base, objs)
            setup_scene(w, h, samples)
            camera((sp, 0, 1.0), 1.2, w / h, 10)
            render(Path(out) / f'son_hair_close_{hat_name}.png')
        return
    for vi, (_, hat) in enumerate(variants):
        for wi, (_, yaw) in enumerate(views):
            arm2, _ = spawn(base, objs, look, (wi * sp, -vi * row, 0), yaw, clip='idle', frame=0, face='smile', hero=True, hat=hat)
            if hat:
                fit_hat(arm2, objs, hat, fit)
    ground(-1.5, 4 * sp, -6.5, 1.4)
    hide_originals(base, objs)
    setup_scene(w, h, samples)
    camera((sp, -2.0, 0.6), 2.4, w / h, 50)
    render(Path(out) / f'son_hair_{zoom}.png')


def pair_views(base, objs, out, samples, which='hug'):
    """The closing pair (v6.1 2.2): Loan Anh and Son 0.55 m apart facing each other, `hug` mid-pose (both) or `cheek_kiss`
    mid-pose (Son leans in, Anh idles), seen from the side at follow distance (one scene frame serves every character)."""
    anh, son = LOOKS['heroes']['anh'], LOOKS['heroes']['son']
    frame = 18 if which == 'hug' else 12
    spawn(base, objs, anh, (-0.275, 0, 0), 90, clip=which if which == 'hug' else 'idle', frame=frame, face='smile', hero=True)
    spawn(base, objs, son, (0.275, 0, 0), 270, clip=which, frame=frame, face='smile', hero=True)
    ground(-1.5, 1.5, -1.5, 1.0)
    hide_originals(base, objs)
    w, h = 1500, 1000
    setup_scene(w, h, samples)
    camera((0, 0, 0.75), 1.1, w / h, 12)
    render(Path(out) / f'pair_{which}.png')


def main(argv):
    out = argv[1]
    what = argv[argv.index('--what') + 1].split(',') if '--what' in argv else ['lineup', 'game', 'clips']
    samples = int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 24
    Path(out).mkdir(parents=True, exist_ok=True)
    for w in what:
        if w == 'vehicles':
            import preview_vehicles as PV  # noqa: E402
            PV.main(out, samples)
            continue
        base, objs = BC.main(['--no-export'])
        AN.build_actions(base)
        if w == 'lineup':
            lineup(base, objs, out, samples)
        elif w == 'turn':
            turntable(base, objs, out, samples)
        elif w == 'game':
            game_view(base, objs, out, samples)
        elif w.startswith('pair'):
            pair_views(base, objs, out, samples, w.split(':')[1] if ':' in w else 'hug')
        elif w.startswith('son'):
            son_views(base, objs, out, samples, w.split(':')[1] if ':' in w else 'close', w.split(':')[2] if w.count(':') > 1 else None)
        elif w.startswith('clips'):
            clips_sheet(base, objs, out, samples, w.split(':')[1] if ':' in w else 'anh')


if __name__ == '__main__':
    main(sys.argv)
