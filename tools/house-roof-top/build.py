#!/usr/bin/env python3
"""
The walkable roof tops of one-floor houses (#1081, ours), cut from Grok Bot's job 16 drop of 2026-12-08
(research/art-briefs/house-roof-top-2026-12-08/drop/: A the Groddle Cottage's long strip over its middle drawn
alone, B the nine other house styles' short strips in a 3 x 3 grid). drop/model.txt says how they were made;
tools/provenance/made-sprites.json lists every file this writes.

Each style ships three pieces, as the attic under them (150 px segments): a left end (the eave, 150 px over the
house plus the part that overhangs its outer wall), a middle that repeats across any width, and a right end
(150 px, its closing feature: a chimney, a cupcake, a finial...). Every piece of a style has one scale: the
roof's body (its flat top to the foot of its beam) is the same height in every style (the Cottage's, whose
middle is one post-to-post bay of A1), so the walk line is one line whatever the style.

The middle is one stretch of the strip `P` source px wide (150 px at the style's scale), the stretch whose
ends look most alike; its last quarter hands over to the source just before its start, so its right edge runs
on into its own left edge. The left end's last quarter hands over to the same columns (it runs on into the
middle) and the right end's first quarter takes over from the middle's first columns (the middle runs on into
it). Each hand-over follows the cheapest cut through the two stretches (image quilting), feathered over 3
source px, so nothing shows half faded. The pieces are resampled from one long strip (left end, three middles,
right end) with a box per piece, so the filter sees each piece's real neighbours across every join.

Alpha under 40 is the drop's haze and goes to 0 first; alpha from 249 up is made opaque (GPT Image stops at
254). A1 is used for the Cottage, not A2: A2 is drawn about 1.35 times larger with a post on both edges, so it
repeats with a doubled post at every join.

  python3 -I tools/house-roof-top/build.py            write the files, public/js/house-roof-top-art.js and built.json
  python3 -I tools/house-roof-top/build.py --check    exit 1 when a file or an input changed
  python3 -I tools/house-roof-top/build.py --seams    the joins of the shipped pieces as JSON; exit 1 when one shows

GRODDLE_ART_BRIEFS overrides the briefs folder (default ~/Documents/glitch-audit/research/art-briefs).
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
BRIEFS = os.environ.get('GRODDLE_ART_BRIEFS') or os.path.expanduser('~/Documents/glitch-audit/research/art-briefs')
DROP = os.path.join(BRIEFS, 'house-roof-top-2026-12-08', 'drop')
OUT = 'assets/sprites/made/house-roof'
DATA = os.path.join(PUB, 'js', 'house-roof-top-art.js')
BUILT = os.path.join(HERE, 'built.json')

HAZE = 40
OPAQUE = 249
SEG = 150
SCALES = (2, 3)

# A1, the Cottage's whole strip: its posts stand 686 source px apart (259, 933, 1619, 2305.5, 2990.5): one bay
# is one 150 px segment.
COTTAGE_BAY = 686
# B's grid, in the order of the brief's attachment 3 (README "PICTURE B"), each read against the house's own
# exterior (js/home-house.js HOUSE_STYLES and its art): row 1 candy icing and a cupcake (the Frog House's
# topdeco_cupcake), weathered planks and a crooked chimney (Creepy), moss with red mushrooms and a rock (Tiny
# Hominid, roof_GrassGreenMushroom); row 2 terracotta scales and a fire stump (Firebog, its flaming branches),
# purple scales and a dormer (House of Whimsy), jade tiles and a golden finial (House of Orient); row 3
# driftwood, a tentacle cap and rope-bound posts (Shipwreck), canvas, rope and a log post (Tipi Tent), bone and a
# horn (Prehistoric Bone Dwelling).
B_ORDER = ('frog', 'creepy', 'hominid', 'firebog', 'whimsy', 'orient', 'shipwreck', 'tipi', 'bone')
STYLES = ('cottage',) + B_ORDER
# The top a foot stands on, as a percentile of the strip's top edge along its flat run: the middle (50) for
# most; the Bone Dwelling's is a row of bumps, so its feet stand on the bumps' crowns.
TOP_PERCENTILE = {'bone': 15}


def sha(b):
    return hashlib.sha256(b).hexdigest()


def load(name):
    im = np.array(Image.open(os.path.join(DROP, name)).convert('RGBA'))
    a = im[:, :, 3]
    im[a < HAZE] = 0
    a[a >= OPAQUE] = 255
    return im


def runs(idx, gap):
    """Stretches of consecutive indices, joined over gaps up to `gap`: [(start, end)] inclusive."""
    idx = list(idx)
    if not idx:
        return []
    out, s, p = [], idx[0], idx[0]
    for i in idx[1:]:
        if i - p > gap:
            out.append((s, p))
            s = i
        p = i
    out.append((s, p))
    return out


def boxes(im):
    """The strips of a drop picture: (y0, y1, x0, x1) inclusive, row by row, left to right."""
    a = im[:, :, 3] > 0
    out = []
    for y0, y1 in runs(np.nonzero(a.any(1))[0], 20):
        for x0, x1 in runs(np.nonzero(a[y0:y1 + 1].any(0))[0], 20):
            sub = a[y0:y1 + 1, x0:x1 + 1]
            ys = np.nonzero(sub.any(1))[0]
            out.append((y0 + int(ys[0]), y0 + int(ys[-1]), x0, x1))
    return out


def measure(im, box, style):
    """The strip's lines in source px: its flat top, the foot of its beam, where the flat run starts on the left
    and where the closing feature starts on the right, and that feature's top."""
    y0, y1, x0, x1 = box
    a = im[y0:y1 + 1, x0:x1 + 1, 3] >= 128
    has = a.any(0)
    top = np.where(has, a.argmax(0), 10 ** 6) + y0
    bot = np.where(has, a.shape[0] - 1 - a[::-1].argmax(0), -1) + y0
    n = x1 - x0 + 1
    mid = slice(int(n * 0.3), int(n * 0.7))
    T = int(round(np.percentile(top[mid], TOP_PERCENTILE.get(style, 50))))
    Bm = int(np.bincount(bot[mid] - y0).argmax()) + y0
    body = Bm - T
    tol = max(10, int(body * 0.06))
    # The flat run's left start: the first column from the left whose top is on the flat top and stays there
    # (three in four of the next 60 columns), so a dipping eave or a curl that rises over it is the overhang.
    flat = np.abs(top - T) <= tol
    xL = next(i for i in range(n) if flat[i] and flat[i:i + 60].mean() >= 0.75)
    # The closing feature: the rightmost stretch standing well over the flat top.
    tall = np.nonzero(top < T - int(body * 0.3))[0]
    feat = runs(tall, 15)[-1]
    xR = feat[0]
    return dict(T=T, Bm=Bm, xL=x0 + xL, xR=x0 + xR, featTop=int(top[feat[0]:feat[1] + 1].min()), L0=x0, R1=x1 + 1, yTop=y0, yBot=y1)


def premul(rgba):
    f = rgba.astype(np.float64)
    f[:, :, :3] *= f[:, :, 3:4] / 255.0
    return f


def unpremul(f):
    out = f.copy()
    a = out[:, :, 3:4]
    with np.errstate(divide='ignore', invalid='ignore'):
        out[:, :, :3] = np.where(a > 0, out[:, :, :3] * 255.0 / a, 0)
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


FEATHER = 3


def fade(a, b, n):
    """The stretch `a` handing over to `b` (both n columns wide, premultiplied): `a` at the first column, `b` at the
    last, the hand-over along the cheapest top-to-bottom cut through where they differ least (image quilting:
    each row's cut is within a column of the row above's), feathered over a few px. Nothing is cross-faded
    whole, so a mushroom or a bump on one side and not the other is kept or left out, never half seen."""
    err = ((a - b) ** 2).sum(2)
    H = err.shape[0]
    lo, hi = 1, n - 2
    big = 1e18
    cost = np.full((H, n), big)
    cost[0, lo:hi + 1] = err[0, lo:hi + 1]
    for y in range(1, H):
        prev = cost[y - 1]
        best = np.minimum(prev, np.minimum(np.r_[big, prev[:-1]], np.r_[prev[1:], big]))
        cost[y, lo:hi + 1] = err[y, lo:hi + 1] + best[lo:hi + 1]
    path = np.empty(H, dtype=int)
    path[-1] = lo + int(np.argmin(cost[-1, lo:hi + 1]))
    for y in range(H - 2, -1, -1):
        x = path[y + 1]
        c = [(cost[y, j], j) for j in (x - 1, x, x + 1) if lo <= j <= hi]
        path[y] = min(c)[1]
    xs = np.arange(n)[None, :]
    w = np.clip((xs - path[:, None]) / FEATHER + 0.5, 0, 1)[:, :, None]
    return a * (1 - w) + b * w


def diff(src, x0, x1, w):
    return float(np.abs(src[:, x0:x0 + w] - src[:, x1:x1 + w]).mean())


def cut(im, m0, style):
    """The style's three pieces at each scale, and its numbers in 1x px."""
    if style == 'cottage':
        P = COTTAGE_BAY
    else:
        P = int(round(SEG * (m0['Bm'] - m0['T']) / BODY))
    s = SEG / P
    ov = P // 4
    pad = 8
    ys, ye = m0['yTop'] - pad, m0['yBot'] + 1 + pad
    src = premul(im[ys:ye])
    L0, R1, xL, xR = m0['L0'], m0['R1'], m0['xL'], m0['xR']
    cL = xL + P
    k = R1 - P
    # The middle: the stretch [m, m + P) of the flat run, its ends and both joins as alike as the strip has.
    lo, hi = max(xL + ov, cL - P + ov), xR - P - 8
    assert hi > lo, (style, lo, hi)
    # Every join shows the columns m - 1 | m side by side: a calm pair there (4x weight) keeps the joins from
    # landing on a hard edge of the art.
    best = min(range(lo, hi + 1, 4), key=lambda m: diff(src, m + P - ov, m - ov, ov) + diff(src, cL - ov, m - ov, ov) + diff(src, k, m, ov)
               + 4 * diff(src, m - 1, m, 1))
    m = best
    midf = src[:, m:m + P].copy()
    midf[:, P - ov:] = fade(src[:, m + P - ov:m + P], src[:, m - ov:m], ov)
    left = src[:, L0:cL].copy()
    left[:, -ov:] = fade(src[:, cL - ov:cL], src[:, m - ov:m], ov)
    right = src[:, k:R1].copy()
    right[:, :ov] = fade(src[:, m:m + ov], src[:, k:k + ov], ov)
    strip = Image.fromarray(unpremul(np.concatenate([left, midf, midf, midf, right], axis=1)), 'RGBA')
    # Rows: the flat top lands on a whole pixel at 1x.
    surface = int(np.ceil((m0['T'] - m0['yTop']) * s))
    by0 = (m0['T'] - ys) - surface / s
    H = int(np.ceil((ye - pad - ys - by0) * s))
    by1 = by0 + H / s
    over = int(np.floor((xL - L0) * s))
    bx = (xL - L0) - over / s
    c = cL - L0
    spans = {'left': (bx, c, over + SEG), 'mid': (c + P, c + 2 * P, SEG), 'right': (c + 3 * P, c + 3 * P + (R1 - k), SEG)}
    imgs = {}
    for part, (a0, a1, w) in spans.items():
        for sc in SCALES:
            imgs[(part, sc)] = strip.resize((w * sc, H * sc), Image.LANCZOS, box=(a0, by0, a1, by1))
    nums = {
        'scale': round(s, 5), 'bay': P, 'h': H, 'overhang': over, 'surface': surface,
        'body': round((m0['Bm'] - m0['T']) * s, 2),
        # The closing feature, in the right piece: its left face (px from the piece's left) and its top (px from the piece's top).
        'feature': {'x': int(round((xR - k) * s)), 'top': int(round((m0['featTop'] - ys - by0) * s))},
        'source': {**{key: int(v) for key, v in m0.items()}, 'mid': m, 'fade': ov},
        'seams': {'mid': round(diff(src, m + P - ov, m - ov, ov), 2)},
    }
    return imgs, nums


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def build():
    global BODY
    a = load('A-cottage-roof.png')
    b = load('B-style-roofs.png')
    a_boxes = boxes(a)
    b_boxes = boxes(b)
    assert len(a_boxes) == 2 and len(b_boxes) == 9, (a_boxes, b_boxes)
    found = {'cottage': (a, measure(a, a_boxes[0], 'cottage'))}
    found.update({st: (b, measure(b, bx, st)) for st, bx in zip(B_ORDER, b_boxes)})
    cm = found['cottage'][1]
    BODY = (cm['Bm'] - cm['T']) * SEG / COTTAGE_BAY
    files, meta = {}, {}
    for st in STYLES:
        im, m0 = found[st]
        imgs, nums = cut(im, m0, st)
        for (part, sc), img in sorted(imgs.items()):
            rel = f'{OUT}/{st}_{part}@{sc}x.webp'
            files[rel] = (webp(img), img.size)
        meta[st] = nums
    return files, meta


def inputs():
    out = {}
    for f in ('A-cottage-roof.png', 'B-style-roofs.png', 'model.txt'):
        with open(os.path.join(DROP, f), 'rb') as fh:
            out[f] = sha(fh.read())
    with open(__file__, 'rb') as fh:
        out['tool'] = sha(fh.read())
    return out


def data_module(meta):
    rows = {st: {k: meta[st][k] for k in ('h', 'overhang', 'surface', 'body', 'feature')} for st in STYLES}
    return ('/**\n * Written by tools/house-roof-top/build.py from Grok Bot\'s job 16 (2026-12-08). Do not edit: rerun it.\n'
            ' * Each house style\'s roof top in 1x px: h the pieces\' height, overhang how far the left piece reaches past the\n'
            ' * house\'s outer wall (it is 150 + overhang wide; the middle and the right piece are 150), surface the flat top\'s\n'
            ' * depth in the pieces, body the flat top to the beam\'s foot, feature the right piece\'s closing feature (x its\n'
            ' * left face, top its top). Pieces: ' + OUT + '/<style>_<left|mid|right>@2x|@3x.webp.\n */\n'
            f'export const ROOF_TOP_DIR = \'{OUT}/\';\n'
            f'export const ROOF_TOP_ART = Object.freeze({json.dumps(rows, separators=(",", ":"))});\n')


def seams():
    """The joins of the shipped pieces at each scale: the mean premultiplied difference across the join (left end
    to middle, middle to middle, middle to right end) beside the middle's own column-to-column differences, and
    the top edge's step there beside the middle's own steps. A join is clean when it differs no more than the 95th
    percentile of the middle's own neighbouring columns and its top steps no more than the middle's biggest step."""
    out, bad = {}, []
    for st in STYLES:
        for sc in SCALES:
            got = {p: premul(np.array(Image.open(os.path.join(PUB, f'{OUT}/{st}_{p}@{sc}x.webp')).convert('RGBA'))) for p in ('left', 'mid', 'right')}
            mid = got['mid']
            inner = np.abs(np.diff(mid, axis=1)).mean(axis=(0, 2))
            tops = np.where((mid[:, :, 3] >= 128).any(0), (mid[:, :, 3] >= 128).argmax(0), -1)
            step = int(np.abs(np.diff(tops)).max())
            limit = float(np.percentile(inner, 95))
            row = {'limit': round(limit, 2), 'topStep': step}
            for name, a, b in (('left|mid', got['left'], mid), ('mid|mid', mid, mid), ('mid|right', mid, got['right'])):
                d = float(np.abs(b[:, 0] - a[:, -1]).mean())
                ta = int((a[:, -1, 3] >= 128).argmax())
                tb = int((b[:, 0, 3] >= 128).argmax())
                row[name] = {'diff': round(d, 2), 'top': abs(ta - tb)}
                if d > limit or abs(ta - tb) > step:
                    bad.append(f'{st}@{sc}x {name}')
            out[f'{st}@{sc}x'] = row
    return out, bad


def main():
    if '--seams' in sys.argv:
        out, bad = seams()
        print(json.dumps({'joins': out, 'bad': bad}, indent=1))
        return 1 if bad else 0
    if '--check' in sys.argv:
        try:
            built = json.load(open(BUILT))
        except FileNotFoundError:
            print('house-roof-top: built.json missing')
            return 1
        bad = [rel for rel, row in built['files'].items()
               if not os.path.exists(os.path.join(PUB, rel)) or sha(open(os.path.join(PUB, rel), 'rb').read()) != row['sha256']]
        if not os.path.exists(DATA) or sha(open(DATA, 'rb').read()) != built.get('data'):
            bad.append('public/js/house-roof-top-art.js')
        if os.path.isdir(DROP):
            bad += [f'input {k}' for k, v in inputs().items() if built['inputs'].get(k) != v]
        else:
            print('house-roof-top: drop folder not here; checked the files only')
        if bad:
            print('house-roof-top: out of date:', ', '.join(bad))
            return 1
        print(f'house-roof-top: {len(built["files"])} files up to date')
        return 0
    files, meta = build()
    os.makedirs(os.path.join(PUB, OUT), exist_ok=True)
    for rel, (b, _) in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    data = data_module(meta).encode()
    with open(DATA, 'wb') as fh:
        fh.write(data)
    with open(BUILT, 'w') as fh:
        json.dump({
            'about': 'Written by tools/house-roof-top/build.py. Do not edit: rerun it. inputs: the drop pictures, model.txt and the '
                     'tool; files: each output, its size in px and sha256; data: public/js/house-roof-top-art.js\'s sha256; styles: each '
                     'style\'s numbers in 1x px and the source px they were cut at (seams.mid: the mean premultiplied difference of '
                     'the two stretches its fade joins, 0-255).',
            'inputs': inputs(),
            'files': {rel: {'size': list(size), 'sha256': sha(b)} for rel, (b, size) in sorted(files.items())},
            'data': sha(data),
            'styles': meta,
        }, fh, indent=1)
        fh.write('\n')
    print(f'house-roof-top: wrote {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
