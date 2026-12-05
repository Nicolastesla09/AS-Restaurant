"""Writes src/content/guestLooks.json: outfits for Anh, Son (stand-in heroes, NOT likenesses) and every guest archetype.

    python3 -I tools/blender/looks.py

A look names the modular parts built by characters.py and the palette swatches (plan 2.3 tints, skin and hair rows of the
character atlas) that the app writes into the part UVs (palette swap). Archetype ids match src/content/guests.json.
Nothing here is a caricature: outfits are ordinary clothes of the people the plan lists.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import char_atlas as CA  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


def top(style, main, trim=None, shade=None, accent='lantern:3'):
    return {'style': style, 'main': main, 'trim': trim or 'cream:4', 'shade': shade or main.split(':')[0] + ':1', 'accent': accent}


def bottom(style, main, trim=None, shade=None):
    n = main.split(':')[0]
    return {'style': style, 'main': main, 'trim': trim or n + ':2', 'shade': shade or n + ':1'}


def acc(name, main='wood:3', second='cream:5', metal='ink:6', glass='jade:7'):
    return {'name': name, 'main': main, 'second': second, 'metal': metal, 'glass': glass}


def look(skin, hair, color, t, b, shoes=('ink:4', 'cream:5'), accs=(), scale=1.0, wide=1.0, role='adult', props=()):
    return {'skin': skin, 'hair': {'style': hair, 'color': color}, 'top': t, 'bottom': b, 'shoes': {'main': shoes[0], 'sole': shoes[1]},
            'acc': list(accs), 'scale': scale, 'wide': wide, 'role': role, 'props': list(props)}


HEROES = {
    'anh': {
        **look('skin_light', 'bun', 'hair_black', top('tshirt', 'cream:4', 'red:3', 'cream:2'), bottom('pants', 'ink:5'),
               accs=[], scale=1.0),
        'apron': {'kind': 'anh', 'main': 'red:3', 'trim': 'red:5', 'ties': 'red:1'},
        'note': 'Stand-in for Anh: Saigon-red bib apron to the knees, hair in a high bun, headscarf is a post hat (SM_prop_scarf_cook). Not a likeness.',
    },
    'son': {
        **look('skin_tan', 'curly_short', 'hair_black', top('rolled', 'cream:6', 'cream:3', 'cream:4'), bottom('pants', 'ink:4'),
               accs=[acc('towel', 'cream:5', 'jade:3')], scale=1.06),
        'apron': {'kind': 'son', 'main': 'jade:2', 'trim': 'jade:4', 'ties': 'jade:1'},
        'hatFit': {'scale': 1.04, 'lift': 0.008, 'cap_front': {'scale': 1.04, 'lift': 0.008}},
        'altApron': 'dusk2:1', 'note': 'Stand-in for Son: short curly hair (curly_short, v6 9), jade (or navy-tone) waist apron, rolled sleeves, towel on the shoulder. The crown curls hide under any hat and the fringe under the front cap (character.ts); hatFit only adds a little room. Not a likeness.',
    },
}

GUESTS = {
    'ASU Student': [
        look('skin_tan', 'ponytail', 'hair_darkbrown', top('hoodie', 'terra:3', 'cream:5'), bottom('shorts', 'ink:6'), accs=[acc('backpack', 'jade:3', 'jade:1')]),
        look('skin_pale', 'crop', 'hair_brown', top('tshirt', 'sag:3', 'cream:5'), bottom('cargo', 'adobe:3'), accs=[acc('cap', 'ink:4', 'cream:5'), acc('backpack', 'red:3', 'red:1')]),
        look('skin_brown', 'curly', 'hair_black', top('tshirt', 'dusk2:4', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('backpack', 'ink:5', 'ink:3')]),
    ],
    'Downtown Tech Worker': [
        look('skin_light', 'sidepart', 'hair_black', top('polo', 'jade:4', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('lanyard', 'red:3', 'cream:6'), acc('glasses', metal='ink:4')]),
        look('skin_deep', 'buzz', 'hair_black', top('longsleeve', 'cream:5', 'ink:4'), bottom('pants', 'ink:4'), accs=[acc('lanyard', 'jade:3', 'cream:6')]),
        look('skin_tan', 'bob', 'hair_darkbrown', top('blouse', 'dusk2:5', 'cream:5'), bottom('pants', 'ink:6'), accs=[acc('lanyard', 'terra:3', 'cream:6')]),
    ],
    'AZ Spice Lover': [
        look('skin_tan', 'topknot_short', 'hair_darkbrown', top('tshirt', 'red:3', 'cream:5'), bottom('shorts', 'adobe:4'), accs=[acc('cap', 'terra:3', 'cream:5')]),
        look('skin_light', 'long', 'hair_auburn', top('tank', 'terra:3', 'cream:5'), bottom('shorts', 'ink:5'), accs=[acc('glasses', metal='ink:3')]),
    ],
    'Snowbird': [
        look('skin_pale', 'bald_gray', 'hair_gray', top('polo', 'cream:6', 'sag:3'), bottom('shorts', 'adobe:4'), accs=[acc('sunhat', 'adobe:5', 'sag:3')], scale=0.97, wide=1.06),
        look('skin_light', 'bob', 'hair_gray', top('blouse', 'jade:5', 'cream:5'), bottom('pants', 'adobe:3'), accs=[acc('sunhat', 'cream:5', 'jade:3'), acc('glasses', metal='ink:4')], scale=0.96),
    ],
    'Vietnamese Expat': [
        look('skin_light', 'bob', 'hair_black', top('jacket', 'jade:3', 'cream:4'), bottom('pants', 'ink:5'), accs=[acc('glasses', metal='ink:5')]),
        look('skin_light', 'crop', 'hair_black', top('longsleeve', 'terra:3', 'cream:5'), bottom('pants', 'ink:4')),
    ],
    'vn-american-family': [
        look('skin_light', 'crop', 'hair_black', top('polo', 'jade:3', 'cream:5'), bottom('pants', 'ink:5'), role='parent'),
        look('skin_light', 'ponytail', 'hair_black', top('blouse', 'red:4', 'cream:5'), bottom('skirt', 'ink:5'), role='parent'),
        look('skin_light', 'bob', 'hair_black', top('tshirt', 'lantern:3', 'cream:5'), bottom('shorts', 'jade:4'), scale=0.78, role='kid'),
    ],
    'grandparents': [
        look('skin_light', 'bald_gray', 'hair_gray', top('jacket', 'sag:4', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('glasses', metal='ink:4')], scale=0.93, wide=1.05, role='elder'),
        look('skin_light', 'bun', 'hair_gray', top('blouse', 'dusk2:5', 'cream:5'), bottom('skirt', 'ink:5'), scale=0.92, role='elder'),
    ],
    'nurse-scrubs': [
        look('skin_brown', 'bun', 'hair_black', top('scrubs', 'jade:4', 'cream:5'), bottom('pants', 'jade:4'), accs=[acc('lanyard', 'red:3', 'cream:6')]),
        look('skin_tan', 'ponytail', 'hair_darkbrown', top('scrubs', 'dusk2:4', 'cream:5'), bottom('pants', 'dusk2:4'), accs=[acc('lanyard', 'jade:3', 'cream:6')]),
    ],
    'construction-worker': [
        look('skin_tan', 'buzz', 'hair_black', top('tshirt', 'ink:5', 'cream:5'), bottom('cargo', 'adobe:3', 'ink:4'), accs=[acc('hardhat', 'lantern:3', 'ink:4'), acc('hivis', 'lantern:4', 'cream:6')]),
        look('skin_brown', 'crop', 'hair_black', top('longsleeve', 'terra:3', 'cream:5'), bottom('cargo', 'ink:5', 'ink:3'), accs=[acc('hardhat', 'cream:5', 'ink:4'), acc('hivis', 'dusk1:4', 'cream:6')]),
    ],
    'two-students': [
        look('skin_pale', 'curly', 'hair_brown', top('hoodie', 'dusk2:4', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('backpack', 'ink:5', 'ink:3')]),
        look('skin_tan', 'ponytail', 'hair_black', top('tshirt', 'sag:4', 'cream:5'), bottom('shorts', 'ink:6'), accs=[acc('cap', 'red:3', 'cream:5')]),
    ],
    'office-worker': [
        look('skin_light', 'sidepart', 'hair_darkbrown', top('longsleeve', 'cream:5', 'jade:3'), bottom('pants', 'ink:4'), accs=[acc('lanyard', 'jade:3', 'cream:6')]),
        look('skin_tan', 'long', 'hair_black', top('blouse', 'red:5', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('lanyard', 'terra:3', 'cream:6')]),
    ],
    'tourist-couple': [
        look('skin_pale', 'crop', 'hair_blond', top('tshirt', 'jade:5', 'cream:5'), bottom('shorts', 'adobe:3'), accs=[acc('sunhat', 'adobe:5', 'jade:3'), acc('backpack', 'sag:3', 'sag:1')]),
        look('skin_light', 'long', 'hair_brown', top('tank', 'red:5', 'cream:5'), bottom('skirt', 'jade:3'), accs=[acc('sunhat', 'cream:5', 'red:3'), acc('glasses', metal='ink:4')]),
    ],
    'delivery-driver': [
        look('skin_brown', 'buzz', 'hair_black', top('polo', 'terra:3', 'cream:5'), bottom('cargo', 'ink:4', 'ink:3'), accs=[acc('cap', 'terra:3', 'cream:5')], props=['bag']),
        look('skin_tan', 'ponytail', 'hair_darkbrown', top('hoodie', 'ink:5', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('cap', 'jade:3', 'cream:5')], props=['bag']),
    ],
    'cyclist': [
        look('skin_light', 'crop', 'hair_brown', top('tank', 'lantern:3', 'cream:5'), bottom('shorts', 'ink:4'), accs=[acc('helmet', 'red:3', 'ink:4'), acc('glasses', metal='ink:3')]),
        look('skin_tan', 'ponytail', 'hair_black', top('tshirt', 'jade:3', 'cream:5'), bottom('shorts', 'ink:5'), accs=[acc('helmet', 'jade:3', 'ink:4')]),
    ],
    'retired-neighbor': [
        look('skin_light', 'bald_gray', 'hair_gray', top('polo', 'sag:4', 'cream:5'), bottom('pants', 'adobe:3'), accs=[acc('cap', 'adobe:5', 'ink:4'), acc('glasses', metal='ink:4')], scale=0.95, wide=1.06),
        look('skin_deep', 'bald_gray', 'hair_gray', top('jacket', 'terra:3', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('sunhat', 'cream:5', 'jade:3')], scale=0.95),
    ],
    'vn-student-abroad': [
        look('skin_light', 'bob', 'hair_black', top('hoodie', 'cream:5', 'red:3'), bottom('pants', 'ink:5'), accs=[acc('backpack', 'red:3', 'red:1'), acc('glasses', metal='ink:4')]),
        look('skin_light', 'sidepart', 'hair_black', top('jacket', 'ink:5', 'cream:5'), bottom('pants', 'ink:4'), accs=[acc('backpack', 'jade:3', 'jade:1')]),
    ],
    'food-vlogger': [
        look('skin_tan', 'curly', 'hair_black', top('jacket', 'red:3', 'cream:5'), bottom('pants', 'ink:5'), accs=[acc('glasses', metal='ink:4')], props=['selfiestick']),
        look('skin_light', 'topknot_short', 'hair_auburn', top('tshirt', 'dusk2:5', 'cream:5'), bottom('shorts', 'ink:5'), accs=[acc('cap', 'ink:5', 'cream:5')], props=['selfiestick']),
    ],
}

# Passers-by and ambient pedestrians: reuse the same kit with calmer outfits.
PASSERS = [
    look('skin_light', 'crop', 'hair_black', top('tshirt', 'sag:4', 'cream:5'), bottom('shorts', 'ink:5')),
    look('skin_brown', 'bob', 'hair_black', top('blouse', 'jade:5', 'cream:5'), bottom('pants', 'ink:5')),
    look('skin_tan', 'long', 'hair_darkbrown', top('hoodie', 'dusk2:4', 'cream:5'), bottom('pants', 'ink:4')),
    look('skin_pale', 'sidepart', 'hair_brown', top('polo', 'red:4', 'cream:5'), bottom('shorts', 'adobe:3')),
]


def main():
    data = {
        'version': 1,
        'note': 'Generated by tools/blender/looks.py. Palette specs are "<swatch>:<step>" (plan 2.3 tints, skin_* and hair_* rows of chars.png).',
        'heroes': HEROES, 'archetypes': GUESTS, 'passers': PASSERS,
        'swatches': {'skins': list(CA.SKINS), 'hairs': list(CA.HAIRS)},
    }
    out = ROOT / 'src' / 'content' / 'guestLooks.json'
    out.write_text(json.dumps(data, indent=1) + '\n')
    print('wrote', out, 'archetypes', len(GUESTS))


if __name__ == '__main__':
    main()
