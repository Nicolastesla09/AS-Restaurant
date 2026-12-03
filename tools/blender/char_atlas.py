"""Character colour atlas, face atlas and the layout file the app reads (plan 2.2, 2.3, 4.3; phase B part 1).

Pure Python + Pillow (no bpy). Outputs:
  assets/textures/faces.png        512 x 256 RGBA, 4 x 2 cells of 128 px: the face states (eyes x mouth), committed.
  assets/build/textures/chars.png  1024 x 512 RGBA atlas used by every character material:
                                    x 0..127   swatch grid, 8 columns x 32 rows of 16 px cells (rows below)
                                    x 512..1023, y 0..255   the face atlas
  public/models/chars_layout.json  swatch rows, channel cells, face cell rectangles (also mirrored in glTF extras).

Swatches: rows 0-10 are the corner palette (palette.py), rows 11-15 skin tones, rows 16-21 hair colours,
rows 24-31 are CHANNEL rows: the default colours a part is painted with. The app rewrites a part's UVs from a
channel cell to any other swatch to make palette swaps (src/diorama/actors/palette.ts), so one mesh serves many outfits.
All colours are mixes of the plan 2.3 palette: no new saturated hues.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import palette as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
TEX_SRC = ROOT / 'assets' / 'textures'
OUT = ROOT / 'assets' / 'build' / 'textures'
LAYOUT_OUT = ROOT / 'public' / 'models' / 'chars_layout.json'

ATLAS_W, ATLAS_H = 1024, 512
CELL = 16
COLS = 8
ROWS = 32
FACE_X, FACE_Y = 512, 0
FACE_CELL = 128
FACE_COLS, FACE_ROWS = 4, 2
FACE_STATES = [['neutral', 'smile', 'big_smile', 'focus'], ['surprised', 'tired', 'blink', 'talk']]

_hex = P._hex
_mix = P._mix
INK = _hex(P.BASE['ink'])
CREAM = _hex(P.BASE['cream'])
ADOBE = _hex(P.BASE['adobe'])
TERRA = _hex(P.BASE['terra'])
RED = _hex(P.BASE['red'])
WOOD = P._base_rgb('wood')
LANTERN = _hex(P.BASE['lantern'])

# Skin tones: mixes of Adobe / Terracotta / wood / Cream / Night ink, five steps from pale to deep.
SKINS = {
    'skin_pale': _mix(CREAM, ADOBE, 0.42),
    'skin_light': _mix(ADOBE, CREAM, 0.12),
    'skin_tan': _mix(ADOBE, TERRA, 0.34),
    'skin_brown': _mix(TERRA, WOOD, 0.58),
    'skin_deep': _mix(WOOD, INK, 0.5),
}
HAIRS = {
    'hair_black': _mix(INK, (0, 0, 0), 0.25),
    'hair_darkbrown': _mix(WOOD, INK, 0.55),
    'hair_brown': _mix(WOOD, TERRA, 0.25),
    'hair_auburn': _mix(TERRA, WOOD, 0.55),
    'hair_gray': _mix(INK, CREAM, 0.62),
    'hair_blond': _mix(LANTERN, ADOBE, 0.45),
}


def _ramp(base, step):
    """8-step ramp: 0-2 darker (toward ink), 3 base, 4-7 lighter (toward cream)."""
    if step < 3:
        return _mix(base, INK, [0.30, 0.20, 0.10][step])
    if step == 3:
        return base
    return _mix(base, CREAM, [0.14, 0.28, 0.42, 0.56][step - 4])


def _skin_ramp(base, step):
    """Skin: darker steps shade toward ink, lighter steps warm toward Saigon red (blush), last step = cheek."""
    if step < 3:
        return _mix(base, INK, [0.22, 0.14, 0.07][step])
    if step == 3:
        return base
    return _mix(base, RED, [0.06, 0.12, 0.22, 0.32][step - 4])


SKIN_ROW0 = 11
HAIR_ROW0 = 16
CHANNEL_ROWS = {'CH_SKIN': 24, 'CH_HAIR': 25, 'CH_TOP': 26, 'CH_BOT': 27, 'CH_SHOE': 28, 'CH_ACC': 29, 'CH_APRON': 30, 'CH_INK': 31}
# default colour of each channel cell: (palette name or colour, step) or direct rgb
CHANNEL_DEFAULTS = {
    'CH_SKIN': ['skin_light:3', 'skin_light:1', 'skin_light:6', 'red:4', 'skin_light:2'],
    'CH_HAIR': ['hair_darkbrown:3', 'hair_darkbrown:5', 'hair_darkbrown:1'],
    'CH_TOP': ['jade:3', 'cream:4', 'jade:1', 'lantern:3'],
    'CH_BOT': ['ink:5', 'ink:3', 'ink:2'],
    'CH_SHOE': ['ink:4', 'cream:5'],
    'CH_ACC': ['wood:3', 'cream:5', 'ink:6', 'jade:7'],
    'CH_APRON': ['red:3', 'cream:5', 'red:1'],
    'CH_INK': ['ink:3', 'ink:1', 'cream:6'],
}
CHANNEL_COLS = {
    'CH_SKIN': ['base', 'shade', 'blush', 'lip', 'ear'],
    'CH_HAIR': ['base', 'light', 'dark'],
    'CH_TOP': ['main', 'trim', 'shade', 'accent'],
    'CH_BOT': ['main', 'trim', 'shade'],
    'CH_SHOE': ['main', 'sole'],
    'CH_ACC': ['main', 'second', 'metal', 'glass'],
    'CH_APRON': ['main', 'trim', 'ties'],
    'CH_INK': ['ink', 'ink_dark', 'highlight'],
}


def swatch_rgb(spec):
    """'jade:3', 'skin_tan:4', 'hair_gray:2' -> rgb."""
    name, step = spec.split(':') if ':' in spec else (spec, '3')
    step = int(step)
    if name in SKINS:
        return _skin_ramp(SKINS[name], step)
    if name in HAIRS:
        return _ramp(HAIRS[name], step)
    return P.tint(name, step)


def swatch_cell(spec):
    """(row, col) of a named swatch."""
    name, step = spec.split(':') if ':' in spec else (spec, '3')
    step = int(step)
    if name in SKINS:
        return SKIN_ROW0 + list(SKINS).index(name), step
    if name in HAIRS:
        return HAIR_ROW0 + list(HAIRS).index(name), step
    return P.ROW_NAMES.index(name), step


def channel_cell(channel, key):
    return CHANNEL_ROWS[channel], CHANNEL_COLS[channel].index(key)


def swatch_uv(row, col):
    """Blender UV (v up) of the centre of a swatch cell."""
    return ((col + 0.5) * CELL / ATLAS_W, 1.0 - (row + 0.5) * CELL / ATLAS_H)


def face_rect_uv(state, inset_px=3):
    """(u0, v0, u1, v1) in Blender UV for a face cell, inset against bleeding."""
    for r, row in enumerate(FACE_STATES):
        if state in row:
            c = row.index(state)
            x0 = FACE_X + c * FACE_CELL + inset_px
            y0 = FACE_Y + r * FACE_CELL + inset_px
            x1 = FACE_X + (c + 1) * FACE_CELL - inset_px
            y1 = FACE_Y + (r + 1) * FACE_CELL - inset_px
            return (x0 / ATLAS_W, 1 - y1 / ATLAS_H, x1 / ATLAS_W, 1 - y0 / ATLAS_H)
    raise KeyError(state)


# ----------------------------------------------------------------------------- faces
def _face_cell(state, ss=4):
    S = FACE_CELL * ss
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ink = P.tint('ink', 3) + (255,)
    cream = P.tint('cream', 3) + (255,)
    blush = _mix(RED, CREAM, 0.35) + (255,)
    red = P.tint('red', 2) + (255,)
    k = S / 128.0

    def box(cx, cy, rx, ry):
        return [(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k]

    ex = (38, 90)
    ey = 54
    # cheeks
    for x in (22, 106):
        d.ellipse(box(x, 82, 10, 6), fill=blush)
    # brows
    brow_dy = {'focus': 4, 'surprised': -8, 'tired': 2}.get(state, 0)
    for i, x in enumerate(ex):
        s = (-1 if i == 0 else 1)
        if state == 'focus':
            d.line([(x - 12 * s * -1) * k if False else (x - 12) * k, (ey - 22 + brow_dy - 3 * s) * k, (x + 12) * k, (ey - 22 + brow_dy + 3 * s) * k], fill=ink, width=int(4 * k))
        elif state == 'tired':
            d.line([(x - 12) * k, (ey - 18 - 3 * s) * k, (x + 12) * k, (ey - 18 + 3 * s) * k], fill=ink, width=int(3.5 * k))
        elif state != 'blink':
            d.line([(x - 11) * k, (ey - 24 + brow_dy) * k, (x + 11) * k, (ey - 24 + brow_dy) * k], fill=ink, width=int(3 * k))
    # eyes
    for i, x in enumerate(ex):
        if state in ('blink',):
            d.arc(box(x, ey + 2, 11, 8), 20, 160, fill=ink, width=int(4.5 * k))
        elif state == 'tired':
            d.pieslice(box(x, ey + 2, 11, 12), 0, 180, fill=ink)
            d.line([(x - 12) * k, (ey + 2) * k, (x + 12) * k, (ey + 2) * k], fill=ink, width=int(4 * k))
            d.arc(box(x, ey + 22, 10, 5), 20, 160, fill=_mix(INK, ADOBE, 0.4) + (255,), width=int(3 * k))
        elif state == 'focus':
            d.rounded_rectangle(box(x, ey + 2, 10, 6), radius=int(3 * k), fill=ink)
            d.ellipse(box(x + 3, ey, 2.4, 2.4), fill=cream)
        elif state == 'surprised':
            d.ellipse(box(x, ey + 2, 12, 15), fill=ink)
            d.ellipse(box(x + 4, ey - 4, 4.4, 4.4), fill=cream)
        elif state in ('smile', 'big_smile'):
            # happy squint arcs (^ ^) for the big smile, round eyes for the small one
            if state == 'big_smile':
                d.arc(box(x, ey + 8, 11, 12), 200, 340, fill=ink, width=int(5 * k))
            else:
                d.ellipse(box(x, ey, 8.5, 11), fill=ink)
                d.ellipse(box(x + 3, ey - 4, 3, 3.4), fill=cream)
        else:
            d.ellipse(box(x, ey, 8.5, 11), fill=ink)
            d.ellipse(box(x + 3, ey - 4, 3, 3.4), fill=cream)
    # mouth
    my = 92
    if state == 'neutral':
        d.arc(box(64, my - 6, 10, 7), 25, 155, fill=ink, width=int(3.5 * k))
    elif state == 'smile':
        d.arc(box(64, my - 8, 14, 11), 20, 160, fill=ink, width=int(4 * k))
    elif state == 'big_smile':
        d.pieslice(box(64, my - 4, 17, 15), 0, 180, fill=ink)
        d.pieslice(box(64, my + 3, 9, 7), 0, 180, fill=red)
    elif state == 'focus':
        d.line([54 * k, (my + 2) * k, 74 * k, (my + 2) * k], fill=ink, width=int(4 * k))
    elif state == 'surprised':
        d.ellipse(box(64, my + 2, 7, 9), fill=ink)
    elif state == 'tired':
        d.line([50 * k, (my + 4) * k, 58 * k, (my + 1) * k], fill=ink, width=int(3.5 * k))
        d.line([58 * k, (my + 1) * k, 70 * k, (my + 5) * k], fill=ink, width=int(3.5 * k))
        d.line([70 * k, (my + 5) * k, 78 * k, (my + 2) * k], fill=ink, width=int(3.5 * k))
    elif state == 'blink':
        d.arc(box(64, my - 8, 14, 11), 20, 160, fill=ink, width=int(4 * k))
    elif state == 'talk':
        d.pieslice(box(64, my - 2, 11, 12), 0, 180, fill=ink)
        d.pieslice(box(64, my + 4, 6, 5), 0, 180, fill=red)
    return img.resize((FACE_CELL, FACE_CELL), Image.LANCZOS)


def make_faces():
    img = Image.new('RGBA', (FACE_COLS * FACE_CELL, FACE_ROWS * FACE_CELL), (0, 0, 0, 0))
    for r, row in enumerate(FACE_STATES):
        for c, st in enumerate(row):
            img.paste(_face_cell(st), (c * FACE_CELL, r * FACE_CELL))
    return img


def make_atlas():
    atlas = Image.new('RGBA', (ATLAS_W, ATLAS_H), INK + (255,))
    d = ImageDraw.Draw(atlas)
    for r in range(11):
        for c in range(8):
            d.rectangle([c * CELL, r * CELL, (c + 1) * CELL - 1, (r + 1) * CELL - 1], fill=P.tint(P.ROW_NAMES[r], c) + (255,))
    for i, name in enumerate(SKINS):
        for c in range(8):
            d.rectangle([c * CELL, (SKIN_ROW0 + i) * CELL, (c + 1) * CELL - 1, (SKIN_ROW0 + i + 1) * CELL - 1], fill=_skin_ramp(SKINS[name], c) + (255,))
    for i, name in enumerate(HAIRS):
        for c in range(8):
            d.rectangle([c * CELL, (HAIR_ROW0 + i) * CELL, (c + 1) * CELL - 1, (HAIR_ROW0 + i + 1) * CELL - 1], fill=_ramp(HAIRS[name], c) + (255,))
    for ch, row in CHANNEL_ROWS.items():
        for c, spec in enumerate(CHANNEL_DEFAULTS[ch]):
            d.rectangle([c * CELL, row * CELL, (c + 1) * CELL - 1, (row + 1) * CELL - 1], fill=swatch_rgb(spec) + (255,))
    faces = make_faces()
    atlas.paste(faces, (FACE_X, FACE_Y))
    # transparent holes: face region is RGBA; paste with its alpha so features stay alpha-tested over skin
    region = Image.new('RGBA', faces.size, (0, 0, 0, 0))
    region.paste(faces, (0, 0))
    atlas.paste(region, (FACE_X, FACE_Y))
    return atlas


def layout():
    return {
        'version': 1,
        'note': 'Generated by tools/blender/char_atlas.py. UV origin top-left in these pixel rectangles; the glTF UVs are bottom-left (v flipped).',
        'atlas': {'w': ATLAS_W, 'h': ATLAS_H},
        'swatch': {'cellPx': CELL, 'cols': COLS, 'rows': ROWS, 'paletteRows': P.ROW_NAMES, 'skinRow0': SKIN_ROW0, 'hairRow0': HAIR_ROW0},
        'skins': {n: SKIN_ROW0 + i for i, n in enumerate(SKINS)},
        'hairs': {n: HAIR_ROW0 + i for i, n in enumerate(HAIRS)},
        'channels': {ch: {'row': CHANNEL_ROWS[ch], 'cols': {k: i for i, k in enumerate(CHANNEL_COLS[ch])}} for ch in CHANNEL_ROWS},
        'faces': {
            'originPx': [FACE_X, FACE_Y], 'cellPx': FACE_CELL, 'cols': FACE_COLS, 'rows': FACE_ROWS,
            'cells': {st: [c, r] for r, row in enumerate(FACE_STATES) for c, st in enumerate(row)},
            'insetPx': 3, 'default': 'neutral', 'blinkSec': [3, 6],
            'uvRects': {st: list(face_rect_uv(st)) for row in FACE_STATES for st in row},
        },
    }


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    TEX_SRC.mkdir(parents=True, exist_ok=True)
    faces = make_faces()
    faces.save(TEX_SRC / 'faces.png')
    make_atlas().save(OUT / 'chars.png')
    LAYOUT_OUT.parent.mkdir(parents=True, exist_ok=True)
    LAYOUT_OUT.write_text(json.dumps(layout(), indent=1) + '\n')
    return OUT / 'chars.png'


if __name__ == '__main__':
    print('wrote', generate())
