#!/usr/bin/env python3
"""
The group halls' interior art (ours): the hall room backdrop, the charter, six pieces of hall
furniture, the hall's name sign (on posts, and the board alone over a door) and the members-only
door plaque (locked and open), cut from Grok Bot's 2026-12-07 drop for the 2026-12-08 brief.

Drop: research/art-briefs/hall-interior-2026-12-08/drop/ (A-room.png, B-charter.png, C-furniture.png,
D-name-sign.png, E-plaque.png; drop/model.txt says how each was made). Every picture carries a faint
haze of nearly see-through pixels: alpha under 40 goes to 0 before anything is cut. GPT Image's
alpha stops at 254: anything from 249 up is made fully opaque. Each piece is found by its alpha,
trimmed to its alpha box and fitted inside its 1x box from the brief's README (aspect kept, never
stretched), then written at 1x and at @3x (the room at 1x and @2x), lossless WebP.

The anchors the game needs (the charter's empty title plate, the name sign's empty panels, the
room's floor line and its plain left bay) were measured once on the drop pictures, in their own
pixels (the SRC_* constants below: luminance scans across the carved rims, the plate's nails and
the room's posts), and are written into built.json in 1x px from each piece's top-left.

  python3 -I tools/hall-art/build.py            write the files and built.json
  python3 -I tools/hall-art/build.py --check    exit 1 when a file or an input changed

GRODDLE_HALL_DROP overrides the brief folder (default beside the game: ~/Documents/glitch-audit/research/...).
Needs numpy and Pillow (python3.11 has them where python3 does not).
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUB = os.path.join(ROOT, 'public')
BRIEF = os.environ.get('GRODDLE_HALL_DROP') or os.path.join(
    os.path.expanduser('~/Documents/glitch-audit/research/art-briefs/hall-interior-2026-12-08'))
DROP = os.path.join(BRIEF, 'drop')
OUT = 'assets/sprites/made/group-hall'
ROOM_OUT = 'assets/homes/hall'
BUILT = os.path.join(HERE, 'built.json')
DROPS = ('A-room.png', 'B-charter.png', 'C-furniture.png', 'D-name-sign.png', 'E-plaque.png')

HAZE = 40      # alpha under this is the drop's haze: cleared
OPAQUE = 249   # GPT Image's alpha tops out at 254: from this up is fully opaque

# The 1x boxes from the README (w, h): each piece fits inside its box, its own shape kept.
ROOM_BOX = (1500, 471)
CHARTER_BOX = (240, 260)
FURNITURE = [  # C, left to right along the top row, then the bottom row
    ('table', (300, 90)), ('bench', (260, 45)), ('lectern', (80, 125)),
    ('banner', (90, 220)), ('plinth', (80, 150)), ('coat_stand', (60, 170)),
]
SIGN_POST_BOX = (320, 230)   # D1
SIGN_BOARD_BOX = (260, 80)   # D2
PLAQUE_BOX = (36, 46)        # E1, E2 (one canvas for both, so they swap without moving)

# Measured on the drop pictures, in their own px, inclusive (x0, y0, x1, y1).
# A: the band's fully opaque rect is found by the tool (its 2-3 px soft rim dropped); in it,
# the floor line (the dark seam under the wainscot, column scans at x 600) and the back wall:
# the plaster starts under the ceiling's frame at y 936; posts at x 913-974, 1626-1688,
# 2335-2397, the corner posts at 201-248 and 3060-3109 (row scans at y 1200 and 1300); the
# windows sit in bays 2 and 4, so bay 1 (x 249-912) and bay 3 (1689-2334) are plain.
SRC_ROOM = dict(floor_y=1542, wall_top=936, bays=[(249, 912), (975, 1625), (1689, 2334), (2398, 3059)],
                windows=[(1255, 1348), (2678, 2770)], side_left=(21, 248), side_right=(3060, 3290))
# B: the title plate's face (flood fill of its wood, holes filled): x 671-2203, y 315-660; its two
# nails at x 719-793 and 2086-2158 (y 487-561); the name goes between them.
SRC_PLATE = (671, 315, 2203, 660)
SRC_PLATE_TEXT = (810, 333, 2069, 645)
# D1, D2: the smooth centre panel inside the carved rim (column scans for the rim's dark groove
# above and the raised lip below, row scans for the scroll ends). The panel is arched; `panel` is
# its whole face, `text` the widest flat rect inside it (clear of the arch at both ends).
SRC_D1_PANEL = (484, 1148, 1404, 1470)
SRC_D1_TEXT = (500, 1250, 1388, 1433)
SRC_D2_PANEL = (2090, 1259, 3008, 1557)
SRC_D2_TEXT = (2100, 1358, 3000, 1522)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def load(name):
    """A drop picture with its haze cleared and its 254s made opaque."""
    im = np.array(Image.open(os.path.join(DROP, name)).convert('RGBA'))
    a = im[:, :, 3]
    im[a < HAZE] = 0
    a[a >= OPAQUE] = 255
    return im


def components(a, step=8, min_cells=60):
    """The pieces in a picture: [(x0, y0, x1, y1, mask)], each a full-size mask of alpha > 0 joined
    8-way on a 1/step grid (so a thin part, a rope or a gavel, stays with its piece)."""
    h, w = a.shape
    H, W = -(-h // step), -(-w // step)
    pad = np.zeros((H * step, W * step), a.dtype)
    pad[:h, :w] = a
    small = pad.reshape(H, step, W, step).max(axis=(1, 3)) > 0
    lab = np.zeros((H, W), np.int32)
    found = []
    for y0, x0 in zip(*np.nonzero(small)):
        if lab[y0, x0]:
            continue
        k = len(found) + 1
        lab[y0, x0] = k
        stack, n = [(y0, x0)], 0
        while stack:
            y, x = stack.pop()
            n += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and small[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = k
                        stack.append((yy, xx))
        found.append((k, n))
    out = []
    for k, n in found:
        if n < min_cells:
            continue
        big = np.kron((lab == k).astype(np.uint8), np.ones((step, step), np.uint8))[:h, :w].astype(bool) & (a > 0)
        ys, xs = np.nonzero(big)
        out.append((xs.min(), ys.min(), xs.max(), ys.max(), big))
    return out


def fit(box, w, h):
    """The 1x size of a w x h piece inside box: its shape kept."""
    k = min(box[0] / w, box[1] / h)
    return max(1, round(w * k)), max(1, round(h * k))


def resize(img, size):
    return img.resize(size, Image.LANCZOS)  # RGBA is resampled premultiplied


def cut(im, mask):
    """The piece alone, trimmed to its alpha box: (Image, (x0, y0))."""
    a = im.copy()
    a[~mask] = 0
    img = Image.fromarray(a)
    x0, y0, x1, y1 = img.getbbox()
    return img.crop((x0, y0, x1, y1)), (x0, y0)


def to1x(rect, origin, src_size, size1):
    """A source rect (inclusive) as [x, y, w, h] in 1x px from the piece's top-left."""
    kx, ky = size1[0] / src_size[0], size1[1] / src_size[1]
    x0, y0, x1, y1 = rect
    ox, oy = origin
    return [int(round((x0 - ox) * kx)), int(round((y0 - oy) * ky)), int(round((x1 + 1 - x0) * kx)), int(round((y1 + 1 - y0) * ky))]


def pair(img, size1, n):
    return {1: resize(img, size1), n: resize(img, (size1[0] * n, size1[1] * n))}


def room():
    im = load('A-room.png')
    a = im[:, :, 3]
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    mid = a[y0:y1 + 1, x0 + 100:x1 - 100] == 255
    rows = np.nonzero(mid.mean(1) >= 0.99)[0] + y0
    midc = a[y0 + 100:y1 - 100, x0:x1 + 1] == 255
    cols = np.nonzero(midc.mean(0) >= 0.99)[0] + x0
    box = (cols.min(), rows.min(), cols.max() + 1, rows.max() + 1)
    band = im[box[1]:box[3], box[0]:box[2]].copy()
    lifted = int((band[:, :, 3] < 255).sum())
    band[:, :, 3] = 255  # the backdrop is opaque: a few anti-aliased specks inside are lifted
    img = Image.fromarray(band)
    size1 = fit(ROOM_BOX, img.width, img.height)
    origin = (box[0], box[1])
    src = img.size
    r = SRC_ROOM
    k = lambda rect: to1x(rect, origin, src, size1)
    anchors = {
        'floor_y': k((0, r['floor_y'], 0, r['floor_y']))[1],
        'ceiling_bottom_y': k((0, r['wall_top'], 0, r['wall_top']))[1],
        'plain_left_wall': k((r['bays'][0][0], r['wall_top'], r['bays'][0][1], r['floor_y'] - 1)),
        'bays': [k((b0, r['wall_top'], b1, r['floor_y'] - 1)) for b0, b1 in r['bays']],
        'windows_x': [k((w0, 0, w1, 0))[0::2] for w0, w1 in r['windows']],
        'side_walls_x': [k((s0, 0, s1, 0))[0::2] for s0, s1 in (r['side_left'], r['side_right'])],
        'note': 'floor_y: where the back wall meets the floor; plain_left_wall: bay 1 of the back wall (plaster and wainscot, '
                'no window) from the left corner post to the first post, for the room door; bays: the four bays [x, y, w, h], '
                'windows in bays 2 and 4; windows_x, side_walls_x: [x, w]',
        'src_crop': [int(v) for v in box], 'opaque_lifted_px': lifted,
    }
    out = {'hall_room_backdrop': (pair(img, size1, 2), 2, anchors)}
    out.update(room_pieces(img, origin))
    return out


# The hall look's swatch pieces (js/group-hall-style.js): the backdrop cut into the house room's own
# pieces (js/home-wallpaper.js housePieces, a room of ROOM_SEGMENTS segments of 150 px), so a member can
# paper a wall or lay a floor over it and the rest of the room stays the hall's. The backdrop's bands
# (ceiling, back wall, floor) are stretched onto the room's: ceiling y 192-255, back wall 255-555, floor
# 555-663; an end wall runs 205-663 (the side wall with the ends of the ceiling and floor over it).
ROOM_SEGMENTS = 10
ROOM_BANDS = ((192, 255), (255, 555), (555, 663))   # game y of the ceiling, back wall and floor
PIECE_SCALE = 2                                     # the pieces ship at @2x
SWATCH = 50                                         # the swatch tile, 1x px


# The corner post in an end piece, from the back wall's side (1x px): its near edge and where the side wall starts.
END_POST, END_CORNER = 44, 65


def end_shape(img, i, foot):
    """An end wall's shape (#2002, #2003, flask): the strip of back wall, the corner post and the side wall, with the
    floor and the ceiling the backdrop has round them cut away, as every house paper's end piece is. The room's own floor
    and ceiling show there: before, a hall end stamped a square of the hall's boards over whatever floor was laid.
    `foot`: where the side wall meets the floor at the corner post and at the picture's edge (1x px)."""
    s, k = 4, PIECE_SCALE
    w, h = img.size
    pts = [(0, 50), (END_CORNER - 2, 50), (END_CORNER - 2, 35), (150, -6), (150, foot[1]), (END_CORNER, foot[0]),
           (END_CORNER, 357), (END_POST, 357), (END_POST, 350), (0, 350)]
    if i == 0:
        pts = [(150 - x, y) for x, y in pts]
    mask = Image.new('L', (w * s, h * s))
    ImageDraw.Draw(mask).polygon([(x * k * s, y * k * s) for x, y in pts], fill=255)
    a = np.array(img)
    a[:, :, 3] = np.asarray(mask.resize((w, h), Image.LANCZOS))
    a[a[:, :, 3] == 0] = 0
    return Image.fromarray(a)

def room_pieces(img, origin):
    a = np.asarray(img)
    h, w = a.shape[:2]
    top = SRC_ROOM['wall_top'] - origin[1]
    floor = SRC_ROOM['floor_y'] - origin[1]
    src_bands = ((0, top), (top, floor), (floor, h))

    def strip(x0, x1, game_y0, game_y1, pw):
        # The backdrop between game y0 and y1, band by band, at @2x, pw wide.
        parts = []
        for (g0, g1), (s0, s1) in zip(ROOM_BANDS, src_bands):
            lo, hi = max(g0, game_y0), min(g1, game_y1)
            if hi <= lo:
                continue
            k = (s1 - s0) / (g1 - g0)
            sy0, sy1 = s0 + (lo - g0) * k, s0 + (hi - g0) * k
            part = img.crop((x0, int(round(sy0)), x1, max(int(round(sy0)) + 1, int(round(sy1)))))
            parts.append(resize(part, (pw, (hi - lo) * PIECE_SCALE)))
        out = Image.new('RGBA', (pw, (game_y1 - game_y0) * PIECE_SCALE))
        y = 0
        for part in parts:
            out.paste(part, (0, y))
            y += part.height
        return out

    pieces = {}
    seg = w / ROOM_SEGMENTS
    pw = 150 * PIECE_SCALE
    for i in range(ROOM_SEGMENTS):
        x0, x1 = int(round(i * seg)), int(round((i + 1) * seg))
        end = i in (0, ROOM_SEGMENTS - 1)
        wall = end_shape(strip(x0, x1, 205, 663, pw), i, (355, 447)) if end else strip(x0, x1, 255, 555, pw)
        pieces[f'hall_room_wall_{i}'] = ({PIECE_SCALE: wall}, PIECE_SCALE, {'segment': i, 'end': end})
        pieces[f'hall_room_floor_{i}'] = ({PIECE_SCALE: strip(x0, x1, 555, 663, pw)}, PIECE_SCALE, {'segment': i})
        pieces[f'hall_room_ceiling_{i}'] = ({PIECE_SCALE: strip(x0, x1, 192, 255, pw)}, PIECE_SCALE, {'segment': i})
    # The swatch tiles: plaster of the plain bay 1, the planks in front of it, the beams over bay 3.
    b0 = SRC_ROOM['bays'][0][0] - origin[0]
    b2 = SRC_ROOM['bays'][2][0] - origin[0]
    t = int(round(SWATCH * w / 1500))
    tiles = {
        'wall': (b0 + t, top + t // 2),
        'floor': (b0 + t, floor + (h - floor - t) // 2),
        'ceiling': (b2, max(0, (top - t) // 2)),
    }
    for kind, (x, y) in tiles.items():
        tile = resize(img.crop((x, y, x + t, y + t)), (SWATCH * PIECE_SCALE, SWATCH * PIECE_SCALE))
        pieces[f'hall_room_{kind}_swatch'] = ({PIECE_SCALE: tile}, PIECE_SCALE, {'swatch': kind})
    return pieces


def charter():
    im = load('B-charter.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 1, len(parts)
    img, origin = cut(im, parts[0][4])
    size1 = fit(CHARTER_BOX, img.width, img.height)
    anchors = {
        'title_plate': to1x(SRC_PLATE, origin, img.size, size1),
        'title_text': to1x(SRC_PLATE_TEXT, origin, img.size, size1),
        'note': 'title_plate: the empty wooden plate\'s face [x, y, w, h]; title_text: the part of it clear of its two nails, '
                'where the group\'s name is written',
    }
    return {'hall_charter': (pair(img, size1, 3), 3, anchors)}


def furniture():
    im = load('C-furniture.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 6, len(parts)
    h = im.shape[0]
    parts.sort(key=lambda p: (0 if (p[1] + p[3]) / 2 < h / 2 else 1, p[0]))
    out = {}
    for (name, box), p in zip(FURNITURE, parts):
        img, origin = cut(im, p[4])
        if name in FILL_WIDTH:
            # Austin 2026-12-08 (job 12's fit fixes): the bench fills its space's width, as long as the
            # brief's 260 (it came back flatter than the box, so fitting the height left it 180 wide).
            size1 = (box[0], max(1, round(img.height * box[0] / img.width)))
        else:
            size1 = fit(box, img.width, img.height)
        if name == 'plinth':
            img = glass(img)
        out[f'hall_furniture_{name}'] = (pair(img, size1, 3), 3, {})
    return out


FILL_WIDTH = {'bench'}


def glass(img):
    """The plinth's dome made see-through (Austin 2026-12-08: the drop drew it as a milky solid). Above
    the wooden base, the dome's pale grey body keeps a third of its alpha; its darker outline and its
    white highlights stay near solid, so it reads as clear glass with what is behind it showing."""
    a = np.array(img).astype(np.float32)
    rgb, al = a[:, :, :3], a[:, :, 3]
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    light = rgb.mean(axis=2)
    # The base starts at the first row that is mostly wood (warm and saturated).
    wood = (sat > 0.3) & (rgb[:, :, 0] > rgb[:, :, 2]) & (al > 128)
    rows = wood.sum(axis=1) > 0.6 * (al > 128).sum(axis=1).clip(min=1)
    top = int(np.argmax(rows)) if rows.any() else a.shape[0]
    dome = np.zeros(al.shape, bool)
    dome[:top] = True
    dome &= (sat < 0.2) & (al > 0)
    body = float(np.median(light[dome])) if dome.any() else 0
    keep = 0.32 + 0.68 * np.clip(np.abs(light - body) / 38.0, 0, 1)
    al[dome] = al[dome] * keep[dome]
    a[:, :, 3] = al
    return Image.fromarray(a.round().clip(0, 255).astype(np.uint8))


def signs():
    im = load('D-name-sign.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 2, len(parts)
    parts.sort(key=lambda p: p[0])
    out = {}
    for (name, box, panel, text), p in zip(
            (('hall_name_sign_post', SIGN_POST_BOX, SRC_D1_PANEL, SRC_D1_TEXT),
             ('hall_name_sign_board', SIGN_BOARD_BOX, SRC_D2_PANEL, SRC_D2_TEXT)), parts):
        img, origin = cut(im, p[4])
        size1 = fit(box, img.width, img.height)
        out[name] = (pair(img, size1, 3), 3, {
            'panel': to1x(panel, origin, img.size, size1),
            'text': to1x(text, origin, img.size, size1),
            'note': 'panel: the empty arched centre panel inside the carved rim [x, y, w, h]; text: the widest flat rect '
                    'inside it, where the group\'s name is written',
        })
    return out


def plaques():
    """E: both plaques at one scale on one canvas, hung from the same point (the nail's top centre)."""
    im = load('E-plaque.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 2, len(parts)
    parts.sort(key=lambda p: p[0])
    cuts = []
    for p in parts:
        img, (ox, oy) = cut(im, p[4])
        a = np.array(img)[:, :, 3]
        top = np.nonzero(a[:60].any(0))[0]  # the nail's head, the top 60 px
        cuts.append((img, (top.min() + top.max() + 1) / 2))
    left = max(n for _, n in cuts)
    right = max(img.width - n for img, n in cuts)
    tall = max(img.height for img, _ in cuts)
    W = left + right
    out = {}
    for n in (1, 3):
        k = min(PLAQUE_BOX[0] / W, PLAQUE_BOX[1] / tall)
        cw, ch = round(W * k), round(tall * k)
        for (img, nail), state in zip(cuts, ('locked', 'open')):
            big = resize(img, (max(1, round(img.width * k * n)), max(1, round(img.height * k * n))))
            canvas = Image.new('RGBA', (cw * n, ch * n), (0, 0, 0, 0))
            canvas.paste(big, (round((left - nail) * k * n), 0))
            out.setdefault(f'hall_plaque_{state}', ({}, 3, {
                'nail': [int(round(left * k)), 0],
                'note': 'nail: the top centre of the nail it hangs from; the locked and open plaques share one canvas',
            }))[0][n] = canvas
    return out


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def build():
    pieces = {}
    for f in (room, charter, furniture, signs, plaques):
        pieces.update(f())
    files, meta = {}, {}
    for name, (imgs, n, anchors) in sorted(pieces.items()):
        one = imgs.get(1) or imgs[n]
        rels = {}
        for scale, img in sorted(imgs.items()):
            # The room's swatch pieces live with the homes' (as Apt Suite's do): made from the backdrop.
            out = ROOM_OUT if name.startswith('hall_room_') and name != 'hall_room_backdrop' else OUT
            rel = f'{out}/{name}.webp' if scale == 1 else f'{out}/{name}@{scale}x.webp'
            files[rel] = (webp(img), img.size)
            rels[scale] = rel
        meta[name] = {'size': list(one.size) if 1 in imgs else [one.size[0] // n, one.size[1] // n], 'files': sorted(set(rels.values())), 'anchors': anchors}
    return files, meta


def inputs():
    out = {}
    for f in DROPS:
        with open(os.path.join(DROP, f), 'rb') as fh:
            out[f'drop/{f}'] = sha(fh.read())
    with open(__file__, 'rb') as fh:
        out['tool'] = sha(fh.read())
    return out


def main():
    if '--check' in sys.argv:
        try:
            built = json.load(open(BUILT))
        except FileNotFoundError:
            print('hall-art: built.json missing')
            return 1
        bad = []
        for rel, row in built['files'].items():
            p = os.path.join(PUB, rel)
            if not os.path.exists(p) or sha(open(p, 'rb').read()) != row['sha256']:
                bad.append(rel)
        if os.path.isdir(DROP):
            for k, v in inputs().items():
                if built['inputs'].get(k) != v:
                    bad.append(f'input {k}')
        else:
            print('hall-art: drop folder not here; checked the files only')
        if bad:
            print('hall-art: out of date:', ', '.join(bad))
            return 1
        print(f'hall-art: {len(built["files"])} files up to date')
        return 0
    files, meta = build()
    os.makedirs(os.path.join(PUB, OUT), exist_ok=True)
    os.makedirs(os.path.join(PUB, ROOM_OUT), exist_ok=True)
    for rel, (b, _) in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    with open(BUILT, 'w') as fh:
        json.dump({
            'about': 'Written by tools/hall-art/build.py. Do not edit: rerun it. inputs: the drop pictures and the tool; '
                     'files: each output, its size in px and sha256; pieces: each piece\'s 1x size, its files and the anchors '
                     'the game needs, in 1x px from the piece\'s top-left ([x, y, w, h] for rects).',
            'inputs': inputs(),
            'files': {rel: {'size': list(size), 'sha256': sha(b)} for rel, (b, size) in sorted(files.items())},
            'pieces': meta,
        }, fh, indent=1)
        fh.write('\n')
    print(f'hall-art: wrote {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
