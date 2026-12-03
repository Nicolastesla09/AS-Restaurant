"""Plan section 2.3 palette and the colour-atlas layout (pure Python, no bpy).

Every mesh in the corner is UV-mapped onto one swatch of `palette.png`.
Rows are the palette colours, columns are tints: 0-2 darker (mixed toward Night ink),
3 is the plan colour itself, 4-7 lighter (mixed toward Cream). No new hues are introduced.
"""

BASE = {
    'adobe': '#E9C79A',
    'terra': '#C8643B',
    'red': '#B23A1A',
    'jade': '#3E8A6E',
    'sag': '#5C8F4A',
    'dusk1': '#F4A261',
    'dusk2': '#6D4C7D',
    'ink': '#2B2440',
    'lantern': '#FFD27A',
    'cream': '#FFF4DE',
    # Wood is Terracotta darkened toward Night ink (a tint of palette colours, not a new hue).
    'wood': None,
}

STEPS = 8
SWATCH_PX = 16
COLS = 8
ROWS = 16  # 11 used, rest reserved so the atlas stays 128 x 256
ATLAS_W = COLS * SWATCH_PX
ATLAS_H = ROWS * SWATCH_PX

_DARK = [(0.62), (0.42), (0.20)]
_LIGHT = [0.22, 0.42, 0.62, 0.80]


def _hex(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def _base_rgb(name):
    if name == 'wood':
        return _mix(_hex(BASE['terra']), _hex(BASE['ink']), 0.42)
    return _hex(BASE[name])


ROW_NAMES = list(BASE.keys())


def tint(name, step):
    """sRGB (0-255) of a swatch."""
    base = _base_rgb(name)
    ink = _hex(BASE['ink'])
    cream = _hex(BASE['cream'])
    if step < 3:
        return _mix(base, ink, _DARK[step])
    if step == 3:
        return base
    return _mix(base, cream, _LIGHT[step - 4])


def swatch(spec):
    """'jade' -> (row, 3); 'jade:5' -> (row, 5); tuples pass through."""
    if isinstance(spec, tuple):
        return spec
    if ':' in spec:
        name, step = spec.split(':')
        step = int(step)
    else:
        name, step = spec, 3
    return ROW_NAMES.index(name), step


def swatch_uv(row, col):
    """UV (Blender convention, v up) of the centre of a swatch."""
    return ((col + 0.5) / COLS, 1.0 - (row + 0.5) / ROWS)


def all_swatches():
    """(row, col, rgb) for every defined swatch."""
    for r, name in enumerate(ROW_NAMES):
        for c in range(STEPS):
            yield r, c, tint(name, c)
