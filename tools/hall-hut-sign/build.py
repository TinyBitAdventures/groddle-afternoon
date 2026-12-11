#!/usr/bin/env python3
"""
The hall hut's board reading GROUP HALL (ours, lane halldoorsign, Austin 2026-12-11: "The 'Community Machine
Room' sign is now misleading. I think this should say Group Hall."). On a group's hall street the hut (Tiny
Speck's community_machine_room_ext, bldg_ext_machine.swf, CC0) is the hall building: its door opens on the
Hall Room, and the machine room is through that room's middle door. The hut's carved board names it
COMMUNITY MACHINE ROOM in the art itself, so the hall street draws this cut of the same art instead.

How it is made, from the deco's own 3x file (community_machine_room_ext@1.5x.webp, 1668 x 1179) only:
1. The old words come off the board: the letters (the light carved fill, luminance over 110 inside the
   board) and their dark carved shadow (the fill pushed up and left) are masked, and each masked pixel is
   filled from the board's own wood either side of it on the same row (the board's grain runs across).
2. GROUP HALL is set in the board's own letters, cut from its old words: R, O, U, H and A as they are;
   P is the R without its leg, L is the E without its upper arms, G is the C with a bar and spur drawn
   in the fill's colour at the letters' stroke width. The carved shadow is drawn again under them the way
   the original's lies (the fill's shape pushed up and left, the shadow's colour sampled from it).
3. The line is scaled to the old two lines' width and centred across the board as they were, and up and
   down on the board's face above where the hall street hangs the group's name board (NAME_BOARD_TOP).

Writes public/assets/sprites/made/group-hall/hall_hut_group_hall@3x.webp (1668 x 1179, the street's) and
hall_hut_group_hall.webp (556 x 393, the 1x the deco is drawn at: the Home window's place card), encoded as
the deco library encodes this deco (tools/deco-pipeline/build.py: lossy WebP quality 82, method 4, its alpha
lossless): the source is that lossy file, so a lossless copy would only be six times the bytes.
tools/provenance/made-sprites.json lists both with their sha256.

  python3 -I tools/hall-hut-sign/build.py            write the files
  python3 -I tools/hall-hut-sign/build.py --check    exit 1 when a written file differs from a fresh build
"""

import hashlib
import io
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'public/assets/decos/groddle/community_machine_room_ext@1.5x.webp'
OUT_DIR = ROOT / 'public/assets/sprites/made/group-hall'
OUT3 = OUT_DIR / 'hall_hut_group_hall@3x.webp'
OUT1 = OUT_DIR / 'hall_hut_group_hall.webp'
SRC_SHA256 = '8afa0976437cf9a0f232bb94e3f7fdef98ab8357b3e8973dae231cf5daee04fd'

# The board's words in the 3x file (px): the band the two lines take, and the board's plain wood around them.
WORDS = (376, 330, 505, 842)  # y0, x0, y1, x1: where the letters are searched for
BOARD = (318, 338, 536, 834)  # y0, x0, y1, x1: the board's face inside its dark rim
# On the hall street the group's name board hangs over the lower part of this board: its top (rope loops
# and all) at the hut art's 1x y 159, 3x 477 (js/group-hall-upgrades.js HALL_DOOR_SIGNS[0].boardTop 207 over
# the door's foot, which is js/group-hall-room.js HUT_DOOR.dy 27 over the hut's: 393 - 27 - 207 = 159).
# GROUP HALL is centred on the face above it, so the name board never covers it.
NAME_BOARD_TOP = 477
FILL_LUM = 110  # the carved fill is lighter than any of the board's wood
# The carved shadow: the fill's shape pushed up and left (measured: the shadow pixels best match the fill
# moved 3 to 4 px up and 3 to 4 left), and how far the mask reaches past it.
SHADOW_STEPS = 4
MASK_GROW = 2


def lum(a):
    return (a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) // 1000


def shift(mask, dy, dx):
    out = np.zeros_like(mask)
    h, w = mask.shape
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = mask[ys, xs]
    return out


def grow(mask, r):
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dy * dy + dx * dx <= r * r + 1:
                out |= shift(mask, dy, dx)
    return out


def shadow_of(mask):
    """The carved shadow's reach: the fill pushed up and left, step by step."""
    out = np.zeros_like(mask)
    for t in range(1, SHADOW_STEPS + 1):
        out |= shift(mask, -t, -t)
    return out


def components(mask):
    """Connected pieces of a mask (8-neighbour): [(pixels, (y0, x0, y1, x1))], left to right by line."""
    seen = np.zeros(mask.shape, bool)
    out = []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        q = deque([(y, x)])
        seen[y, x] = True
        pts = []
        while q:
            cy, cx = q.popleft()
            pts.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < mask.shape[0] and 0 <= nx < mask.shape[1] and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
        if len(pts) < 40:
            continue
        ys = [p[0] for p in pts]
        xs = [p[1] for p in pts]
        out.append((pts, (min(ys), min(xs), max(ys) + 1, max(xs) + 1)))
    return out


def clean_board(rgba, erase):
    """Each erased pixel from the wood beside it on its row (the grain runs across), blended by distance."""
    out = rgba.copy()
    y0, x0, y1, x1 = BOARD
    for y in range(y0, y1):
        row = erase[y]
        x = x0
        while x < x1:
            if not row[x]:
                x += 1
                continue
            s = x
            while x < x1 and row[x]:
                x += 1
            left, right = s - 1, x
            a = rgba[y, left].astype(float)
            b = rgba[y, min(right, x1 - 1)].astype(float)
            # A few px of wood either side, so one dark fleck does not stretch across the gap.
            a = rgba[y, max(x0, left - 2):left + 1].astype(float).mean(0)
            b = rgba[y, right:min(x1, right + 3)].astype(float).mean(0)
            n = right - s + 1
            for i, xx in enumerate(range(s, right)):
                t = (i + 1) / n
                out[y, xx] = np.round(a * (1 - t) + b * t)
    return out


def build():
    data = SRC.read_bytes()
    if hashlib.sha256(data).hexdigest() != SRC_SHA256:
        raise SystemExit(f'{SRC} is not the deco this was measured on (sha256 differs)')
    src = Image.open(io.BytesIO(data)).convert('RGBA')
    rgba = np.array(src).astype(np.int32)
    L = lum(rgba)

    # The old words.
    y0, x0, y1, x1 = WORDS
    fill = np.zeros(L.shape, bool)
    fill[y0:y1, x0:x1] = L[y0:y1, x0:x1] > FILL_LUM
    pieces = components(fill)
    line1 = sorted([p for p in pieces if p[1][0] < 440], key=lambda p: p[1][1])
    line2 = sorted([p for p in pieces if p[1][0] >= 440], key=lambda p: p[1][1])
    if len(line1) != 9 or len(line2) != 11:
        raise SystemExit(f'expected COMMUNITY and MACHINE ROOM (9 and 11 letters), found {len(line1)} and {len(line2)}')
    letters = dict(zip(['C', 'O1', 'M1', 'M2', 'U', 'N1', 'I1', 'T', 'Y'], line1))
    letters.update(zip(['M3', 'A', 'C2', 'H', 'I2', 'N2', 'E', 'R', 'O', 'O2', 'M4'], line2))

    # 1. The board without them.
    shadow_px = shadow_of(fill) & (L < 90)
    erase = grow(fill | shadow_px, MASK_GROW)
    erase[: BOARD[0]] = False
    erase[BOARD[2]:] = False
    erase[:, : BOARD[1]] = False
    erase[:, BOARD[3]:] = False
    board = clean_board(rgba, erase)

    # The colours, sampled from the old words: the carved fill and its shadow.
    fill_rgb = np.median(rgba[fill][:, :3], axis=0)
    sh = shadow_of(fill) & ~grow(fill, 1) & (L < 75)
    shadow_rgb = np.median(rgba[sh][:, :3], axis=0)

    # Each letter as a soft cut-out (its own pixels, alpha from how light they are), in its own box.
    def glyph(key, pad=2):
        pts, (gy0, gx0, gy1, gx1) = letters[key]
        own = np.zeros(L.shape, bool)
        for (py, px) in pts:
            own[py, px] = True
        reach = grow(own, pad)
        gy0, gx0, gy1, gx1 = gy0 - pad, gx0 - pad, gy1 + pad, gx1 + pad
        cut = rgba[gy0:gy1, gx0:gx1].copy()
        a = np.clip((L[gy0:gy1, gx0:gx1] - 80) / (138 - 80), 0, 1) * reach[gy0:gy1, gx0:gx1]
        cut[..., 3] = np.round(a * 255)
        # The fill's colour under every soft edge (the edge pixels mix in the shadow or the wood).
        edge = (a > 0) & (a < 1)
        cut[edge, :3] = np.round(fill_rgb)
        return cut

    stroke = int(round(np.count_nonzero(fill[letters['I2'][1][0] + 20, letters['I2'][1][1]:letters['I2'][1][3]])))

    def draw_on(cut, strokes):
        """Strokes in the fill's colour (round ends), supersampled 4x for a soft edge, over `cut`."""
        h, w = cut.shape[:2]
        k = 4
        m = Image.new('L', (w * k, h * k), 0)
        d = ImageDraw.Draw(m)
        for line in strokes:
            pts = [(x * k, y * k) for (x, y) in line]
            d.line(pts, fill=255, width=stroke * k, joint='curve')
            for (x, y) in pts:
                r = stroke * k / 2
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)
        a = np.array(m.resize((w, h), Image.LANCZOS)).astype(float) / 255
        out = cut.copy().astype(float)
        old = out[..., 3] / 255
        new = np.maximum(old, a)
        mix = np.where(new > 0, (a * (1 - old)) / np.maximum(new, 1e-6), 0)
        for c in range(3):
            out[..., c] = out[..., c] * (1 - mix) + fill_rgb[c] * mix
        out[..., 3] = new * 255
        return np.round(out).astype(np.int32)

    def keep(cut, test):
        out = cut.copy()
        h, w = out.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        out[..., 3] = np.where(test(yy, xx, h, w), out[..., 3], 0)
        return out

    def stem_right(cut):
        """The right edge of a letter's upright stroke: where the first run of each row ends, at its nearest, over
        the rows from a quarter down to near the foot (an arm or the bowl only ever makes a row's run longer)."""
        a = cut[..., 3] > 128
        h, w = a.shape
        ends = []
        for row in a[int(h * 0.25):int(h * 0.85)]:
            if not row.any():
                continue
            x = int(np.argmax(row))
            while x < w and row[x]:
                x += 1
            ends.append(x)
        return min(ends)

    R = glyph('R')
    E = glyph('E')
    C = glyph('C')
    # P: the R without its leg (everything right of the stem below the bowl's foot).
    sr = stem_right(R)
    bowl_foot = int(R.shape[0] * 0.56)
    P = keep(R, lambda yy, xx, h, w: (xx < sr) | (yy < bowl_foot))
    # L: the E without its top and middle arms (right of the stem, above the foot's arm).
    se = stem_right(E)
    foot = E.shape[0] - 2 - stroke - 3
    Lg = keep(E, lambda yy, xx, h, w: (xx < se + 1) | (yy >= foot))
    # G: the C with a bar in from the right at its middle and a spur down to its lower end.
    h, w = C.shape[:2]
    G = draw_on(C, [[(w * 0.52, h * 0.56), (w * 0.86, h * 0.56), (w * 0.86, h * 0.80)]])

    word = [('G', G), ('R', R), ('O', glyph('O')), ('U', glyph('U')), ('P', P), (' ', None), ('H', glyph('H')), ('A', glyph('A')), ('L', Lg), ('L', Lg)]

    # 2. The line at the old words' size: letters spaced as the old ones were (their gaps measured), each on the
    # old lines' baseline.
    gap = 2
    space = 14
    widths = []
    for ch, g in word:
        if g is None:
            widths.append(space)
            continue
        cols = np.nonzero(g[..., 3].any(0))[0]
        widths.append(cols.max() - cols.min() + 1)
    total = sum(widths) + gap * (len(word) - 1)
    height = max(g.shape[0] for _, g in word if g is not None)
    pad = 8
    layer = np.zeros((height + pad * 2, total + pad * 2, 4), np.float64)
    x = pad
    for (ch, g), wd in zip(word, widths):
        if g is not None:
            cols = np.nonzero(g[..., 3].any(0))[0]
            rows = np.nonzero(g[..., 3].any(1))[0]
            part = g[rows.min():rows.max() + 1, cols.min():cols.max() + 1].astype(np.float64)
            top = pad + height - part.shape[0]
            region = layer[top:top + part.shape[0], x:x + part.shape[1]]
            a = part[..., 3:4] / 255
            under = region[..., 3:4] / 255
            out_a = a + under * (1 - a)
            region[..., :3] = np.where(out_a > 0, (part[..., :3] * a + region[..., :3] * under * (1 - a)) / np.maximum(out_a, 1e-6), 0)
            region[..., 3:4] = out_a * 255
        x += wd + gap

    # 3. Scaled to the old lines' width, centred across where they were, and on the face above the name board.
    old_w = max(p[1][3] for p in line1 + line2) - min(p[1][1] for p in line1 + line2)
    old_mid = ((min(p[1][0] for p in line1) + max(p[1][2] for p in line2)) / 2,
               (min(p[1][1] for p in line1 + line2) + max(p[1][3] for p in line1 + line2)) / 2)
    scale = min(1.45, (old_w * 1.02) / total)
    text = Image.fromarray(np.round(layer).astype(np.uint8), 'RGBA')
    text = text.resize((round(text.width * scale), round(text.height * scale)), Image.LANCZOS)
    t = np.array(text).astype(np.float64)
    ta = t[..., 3] / 255

    # The carved shadow under it: its shape pushed up and left, in the shadow's colour.
    sa = np.zeros_like(ta)
    for s in range(1, round(SHADOW_STEPS * scale) + 1):
        sa = np.maximum(sa, shift(ta, -s, -s))
    out = board.astype(np.float64)
    ty = round((BOARD[0] + NAME_BOARD_TOP) / 2 - t.shape[0] / 2)
    if ty + t.shape[0] > NAME_BOARD_TOP:
        raise SystemExit('GROUP HALL would reach under the name board')
    tx = round(old_mid[1] - t.shape[1] / 2)
    reg = out[ty:ty + t.shape[0], tx:tx + t.shape[1]]
    for c in range(3):
        reg[..., c] = reg[..., c] * (1 - sa) + shadow_rgb[c] * sa
    for c in range(3):
        reg[..., c] = reg[..., c] * (1 - ta) + t[..., c] * ta
    img3 = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), 'RGBA')
    img1 = img3.resize((img3.width // 3, img3.height // 3), Image.LANCZOS)
    return img3, img1


def encode(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', quality=82, method=4, alpha_quality=100, exact=True)
    return buf.getvalue()


def main():
    img3, img1 = build()
    files = {OUT3: encode(img3), OUT1: encode(img1)}
    if '--check' in sys.argv:
        bad = [str(p.relative_to(ROOT)) for p, b in files.items() if not p.exists() or p.read_bytes() != b]
        if bad:
            print('out of date: ' + ', '.join(bad))
            sys.exit(1)
        print('hall-hut-sign: up to date')
        return
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for p, b in files.items():
        p.write_bytes(b)
        print(f'{p.relative_to(ROOT)}  {img3.size if p == OUT3 else img1.size}  sha256 {hashlib.sha256(b).hexdigest()}')


if __name__ == '__main__':
    main()
