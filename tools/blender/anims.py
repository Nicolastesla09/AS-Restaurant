"""Keyframed clips on the shared chibi rig (plan 4.2, 4.4; spec/tasks/M5.md step 3).

Authoring is a small forward-kinematics DSL: a pose is {bone: (forward, out, turn)} in degrees, in character space
(see characters.py for the conventions): forward moves the bone tip forward, out moves it away from the midline,
turn yaws a central bone to the character's left. 'hips' may also carry 'loc': (dx, dy, dz) in metres (world axes).
Missing bones stay in the rest pose. Clips are 30 fps; loops end on their first pose (the app loops 0..duration).
Action names ARE the glTF animation names the app plays (plan 4.2 / 4.4 spelling).
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import characters as CH  # noqa: E402

FPS = 30
SIT_DROP = 0.155  # hips drop of the seated pose (thighs horizontal)
sin, cos, rad = math.sin, math.cos, math.radians

CLIPS = {}  # name -> dict(frames=int, loop=bool, keys={frame: pose})


def clip(name, frames, loop, keys):
    CLIPS[name] = {'frames': frames, 'loop': loop, 'keys': keys}


def sampled(n, fn, step=2):
    """Loop clip sampled every `step` frames from fn(phase 0..1); the last key equals the first."""
    keys = {}
    for k in range(0, n, step):
        keys[k] = fn(k / n)
    keys[n] = keys[0]
    return keys


def merge(*poses):
    out = {}
    for p in poses:
        for b, v in p.items():
            if b == 'hips_loc' and 'hips_loc' in out:
                out['hips_loc'] = tuple(a + b_ for a, b_ in zip(out['hips_loc'], v))
            elif b in out:
                out[b] = tuple(a + b_ for a, b_ in zip(tuple(out[b]) + (0,) * 3, tuple(v) + (0,) * 3))[:3]
            else:
                out[b] = v
    return out


def arms(f=0.0, o=0.0, fa=0.0, fo=0.0, hand=0.0, side='RL', fa_o=0.0):
    out = {}
    for s in side:
        out[f'upper_arm_{s}'] = (f, o)
        out[f'forearm_{s}'] = (fa, fa_o)
        out[f'hand_{s}'] = (hand,)
    return out


def arm(s, f=0.0, o=0.0, fa=0.0, hand=0.0, fa_o=0.0):
    return {f'upper_arm_{s}': (f, o), f'forearm_{s}': (fa, fa_o), f'hand_{s}': (hand,)}


def stand(extra=None):
    """Relaxed standing arms (a little elbow bend) used as the base of most clips."""
    return merge(arms(4, 2, 14, 0, 0), extra or {})


def level_hand(s_arm_f, s_fore_f):
    return -(s_arm_f + s_fore_f)


# ----------------------------------------------------------------------------- locomotion
def walk_pose(ph, amp=26.0, arm_amp=22.0, knee=38.0, bob=0.014, lean=2.0, carry=False, swagger=0.0, stomp=0.0):
    s, c = sin(2 * math.pi * ph), cos(2 * math.pi * ph)
    out = {}
    for side, sg in (('R', 1), ('L', -1)):
        th = amp * s * sg
        ph_move = c * sg  # >0 while the leg swings forward
        sh = -knee * max(0.0, ph_move) - 4.0
        out[f'thigh_{side}'] = (th,)
        out[f'shin_{side}'] = (sh,)
        out[f'foot_{side}'] = (-(th + sh) * 0.85,)
        if not carry:
            out.update(arm(side, f=-arm_amp * s * sg + 3, o=2, fa=16 + 8 * max(0.0, -s * sg), hand=0))
    if carry:
        out.update(arm('R', f=34, o=-4, fa=72, hand=level_hand(34, 72) + 6))
        out.update(arm('L', f=34, o=-4, fa=72, hand=level_hand(34, 72) + 6))
    out['hips'] = (lean, 0, 5 * s * (1 + swagger))
    out['hips_loc'] = (0.0, 0.0, -bob * (1 + cos(4 * math.pi * ph)) + stomp * -abs(s) * 0.01)
    out['spine'] = (0, 0, -3 * s)
    out['chest'] = (0, 0, -3 * s)
    out['head'] = (-lean * 0.6, 0, 2 * s)
    return out


clip('walk', 28, True, sampled(28, lambda p: walk_pose(p), 2))
clip('walk_carry_tray', 28, True, sampled(28, lambda p: walk_pose(p, amp=20, knee=32, carry=True, bob=0.01), 2))
clip('leave_happy', 28, True, sampled(28, lambda p: merge(walk_pose(p, amp=30, arm_amp=34, knee=44, bob=0.03, swagger=0.4), {'head': (-5, 0, 0), 'chest': (-3,)}), 2))


def _annoyed(ph):
    p = walk_pose(ph, amp=24, arm_amp=0, knee=26, bob=0.006, lean=9, stomp=1.0)
    p.update(arm('R', f=38, o=-26, fa=100, hand=level_hand(38, 100) + 20))
    p.update(arm('L', f=38, o=-26, fa=100, hand=level_hand(38, 100) + 20))
    p['head'] = (14, 0, 0)
    p['spine'] = (6, 0, 0)
    return p


clip('leave_annoyed', 28, True, sampled(28, _annoyed, 2))

# ----------------------------------------------------------------------------- idles
clip('idle', 90, True, sampled(90, lambda p: merge(stand(), {
    'chest': (2.2 * sin(2 * math.pi * p), 0, 0), 'spine': (0.8 * sin(2 * math.pi * p),), 'head': (1.4 * sin(2 * math.pi * p - 0.6), 0, 2.5 * sin(2 * math.pi * p)),
    'hips': (0, 1.2 * sin(2 * math.pi * p)), 'hips_loc': (0, 0, 0.004 * sin(2 * math.pi * p)),
    'upper_arm_R': (4 + 1.5 * sin(2 * math.pi * p - 0.5), 2), 'upper_arm_L': (4 + 1.5 * sin(2 * math.pi * p - 0.5), 2)}), 6))
clip('idle_breathe_blink', 120, True, sampled(120, lambda p: merge(stand(), {
    'chest': (3.4 * sin(2 * math.pi * p), 0, 0), 'spine': (1.4 * sin(2 * math.pi * p),), 'head': (-1.5 * sin(2 * math.pi * p - 0.7), 0, 0),
    'upper_arm_R': (3 * sin(2 * math.pi * p - 0.4), 1.5 * sin(2 * math.pi * p)), 'upper_arm_L': (3 * sin(2 * math.pi * p - 0.4), 1.5 * sin(2 * math.pi * p))}), 8))


def _idle_wait(p):
    s = sin(2 * math.pi * p)
    look = 22 * sin(2 * math.pi * p) * (1 if sin(2 * math.pi * p) > 0 else 0.7)
    return merge(arms(10, -4, 30, 0, 0), {'hips': (0, 3 * s), 'hips_loc': (0, 0, 0.004 * s), 'chest': (1.6 * sin(4 * math.pi * p),), 'head': (3, 0, look),
                                         'thigh_R': (2 + 3 * max(0, s),), 'shin_R': (-3 * max(0, s),), 'spine': (0, 0, -look * 0.25)})


clip('idle_wait', 90, True, sampled(90, _idle_wait, 6))


def _check_phone(p):
    s = sin(2 * math.pi * p)
    ph = 40 + 3 * s
    return merge(arm('R', f=ph, o=-6, fa=96, hand=level_hand(ph, 96) - 8 + 4 * sin(8 * math.pi * p)), arm('L', f=8, o=4, fa=20),
                 {'head': (26 + 2 * s, 0, 0), 'spine': (3,), 'chest': (1.5 * s,), 'hips': (0, 1.0 * s)})


clip('check_phone', 90, True, sampled(90, _check_phone, 6))

# ----------------------------------------------------------------------------- kitchen work
def _stir(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=44, o=-8 + 6 * cos(a), fa=70 + 6 * sin(a), hand=level_hand(44, 70) - 20, fa_o=12 * cos(a)), arm('L', f=10, o=3, fa=28),
                 {'spine': (8,), 'head': (14 + 2 * sin(a),), 'chest': (0, 0, 4 * cos(a)), 'hips': (0, 0, -3)})


clip('stir', 48, True, sampled(48, _stir, 2))


def _flip_grill(p):
    a = 2 * math.pi * p
    flick = max(0.0, sin(a)) ** 2
    return merge(arm('R', f=36 + 8 * flick, o=-6, fa=48 + 38 * flick, hand=level_hand(36, 48) - 25 * flick - 10), arm('L', f=18, o=3, fa=36),
                 {'spine': (10 + 4 * flick,), 'head': (16,), 'chest': (0, 0, -4 * cos(a)), 'hips_loc': (0, 0, -0.01 * flick)})


clip('flip_grill', 36, True, sampled(36, _flip_grill, 2))


def _chop(p):
    a = 2 * math.pi * p
    d = max(0.0, sin(a))
    return merge(arm('R', f=34 + 14 * d, o=-6, fa=68 - 26 * d, hand=level_hand(34, 68) + 30 * d), arm('L', f=34, o=-4, fa=62, hand=level_hand(34, 62)),
                 {'spine': (11,), 'head': (20 + 3 * d,), 'hips_loc': (0, 0, -0.008 * d)})


clip('chop', 24, True, sampled(24, _chop, 2))


def _roll(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=40 + 5 * sin(a), o=-8 + 4 * cos(a), fa=70 + 8 * cos(a), hand=level_hand(40, 70) - 10), arm('L', f=40 - 5 * sin(a), o=-8 - 4 * cos(a), fa=70 - 8 * cos(a), hand=level_hand(40, 70) - 10),
                 {'spine': (12,), 'head': (20 + 2 * sin(2 * a),), 'chest': (0, 0, 3 * sin(a))})


clip('roll_spring_roll', 60, True, sampled(60, _roll, 3))


def _assemble(p):
    a = 2 * math.pi * p
    reach = max(0.0, sin(a))
    return merge(arm('R', f=36 + 14 * reach, o=-10 + 8 * reach, fa=66 - 12 * reach, hand=level_hand(36, 66) - 15 * reach), arm('L', f=36 + 8 * max(0.0, -sin(a)), o=-6, fa=70, hand=level_hand(36, 70) - 12),
                 {'spine': (11 + 3 * reach,), 'head': (20,), 'chest': (0, 0, 8 * sin(a)), 'hips': (0, 0, -4 * sin(a))})


clip('assemble_banh_mi', 60, True, sampled(60, _assemble, 3))


def _pack(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=30 + 8 * max(0, sin(a)), o=-8, fa=60 - 10 * max(0, sin(a)), hand=level_hand(30, 60)), arm('L', f=30 + 8 * max(0, -sin(a)), o=-8, fa=60 - 10 * max(0, -sin(a)), hand=level_hand(30, 60)),
                 {'spine': (9 + 2 * sin(2 * a),), 'head': (16,), 'chest': (0, 0, 3 * sin(a)), 'hips_loc': (0, 0, -0.006 * max(0, sin(2 * a)))})


clip('pack_bag', 48, True, sampled(48, _pack, 2))

# one-shots: anticipation, action, overshoot, settle -------------------------------------------------------------
Z = {}  # rest


def lift_lid_pose(crouch=0.0, up=0.0, lean=0.0, left=0.0):
    return merge(arm('R', f=52 * up, o=-6 + 10 * up, fa=70 * up + 20, hand=level_hand(52 * up, 70 * up) * 0.3), arm('L', f=10 + 40 * left, o=8 + 20 * left, fa=30),
                 {'hips_loc': (0, 0, -crouch), 'spine': (lean + 8 * crouch / 0.03,), 'thigh_R': (30 * crouch / 0.03,), 'thigh_L': (30 * crouch / 0.03,), 'shin_R': (-52 * crouch / 0.03,), 'shin_L': (-52 * crouch / 0.03,),
                  'foot_R': (22 * crouch / 0.03,), 'foot_L': (22 * crouch / 0.03,), 'head': (8 * crouch / 0.03 - 4 * up,)})


clip('lift_lid', 60, False, {
    0: lift_lid_pose(), 8: lift_lid_pose(crouch=0.03), 11: lift_lid_pose(crouch=0.035, up=0.2),
    16: lift_lid_pose(crouch=-0.01, up=1.5, lean=-9, left=1.0), 21: lift_lid_pose(crouch=0.0, up=1.8, lean=-12, left=1.2),
    28: lift_lid_pose(up=1.55, lean=-8, left=0.8), 44: lift_lid_pose(up=1.45, lean=-6, left=0.5), 54: lift_lid_pose(up=0.3, lean=-1), 60: lift_lid_pose()})


def _hand_off(ext, bow, back=0.0):
    return merge(arm('R', f=-10 * back + 62 * ext, o=-6, fa=40 + 22 * back - 22 * ext, hand=level_hand(62 * ext, 18) * 0.5 + 10 * ext),
                 arm('L', f=6, o=6, fa=18 * (1 - ext) + 40 * ext), {'spine': (8 * bow - 3 * back,), 'head': (9 * bow,), 'chest': (0, 0, -5 * ext), 'hips': (0, 0, 0)})


clip('hand_off', 54, False, {0: _hand_off(0, 0), 7: _hand_off(0, 0, back=1.0), 12: _hand_off(0, 0, back=1.3), 20: _hand_off(1.15, 0.7), 25: _hand_off(1.0, 1.0), 34: _hand_off(1.0, 0.9),
                             44: _hand_off(0.3, 0.1), 54: _hand_off(0, 0)})


def _ring(a_arm, a_hand, lean=0.0):
    return merge(arm('R', f=a_arm, o=-8, fa=92 - a_arm * 0.4, hand=a_hand), arm('L', f=6, o=6, fa=20), {'spine': (lean,), 'head': (lean * 1.2,)})


clip('ring_bell', 40, False, {0: _ring(14, 0), 5: _ring(66, 22, -2), 9: _ring(30, -18, 5), 13: _ring(58, 22, 3), 17: _ring(28, -12, 3), 22: _ring(48, 10, 1), 30: _ring(24, 0, 0), 40: _ring(14, 0)})


def _take_payment(g):
    return merge(arm('R', f=28 + 30 * g, o=-8, fa=62 - 10 * g, hand=level_hand(28, 62) * (1 - g) - 12 * g), arm('L', f=24 * g, o=-4, fa=50 * g), {'spine': (4 * g,), 'head': (8 * g,)})


clip('take_payment', 48, False, {0: _take_payment(0), 8: _take_payment(0.8), 14: _take_payment(1.0), 24: _take_payment(0.5), 32: _take_payment(1.0), 48: _take_payment(0)})


def _pour(tilt, raise_=1.0):
    return merge(arm('R', f=50 * raise_, o=-6, fa=66 * raise_, hand=-(50 + 66) * raise_ * 0.8 + 70 * tilt), arm('L', f=38 * raise_, o=-2, fa=66 * raise_, hand=level_hand(38, 66) * raise_),
                 {'spine': (8 * raise_,), 'head': (14 * raise_ + 6 * tilt,), 'hips': (0, 0, 0)})


clip('pour_coffee', 60, False, {0: _pour(0, 0), 10: _pour(0, 1.0), 18: _pour(0.2), 26: _pour(0.9), 40: _pour(1.0), 48: _pour(0.2), 54: _pour(0, 0.6), 60: _pour(0, 0)})


# ----------------------------------------------------------------------------- v6 clips (M17, v6 10.5): moments and stations
def _pat(u, lean=0.0):
    """One arm reaches to a partner's shoulder height, rests there, returns."""
    return merge(arm('R', f=64 * u, o=-14 * u, fa=24 * u, hand=-8 * u), arm('L', f=4, o=2, fa=14), {'spine': (5 * u + lean,), 'head': (4 * u,), 'chest': (0, 0, -6 * u)})


clip('pat_shoulder', 24, False, {0: _pat(0), 7: _pat(1.0), 12: _pat(1.0, 1.0), 17: _pat(0.9), 24: _pat(0)})


def _cheers(u, nod=0.0):
    return merge(arm('R', f=48 * u, o=-10 * u, fa=88 * u, hand=-(48 + 88) * u * 0.6), arm('L', f=4, o=2, fa=14), {'spine': (2 * u,), 'head': (-6 * u + 10 * nod,), 'chest': (0, 0, -3 * u)})


clip('cheers_cup', 30, False, {0: _cheers(0), 8: _cheers(1.0), 14: _cheers(1.0, 0.0), 18: _cheers(1.0, 1.0), 23: _cheers(1.0, 0.1), 30: _cheers(0)})


def _hug(u):
    """Hug (paired by facing at 0.55 m): both arms around at shoulder-blade height, upright, a small lean toward the partner."""
    return merge(arms(f=66 * u, o=-58 * u, fa=40 * u, hand=-10 * u), {'spine': (6 * u,), 'head': (-4 * u, 0, 5 * u), 'chest': (4 * u, 0, 0)})


clip('hug', 40, False, {0: _hug(0), 10: _hug(1.0), 16: _hug(1.0), 26: _hug(1.0), 32: _hug(0.45), 40: _hug(0)})


def _kiss(u):
    """Cheek kiss (one-sided, the speaker): lean in 8 degrees, head toward the partner's cheek height, one hand on the shoulder."""
    return merge(arm('R', f=38 * u, o=-12 * u, fa=40 * u, hand=-8 * u), arm('L', f=4, o=2, fa=14), {'spine': (8 * u,), 'head': (6 * u, 0, 10 * u), 'chest': (0, 0, -4 * u)})


clip('cheek_kiss', 24, False, {0: _kiss(0), 8: _kiss(1.0), 13: _kiss(1.0), 18: _kiss(0.5), 24: _kiss(0)})

def _show_id(u):
    return merge(arm('R', f=46 * u, o=-8 * u, fa=52 * u, hand=level_hand(46, 52) * u * 0.8), arm('L', f=4, o=2, fa=14), {'spine': (2 * u,), 'head': (4 * u,)})


clip('show_id', 20, False, {0: _show_id(0), 6: _show_id(1.0), 14: _show_id(1.0), 20: _show_id(0)})


def _ladle(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=40 + 6 * sin(a), o=-6, fa=58 + 10 * cos(a), hand=level_hand(40, 58) - 8), arm('L', f=20, o=3, fa=40), {'spine': (10,), 'head': (18,), 'chest': (0, 0, -4 * sin(a))})


clip('ladle_soup', 48, True, sampled(48, _ladle, 2))


def _fry(p):
    a = 2 * math.pi * p
    dip = max(0.0, sin(a))
    return merge(arm('R', f=44 - 10 * dip, o=-6, fa=62 + 14 * dip, hand=level_hand(44, 62)), arm('L', f=18, o=3, fa=36), {'spine': (8 + 4 * dip,), 'head': (14,), 'hips_loc': (0, 0, -0.008 * dip)})


clip('fry_basket', 40, True, sampled(40, _fry, 2))

# ----------------------------------------------------------------------------- gestures
def _wave(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=22, o=82, fa=18, fa_o=28 * sin(2 * a), hand=0), arm('L', f=4, o=2, fa=14), {'head': (-3, 0, -6 * sin(a)), 'chest': (0, 0, 3), 'hips': (0, 2)})


clip('wave', 40, True, sampled(40, _wave, 2))


def _bow(b, hands=0.0, tall=0.0):
    return merge(arms(8 * hands, -4 * hands, 14 + 26 * hands, 0, 6 * hands), {'hips': (14 * b,), 'spine': (22 * b - 4 * tall,), 'chest': (6 * b,), 'head': (10 * b + 2 * tall,), 'hips_loc': (0, 0.04 * b, -0.012 * b),
                                                                                  'thigh_R': (-12 * b,), 'thigh_L': (-12 * b,), 'foot_R': (12 * b,), 'foot_L': (12 * b,)})


clip('bow', 48, False, {0: _bow(0), 6: _bow(0, 0, 1.0), 20: _bow(1.0, 1.0), 30: _bow(1.0, 1.0), 38: _bow(-0.1, 0.4, 0.5), 43: _bow(0.05, 0.1), 48: _bow(0)})


def _nod(n):
    return merge(stand(), {'head': (14 * n, 0, 0), 'neck': (4 * n,), 'spine': (2 * n,)})


clip('nod', 24, False, {0: _nod(0), 4: _nod(-0.25), 9: _nod(1.0), 14: _nod(0.1), 18: _nod(0.45), 24: _nod(0)})


def _cheer(p):
    a = 2 * math.pi * p
    hop = max(0.0, sin(2 * a))
    return merge(arms(0, 150 - 14 * hop, 6, 0, 0), {'hips_loc': (0, 0, 0.07 * hop - 0.012 * (1 - hop)), 'thigh_R': (-26 * (1 - hop) * 0.5,), 'thigh_L': (-26 * (1 - hop) * 0.5,), 'shin_R': (-40 * (1 - hop) * 0.5,), 'shin_L': (-40 * (1 - hop) * 0.5,),
                                                   'foot_R': (33 * (1 - hop) * 0.5,), 'foot_L': (33 * (1 - hop) * 0.5,), 'head': (-10,), 'spine': (-6 + 3 * hop,), 'chest': (0, 0, 5 * sin(a))})


clip('cheer', 36, True, sampled(36, _cheer, 2))


def _wipe_table(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=44, o=-4 + 14 * sin(a), fa=28 + 4 * cos(a), hand=level_hand(44, 28) - 6, fa_o=18 * sin(a)), arm('L', f=24, o=4, fa=40, hand=level_hand(24, 40)),
                 {'spine': (18,), 'chest': (0, 0, -9 * sin(a)), 'head': (10,), 'hips': (6,), 'thigh_R': (-8,), 'thigh_L': (-8,)})


clip('wipe_table', 40, True, sampled(40, _wipe_table, 2))


def _wipe_brow(u, w):
    return merge(arm('R', f=34 * u, o=-10 * u, fa=118 * u, hand=-20 * u, fa_o=-26 * w * u), arm('L', f=4, o=2, fa=12), {'head': (10 * u - 6 * w,), 'spine': (4 * u,), 'hips_loc': (0, 0, -0.01 * u)})


clip('wipe_brow', 60, False, {0: _wipe_brow(0, 0), 10: _wipe_brow(1, 0), 18: _wipe_brow(1, 1), 26: _wipe_brow(1, -0.4), 34: _wipe_brow(1, 1), 44: _wipe_brow(0.7, 0), 54: _wipe_brow(0.1, 0), 60: _wipe_brow(0, 0)})


def _high_five(u, lean=0.0):
    return merge(arm('R', f=-8 * (1 if u < 0 else 0) + 105 * max(u, 0), o=-4 + 14 * max(u, 0), fa=14 + 4 * max(u, 0), hand=-10 * max(u, 0)), arm('L', f=4, o=2, fa=14),
                 {'spine': (4 * lean,), 'chest': (0, 0, 8 * max(u, 0)), 'head': (-4 * max(u, 0),)})


clip('high_five', 40, False, {0: _high_five(0), 7: _high_five(-1.0), 13: _high_five(1.1, 1), 17: _high_five(1.2, 1.2), 24: _high_five(1.0, 1), 34: _high_five(0.2), 40: _high_five(0)})


def _talk(p):
    a = 2 * math.pi * p
    return merge(arm('R', f=36 + 8 * sin(a), o=-6 + 4 * sin(2 * a), fa=76 + 14 * sin(2 * a), hand=level_hand(36, 76) * 0.6 + 8 * sin(2 * a)), arm('L', f=8 + 6 * max(0, sin(a + 2)), o=4, fa=22 + 14 * max(0, sin(a + 2))),
                 {'head': (2 + 3 * sin(2 * a), 0, 5 * sin(a)), 'chest': (1.5 * sin(2 * a), 0, 3 * sin(a)), 'hips': (0, 1.5 * sin(a)), 'hips_loc': (0, 0, 0.004 * sin(2 * a))})


clip('talk', 48, True, sampled(48, _talk, 2))


def _laugh(p):
    a = 2 * math.pi * p
    b = sin(4 * a)
    return merge(arm('R', f=24, o=-6, fa=74, hand=-8), arm('L', f=24, o=-6, fa=74, hand=-8),
                 {'spine': (-5 + 5 * b,), 'chest': (-3 * b,), 'head': (-10 + 4 * b, 0, 3 * sin(a)), 'hips_loc': (0, 0, 0.012 * (b * 0.5 + 0.5)), 'hips': (-2 * b,)})


clip('laugh', 36, True, sampled(36, _laugh, 1 if False else 2))

# ----------------------------------------------------------------------------- seated (patio and car)
def sit_pose(extra=None):
    base = {'hips_loc': (0, 0.025, -SIT_DROP), 'thigh_R': (84, 4), 'thigh_L': (84, 4), 'shin_R': (-84,), 'shin_L': (-84,), 'foot_R': (0,), 'foot_L': (0,), 'spine': (0,), 'hips': (-2,)}
    return merge(base, extra or {})


def _sit(p):
    a = 2 * math.pi * p
    return sit_pose(merge(arm('R', f=36, o=-2, fa=64, hand=-24), arm('L', f=36, o=-2, fa=64, hand=-24), {'chest': (1.8 * sin(a),), 'head': (3 + 1.2 * sin(a - 0.6), 0, 3 * sin(a)), 'spine': (3,)}))


clip('sit', 90, True, sampled(90, _sit, 6))


def _eat_chopsticks(p):
    a = 2 * math.pi * p
    u = 0.5 - 0.5 * cos(a)  # 0 bowl, 1 mouth
    return sit_pose(merge(arm('R', f=44 + 18 * u, o=-8, fa=62 + 58 * u, hand=-30 - 12 * u), arm('L', f=38, o=-6, fa=68, hand=-20),
                          {'spine': (10 - 5 * u,), 'head': (16 - 8 * u + 2 * sin(2 * a),), 'chest': (1.2 * sin(a),)}))


clip('eat_chopsticks', 48, True, sampled(48, _eat_chopsticks, 2))


def _eat_hand(p):
    a = 2 * math.pi * p
    u = 0.5 - 0.5 * cos(a)
    return sit_pose(merge(arm('R', f=42 + 24 * u, o=-8, fa=70 + 70 * u, hand=-20 - 24 * u), arm('L', f=42 + 24 * u, o=-8, fa=70 + 70 * u, hand=-20 - 24 * u),
                          {'spine': (8 - 4 * u,), 'head': (14 - 10 * u + 3 * sin(2 * a),)}))


clip('eat_hand', 48, True, sampled(48, _eat_hand, 2))


def _drink(p):
    a = 2 * math.pi * p
    u = min(1.0, max(0.0, 1.6 * sin(math.pi * p) ** 0.7))
    return sit_pose(merge(arm('R', f=48 + 22 * u, o=-8, fa=64 + 62 * u, hand=-34 - 28 * u), arm('L', f=34, o=-2, fa=60, hand=-20), {'head': (8 - 18 * u,), 'spine': (6 - 6 * u,), 'chest': (-2 * u,)}))


clip('drink', 60, True, sampled(60, _drink, 3))


def _drive(p):
    a = 2 * math.pi * p
    return sit_pose(merge(arm('R', f=58, o=-6, fa=38, hand=-48), arm('L', f=58, o=-6, fa=38, hand=-48),
                          {'head': (2 + 1.5 * sin(2 * a), 0, 4 * sin(a)), 'spine': (-2,), 'chest': (1.2 * sin(2 * a),), 'hips_loc': (0, 0, 0.005 * sin(2 * a)), 'thigh_R': (-6,), 'foot_R': (6,)}))


clip('drive_idle', 60, True, sampled(60, _drive, 3))


# ----------------------------------------------------------------------------- build actions
def rest_matrices(arm_ob):
    return {b.name: b.matrix_local.to_3x3().normalized() for b in arm_ob.data.bones}


def _delta(bone, v, bones):
    """DSL (f, o, t) -> armature-space rotation matrix D (see characters.py conventions)."""
    f, o, t = (list(v) + [0.0, 0.0, 0.0])[:3]
    b = bones[bone]
    down = b.tail_local.z < b.head_local.z - 1e-6
    side = bone[-1] if bone[-2:] in ('_R', '_L') else None
    fs = -1.0 if down else 1.0
    if side:
        os_ = (1.0 if side == 'R' else -1.0) * (1.0 if down else -1.0)
    else:
        os_ = 1.0
    return Euler((0, 0, rad(t)), 'XYZ').to_matrix() @ Euler((0, rad(os_ * o), 0), 'XYZ').to_matrix() @ Euler((rad(fs * f), 0, 0), 'XYZ').to_matrix()


def build_actions(arm_ob):
    bones = arm_ob.data.bones
    R = rest_matrices(arm_ob)
    arm_ob.animation_data_create()
    for pb in arm_ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    made = {}
    for name, c in CLIPS.items():
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        arm_ob.animation_data.action = act
        used = set()
        for pose in c['keys'].values():
            used.update(k for k in pose if k in bones)
        for fr, pose in sorted(c['keys'].items()):
            for bn in used:
                pb = arm_ob.pose.bones[bn]
                v = pose.get(bn, (0, 0, 0))
                D = _delta(bn, v, bones)
                q = (R[bn].inverted() @ D @ R[bn]).to_quaternion()
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=fr + 1)
            loc = pose.get('hips_loc', (0, 0, 0))
            pb = arm_ob.pose.bones['hips']
            pb.location = R['hips'].inverted() @ Vector(loc)
            pb.keyframe_insert('location', frame=fr + 1)
        act['loop'] = bool(c['loop'])
        act['fps'] = FPS
        act['frames'] = c['frames']
        made[name] = act
    arm_ob.animation_data.action = None
    for pb in arm_ob.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    return made


def pose_at(arm_ob, clip_name, frame):
    """Evaluate a clip at an (0-based) frame on the armature, for preview renders."""
    act = bpy.data.actions[clip_name]
    arm_ob.animation_data_create()
    arm_ob.animation_data.action = act
    slot = act.slots[0] if len(act.slots) else None
    if slot is not None:
        arm_ob.animation_data.action_slot = slot
    bpy.context.scene.frame_set(int(frame) + 1)
