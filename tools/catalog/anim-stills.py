"""The still each looped street item plays over, cut out for the encyclopedia's preview (#1060).

js/item-anim-data.js gives every ITEM_ANIM row its still as a cell of a sheet the game already loads
(stillUrl, stillCell [x, y, w, h] in that sheet's px). A page that wants only the one picture would load
the whole sheet (the portal's door-drink sheet is 590 KB for a 274 x 333 cell), so this writes the cell
on its own, losslessly: public/assets/sprites/item-anim/<class>/<state>-still.webp.
tools/catalog/anim-preview.mjs names it.

    python3 -I tools/catalog/anim-stills.py           write the stills
    python3 -I tools/catalog/anim-stills.py --check   exit 1 when one is missing or differs from its cell
"""
import os, re, sys

from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
PUB = os.path.join(SPIKE, 'public')
MODULE = os.path.join(PUB, 'js/item-anim-data.js')

ROW = re.compile(r'"([a-z0-9_]+)/([a-z0-9_]+)": Object\.freeze\(\{[^\n]*?stillUrl: "([^"]+)", stillCell: \[(\d+), (\d+), (\d+), (\d+)\]')


def rows():
    text = open(MODULE, encoding='utf-8').read()
    for m in ROW.finditer(text):
        cls, state, url = m.group(1), m.group(2), m.group(3)
        x, y, w, h = (int(m.group(i)) for i in range(4, 8))
        yield cls, state, url, (x, y, x + w, y + h)


def still_path(cls, state):
    return os.path.join(PUB, 'assets/sprites/item-anim', cls, f'{state}-still.webp')


def cut(url, box):
    return Image.open(os.path.join(PUB, url)).convert('RGBA').crop(box)


def same(a, b):
    return a.size == b.size and ImageChops.difference(a, b).getbbox() is None


def main(args):
    check = '--check' in args
    bad = []
    n = 0
    for cls, state, url, box in rows():
        n += 1
        want = cut(url, box)
        out = still_path(cls, state)
        if check:
            if not os.path.exists(out) or not same(Image.open(out).convert('RGBA'), want):
                bad.append(os.path.relpath(out, SPIKE))
            continue
        os.makedirs(os.path.dirname(out), exist_ok=True)
        want.save(out, 'WEBP', lossless=True, quality=100, method=6)
    if not n:
        print('anim-stills: no ITEM_ANIM rows found in js/item-anim-data.js', file=sys.stderr)
        return 1
    if check:
        if bad:
            print(f'anim-stills: stale or missing: {", ".join(bad)} (run python3 -I tools/catalog/anim-stills.py)', file=sys.stderr)
            return 1
        print(f'anim-stills: {n} stills current')
        return 0
    print(f'anim-stills: {n} stills written')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
