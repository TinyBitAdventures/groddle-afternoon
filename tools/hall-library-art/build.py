#!/usr/bin/env python3
"""
The Group Hall Library's art (lane library408, idea I408; ours), cut from Grok Bot's drops for jobs 27-29,
all accepted by Austin on 2026-12-11:

- job 27, research/art-briefs/hall-library-interior-2026-12-10/drop/: A the reading room's band (three empty
  arched bookcase alcoves, two arched windows whose glass the drop left see-through, a plain bay for the
  exit door), B six pieces of library furniture (B1 the reading table, B2 the armchair, B3 the bankers
  lamp, B4 the rolling ladder, B5 the card catalog; its B6 globe is NOT shipped: its map showed Earth),
  C the hanging open-book sign and the arched exit door, D eight shelf books;
- job 28, research/art-briefs/library-globe-2026-12-11/drop/B6-library-globe.png: the globe redrawn with an
  invented map, in place of B's;
- job 29, research/art-briefs/hall-library-buildings-2026-12-10/drop/: A the Forest Library Annex, B the
  Meadow Library Annex (A's outline in Meadow materials), C the build stage on the same footprint; drawn straight
  on, they shipped until job 31 replaced them;
- job 31 (pictures 118-120), research/art-briefs/hall-library-angled-2026-12-13/drop/: the same three redrawn at the
  hall buildings' three-quarter angle (a player: the hall beside the Annex is angled, the Annex was straight on),
  all accepted by Austin on 2026-12-13 ("accept all, fit them"): A and B by GPT Image 2.6, C by Gemini.

As tools/hall-art/build.py (job 12) and tools/hall-art2/build.py (jobs 13-17): alpha under 40 is the drop's
haze and goes to 0 before anything is cut; alpha from 249 up is made opaque (GPT Image stops at 254). Each
piece is found by its alpha, trimmed to its alpha box and fitted inside its 1x box from the brief's README,
its shape kept (never stretched), lossless WebP.

- A: the band is trimmed to its fully opaque rect as job 12's room is, fitted inside 1500 x 471 (1x and @2x),
  and is opaque everywhere but in the two windows: there the glass stays as the drop drew it, see-through,
  so the room's sky shows behind it (#1150). The band is also cut into the house room's own pieces exactly
  as job 12's hall look is (js/home-wallpaper.js housePieces: ten segments of 150 px; the ceiling, back wall
  and floor stretched band by band onto the room's y 192-255, 255-555 and 555-663; an end segment's wall
  205-663), into assets/homes/library/ with three swatch tiles (plaster, planks, beams).
  The anchors the game needs (the floor line, the door bay, each alcove's frame, opening and the surfaces a
  book stands on, the windows' glass) were measured once on the drop (luminance and alpha scans; the SRC_*
  constants) and are written into built.json in ROOM px: x 0..1500 across the room, y the room's game y,
  mapped band by band through the same stretch the pieces use.
- B and the globe: fitted inside their README boxes, 1x and @3x.
- C: the sign and the door, fitted inside their boxes, 1x and @3x.
- D: the eight books at one shared scale on one canvas (so a cover swaps without moving), standing on the
  same foot, the book's body (its ribbon left out) at most 36 x 48. The game's default cover colour, blue
  (Tiny Speck's own Book icon, assets/sprites/icons/book.webp), has no D sprite: library_book_blue is the
  navy book with its cloth repainted in the icon's blue (its gold, pages and outline kept).
- The Annexes and the stage (job 31): fitted by height to 340 at 1x as job 29's were (the width follows: the
  angled side wall makes them about 421-429 wide, job 29's were about 386), standing on their bottoms, @2x only.
  Each door was measured on its own drop.
  The Meadow Annex (job 31 B) came back with a bare stone base, where job 29's had grass and daisies and the Forest
  one has its ferns: three grass, clover and daisy tufts are cut from the accepted Meadow clubhouse's own base (job 17,
  CC0, the shipped hall_meadow_clubhouse@2x.webp: its green, and the petals and daisy hearts beside it, small holes
  filled, stray specks dropped, the base's grass line faded out at each cut end) and laid along the Annex's foot at
  the same 2x scale (MEADOW_TUFTS): left of the steps, under the library window, and across the corner of the side
  wall. They stay inside the art, so its size and anchors do not change.

  python3.11 -I tools/hall-library-art/build.py            write the files and built.json
  python3.11 -I tools/hall-library-art/build.py --check    exit 1 when a file or an input changed

GRODDLE_ART_BRIEFS overrides the briefs folder (default ~/Documents/glitch-audit/research/art-briefs).
Needs numpy and Pillow (python3.11 has them where python3 does not).
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUB = os.path.join(ROOT, 'public')
BRIEFS = os.environ.get('GRODDLE_ART_BRIEFS') or os.path.expanduser('~/Documents/glitch-audit/research/art-briefs')
J27 = os.path.join(BRIEFS, 'hall-library-interior-2026-12-10', 'drop')
J28 = os.path.join(BRIEFS, 'library-globe-2026-12-11', 'drop')
J31 = os.path.join(BRIEFS, 'hall-library-angled-2026-12-13', 'drop')
OUT = 'assets/sprites/made/group-hall'
ROOM_OUT = 'assets/homes/library'
BUILT = os.path.join(HERE, 'built.json')
DROPS = {
    'j27/A-library-room.png': (J27, 'A-library-room.png'), 'j27/B-library-furniture.png': (J27, 'B-library-furniture.png'),
    'j27/C-library-sign-door.png': (J27, 'C-library-sign-door.png'), 'j27/D-library-books.png': (J27, 'D-library-books.png'),
    'j28/B6-library-globe.png': (J28, 'B6-library-globe.png'),
    'j31/A-forest-library-angled.png': (J31, 'A-forest-library-angled.png'),
    'j31/B-meadow-library-angled.png': (J31, 'B-meadow-library-angled.png'),
    'j31/C-library-build-stage-angled.png': (J31, 'C-library-build-stage-angled.png'),
}

HAZE = 40      # alpha under this is the drop's haze: cleared
OPAQUE = 249   # GPT Image's alpha tops out at 254: from this up is fully opaque

# ---------------------------------------------------------------- A, the room
ROOM_BOX = (1500, 471)
ROOM_SEGMENTS = 10
ROOM_BANDS = ((192, 255), (255, 555), (555, 663))   # game y of the ceiling, back wall and floor (job 12's)
ROOM_W = 1500                                       # the room the pieces make: ten segments of 150 px
PIECE_SCALE = 2
SWATCH = 50
# Measured on A (its own px, inclusive). Column scans at x 500, 1100, 1700 and 2900: the plaster starts under
# the ceiling's dark frame line at y 868 (wall_top); the floor's planks start under the dark seam at the foot of
# the wainscot and the alcoves' sills at y 1582 (floor_y; the seam, 1577-1581, ends the wall). Row scans at
# y 1000: the corner posts at x 195-246 and 3065-3116 (the side walls 15-194 and 3117-3297 outside them, to the band's trimmed edges), the
# three alcoves' arched frames at 664-1147, 1424-1887 and 2167-2646, the windows' plaster recesses between.
# Inside each alcove (scans down its middle): the frame's arch at 889, its opening's arch at 916 (918 in the
# middle one), four boards whose top faces run y 1038-1051, 1166-1179, 1294-1307 and 1421-1435 over front
# faces down to 1069, 1197, 1326 and 1453, and the sill's top face 1532-1546; the opening (the dark back panel)
# x 694-1118, 1452-1860 and 2196-2616 below the arch. The windows' glass (alpha under 40): x 1238-1362 and
# 1976-2100, y 956-1233, its arch reaching full width by y 1025; the glass is masked to WINDOWS (padded) so
# only there does the drop's alpha survive.
SRC_ROOM = dict(
    wall_top=868, floor_y=1582,
    posts=[(195, 246), (3065, 3116)], side_left=(15, 194), side_right=(3117, 3297),
    alcoves=[dict(frame=(664, 1147), arch=889, open_x=(694, 1118), open_top=916),
             dict(frame=(1424, 1887), arch=889, open_x=(1452, 1860), open_top=918),
             dict(frame=(2167, 2646), arch=889, open_x=(2196, 2616), open_top=916)],
    # Each surface a book stands on: the top face (y0..y1) and how far the clear space above it reaches (the
    # underside of the board above, or the opening's arch for the top board).
    boards=[(1038, 1051), (1166, 1179), (1294, 1307), (1421, 1435), (1532, 1546)],
    undersides=[None, 1069, 1197, 1326, 1453],
    windows=[(1197, 1375), (1936, 2114)],   # the recesses' x, the glass inside (measured by alpha below)
)
WINDOW_PAD = 6
BOOK_H = 48   # the brief's shelf book, game px: how tall the clear space is measured for


def sha(b):
    return hashlib.sha256(b).hexdigest()


def load(key):
    d, f = DROPS[key]
    im = np.array(Image.open(os.path.join(d, f)).convert('RGBA'))
    a = im[:, :, 3]
    im[a < HAZE] = 0
    a[a >= OPAQUE] = 255
    return im


def components(a, step=8, min_cells=60):
    """The pieces in a picture: [(x0, y0, x1, y1, mask)] (job 12's: 8-way on a 1/step grid)."""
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
        out.append((int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()), big))
    return out


def fit(box, w, h):
    k = min(box[0] / w, box[1] / h)
    return max(1, round(w * k)), max(1, round(h * k))


def resize(img, size):
    return img.resize((max(1, int(round(size[0]))), max(1, int(round(size[1])))), Image.LANCZOS)


def cut(im, mask):
    a = im.copy()
    a[~mask] = 0
    img = Image.fromarray(a)
    b = img.getbbox()
    return img.crop(b), (b[0], b[1])


def pair(img, size1, n):
    return {1: resize(img, size1), n: resize(img, (size1[0] * n, size1[1] * n))}


def rect1x(rect, origin, k):
    """A source rect (inclusive x0, y0, x1, y1) as [x, y, w, h] in 1x px from the piece's top-left (scale k)."""
    x0, y0, x1, y1 = rect
    ox, oy = origin
    return [int(round((x0 - ox) * k)), int(round((y0 - oy) * k)), int(round((x1 + 1 - x0) * k)), int(round((y1 + 1 - y0) * k))]


def lum(im):
    return im[:, :, :3].astype(np.float32).mean(axis=2)


def dark_span(L, y, x0, x1, limit=88):
    """The dark back panel's columns at row y, walked out from the middle of x0..x1 (3 rows averaged)."""
    r = L[y - 1:y + 2, x0:x1 + 1].mean(axis=0)
    mid = (x1 - x0) // 2
    lo = hi = mid
    while lo > 0 and r[lo - 1] < limit:
        lo -= 1
    while hi < len(r) - 1 and r[hi + 1] < limit:
        hi += 1
    return x0 + lo, x0 + hi


def room():
    im = load('j27/A-library-room.png')
    a = im[:, :, 3]
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    # Job 12's trim: rows and columns that are fully opaque across the band's middle (the windows' few
    # see-through columns and rows sit inside, so they do not move its edges).
    rows = np.nonzero((a[y0:y1 + 1, x0 + 100:x1 - 100] == 255).mean(1) >= 0.9)[0] + y0
    cols = np.nonzero((a[y0 + 100:y1 - 100, x0:x1 + 1] == 255).mean(0) >= 0.99)[0] + x0
    box = (int(cols.min()), int(rows.min()), int(cols.max()) + 1, int(rows.max()) + 1)
    band = im[box[1]:box[3], box[0]:box[2]].copy()
    ox, oy = box[0], box[1]
    bh, bw = band.shape[:2]
    # The windows' glass: in each recess, the see-through rows and columns, padded; there the drop's alpha stays.
    keep = np.zeros((bh, bw), bool)
    glass = []
    for wx0, wx1 in SRC_ROOM['windows']:
        sub = band[:, wx0 - ox:wx1 - ox + 1, 3] < HAZE
        gy, gx = np.nonzero(sub)
        g = (int(gx.min()) + wx0, int(gy.min()) + oy, int(gx.max()) + wx0, int(gy.max()) + oy)
        widths = sub.sum(1)
        full = int(np.nonzero(widths >= 0.95 * widths.max())[0].min()) + oy
        glass.append((g, full))
        keep[max(0, g[1] - oy - WINDOW_PAD):g[3] - oy + WINDOW_PAD + 1, max(0, g[0] - ox - WINDOW_PAD):g[2] - ox + WINDOW_PAD + 1] = True
    lifted = int(((band[:, :, 3] < 255) & ~keep).sum())
    band[:, :, 3] = np.where(keep, band[:, :, 3], 255)
    band[(band[:, :, 3] == 0)] = 0
    img = Image.fromarray(band)
    size1 = fit(ROOM_BOX, bw, bh)
    r = SRC_ROOM
    top, floor = r['wall_top'] - oy, r['floor_y'] - oy
    src_bands = ((0, top), (top, floor), (floor, bh))

    def rx(x):
        return round((x - ox) * ROOM_W / bw, 1)

    def ry(y):
        s = y - oy
        for (g0, g1), (s0, s1) in zip(ROOM_BANDS, src_bands):
            if s < s1 or (g1, s1) == (ROOM_BANDS[-1][1], src_bands[-1][1]):
                return round(g0 + (s - s0) * (g1 - g0) / (s1 - s0), 1)
        return float(ROOM_BANDS[-1][1])

    def rrect(x0_, y0_, x1_, y1_):
        X0, Y0, X1, Y1 = rx(x0_), ry(y0_), rx(x1_ + 1), ry(y1_ + 1)
        return [int(round(X0)), int(round(Y0)), int(round(X1 - X0)), int(round(Y1 - Y0))]

    k_wall = (ROOM_BANDS[1][1] - ROOM_BANDS[1][0]) / (floor - top)
    book_src = int(round(BOOK_H / k_wall))
    L = lum(im)
    bays = []
    for al in r['alcoves']:
        f0, f1 = al['frame']
        o0, o1 = al['open_x']
        rows_out = []
        for (t0, t1), under in zip(r['boards'], r['undersides']):
            stand = (t0 + t1) / 2
            ceil = under if under is not None else al['open_top']
            # The clear span: the back panel's columns at each row from BOOK_H over the surface (or the space's
            # top, if lower) down to just over it; the narrowest of them.
            lo, hi = o0, o1
            for y in range(int(max(ceil + 3, stand - book_src)), int(stand) - 8, 4):
                l_, h_ = dark_span(L, y, f0, f1)
                lo, hi = max(lo, l_), min(hi, h_)
            rows_out.append({'y': ry(stand), 'l': rx(lo), 'r': rx(hi + 1), 'clear': round(ry(stand) - ry(ceil), 1), 'face': [ry(t0), ry(t1 + 1)]})
        bays.append({
            'outer': rrect(f0, al['arch'], f1, r['floor_y'] - 1),
            'inner': rrect(o0, al['open_top'], o1, r['boards'][-1][0] - 1),
            'rows': rows_out,
        })
    windows = [{'glass': rrect(*g), 'archTop': ry(g[1]), 'archFull': ry(full), 'recess': [rx(w0), rx(w1 + 1)]} for (g, full), (w0, w1) in zip(glass, r['windows'])]
    anchors = {
        'floor_y': ry(r['floor_y']),
        'ceiling_bottom_y': ry(r['wall_top']),
        'door_bay': rrect(r['posts'][0][1] + 1, r['wall_top'], r['alcoves'][0]['frame'][0] - 1, r['floor_y'] - 1),
        'bays': bays,
        'windows': windows,
        'side_walls_x': [[rx(r['side_left'][0]), rx(r['side_left'][1] + 1)], [rx(r['side_right'][0]), rx(r['side_right'][1] + 1)]],
        'posts_x': [[rx(p0), rx(p1 + 1)] for p0, p1 in r['posts']],
        'book_h_src': book_src,
        'note': 'ROOM px: x 0..1500 across the ten 150 px segments, y the room\'s game y (ceiling 192-255, back wall 255-555, floor '
                '555-663, each band stretched as the pieces are). floor_y: the back wall\'s foot; door_bay: the plain back-wall bay '
                'between the left corner post and the first alcove [x, y, w, h]; bays: each alcove\'s arched frame (outer) and opening '
                '(inner) [x, y, w, h], and rows: every surface a book stands on, top board first, the sill last (y: the middle of its '
                'top face; l, r: the clear span between the alcove\'s sides, from 48 px over the surface down; clear: the clear height '
                'over it, to the board above or the arch; face: its top face y0, y1); windows: the see-through glass [x, y, w, h] (its '
                'arch from archTop, full width from archFull) and the recess x0, x1; side_walls_x, posts_x: [x0, x1]',
        'src_crop': list(box), 'opaque_lifted_px': lifted,
    }
    out = {'library_room_backdrop': (pair(img, size1, 2), list(size1), anchors)}
    out.update(room_pieces(img, top, floor, ox))
    return out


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

def room_pieces(img, top, floor, ox):
    """Job 12's room_pieces on the library band: the house room's pieces, each a segment's cut, band by band."""
    a = np.asarray(img)
    h, w = a.shape[:2]
    src_bands = ((0, top), (top, floor), (floor, h))

    def strip(x0, x1, game_y0, game_y1, pw):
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
        wall = end_shape(strip(x0, x1, 205, 663, pw), i, (354, 440)) if end else strip(x0, x1, 255, 555, pw)
        pieces[f'library_room_wall_{i}'] = ({PIECE_SCALE: wall}, [150, (663 - 205) if end else 300], {'segment': i, 'end': end})
        pieces[f'library_room_floor_{i}'] = ({PIECE_SCALE: strip(x0, x1, 555, 663, pw)}, [150, 108], {'segment': i})
        pieces[f'library_room_ceiling_{i}'] = ({PIECE_SCALE: strip(x0, x1, 192, 255, pw)}, [150, 63], {'segment': i})
    # The swatch tiles: plaster in the plain door bay, the planks in front of it, the beams over the middle alcove.
    bay = SRC_ROOM['posts'][0][1] + 1 - ox
    mid = SRC_ROOM['alcoves'][1]['frame'][0] - ox
    t = int(round(SWATCH * w / ROOM_W))
    tiles = {
        'wall': (bay + t // 2, top + t // 2),
        'floor': (bay + t // 2, floor + (h - floor - t) // 2),
        'ceiling': (mid, max(0, (top - t) // 2)),
    }
    for kind, (x, y) in tiles.items():
        tile = resize(img.crop((x, y, x + t, y + t)), (SWATCH * PIECE_SCALE, SWATCH * PIECE_SCALE))
        pieces[f'library_room_{kind}_swatch'] = ({PIECE_SCALE: tile}, [SWATCH, SWATCH], {'swatch': kind})
    return pieces


# ---------------------------------------------------------------- B and the globe, the furniture
FURNITURE = [  # B, the top row left to right, then the bottom row; the sheet's sixth (its globe) is not shipped
    ('table', (280, 95)), ('armchair', (110, 115)), ('lamp', (75, 110)),
    ('ladder', (70, 220)), ('card_catalog', (120, 140)),
]
GLOBE_BOX = (75, 135)
# Measured on B (its own px): the table's top face runs y 421-559 over its front edge and apron (column scan at
# x 839), so things stand on its middle, y 490; the armchair's seat cushion's top face y 630-705 (column scan at
# x 2076), sat on at its middle, 668, between the armrests' inner edges x 2052 and 2382 (row scans at y 650-690);
# the lamp's green glass shade (its green pixels) x 2661-3121, y 253-432.
SRC_TABLE_TOP = 490
SRC_SEAT = dict(y=668, x=(2052, 2382))
SRC_SHADE = (2661, 253, 3121, 432)


def furniture():
    im = load('j27/B-library-furniture.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 6, len(parts)
    h = im.shape[0]
    parts.sort(key=lambda p: (0 if (p[1] + p[3]) / 2 < h / 2 else 1, p[0]))
    out = {}
    for (name, box), p in zip(FURNITURE, parts[:5]):
        img, (ox, oy) = cut(im, p[4])
        size1 = fit(box, img.width, img.height)
        k = size1[1] / img.height
        bottom = oy + img.height
        cx = ox + img.width / 2
        anchors = {}
        if name == 'table':
            anchors = {'surface': int(round((bottom - SRC_TABLE_TOP) * k)), 'note': 'surface: px above the foot where things stand on its top'}
        elif name == 'armchair':
            anchors = {'seat': {'y': int(round((bottom - SRC_SEAT['y']) * k)), 'x': [int(round((SRC_SEAT['x'][0] - cx) * k)), int(round((SRC_SEAT['x'][1] - cx) * k))]},
                       'note': 'seat: the cushion\'s sitting line, y px above the foot, x from..to px from the art\'s middle (the chair is drawn turned, its seat right of middle)'}
        elif name == 'lamp':
            x0, y0, x1, y1 = SRC_SHADE
            anchors = {'shade': [int(round(((x0 + x1) / 2 - cx) * k)), int(round((bottom - (y0 + y1) / 2) * k))], 'shadeBox': rect1x(SRC_SHADE, (ox, oy), k),
                       'note': 'shade: the green glass shade\'s middle, px from the art\'s middle and above its foot (a night light); shadeBox [x, y, w, h] from the top-left'}
        out[f'library_furniture_{name}'] = (pair(img, size1, 3), list(size1), anchors)
    g = load('j28/B6-library-globe.png')
    gp = components(g[:, :, 3])
    assert len(gp) == 1, len(gp)
    img, _ = cut(g, gp[0][4])
    size1 = fit(GLOBE_BOX, img.width, img.height)
    out['library_furniture_globe'] = (pair(img, size1, 3), list(size1), {'note': 'job 28\'s globe (an invented map), in place of B6'})
    return out


# ---------------------------------------------------------------- C, the sign and the door
SIGN_BOX = (140, 110)
DOOR_BOX = (120, 165)
# Measured on C (its own px): the sign's iron wall plate (the upright bar its bracket is fixed by) x 104-185,
# y 575-1325 (opaque column counts); the open pages' light paper x 400-1404, y 1253-1770 (rows and columns with
# many light pixels); the door's leaf, inside its arched frame, x 1950-2964, y 430-2274 (its outline, by eye on a
# 50 px grid).
SRC_SIGN_PLATE = (104, 575, 185, 1325)
SRC_SIGN_PAGES = (400, 1253, 1404, 1770)
SRC_DOOR_LEAF = (1950, 430, 2964, 2274)


def sign_door():
    im = load('j27/C-library-sign-door.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 2, len(parts)
    parts.sort(key=lambda p: p[0])
    out = {}
    img, origin = cut(im, parts[0][4])
    size1 = fit(SIGN_BOX, img.width, img.height)
    k = size1[1] / img.height
    out['library_sign'] = (pair(img, size1, 3), list(size1), {
        'plate': rect1x(SRC_SIGN_PLATE, origin, k), 'pages': rect1x(SRC_SIGN_PAGES, origin, k),
        'note': 'plate: the iron wall plate the bracket is fixed to a wall by; pages: the open book\'s blank paper ([x, y, w, h] from the top-left)'})
    img, origin = cut(im, parts[1][4])
    size1 = fit(DOOR_BOX, img.width, img.height)
    k = size1[1] / img.height
    out['library_exit_door'] = (pair(img, size1, 3), list(size1), {
        'leaf': rect1x(SRC_DOOR_LEAF, origin, k), 'note': 'leaf: the door itself inside its arched frame [x, y, w, h]; the art\'s bottom is its threshold'})
    return out


# ---------------------------------------------------------------- D, the shelf books
BOOK_BODY = (36, 48)
BOOKS = ('burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut')   # the sheet, top row then bottom
# js/books.js BOOK_ART: Tiny Speck's Book icon's cloth, about rgb(80, 160, 176) (its commonest solid colour).
ICON_BLUE = (80, 160, 176)


def body_of(img):
    """A book's body (its ribbon left out): the rows at least half as wide as its widest; (x0, y0, x1, y1)."""
    a = np.asarray(img)[:, :, 3] > 0
    widths = a.sum(1)
    rows = np.nonzero(widths >= 0.5 * widths.max())[0]
    y0, y1 = int(rows.min()), int(rows.max())
    cols = np.nonzero(a[y0:y1 + 1].any(0))[0]
    return int(cols.min()), y0, int(cols.max()), y1


def blue_from(img):
    """The navy book repainted in the icon's blue: its cloth (blue over red, not the gold or the pages) keeps its
    shading, scaled from the navy cloth's middle tone onto ICON_BLUE."""
    a = np.asarray(img).astype(np.float32)
    rgb, al = a[:, :, :3], a[:, :, 3]
    cloth = (rgb[:, :, 2] > rgb[:, :, 0] + 18) & (al > 0)
    lum_ = rgb.mean(2)
    mid = float(np.median(lum_[cloth])) if cloth.any() else 1.0
    tone = np.clip(lum_ / max(mid, 1.0), 0, 2.2)[:, :, None]
    new = np.clip(np.array(ICON_BLUE, np.float32)[None, None, :] * tone, 0, 255)
    rgb = np.where(cloth[:, :, None], new, rgb)
    return Image.fromarray(np.dstack([rgb, al]).round().clip(0, 255).astype(np.uint8))


def books():
    im = load('j27/D-library-books.png')
    parts = components(im[:, :, 3])
    assert len(parts) == 8, len(parts)
    h = im.shape[0]
    parts.sort(key=lambda p: (0 if (p[1] + p[3]) / 2 < h / 2 else 1, p[0]))
    cuts = [cut(im, p[4])[0] for p in parts]
    bodies = [body_of(c) for c in cuts]
    k = min(min(BOOK_BODY[0] / (b[2] - b[0] + 1), BOOK_BODY[1] / (b[3] - b[1] + 1)) for b in bodies)
    # One canvas: each body's bottom on the same line, its middle on the canvas's middle.
    left = max((b[0] + b[2] + 1) / 2 for b in bodies)
    right = max(c.width - (b[0] + b[2] + 1) / 2 for c, b in zip(cuts, bodies))
    above = max(b[3] + 1 for b in bodies)
    below = max(c.height - (b[3] + 1) for c, b in zip(cuts, bodies))
    half = int(np.ceil(max(left, right) * k))
    W, foot = 2 * half, int(np.ceil(below * k))
    H = int(np.ceil(above * k)) + foot
    names = list(BOOKS)
    cuts.append(blue_from(cuts[BOOKS.index('navy')]))
    bodies.append(bodies[BOOKS.index('navy')])
    names.append('blue')
    out = {}
    for name, c, b in zip(names, cuts, bodies):
        bx = (b[0] + b[2] + 1) / 2
        imgs = {}
        for n in (1, 3):
            pw, ph = int(round(c.width * k * n)), int(round(c.height * k * n))
            canvas = Image.new('RGBA', (W * n, H * n), (0, 0, 0, 0))
            px = int(round(half * n - bx * k * n))
            py = int(round((H - foot) * n - (b[3] + 1) * k * n))
            canvas.alpha_composite(resize(c, (pw, ph)), (max(0, px), max(0, py)))
            imgs[n] = canvas
        body = [int(round(half - (bx - b[0]) * k)), int(round(H - foot - (b[3] + 1 - b[1]) * k)), int(round((b[2] + 1 - b[0]) * k)), int(round((b[3] + 1 - b[1]) * k))]
        out[f'library_book_{name}'] = (imgs, [W, H], {'foot': foot, 'body': body,
                                                      'note': 'foot: px from the canvas\'s bottom up to the book\'s bottom edge (its ribbon hangs below); body: the book [x, y, w, h], ribbon left out; all nine share the canvas'
                                                      + ('; blue: the navy book\'s cloth repainted in Tiny Speck\'s Book icon blue' if name == 'blue' else '')})
    return out


# ---------------------------------------------------------------- job 31, the Annexes and the stage
ANNEX_H = 340
# Measured on each drop (its own px), by eye on a 50 px grid and checked by the outlines' darkest columns at
# y 1800 (the stage: 1300), the darkest row of the arch's outline and the last solid row down the door's middle
# (x 1000; the stage: 720): the door's leaf (inside its arched frame) x0, x1, its top (the arch's inside), its
# foot (the top of the upper step, where the leaf ends), and the floor line (the foot of the lower step, the walk).
# The side wall's foot rises as it recedes (as the hall buildings' does); the stage's stacked planks and posts
# reach about 10 drop px under its steps' foot.
ANNEXES = {
    'forest': dict(drop='j31/A-forest-library-angled.png', leaf=(857, 1231), top=1406, door_foot=2157, floor=2326),
    'meadow': dict(drop='j31/B-meadow-library-angled.png', leaf=(850, 1217), top=1422, door_foot=2169, floor=2349),
    'stage': dict(drop='j31/C-library-build-stage-angled.png', leaf=(605, 868), top=993, door_foot=1524, floor=1643),
}


# The Meadow Annex's tufts (see the docstring): each a rect of the Meadow clubhouse's @2x art (x0, y0, x1, y1, its
# base's tufts: a grass clump, and two with clover and daisies) and where its bottom-left goes on the Annex's @2x art.
MEADOW_TUFTS_ART = 'assets/sprites/made/group-hall/hall_meadow_clubhouse@2x.webp'
MEADOW_TUFTS = [
    ((10, 770, 158, 915), (2, 680)),        # left of the steps, under the lantern
    ((700, 770, 965, 915), (330, 680)),     # under the library window's flower box
    ((975, 770, 1160, 915), (612, 678)),    # across the corner of the side wall
]
TUFT_FADE = 14   # px over which the base's grass line fades out at a cut end


def small_holes(m, most):
    """m with its enclosed holes of at most `most` px filled (4-way)."""
    h, w = m.shape
    seen = m.copy()
    out = m.copy()
    for y0, x0 in zip(*np.nonzero(~m)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        stack, comp, edge = [(y0, x0)], [], False
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            edge = edge or y in (0, h - 1) or x in (0, w - 1)
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and not seen[yy, xx]:
                    seen[yy, xx] = True
                    stack.append((yy, xx))
        if not edge and len(comp) <= most:
            for y, x in comp:
                out[y, x] = True
    return out


def tuft(src, rect):
    """A tuft cut from the clubhouse's base: its green, the petals and hearts near it, holes filled, specks dropped."""
    x0, y0, x1, y1 = rect
    c = src[y0:y1, x0:x1].astype(int)
    r, g, b, a = c[..., 0], c[..., 1], c[..., 2], c[..., 3]
    green = (g > r + 6) & (g > b + 12) & (a > 0)
    near = np.array(Image.fromarray((green * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15))) > 0
    m = green | (near & (r + g + b > 600) & (b > 140)) | (near & (r > 200) & (g > 150) & (b < 150))
    m = np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))) > 0
    m = small_holes(m, 500) & (a > 0)
    keep = np.zeros_like(m)
    for part in components(np.where(m, 255, 0).astype(np.uint8), step=2, min_cells=40):
        keep |= part[4]
    alpha = np.where(keep, a, 0).astype(float)
    ramp = np.clip(np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1]) / TUFT_FADE, 0, 1)
    alpha *= ramp[None, :]
    out = c.copy()
    out[..., 3] = np.round(alpha)
    return Image.fromarray(out.astype(np.uint8))


def meadow_tufts(img):
    src = np.array(Image.open(os.path.join(PUB, MEADOW_TUFTS_ART)).convert('RGBA'))
    for rect, (x, bottom) in MEADOW_TUFTS:
        t = tuft(src, rect)
        img.alpha_composite(t, (x, bottom - t.height))
    return img


def annexes():
    out = {}
    for name, b in ANNEXES.items():
        im = load(b['drop'])
        parts = components(im[:, :, 3])
        assert len(parts) == 1, (name, len(parts))
        img, (ox, oy) = cut(im, parts[0][4])
        k = ANNEX_H / img.height
        w1, h1 = int(round(img.width * k)), ANNEX_H
        bottom = oy + img.height
        l0, l1 = b['leaf']
        anchors = {
            'foot': int(round((bottom - b['floor']) * k)),
            'door': {'dx': int(round(((l0 + l1 + 1) / 2 - ox) * k - w1 / 2)), 'w': int(round((l1 + 1 - l0) * k)), 'h': int(round((b['door_foot'] - b['top']) * k)),
                     'top': int(round((bottom - b['top']) * k)), 'foot': int(round((bottom - b['door_foot']) * k))},
            'note': 'foot: how far above the art\'s bottom its floor line is (the walk, at the foot of the steps); door: the leaf\'s middle '
                    'from the art\'s middle (dx, negative left), its width and height, its top and its foot (the upper step) above the art\'s bottom',
        }
        art = resize(img, (w1 * 2, h1 * 2))
        if name == 'meadow':
            art = meadow_tufts(art)
        out[f'library_annex_{name}'] = ({2: art}, [w1, h1], anchors)
    return out


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def build():
    pieces = {}
    for f in (room, furniture, sign_door, books, annexes):
        pieces.update(f())
    files, meta = {}, {}
    for name, (imgs, size1, anchors) in sorted(pieces.items()):
        rels = []
        for scale, img in sorted(imgs.items()):
            out = ROOM_OUT if name.startswith('library_room_') and name != 'library_room_backdrop' else OUT
            rel = f'{out}/{name}.webp' if scale == 1 else f'{out}/{name}@{scale}x.webp'
            files[rel] = (webp(img), img.size)
            rels.append(rel)
        meta[name] = {'size': list(size1), 'files': rels, 'anchors': anchors}
    return files, meta


def inputs():
    out = {}
    for key, (d, f) in sorted(DROPS.items()):
        with open(os.path.join(d, f), 'rb') as fh:
            out[key] = sha(fh.read())
    with open(os.path.join(PUB, MEADOW_TUFTS_ART), 'rb') as fh:
        out['made/hall_meadow_clubhouse@2x.webp'] = sha(fh.read())
    with open(__file__, 'rb') as fh:
        out['tool'] = sha(fh.read())
    return out


def main():
    if '--check' in sys.argv:
        try:
            built = json.load(open(BUILT))
        except FileNotFoundError:
            print('hall-library-art: built.json missing')
            return 1
        bad = [rel for rel, row in built['files'].items()
               if not os.path.exists(os.path.join(PUB, rel)) or sha(open(os.path.join(PUB, rel), 'rb').read()) != row['sha256']]
        if all(os.path.isdir(d) for d in (J27, J28, J31)):
            bad += [f'input {k}' for k, v in inputs().items() if built['inputs'].get(k) != v]
        else:
            print('hall-library-art: drop folders not here; checked the files only')
        if bad:
            print('hall-library-art: out of date:', ', '.join(bad))
            return 1
        print(f'hall-library-art: {len(built["files"])} files up to date')
        return 0
    files, meta = build()
    for d in (OUT, ROOM_OUT):
        os.makedirs(os.path.join(PUB, d), exist_ok=True)
    for rel, (b, _) in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    with open(BUILT, 'w') as fh:
        json.dump({
            'about': 'Written by tools/hall-library-art/build.py. Do not edit: rerun it. inputs: the drop pictures and the tool; files: '
                     'each output, its size in px and sha256; pieces: each piece\'s 1x size, its files and the anchors the game needs '
                     '(the room\'s in room px, the others in 1x px; [x, y, w, h] for rects).',
            'inputs': inputs(),
            'files': {rel: {'size': list(size), 'sha256': sha(b)} for rel, (b, size) in sorted(files.items())},
            'pieces': meta,
        }, fh, indent=1)
        fh.write('\n')
    print(f'hall-library-art: wrote {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
