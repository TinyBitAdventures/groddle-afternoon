#!/usr/bin/env python3
"""How deep a put-down stack stands (#1891): js/stack-depth-data.js, read by js/world-art.js.

    python3.11 -I tools/sprite-feet/stack-depth.py            measure and write public/js/stack-depth-data.js
    python3.11 -I tools/sprite-feet/stack-depth.py --check    exit 1 when the data is behind the art
    python3.11 -I tools/sprite-feet/stack-depth.py --sheet X.png [least]   a picture of every state measured
                                                              `least` px deep or more, its rear foot ruled in red

A stack's world art (tools/world-art/render.py) is trimmed, so its lowest row, the front foot, is what stands on
the line (js/sprite-feet.js measures nothing there: the foot is the cell's bottom). That is all a floor needs, but a
group is drawn in depth: in the four Wines of the Dead the rear bottles are drawn 12 px over the front one. On a
table whose top runs only 9 px back from the line they stood in the air behind it. This measures, for each state,
how far its rearmost foot is drawn over its front one, so a thing can be stood where all its feet are on the top
(js/table-tops.js topDrop), as the small Room Decorations are (tools/table-tops/build.mjs DECO_BASES).

A foot is a low point of the art's underside, the outline rising RISE file px or more beside it (or jumping: a rear
bottle's base ends at the side of the one before it), WIDE file px across, with a body over it: the art over that point
reaches at least BODY of the height of one of the item (state '1'), so the underside of a handle, a brim or an arm is
not a foot; and it is no higher than NEAR of the picture. One thing on its own (state '1') is not measured: it stands
on its own base, and an arm, a tassel or a tail can't be told from a foot there.
Needs Pillow and numpy.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
ART = os.path.join(SPIKE, 'public/assets/sprites/world')
OUT = os.path.join(SPIKE, 'public/js/stack-depth-data.js')
K = 3  # file px per 1x px
ALPHAS = (64, 96, 128)
RISE = 5
BODY = 0.5
NEAR = 0.35
WIDE = 12
# Depths under this (1x px) are the art's own rounding: every top has that much to spare.
LEAST = 2


def load(item, state):
    return Image.open(os.path.join(ART, item, f'{state}@{K}x.webp')).convert('RGBA')


def lows(low, x0, x1):
    """The low points of the underside over columns x0..x1: [(y, x)], the outline rising RISE or more beside each."""
    points = []
    peak = (-1, x0)
    valley = -1
    rising = True
    for x in range(x0, x1):
        y = int(low[x])
        if rising:
            if y >= peak[0]:
                peak = (y, x)
            elif peak[0] - y >= RISE:
                points.append(peak)
                rising = False
                valley = y
        else:
            valley = min(valley, y)
            if y - valley >= RISE:
                rising = True
                peak = (y, x)
    if rising:
        points.append(peak)
    return points


def feet_of(alpha, one, cut):
    """[(x, height over the front foot)] in file px, for one state's alpha, solid from `cut`; `one`: state '1''s height."""
    h, w = alpha.shape
    solid = alpha >= cut
    has = solid.any(0)
    if not has.any():
        return []
    low = np.where(has, h - 1 - np.argmax(solid[::-1], 0), -1).astype(int)
    top = np.where(has, np.argmax(solid, 0), h).astype(int)
    floor = int(low.max())
    # The outline cut where it jumps: a rear bottle's base ends at the side of the one before it, with no gap between.
    cuts = [0] + [x for x in range(1, w) if abs(int(low[x]) - int(low[x - 1])) >= RISE] + [w]
    feet = []
    for x0, x1 in zip(cuts, cuts[1:]):
        for y, x in lows(low, x0, x1):
            if y < 0 or floor - y > h * NEAR:
                continue
            # It rests on something wide enough to be a base, not on the end of a slope that a jump cut off.
            wide = int((low[x0:x1] >= y - RISE).sum())
            body = y - int(top[max(x0, x - 6):min(x1, x + 7)].min())
            if y == floor or (wide >= WIDE and body >= one * BODY):
                feet.append((x, floor - y))
    return feet


def measure():
    out = {}
    for item in sorted(os.listdir(ART)):
        states = sorted((f.split('@')[0] for f in os.listdir(os.path.join(ART, item)) if f.endswith(f'@{K}x.webp')), key=int)
        one = load(item, states[0]).height
        row = {}
        for s in states[1:]:
            alpha = np.array(load(item, s))[..., 3]
            # A glass's base is half clear and a sauce's shadow half solid: the middle answer of the cuts that see a rear foot.
            seen = sorted(max((d for _, d in feet_of(alpha, one, cut)), default=0) for cut in ALPHAS)
            seen = [d for d in seen if d >= LEAST * K]
            if seen:
                row[s] = round(seen[len(seen) // 2] / K)
        if row:
            out[item] = row
    return out


def render(data):
    rows = '\n'.join(f'  {item}: {{ ' + ', '.join(f'{s}: {d}' for s, d in row.items()) + ' },' for item, row in data.items())
    return f"""// Generated by tools/sprite-feet/stack-depth.py from the world art: do not edit.
// #1891 (ours): STACK_DEPTH[icon id][state] = how far (1x px) the rearmost foot of a put-down stack is drawn over its
// front one. A state not listed stands on one line (under {LEAST} px), as one thing on its own ('1') does.
export const STACK_DEPTH = Object.freeze({{
{rows}
}});
"""


def sheet(path, least):
    from PIL import ImageDraw
    data = measure()
    pick = [(i, s, d) for i, row in data.items() for s, d in row.items() if d >= least]
    cols, cw, ch = 14, 130, 150
    img = Image.new('RGB', (cols * cw, ch * ((len(pick) + cols - 1) // cols)), (120, 120, 120))
    draw = ImageDraw.Draw(img)
    for n, (item, s, d) in enumerate(pick):
        art = load(item, s)
        f = min(1, (cw - 6) / art.width, (ch - 22) / art.height)
        art = art.resize((max(1, int(art.width * f)), max(1, int(art.height * f))))
        x, y = n % cols * cw, n // cols * ch
        base = y + ch - 16
        img.paste(art, (x + 3, base - art.height), art)
        draw.line((x, base - 1, x + cw - 4, base - 1), fill=(255, 255, 0))
        draw.line((x, base - 1 - d * K * f, x + cw - 4, base - 1 - d * K * f), fill=(255, 40, 40))
        draw.text((x + 2, base + 1), f'{item[:16]} {s}: {d}', fill='white')
    img.save(path)
    print(f'{len(pick)} states, {img.size}')


def main():
    if '--sheet' in sys.argv:
        at = sys.argv.index('--sheet')
        return sheet(sys.argv[at + 1], int(sys.argv[at + 2]) if len(sys.argv) > at + 2 else LEAST)
    data = measure()
    text = render(data)
    if '--check' in sys.argv:
        same = os.path.exists(OUT) and open(OUT, encoding='utf-8').read() == text
        print('stack-depth: data matches the art' if same else 'stack-depth: data differs from the art, run tools/sprite-feet/stack-depth.py')
        return sys.exit(0 if same else 1)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(text)
    print(f'stack-depth: {sum(len(r) for r in data.values())} states of {len(data)} items stand in depth')


if __name__ == '__main__':
    main()
