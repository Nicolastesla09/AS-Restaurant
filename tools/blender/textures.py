"""Generate the colour atlas and the hand-painted sign atlas with Pillow (plan 2.2, M4 step 1).

Outputs go to assets/build/textures/ (generated, gitignored):
  palette.png  128 x 256 colour atlas, see palette.py
  signs.png    1024 x 1024 hero-sign atlas (restaurant sign, flip sign faces, menus, neighbour signs)
  neon.png     256 x 96 emissive "OPEN" neon
All artwork is drawn here from primitives and the plan palette: no third-party images, no real brands.
The restaurant sign is a *draft* of the Sonoran Saigon art; Son can drop in a replacement.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import palette as P  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'build' / 'textures'

SIGN_W, SIGN_H = 1024, 1280
# name -> (x, y, w, h) in pixels, origin top-left
SIGN_RECTS = {
    'main': (0, 0, 512, 192),
    'flip_closed': (512, 0, 256, 320),
    'flip_open': (768, 0, 256, 320),
    'laundromat': (0, 192, 384, 128),
    'boba': (0, 320, 384, 128),
    'tire': (0, 448, 384, 128),
    'menuboard': (384, 320, 256, 384),
    'chalkboard': (640, 320, 256, 384),
    'wallmenu': (0, 576, 384, 256),
    'calendar': (896, 320, 128, 160),
    'brb': (384, 704, 256, 96),
    'pickup': (640, 704, 256, 96),
    'enter': (0, 832, 256, 96),
    'exit': (256, 832, 256, 96),
    'speaker': (512, 832, 256, 96),
    # M12 (v5 6.4): indoor menu board (4.3 m x 1 m), three framed prints, the Wi-Fi chalk sign
    'menu_indoor': (0, 1024, 1024, 238),
    'print_claypot': (896, 480, 128, 160),
    'print_banhmi': (896, 640, 128, 160),
    'print_phin': (768, 832, 128, 160),
    'wifi': (896, 832, 128, 96),
}

# Painted ground lettering (RGBA, transparent background; material M_decal in the app uses alphaTest).
DECAL_W, DECAL_H = 1024, 512
DECAL_RECTS = {
    'drivethru': (0, 0, 1024, 200),
    'order': (0, 208, 512, 128),
    'pickup': (512, 208, 512, 128),
    'thanks': (0, 344, 1024, 128),
}

FONT_DIRS = ['/usr/share/fonts/truetype/dejavu']


def font(bold=True, size=32, serif=False):
    name = ('DejaVuSerif' if serif else 'DejaVuSans') + ('-Bold' if bold else '') + '.ttf'
    for d in FONT_DIRS:
        p = Path(d) / name
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def rgb(name, step=3):
    return P.tint(name, step)


def sign_uv_rect(name):
    """(u0, v0, u1, v1) in Blender UV space (v up), inset by one pixel against bleeding."""
    x, y, w, h = SIGN_RECTS[name]
    return ((x + 1) / SIGN_W, 1 - (y + h - 1) / SIGN_H, (x + w - 1) / SIGN_W, 1 - (y + 1) / SIGN_H)


def decal_uv_rect(name):
    x, y, w, h = DECAL_RECTS[name]
    return ((x + 1) / DECAL_W, 1 - (y + h - 1) / DECAL_H, (x + w - 1) / DECAL_W, 1 - (y + 1) / DECAL_H)


def make_palette():
    img = Image.new('RGB', (P.ATLAS_W, P.ATLAS_H), rgb('ink'))
    d = ImageDraw.Draw(img)
    for r, c, col in P.all_swatches():
        d.rectangle([c * P.SWATCH_PX, r * P.SWATCH_PX, (c + 1) * P.SWATCH_PX - 1, (r + 1) * P.SWATCH_PX - 1], fill=col)
    return img


def centered_text(d, box, text, fnt, fill, dy=0):
    x0, y0, x1, y1 = box
    bb = d.textbbox((0, 0), text, font=fnt)
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    d.text((x0 + (x1 - x0 - w) / 2 - bb[0], y0 + (y1 - y0 - h) / 2 - bb[1] + dy), text, font=fnt, fill=fill)


def fit_font(d, text, max_w, size, bold=True, serif=False):
    while size > 8:
        f = font(bold, size, serif)
        bb = d.textbbox((0, 0), text, font=f)
        if bb[2] - bb[0] <= max_w:
            return f
        size -= 2
    return font(bold, 8, serif)


def draw_saguaro(d, cx, base, h, col, s=1.0):
    w = max(2, int(h * 0.16))
    d.rounded_rectangle([cx - w, base - h, cx + w, base], radius=w, fill=col)
    arm = int(h * 0.35)
    d.rounded_rectangle([cx - w - int(h * 0.3), base - int(h * 0.62), cx - w - int(h * 0.3) + w, base - int(h * 0.62) + arm], radius=w // 2 + 1, fill=col)
    d.rectangle([cx - w - int(h * 0.3), base - int(h * 0.62) + arm - w, cx - w + 1, base - int(h * 0.62) + arm], fill=col)
    d.rounded_rectangle([cx + w - 1 + int(h * 0.18), base - int(h * 0.74), cx + w + int(h * 0.18) + w - 1, base - int(h * 0.74) + arm], radius=w // 2 + 1, fill=col)
    d.rectangle([cx + w - 1, base - int(h * 0.74) + arm - w, cx + w + int(h * 0.18) + w - 1, base - int(h * 0.74) + arm], fill=col)


def draw_bowl(d, cx, cy, r, body, rim, steam=None):
    d.pieslice([cx - r, cy - r, cx + r, cy + r], 0, 180, fill=body)
    d.rounded_rectangle([cx - r - 3, cy - 5, cx + r + 3, cy + 4], radius=4, fill=rim)
    if steam:
        for k in (-1, 0, 1):
            x = cx + k * r // 2
            d.arc([x - 7, cy - r - 24, x + 7, cy - r - 4], 90, 270, fill=steam, width=4)


def sign_main(sc=2):
    w, h = SIGN_RECTS['main'][2] * sc, SIGN_RECTS['main'][3] * sc
    img = Image.new('RGB', (w, h), rgb('red'))
    d = ImageDraw.Draw(img)
    b = 8 * sc
    d.rounded_rectangle([b, b, w - b, h - b], radius=18 * sc, outline=rgb('cream', 5), width=4 * sc)
    d.rounded_rectangle([b * 2, b * 2, w - b * 2, h - b * 2], radius=12 * sc, outline=rgb('jade'), width=3 * sc)
    # Sonoran Saigon vignette on the left: sun, ridge, saguaro, bowl
    cx, cy = 96 * sc, h // 2
    d.ellipse([cx - 62 * sc, cy - 62 * sc, cx + 62 * sc, cy + 62 * sc], fill=rgb('dusk1'))
    d.ellipse([cx - 62 * sc, cy - 62 * sc, cx + 62 * sc, cy + 62 * sc], outline=rgb('lantern'), width=3 * sc)
    d.polygon([(cx - 62 * sc, cy + 30 * sc), (cx - 28 * sc, cy - 4 * sc), (cx - 2 * sc, cy + 20 * sc), (cx + 28 * sc, cy - 14 * sc), (cx + 62 * sc, cy + 30 * sc), (cx + 62 * sc, cy + 50 * sc), (cx - 62 * sc, cy + 50 * sc)], fill=rgb('dusk2'))
    draw_saguaro(d, cx - 30 * sc, cy + 44 * sc, 54 * sc, rgb('sag'))
    draw_bowl(d, cx + 26 * sc, cy + 46 * sc, 24 * sc, rgb('cream'), rgb('terra'), steam=rgb('cream', 6))
    # Name
    d.text((0, 0), '', font=font())
    tx0 = 176 * sc
    f = fit_font(d, 'AS restaurant', w - tx0 - 28 * sc, 74 * sc, True, True)
    centered_text(d, (tx0, 22 * sc, w - 20 * sc, h - 56 * sc), 'AS restaurant', f, rgb('cream'))
    f2 = fit_font(d, 'SONORAN SAIGON', w - tx0 - 60 * sc, 22 * sc, True)
    centered_text(d, (tx0, h - 62 * sc, w - 20 * sc, h - 24 * sc), 'SONORAN SAIGON', f2, rgb('lantern'))
    return img.resize(SIGN_RECTS['main'][2:], Image.LANCZOS)


def sign_flip(closed, sc=2):
    key = 'flip_closed' if closed else 'flip_open'
    w, h = SIGN_RECTS[key][2] * sc, SIGN_RECTS[key][3] * sc
    bg = rgb('ink') if closed else rgb('jade')
    img = Image.new('RGB', (w, h), bg)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([10 * sc, 10 * sc, w - 10 * sc, h - 10 * sc], radius=22 * sc, outline=rgb('cream', 5), width=4 * sc)
    text = 'Đóng cửa' if closed else 'Mở cửa'
    f = fit_font(d, text, w - 50 * sc, 62 * sc)
    centered_text(d, (0, 70 * sc, w, h - 90 * sc), text, f, rgb('cream'))
    sub = 'CLOSED' if closed else 'WE ARE OPEN'
    f2 = fit_font(d, sub, w - 70 * sc, 26 * sc)
    centered_text(d, (0, h - 100 * sc, w, h - 40 * sc), sub, f2, rgb('lantern') if not closed else rgb('cream', 4))
    cx = w // 2
    if closed:
        d.arc([cx - 30 * sc, 24 * sc, cx + 30 * sc, 84 * sc], 200, 340, fill=rgb('cream', 4), width=4 * sc)
        d.ellipse([cx + 8 * sc, 30 * sc, cx + 28 * sc, 50 * sc], fill=rgb('cream', 4))
    else:
        d.ellipse([cx - 22 * sc, 28 * sc, cx + 22 * sc, 72 * sc], fill=rgb('lantern'))
        for k in range(8):
            import math
            a = k * math.pi / 4
            d.line([cx + math.cos(a) * 30 * sc, 50 * sc + math.sin(a) * 30 * sc, cx + math.cos(a) * 42 * sc, 50 * sc + math.sin(a) * 42 * sc], fill=rgb('lantern'), width=4 * sc)
    return img.resize(SIGN_RECTS[key][2:], Image.LANCZOS)


def sign_shop(key, text, bg, fg, sub=None, sc=2):
    w, h = SIGN_RECTS[key][2] * sc, SIGN_RECTS[key][3] * sc
    img = Image.new('RGB', (w, h), rgb(bg))
    d = ImageDraw.Draw(img)
    d.rectangle([6 * sc, 6 * sc, w - 6 * sc, h - 6 * sc], outline=rgb(fg, 5), width=3 * sc)
    f = fit_font(d, text, w - 40 * sc, 62 * sc)
    centered_text(d, (0, 0, w, h - (22 * sc if sub else 0)), text, f, rgb(fg))
    if sub:
        f2 = fit_font(d, sub, w - 60 * sc, 18 * sc, False)
        centered_text(d, (0, h - 40 * sc, w, h - 8 * sc), sub, f2, rgb(fg, 5))
    return img.resize(SIGN_RECTS[key][2:], Image.LANCZOS)


MENU_JSON = ROOT / 'src' / 'content' / 'menu.json'


def board_entries():
    """[(column, nameVi, signature, price|None)] of the board items of src/content/menu.json (v6 2, 10.4); names of
    menuData items come from menuData.ts (never typed here) unless menu.json overrides them. Alcohol never reaches the board."""
    import re
    ts = MENU_TS.read_text(encoding='utf-8')
    data = json.loads(MENU_JSON.read_text(encoding='utf-8'))
    col = {'banh_mi': 0, 'com': 1, 'bun_pho': 1, 'small': 1, 'coffee': 2, 'tea_juice': 2}
    out = []
    for it in data['items']:
        if not it.get('board') or it.get('alcohol') or it['class'] not in col:
            continue
        vi, price = it.get('nameVi'), it.get('priceUsd')
        m = re.search(r"id: '%s',(.*?)\n  \}," % re.escape(it['id']), ts, re.S)
        if m:
            vi = vi or re.search(r"nameVi: '([^']*)'", m.group(1)).group(1)
            price = price if price is not None else float(re.search(r"price: ([0-9.]+)", m.group(1)).group(1))
        if not vi:
            raise SystemExit(f"no Vietnamese name for board item {it['id']}")
        out.append((col[it['class']], vi, bool(it.get('signature')), price))
    out.sort(key=lambda e: (e[0], not e[2]))  # stable: the signature items come first in their column
    return out


def draw_star(d, cx, cy, r, fill):
    import math
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = r if k % 2 == 0 else r * 0.42
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=fill)


def sign_menuboard(sc=2):
    w, h = SIGN_RECTS['menuboard'][2] * sc, SIGN_RECTS['menuboard'][3] * sc
    img = Image.new('RGB', (w, h), rgb('ink'))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, 56 * sc], fill=rgb('red'))
    f = fit_font(d, 'THỰC ĐƠN · MENU', w - 30 * sc, 30 * sc)
    centered_text(d, (0, 0, w, 56 * sc), 'THỰC ĐƠN · MENU', f, rgb('cream'))
    rows = sorted(board_entries(), key=lambda e: e[0])  # outdoor board: no prices, no alcohol, signature stars
    y = 64 * sc
    step = min(34 * sc, (h - 64 * sc - 56 * sc) // max(1, len(rows)))
    for i, (_, vi, sig, _p) in enumerate(rows):
        f = fit_font(d, vi, w - 76 * sc, 20 * sc)
        d.text((22 * sc, y), vi, font=f, fill=rgb('cream') if i % 2 == 0 else rgb('lantern'))
        if sig:
            draw_star(d, w - 28 * sc, y + 13 * sc, 11 * sc, rgb('lantern'))
        y += step
    f = fit_font(d, '★ Món đặc trưng · House specials', w - 40 * sc, 15 * sc, False)
    centered_text(d, (0, h - 48 * sc, w, h - 8 * sc), '★ Món đặc trưng · House specials', f, rgb('cream', 5))
    return img.resize(SIGN_RECTS['menuboard'][2:], Image.LANCZOS)


def sign_chalkboard(sc=2):
    w, h = SIGN_RECTS['chalkboard'][2] * sc, SIGN_RECTS['chalkboard'][3] * sc
    img = Image.new('RGB', (w, h), rgb('ink', 2))
    d = ImageDraw.Draw(img)
    d.rectangle([8 * sc, 8 * sc, w - 8 * sc, h - 8 * sc], outline=rgb('cream', 5), width=2 * sc)
    f = fit_font(d, 'Hôm nay · Today', w - 40 * sc, 34 * sc)
    centered_text(d, (0, 24 * sc, w, 84 * sc), 'Hôm nay · Today', f, rgb('lantern'))
    rows = ['Cơm niêu', 'Bánh mì', 'Gỏi cuốn', 'Cà phê sữa đá']
    y = 110 * sc
    for t in rows:
        f = fit_font(d, t, w - 90 * sc, 28 * sc, False)
        d.text((34 * sc, y), t, font=f, fill=rgb('cream', 6))
        d.line([34 * sc, y + 38 * sc, w - 34 * sc, y + 38 * sc], fill=rgb('cream', 4), width=1 * sc)
        y += 56 * sc
    draw_bowl(d, w // 2, h - 40 * sc, 26 * sc, rgb('cream', 6), rgb('cream', 4), steam=rgb('cream', 5))
    return img.resize(SIGN_RECTS['chalkboard'][2:], Image.LANCZOS)


def sign_wallmenu(sc=2):
    w, h = SIGN_RECTS['wallmenu'][2] * sc, SIGN_RECTS['wallmenu'][3] * sc
    img = Image.new('RGB', (w, h), rgb('cream'))
    d = ImageDraw.Draw(img)
    d.rectangle([4 * sc, 4 * sc, w - 4 * sc, h - 4 * sc], outline=rgb('wood'), width=5 * sc)
    f = fit_font(d, 'Thực đơn', w - 40 * sc, 34 * sc, True, True)
    centered_text(d, (0, 10 * sc, w, 56 * sc), 'Thực đơn', f, rgb('red'))
    pw = (w - 40 * sc) // 4
    labels = ['Cơm niêu', 'Bánh mì', 'Gỏi cuốn', 'Cà phê']
    for i, t in enumerate(labels):
        x0 = 20 * sc + i * pw
        d.rounded_rectangle([x0 + 4 * sc, 66 * sc, x0 + pw - 4 * sc, h - 20 * sc], radius=10 * sc, fill=rgb('adobe', 6), outline=rgb('terra', 5), width=2 * sc)
        cx, cy = x0 + pw // 2, 66 * sc + (h - 86 * sc) // 2 - 12 * sc
        if i == 0:  # claypot
            d.pieslice([cx - 28 * sc, cy - 18 * sc, cx + 28 * sc, cy + 38 * sc], 0, 180, fill=rgb('terra', 2))
            d.pieslice([cx - 26 * sc, cy - 36 * sc, cx + 26 * sc, cy + 8 * sc], 180, 360, fill=rgb('terra'))
            d.ellipse([cx - 5 * sc, cy - 46 * sc, cx + 5 * sc, cy - 36 * sc], fill=rgb('ink', 3))
            for k in (-1, 1):
                d.arc([cx + k * 14 * sc - 6 * sc, cy - 70 * sc, cx + k * 14 * sc + 6 * sc, cy - 48 * sc], 90, 270, fill=rgb('ink', 5), width=3 * sc)
        elif i == 1:  # banh mi
            d.rounded_rectangle([cx - 36 * sc, cy - 10 * sc, cx + 36 * sc, cy + 22 * sc], radius=16 * sc, fill=rgb('adobe', 2))
            d.rectangle([cx - 30 * sc, cy + 2 * sc, cx + 30 * sc, cy + 10 * sc], fill=rgb('sag'))
            d.rectangle([cx - 26 * sc, cy + 8 * sc, cx + 26 * sc, cy + 14 * sc], fill=rgb('red', 5))
        elif i == 2:  # rolls
            for k, dy in ((-1, -8), (1, 14)):
                d.rounded_rectangle([cx - 34 * sc, cy + dy * sc, cx + 34 * sc, cy + (dy + 22) * sc], radius=11 * sc, fill=rgb('cream', 6), outline=rgb('jade', 5), width=2 * sc)
                d.ellipse([cx - 22 * sc, cy + (dy + 6) * sc, cx - 12 * sc, cy + (dy + 16) * sc], fill=rgb('red', 5))
                d.ellipse([cx + 8 * sc, cy + (dy + 6) * sc, cx + 18 * sc, cy + (dy + 16) * sc], fill=rgb('sag', 5))
        else:  # phin coffee
            d.rectangle([cx - 20 * sc, cy + 8 * sc, cx + 20 * sc, cy + 46 * sc], fill=rgb('cream', 6), outline=rgb('ink', 5), width=2 * sc)
            d.rectangle([cx - 18 * sc, cy + 24 * sc, cx + 18 * sc, cy + 44 * sc], fill=rgb('wood'))
            d.rectangle([cx - 24 * sc, cy - 6 * sc, cx + 24 * sc, cy + 8 * sc], fill=rgb('ink', 4))
            d.rectangle([cx - 4 * sc, cy - 16 * sc, cx + 4 * sc, cy - 6 * sc], fill=rgb('ink', 3))
        f = fit_font(d, t, pw - 14 * sc, 20 * sc)
        centered_text(d, (x0, h - 62 * sc, x0 + pw, h - 24 * sc), t, f, rgb('ink'))
    return img.resize(SIGN_RECTS['wallmenu'][2:], Image.LANCZOS)


def sign_calendar(sc=2):
    w, h = SIGN_RECTS['calendar'][2] * sc, SIGN_RECTS['calendar'][3] * sc
    img = Image.new('RGB', (w, h), rgb('cream'))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, 40 * sc], fill=rgb('red'))
    f = fit_font(d, 'Tháng 9', w - 20 * sc, 24 * sc)
    centered_text(d, (0, 0, w, 40 * sc), 'Tháng 9', f, rgb('cream'))
    cw, ch = (w - 16 * sc) // 7, (h - 60 * sc) // 5
    for r in range(5):
        for c in range(7):
            x, y = 8 * sc + c * cw, 48 * sc + r * ch
            d.rectangle([x + 2 * sc, y + 2 * sc, x + cw - 2 * sc, y + ch - 2 * sc], fill=rgb('adobe', 6) if (r + c) % 3 else rgb('adobe', 5))
    d.ellipse([8 * sc + 2 * cw + 4 * sc, 48 * sc + 2 * ch + 4 * sc, 8 * sc + 3 * cw - 4 * sc, 48 * sc + 3 * ch - 4 * sc], outline=rgb('red'), width=2 * sc)
    return img.resize(SIGN_RECTS['calendar'][2:], Image.LANCZOS)


def sign_brb(sc=2):
    w, h = SIGN_RECTS['brb'][2] * sc, SIGN_RECTS['brb'][3] * sc
    img = Image.new('RGB', (w, h), rgb('jade', 1))
    d = ImageDraw.Draw(img)
    f = fit_font(d, 'Quay lại ngay', w - 30 * sc, 36 * sc)
    centered_text(d, (0, 4 * sc, w, h // 2 + 10 * sc), 'Quay lại ngay', f, rgb('cream'))
    f2 = fit_font(d, 'Be right back', w - 60 * sc, 22 * sc, False)
    centered_text(d, (0, h // 2 + 8 * sc, w, h), 'Be right back', f2, rgb('lantern'))
    return img.resize(SIGN_RECTS['brb'][2:], Image.LANCZOS)


def sign_arrow_board(key, text, sub, bg, fg, right=True, sc=2):
    w, h = SIGN_RECTS[key][2] * sc, SIGN_RECTS[key][3] * sc
    img = Image.new('RGB', (w, h), rgb(bg))
    d = ImageDraw.Draw(img)
    d.rectangle([5 * sc, 5 * sc, w - 5 * sc, h - 5 * sc], outline=rgb(fg, 5), width=3 * sc)
    f = fit_font(d, text, w - 120 * sc, 46 * sc)
    centered_text(d, (0, 4 * sc, w - 60 * sc, h - 26 * sc), text, f, rgb(fg))
    if sub:
        f2 = fit_font(d, sub, w - 110 * sc, 18 * sc, False)
        centered_text(d, (0, h - 34 * sc, w - 60 * sc, h - 6 * sc), sub, f2, rgb(fg, 5))
    ax = w - 36 * sc
    cy = h // 2
    s_ = 1 if right else -1
    d.polygon([(ax + 22 * sc * s_, cy), (ax - 4 * sc * s_, cy - 26 * sc), (ax - 4 * sc * s_, cy + 26 * sc)], fill=rgb('lantern'))
    return img.resize(SIGN_RECTS[key][2:], Image.LANCZOS)


def sign_pickup(sc=2):
    w, h = SIGN_RECTS['pickup'][2] * sc, SIGN_RECTS['pickup'][3] * sc
    img = Image.new('RGB', (w, h), rgb('jade'))
    d = ImageDraw.Draw(img)
    d.rectangle([5 * sc, 5 * sc, w - 5 * sc, h - 5 * sc], outline=rgb('cream', 5), width=3 * sc)
    f = fit_font(d, 'PICK UP', w - 40 * sc, 48 * sc)
    centered_text(d, (0, 2 * sc, w, h - 28 * sc), 'PICK UP', f, rgb('cream'))
    f2 = fit_font(d, 'Nhận món', w - 80 * sc, 20 * sc, False)
    centered_text(d, (0, h - 36 * sc, w, h - 6 * sc), 'Nhận món', f2, rgb('lantern'))
    return img.resize(SIGN_RECTS['pickup'][2:], Image.LANCZOS)


def sign_speaker(sc=2):
    w, h = SIGN_RECTS['speaker'][2] * sc, SIGN_RECTS['speaker'][3] * sc
    img = Image.new('RGB', (w, h), rgb('red'))
    d = ImageDraw.Draw(img)
    d.rectangle([5 * sc, 5 * sc, w - 5 * sc, h - 5 * sc], outline=rgb('cream', 5), width=3 * sc)
    f = fit_font(d, 'ORDER HERE', w - 40 * sc, 46 * sc)
    centered_text(d, (0, 2 * sc, w, h - 28 * sc), 'ORDER HERE', f, rgb('cream'))
    f2 = fit_font(d, 'Gọi món tại đây', w - 80 * sc, 20 * sc, False)
    centered_text(d, (0, h - 36 * sc, w, h - 6 * sc), 'Gọi món tại đây', f2, rgb('lantern'))
    return img.resize(SIGN_RECTS['speaker'][2:], Image.LANCZOS)


def make_decals():
    img = Image.new('RGBA', (DECAL_W, DECAL_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cream = rgb('cream', 3) + (255,)
    lantern = rgb('lantern') + (255,)
    for key, text, col, sub in (('drivethru', 'DRIVE-THRU', cream, None), ('order', 'ORDER HERE', lantern, None),
                                ('pickup', 'PICK UP', cream, None), ('thanks', 'CẢM ƠN · THANK YOU', lantern, None)):
        x, y, w, h = DECAL_RECTS[key]
        f = fit_font(d, text, w - 24, h - 16)
        bb = d.textbbox((0, 0), text, font=f)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        d.text((x + (w - tw) / 2 - bb[0], y + (h - th) / 2 - bb[1]), text, font=f, fill=col)
    return img


MENU_TS = ROOT / 'src' / 'data' / 'menuData.ts'
RECIPES_JSON = ROOT / 'src' / 'content' / 'recipes.json'
# the four dishes the shop cooks, in board order (ids from src/content/recipes.json; names and prices from src/data/menuData.ts)
BOARD_SHORT = {'cn-thit-kho': 'Cơm niêu', 'bm-bbq-pork': 'Bánh mì', 'fav-goi-cuon': 'Gỏi cuốn', 'ref-ca-phe-sua-da': 'Cà phê sữa đá'}


def menu_items():
    """[(id, nameVi, nameEn, price)] for every dish of recipes.json, read from src/data/menuData.ts (never typed here)."""
    import re
    ts = MENU_TS.read_text(encoding='utf-8')
    dishes = list(json.loads(RECIPES_JSON.read_text(encoding='utf-8'))['dishes'].keys())
    out = []
    for did in dishes:
        m = re.search(r"id: '%s',(.*?)\n  \}," % re.escape(did), ts, re.S)
        if not m:
            raise SystemExit(f'menuData.ts has no dish {did}')
        body = m.group(1)
        vi = re.search(r"nameVi: '([^']*)'", body).group(1)
        en = re.search(r"nameEn: '([^']*)'", body).group(1)
        price = float(re.search(r"price: ([0-9.]+)", body).group(1))
        out.append((did, vi, en, price))
    return out


def draw_dish_doodle(d, i, cx, cy, sc):
    """Dish doodle; `sc` may be fractional (coordinates are rounded to pixels)."""
    def B(*v):
        return [int(round(x * sc)) for x in v]

    def X(x):
        return int(round(cx + x * sc))

    def Y(y):
        return int(round(cy + y * sc))

    def W(v):
        return max(1, int(round(v * sc)))
    if i == 0:  # claypot
        d.pieslice([X(-32), Y(-26), X(32), Y(38)], 0, 180, fill=rgb('terra', 2))
        d.pieslice([X(-27), Y(-20), X(27), Y(28)], 180, 360, fill=rgb('terra'))
        d.ellipse([X(-5), Y(-28), X(5), Y(-18)], fill=rgb('cream', 4))
        for k in (-1, 1):
            d.arc([X(k * 14 - 6), Y(-60), X(k * 14 + 6), Y(-36)], 90, 270, fill=rgb('cream', 5), width=W(3))
    elif i == 1:  # banh mi
        d.rounded_rectangle([X(-38), Y(-10), X(38), Y(24)], radius=W(17), fill=rgb('adobe', 4))
        d.rectangle([X(-31), Y(2), X(31), Y(10)], fill=rgb('sag'))
        d.rectangle([X(-27), Y(8), X(27), Y(15)], fill=rgb('red', 5))
    elif i == 2:  # rolls
        for dy in (-8, 14):
            d.rounded_rectangle([X(-36), Y(dy), X(36), Y(dy + 22)], radius=W(11), fill=rgb('cream', 6), outline=rgb('jade', 5), width=W(2))
            d.ellipse([X(-22), Y(dy + 6), X(-12), Y(dy + 16)], fill=rgb('red', 5))
            d.ellipse([X(8), Y(dy + 6), X(18), Y(dy + 16)], fill=rgb('sag', 5))
    else:  # phin coffee
        d.rectangle([X(-20), Y(8), X(20), Y(46)], fill=rgb('cream', 6), outline=rgb('ink', 5), width=W(2))
        d.rectangle([X(-18), Y(24), X(18), Y(44)], fill=rgb('wood'))
        d.rectangle([X(-24), Y(-6), X(24), Y(8)], fill=rgb('ink', 4))
        d.rectangle([X(-4), Y(-16), X(4), Y(-6)], fill=rgb('ink', 3))


def sign_menu_indoor(sc=2):
    """Indoor menu board (v6 10.4): three columns (bánh mì, cơm and noodles, drinks), signature stars, size and extras line,
    a small alcohol note (21+). Names and prices of menuData items come from menuData.ts; g- items from menu.json."""
    w, h = SIGN_RECTS['menu_indoor'][2] * sc, SIGN_RECTS['menu_indoor'][3] * sc
    img = Image.new('RGB', (w, h), rgb('ink', 2))
    d = ImageDraw.Draw(img)
    d.rectangle([6 * sc, 6 * sc, w - 6 * sc, h - 6 * sc], outline=rgb('cream', 5), width=2 * sc)
    f = fit_font(d, 'THỰC ĐƠN · MENU', 360 * sc, 24 * sc)
    centered_text(d, (0, 8 * sc, w, 40 * sc), 'THỰC ĐƠN · MENU', f, rgb('lantern'))
    entries = board_entries()
    heads = ['Bánh mì', 'Cơm · Phở · Bún', 'Cà phê · Trà · Nước ép']
    cw = (w - 40 * sc) // 3
    for c in range(3):
        x0 = 20 * sc + c * cw
        f = fit_font(d, heads[c], cw - 24 * sc, 22 * sc)
        centered_text(d, (x0, 44 * sc, x0 + cw, 70 * sc), heads[c], f, rgb('jade', 5))
        y = 76 * sc
        for col, vi, sig, price in entries:
            if col != c:
                continue
            txt = vi + (f'  ${price:.2f}' if price is not None else '')
            f = fit_font(d, txt, cw - 56 * sc, 19 * sc)
            d.text((x0 + 22 * sc, y), txt, font=f, fill=rgb('cream', 6))
            if sig:
                draw_star(d, x0 + 12 * sc, y + 11 * sc, 9 * sc, rgb('lantern'))
            y += 26 * sc
        if c:
            d.line([x0, 44 * sc, x0, h - 40 * sc], fill=rgb('cream', 3), width=1 * sc)
    foot = 'Ổ lớn +$2 · Thêm trứng +$1.5   |   ★ Món đặc trưng · House specials   |   Bia & rượu · Beer & wine (21+)'
    f = fit_font(d, foot, w - 60 * sc, 16 * sc, False)
    centered_text(d, (0, h - 36 * sc, w, h - 10 * sc), foot, f, rgb('cream', 5))
    return img.resize(SIGN_RECTS['menu_indoor'][2:], Image.LANCZOS)


def sign_print(kind, sc=2):
    """Framed still life (claypot, banh mi, phin): a generic doodle, no photo, no text."""
    key = 'print_' + kind
    w, h = SIGN_RECTS[key][2] * sc, SIGN_RECTS[key][3] * sc
    img = Image.new('RGB', (w, h), rgb('cream', 6))
    d = ImageDraw.Draw(img)
    d.rectangle([8 * sc, 8 * sc, w - 8 * sc, h - 8 * sc], fill=rgb('adobe', 6), outline=rgb('terra', 5), width=2 * sc)
    idx = {'claypot': 0, 'banhmi': 1, 'phin': 3}[kind]
    draw_dish_doodle(d, idx, w // 2, h // 2 - 8 * sc, sc * 1.1)
    d.rectangle([w // 2 - 36 * sc, h - 34 * sc, w // 2 + 36 * sc, h - 28 * sc], fill=rgb('wood', 5))
    return img.resize(SIGN_RECTS[key][2:], Image.LANCZOS)


def sign_wifi(sc=2):
    w, h = SIGN_RECTS['wifi'][2] * sc, SIGN_RECTS['wifi'][3] * sc
    img = Image.new('RGB', (w, h), rgb('ink', 2))
    d = ImageDraw.Draw(img)
    d.rectangle([4 * sc, 4 * sc, w - 4 * sc, h - 4 * sc], outline=rgb('wood', 6), width=3 * sc)
    f = fit_font(d, 'Wi-Fi', w - 70 * sc, 40 * sc)
    centered_text(d, (28 * sc, 4 * sc, w - 4 * sc, h - 4 * sc), 'Wi-Fi', f, rgb('cream', 6))
    cx, cy = 20 * sc, h - 30 * sc  # small signal glyph, no network name
    for r in (8, 15, 22):
        d.arc([cx - r * sc, cy - r * sc, cx + r * sc, cy + r * sc], 225, 315, fill=rgb('lantern'), width=2 * sc)
    d.ellipse([cx - 2 * sc, cy - 2 * sc, cx + 2 * sc, cy + 2 * sc], fill=rgb('lantern'))
    return img.resize(SIGN_RECTS['wifi'][2:], Image.LANCZOS)


def make_signs():
    atlas = Image.new('RGB', (SIGN_W, SIGN_H), rgb('cream', 6))
    parts = {
        'main': sign_main(),
        'flip_closed': sign_flip(True),
        'flip_open': sign_flip(False),
        'laundromat': sign_shop('laundromat', 'Laundromat', 'jade', 'cream', 'Giặt ủi · Wash & fold'),
        'boba': sign_shop('boba', 'Boba', 'dusk2', 'lantern', 'Trà sữa · Tea bar'),
        'tire': sign_shop('tire', 'Tire & Lube', 'ink', 'lantern', 'Open daily'),
        'menuboard': sign_menuboard(),
        'chalkboard': sign_chalkboard(),
        'wallmenu': sign_wallmenu(),
        'calendar': sign_calendar(),
        'brb': sign_brb(),
        'pickup': sign_pickup(),
        'enter': sign_arrow_board('enter', 'DRIVE-THRU', 'Vào đây · Enter', 'jade', 'cream'),
        'exit': sign_arrow_board('exit', 'EXIT', 'Ra · Thank you', 'red', 'cream'),
        'speaker': sign_speaker(),
        'menu_indoor': sign_menu_indoor(),
        'print_claypot': sign_print('claypot'),
        'print_banhmi': sign_print('banhmi'),
        'print_phin': sign_print('phin'),
        'wifi': sign_wifi(),
    }
    for k, im in parts.items():
        x, y, w, h = SIGN_RECTS[k]
        atlas.paste(im, (x, y))
    return atlas


def make_neon(sc=2):
    w, h = 256 * sc, 96 * sc
    img = Image.new('RGB', (w, h), (0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([6 * sc, 6 * sc, w - 6 * sc, h - 6 * sc], radius=24 * sc, outline=rgb('red', 5), width=5 * sc)
    f = fit_font(d, 'OPEN', w - 70 * sc, 64 * sc)
    centered_text(d, (0, 0, w, h), 'OPEN', f, rgb('lantern'))
    return img.resize((256, 96), Image.LANCZOS)


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    make_palette().save(OUT / 'palette.png')
    make_signs().save(OUT / 'signs.png')
    make_neon().save(OUT / 'neon.png')
    make_decals().save(OUT / 'decals.png')
    (OUT / 'decals.json').write_text(json.dumps({k: list(v) for k, v in DECAL_RECTS.items()}, indent=1))
    (OUT / 'signs.json').write_text(json.dumps({k: list(v) for k, v in SIGN_RECTS.items()}, indent=1))
    return OUT


if __name__ == '__main__':
    print('textures written to', generate())
