#!/usr/bin/env python3
"""
The Bookcase's made styles (ours, idea I410, report #1155; js/bookcase-styles.js): five upgraded
Bookcases drawn by Grok Bot for art job 26 (accepted by Austin 2026-12-11), cut into the game's
upgrade art beside Tiny Speck's own Warped Wooden Bookcase (32).

Drop: research/art-briefs/bookcase-styles-2026-12-10/drop/ (A-oak-library-bookcase.png ...
E-living-branch-bookcase.png, each 1024 x 1024 RGBA; drop/model.txt says how each was made). Every
picture carries a faint haze of nearly see-through pixels, some of it outside the piece: alpha under
HAZE (10%) goes to 0 before anything is measured. GPT Image's alpha stops at 254 and the bodies sit at
240 to 254: from OPAQUE up is made fully opaque. Each piece is trimmed to its alpha box and scaled so
its height is the plain Bookcase's visible height (HEIGHT_1X: Tiny Speck's furniture_bookcase@3x.webp
is drawn from row 1 to row 472 of 477, so 157 px at 1x), its own shape kept, then written at 1x and
at @3x (3x the 1x size), lossless WebP, as public/assets/sprites/furniture/upgrades/furniture_bookcase/
<id>.webp and <id>@3x.webp. built.json keeps each piece's 1x size and visible top (measured as
tools/furniture-upgrades/tops.mjs visibleTop measures every upgrade: the median, over the middle 40%
of the columns, of the first row at least half opaque), which js/bookcase-styles.js carries.

  python3 -I tools/bookcase-styles/build.py            write the files and built.json
  python3 -I tools/bookcase-styles/build.py --check    exit 1 when a file or an input changed

GRODDLE_BOOKCASE_DROP overrides the brief folder (default ~/Documents/glitch-audit/research/...).
Needs numpy and Pillow.
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUB = os.path.join(ROOT, 'public')
BRIEF = os.environ.get('GRODDLE_BOOKCASE_DROP') or os.path.join(
    os.path.expanduser('~/Documents/glitch-audit/research/art-briefs/bookcase-styles-2026-12-10'))
DROP = os.path.join(BRIEF, 'drop')
OUT = 'assets/sprites/furniture/upgrades/furniture_bookcase'
BUILT = os.path.join(HERE, 'built.json')

# The upgrade id each picture becomes (js/bookcase-styles.js BOOKCASE_STYLES), in the brief's order.
PIECES = (
    ('9101', 'A-oak-library-bookcase.png'),
    ('9102', 'B-painted-cottage-bookcase.png'),
    ('9103', 'C-mahogany-parlor-bookcase.png'),
    ('9104', 'D-brass-pipe-bookcase.png'),
    ('9105', 'E-living-branch-bookcase.png'),
)

HAZE = 26        # alpha under this (10%) is the drop's haze: cleared
OPAQUE = 240     # the bodies sit at 240 to 254 (GPT Image tops out at 254): from this up is fully opaque
HEIGHT_1X = 157  # the plain Bookcase's visible height at 1x
TOP_ALPHA = 128  # tools/furniture-upgrades/tops.mjs TOP_ALPHA
MIDDLE = (0.3, 0.7)  # tools/furniture-upgrades/tops.mjs MIDDLE


def sha(b):
    return hashlib.sha256(b).hexdigest()


def load(name):
    """A drop picture with its haze cleared and its near-opaque body made opaque, trimmed to its alpha box."""
    im = np.array(Image.open(os.path.join(DROP, name)).convert('RGBA'))
    a = im[:, :, 3]
    im[a < HAZE] = 0
    a[a >= OPAQUE] = 255
    img = Image.fromarray(im)
    box = img.getbbox()
    return img.crop(box), box


def visible_top(img):
    """tops.mjs visibleTop: the median first row with alpha >= TOP_ALPHA over the middle columns, in img px."""
    a = np.array(img)[:, :, 3]
    h, w = a.shape
    rows = []
    for x in range(int(np.floor(w * MIDDLE[0])), int(np.ceil(w * MIDDLE[1]))):
        col = np.nonzero(a[:, x] >= TOP_ALPHA)[0]
        if col.size:
            rows.append(int(col[0]))
    rows.sort()
    return rows[len(rows) // 2] if rows else None


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def build():
    files, meta = {}, {}
    for uid, name in PIECES:
        img, box = load(name)
        w1 = max(1, round(img.width * HEIGHT_1X / img.height))
        size1 = (w1, HEIGHT_1X)
        one = img.resize(size1, Image.LANCZOS)  # RGBA is resampled premultiplied
        three = img.resize((w1 * 3, HEIGHT_1X * 3), Image.LANCZOS)
        files[f'{OUT}/{uid}.webp'] = (webp(one), one.size)
        files[f'{OUT}/{uid}@3x.webp'] = (webp(three), three.size)
        t3 = visible_top(three)
        meta[uid] = {
            'drop': f'drop/{name}',
            'srcBox': [int(v) for v in box],
            'w': w1,
            'h': HEIGHT_1X,
            'top': None if t3 is None else t3 // 3,
            'files': [f'{OUT}/{uid}.webp', f'{OUT}/{uid}@3x.webp'],
        }
    return files, meta


def inputs():
    out = {}
    for _, f in PIECES:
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
            print('bookcase-styles: built.json missing')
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
            print('bookcase-styles: drop folder not here; checked the files only')
        if bad:
            print('bookcase-styles: out of date:', ', '.join(bad))
            return 1
        print(f'bookcase-styles: {len(built["files"])} files up to date')
        return 0
    files, meta = build()
    os.makedirs(os.path.join(PUB, OUT), exist_ok=True)
    for rel, (b, _) in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    with open(BUILT, 'w') as fh:
        json.dump({
            'about': 'Written by tools/bookcase-styles/build.py. Do not edit: rerun it. inputs: the drop pictures and the tool; '
                     'files: each output, its size in px and sha256; pieces: each style\'s drop picture, its alpha box there '
                     '[x0, y0, x1, y1), its 1x size, its visible top in 1x px from the art\'s top edge, and its files.',
            'inputs': inputs(),
            'files': {rel: {'size': list(size), 'sha256': sha(b)} for rel, (b, size) in sorted(files.items())},
            'pieces': meta,
        }, fh, indent=1)
        fh.write('\n')
    print(f'bookcase-styles: wrote {len(files)} files')
    for uid, m in meta.items():
        print(f'  {uid}: {m["w"]} x {m["h"]}, top {m["top"]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
