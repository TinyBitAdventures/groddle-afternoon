#!/usr/bin/env python3
"""The Library Annex's roof lines (lane annexroof; js/group-hall-library.js LIBRARY_ANNEX_ROOFS).

Austin 2026-12-11, previewing the Library: the Annex's roof walkable, the way I367 made the Quarter house roofs
walkable. Read off the shipped @2x art's alpha the way tools/lot-house-roofs/measure.py reads the Quarter houses
(its tops, walkable and rdp, the same FOOT, TOLERANCE and MAX_RISE):

1. the silhouette's top in each column whose top is in the art's top half (the roof, eave to eave);
2. what stands on the roof is bridged, so the line runs behind it: the chimney straight across (as measure.py's
   CHIMNEYS), the ridge's finial (the open book on its iron stand; the stage's king post and its flag) through
   the ridge cap under it (KNOT: read off the art, where the cap's top is);
3. kept walkable (nowhere steeper than MAX_RISE), sunk FOOT px into the roof, simplified (RDP).

The build stage (the timber frame) is a frame with a clear top: its rafters stand the same line, and its
scaffold's walkway plank (PLANK) is a floor of its own, the way up to the rafters.

Rows are [x, y] shares of the art's width from its left and of its height from its top.

  python3 -I tools/hall-library-art/roofs.py            print the table for js/group-hall-library.js
  python3 -I tools/hall-library-art/roofs.py --check    exit 1 when js/group-hall-library.js's table differs
  python3 -I tools/hall-library-art/roofs.py --overlay DIR   the art with its lines drawn, for a look
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(SPIKE, 'tools', 'lot-house-roofs'))

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402
from measure import FOOT, MAX_RISE, ROOF_BAND, TOLERANCE, rdp, tops, walkable  # noqa: E402

ART = os.path.join(SPIKE, 'public', 'assets', 'sprites', 'made', 'group-hall')
JS = os.path.join(SPIKE, 'public', 'js', 'group-hall-library.js')
LOOKS = ('forest', 'meadow', 'stage')

# What stands on each roof, [left, right] in 2x art px (where the outline leaves the roof's slope and comes back):
# bridged straight across, or through KNOT (x, y), the ridge cap's top under a finial.
BRIDGES = {
    'forest': [(314, 440, (377, 108)), (538, 659, None)],
    'meadow': [(317, 443, (378, 108)), (541, 666, None)],
    'stage': [(365, 516, (390, 84))],
}
# The stage's scaffold walkway: a column clear of the posts and the door, where the plank's top is looked for under
# y `below`; its ends are the plank's opaque run at that row (2x art px).
PLANK = {'stage': (560, 440)}


def roof(alpha, look):
    H, W = alpha.shape
    every = tops(alpha, 0, W - 1)
    for a, b, knot in BRIDGES.get(look, []):
        if knot:
            kx, ky = knot
            every[a:kx + 1] = np.linspace(every[a - 1], ky, kx - a + 2)[1:]
            every[kx:b + 1] = np.linspace(ky, every[b + 1], b - kx + 2)[:-1]
        else:
            every[a:b + 1] = np.linspace(every[a - 1], every[b + 1], b - a + 3)[1:-1]
    roofed = np.where(every < ROOF_BAND * H)[0]
    x0, x1 = int(roofed[0]), int(roofed[-1])
    t = walkable(every[x0:x1 + 1], MAX_RISE) + FOOT
    pts = rdp([(x0 + i, float(y)) for i, y in enumerate(t)], TOLERANCE)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        if abs(by - ay) > MAX_RISE * (bx - ax) + 1:
            sys.exit(f'{look}: a segment too steep to walk, {ax},{ay:.0f} to {bx},{by:.0f}')
    return pts


def plank(alpha, look):
    if look not in PLANK:
        return None
    col, below = PLANK[look]
    top = below + int(np.where(alpha[below:, col] >= 128)[0][0])
    row = np.where(alpha[top + 6, :] >= 128)[0]
    return [(int(row[0]), float(top + FOOT)), (int(row[-1]), float(top + FOOT))]


def measure(look):
    im = Image.open(os.path.join(ART, f'library_annex_{look}@2x.webp')).convert('RGBA')
    alpha = np.array(im)[:, :, 3]
    H, W = alpha.shape
    lines = [roof(alpha, look)]
    p = plank(alpha, look)
    if p:
        lines.append(p)
    return W, H, [[(round(x / W, 3), round(y / H, 3)) for x, y in line] for line in lines]


def table():
    return {look: measure(look)[2] for look in LOOKS}


def js_rows(lines):
    return '[' + ', '.join('[' + ', '.join(f'[{x:g}, {y:g}]' for x, y in line) + ']' for line in lines) + ']'


def from_js():
    src = open(JS, encoding='utf8').read()
    m = re.search(r'export const LIBRARY_ANNEX_ROOFS = deepFreeze\(\{(.*?)\n\}\);', src, re.S)
    if not m:
        sys.exit('js/group-hall-library.js has no LIBRARY_ANNEX_ROOFS table')
    out = {}
    for name, body in re.findall(r'(\w+): (\[\[\[.*?\]\]\]),', m.group(1)):
        out[name] = [[tuple(float(n) for n in p) for p in re.findall(r'\[(-?[\d.]+), (-?[\d.]+)\]', line)]
                     for line in re.findall(r'\[(\[[^\[\]]*\](?:, \[[^\[\]]*\])*)\]', body[1:-1])]
    return out


def main(argv):
    got = table()
    if '--check' in argv:
        have = from_js()
        bad = [s for s in got if have.get(s) != got[s]] + [s for s in have if s not in got]
        if bad:
            print('stale Annex roof lines in js/group-hall-library.js:', ', '.join(bad))
            return 1
        print(f'{len(got)} Annex roofs match the art')
        return 0
    if '--overlay' in argv:
        out = argv[argv.index('--overlay') + 1]
        os.makedirs(out, exist_ok=True)
        for look, lines in got.items():
            im = Image.open(os.path.join(ART, f'library_annex_{look}@2x.webp')).convert('RGBA')
            bg = Image.new('RGBA', im.size, (190, 225, 255, 255))
            bg.alpha_composite(im)
            d = ImageDraw.Draw(bg)
            W, H = im.size
            for line in lines:
                d.line([(x * W, y * H) for x, y in line], fill=(255, 0, 160, 255), width=4)
            bg.save(os.path.join(out, f'annex_roof_{look}.png'))
        print('overlays in', out)
        return 0
    for look, lines in got.items():
        print(f'  {look}: {js_rows(lines)},')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
