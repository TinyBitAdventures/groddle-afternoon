#!/usr/bin/env python3
"""The pitched Quarter house roofs a player stands on (idea I367; js/lot-houses.js LOT_HOUSE_PITCHED_ROOFS).

Tiny Speck's ten large and medium meadow house decos (pol_ext_meadow, CC0) have pitched gables seen three
quarters on: the front gable rises from its left eave to the peak, the ridge runs back to the right and the back
slope comes down to the right eave. This reads each roof off the shipped 2x art's alpha, column by column:

1. the silhouette's top (the first pixel at least half opaque) in each column whose top is in the art's top half
   (ROOF_BAND: the roof, from the left eave's tip to the right eave's end); a chimney's columns (CHIMNEYS) are
   bridged straight across, so the line runs behind it;
2. kept walkable: the highest line at or under the outline that is nowhere steeper than MAX_RISE (under
   street-model.js STEEP_SIDE_RISE: a steeper line is a wall), so a sheer step sinks into a ramp over the art;
3. sunk FOOT px into the roof, so the feet stand on the shingles, not on the outline;
4. simplified to a polyline (Ramer-Douglas-Peucker, TOLERANCE px), as shares of the art's width from its left
   and of its height from its top.

  python3 -I tools/lot-house-roofs/measure.py            print the table for js/lot-houses.js
  python3 -I tools/lot-house-roofs/measure.py --check    exit 1 when js/lot-houses.js's table differs
  python3 -I tools/lot-house-roofs/measure.py --overlay DIR   the art with its roof line drawn, for a look
"""
import os, re, sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
ART = os.path.join(SPIKE, 'public', 'assets', 'decos', 'groddle')
JS = os.path.join(SPIKE, 'public', 'js', 'lot-houses.js')

ROOF_BAND = 0.5   # the roof is the art's top half: its span, the columns whose outline starts in it
FOOT = 8          # 2x art px the feet stand into the roof (4 px drawn)
TOLERANCE = 10    # 2x art px: the log ends' bumps along a ridge smooth out
MAX_RISE = 1.5    # |dy| / dx of a segment, under street-model.js STEEP_SIDE_RISE (2)

# The chimneys, [left, right] in 2x art px (read off the outline: where it leaves the roof's slope for the
# chimney's flat top and comes back down): the roof under one runs straight from its one side to its other,
# so the line goes behind the chimney, not over it.
CHIMNEYS = {
    'door_asset_house_large_01': (676, 774),
    'door_asset_house_large_02': (616, 750),
    'door_asset_house_large_03': (604, 726),
    'door_asset_house_large_04': (634, 758),
    'door_asset_house_large_05': (650, 758),
    'door_asset_house_medium_04': (158, 276),
}

PITCHED = [f'door_asset_house_{size}_0{i}' for size in ('large', 'medium') for i in range(1, 6)]


def tops(alpha, x0, x1):
    out = []
    for x in range(x0, x1 + 1):
        col = np.where(alpha[:, x] >= 128)[0]
        out.append(int(col[0]) if len(col) else alpha.shape[0])
    return np.array(out, dtype=float)


def walkable(t, k):
    """The highest line at or under the outline that is nowhere steeper than k: max over j of t(j) - k|x - j|
    (image y grows down). A chimney or a vane narrower than its foot sinks into a ramp, a sheer drop off the
    roof's back end (a chimney's face) is cut back into a slope over the art."""
    n = len(t)
    xs = np.arange(n)
    return np.array([(t - k * np.abs(xs - i)).max() for i in range(n)])


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = x1 - x0, y1 - y0
    norm = (dx * dx + dy * dy) ** 0.5 or 1
    d = [abs(dy * (x - x0) - dx * (y - y0)) / norm for x, y in pts[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] <= eps:
        return [pts[0], pts[-1]]
    return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)


STRICT = True


def measure(sprite):
    im = Image.open(os.path.join(ART, sprite + '.webp')).convert('RGBA')
    alpha = np.array(im)[:, :, 3]
    H, W = alpha.shape
    every = tops(alpha, 0, W - 1)
    if sprite in CHIMNEYS:
        a, b = CHIMNEYS[sprite]
        every[a:b + 1] = np.linspace(every[a - 1], every[b + 1], b - a + 3)[1:-1]
    roofed = np.where(every < ROOF_BAND * H)[0]
    x0, x1 = int(roofed[0]), int(roofed[-1])
    t = walkable(every[x0:x1 + 1], MAX_RISE) + FOOT
    pts = rdp([(x0 + i, float(y)) for i, y in enumerate(t)], TOLERANCE)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        if abs(by - ay) > MAX_RISE * (bx - ax) + 1:
            msg = f'{sprite}: a segment too steep to walk, {ax},{ay:.0f} to {bx},{by:.0f}'
            if STRICT:
                sys.exit(msg)
            print(msg, file=sys.stderr)
    return W, H, [(round(x / W, 3), round(y / H, 3)) for x, y in pts]


def table():
    return {s: measure(s)[2] for s in PITCHED}


def js_rows(rows):
    return '[' + ', '.join(f'[{x:g}, {y:g}]' for x, y in rows) + ']'


def from_js():
    src = open(JS, encoding='utf8').read()
    m = re.search(r'export const LOT_HOUSE_PITCHED_ROOFS = deepFreeze\(\{(.*?)\n\}\);', src, re.S)
    if not m:
        sys.exit('js/lot-houses.js has no LOT_HOUSE_PITCHED_ROOFS table')
    out = {}
    for name, body in re.findall(r'(door_asset_\w+): (\[\[.*?\]\]),', m.group(1)):
        out[name] = [tuple(float(n) for n in p) for p in re.findall(r'\[(-?[\d.]+), (-?[\d.]+)\]', body)]
    return out


def main(argv):
    global STRICT
    STRICT = '--overlay' not in argv
    got = table()
    if '--check' in argv:
        have = from_js()
        bad = [s for s in got if have.get(s) != got[s]] + [s for s in have if s not in got]
        if bad:
            print('stale roof lines in js/lot-houses.js:', ', '.join(bad))
            return 1
        print(f'{len(got)} pitched roofs match the art')
        return 0
    if '--overlay' in argv:
        out = argv[argv.index('--overlay') + 1]
        os.makedirs(out, exist_ok=True)
        for s, rows in got.items():
            im = Image.open(os.path.join(ART, s + '.webp')).convert('RGBA')
            bg = Image.new('RGBA', im.size, (190, 225, 255, 255))
            bg.alpha_composite(im)
            d = ImageDraw.Draw(bg)
            W, H = im.size
            d.line([(x * W, y * H) for x, y in rows], fill=(255, 0, 160, 255), width=4)
            bg.save(os.path.join(out, s + '.png'))
        print('overlays in', out)
        return 0
    for s, rows in got.items():
        print(f'  {s}: {js_rows(rows)},')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
