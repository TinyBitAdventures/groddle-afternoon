"""The still a packed preview shows (#1060): one frame of its strip, on its own.

A phone's preview loads no frames until it is tapped (encyclopedia/items/anim-preview.js), so a tool,
potion or powder needs a still without its whole strip (a potion's is about 150 KB). The still is the
first frame of the loop that has fully come in (its opaque pixels at least STILL_SHARE of the fullest
frame's: a potion's bottle fades in first, so its first drawn frame is a ghost). This cuts it, losslessly,
to public/<strip>-still.webp and records its place in the loop in tools/catalog/packed-stills.json; the
preview draws it where and as large as the frames play, so nothing moves or changes size when the tap
starts the strip, and reduced motion draws the same frame.

It records too the box, in the cell's px, that every frame of the loop draws inside (the union of their
visible pixels, a potion's flying cork included): the preview fits that box to its picture and centres
it, still and frames alike, so a bottle that plays in a corner of its cell fills the card.
tools/catalog/anim-preview.mjs (packedStrips) lists the strips.

    python3 -I tools/catalog/packed-stills.py           write the stills
    python3 -I tools/catalog/packed-stills.py --check   exit 1 when one is missing or differs from its frame
"""
import json, os, subprocess, sys

from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
PUB = os.path.join(SPIKE, 'public')
FRAMES = os.path.join(HERE, 'packed-stills.json')
STILL_SHARE = 0.95
# A pixel counts as visible from this alpha (0-255): faint edges and the cork's flight, not stray noise.
VISIBLE = 16


def strips():
    out = subprocess.run(['node', os.path.join(HERE, 'anim-preview.mjs'), '--packed-strips'], cwd=SPIKE, check=True, capture_output=True, text=True).stdout
    return json.loads(out.strip().splitlines()[-1])


def cell(sheet, s, c):
    x, y = (c % s['cols']) * s['fw'], (c // s['cols']) * s['fh']
    return sheet.crop((x, y, x + s['fw'], y + s['fh']))


def opaque(im):
    return sum(im.getchannel('A').histogram()[201:])


def drawn_box(sheet, s):
    """[x, y, w, h] in the cell's px: the union of every loop frame's visible pixels, placed at the frame's `at`."""
    union = None
    for c in sorted({c for c in s['seq'] if c >= 0}):
        box = cell(sheet, s, c).getchannel('A').point(lambda a: 255 if a >= VISIBLE else 0).getbbox()
        if box:
            union = box if union is None else (min(union[0], box[0]), min(union[1], box[1]), max(union[2], box[2]), max(union[3], box[3]))
    if union is None:
        union = (0, 0, s['fw'], s['fh'])
    ax, ay = s['at']
    return [ax + union[0], ay + union[1], union[2] - union[0], union[3] - union[1]]


def pick(s):
    """(place in the loop, frame image): the first drawn frame at least STILL_SHARE as opaque as the fullest."""
    sheet = Image.open(os.path.join(PUB, s['src'])).convert('RGBA')
    cells = sorted({c for c in s['seq'] if c >= 0})
    weight = {c: opaque(cell(sheet, s, c)) for c in cells}
    top = max(weight.values())
    i = next(i for i, c in enumerate(s['seq']) if c >= 0 and weight[c] >= STILL_SHARE * top)
    return i, cell(sheet, s, s['seq'][i]), drawn_box(sheet, s)


def same(a, b):
    return a.size == b.size and ImageChops.difference(a, b).getbbox() is None


def main(args):
    check = '--check' in args
    bad = []
    rows = strips()
    frames = {}
    for s in rows:
        i, want, box = pick(s)
        frames[s['src']] = {'frame': i, 'box': box}
        out = os.path.join(PUB, s['still'])
        if check:
            if not os.path.exists(out) or not same(Image.open(out).convert('RGBA'), want):
                bad.append(os.path.relpath(out, SPIKE))
            continue
        want.save(out, 'WEBP', lossless=True, quality=100, method=6)
    body = json.dumps(frames, sort_keys=True).replace('}, "', '},\n "').replace('{"assets', '{\n "assets', 1) + '\n'
    if check:
        if not os.path.exists(FRAMES) or open(FRAMES, encoding='utf-8').read() != body:
            bad.append(os.path.relpath(FRAMES, SPIKE))
    else:
        open(FRAMES, 'w', encoding='utf-8').write(body)
    if not rows:
        print('packed-stills: no packed previews found', file=sys.stderr)
        return 1
    if check:
        if bad:
            print(f'packed-stills: stale or missing: {", ".join(bad)} (run python3 -I tools/catalog/packed-stills.py)', file=sys.stderr)
            return 1
        print(f'packed-stills: {len(rows)} stills current')
        return 0
    print(f'packed-stills: {len(rows)} stills written')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
