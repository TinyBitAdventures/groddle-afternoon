#!/usr/bin/env python3
"""
The Glitchmas Tree's art (ours, G1375 slice 1): the town pine's string-light bulbs (five colours,
off and on) and its star topper (off and lit), cut from Grok Bot's 2026-12-03 drop, and the
fallback set from Tiny Speck's own CC0 art (the felt star cut from tree_xmas; the bulbs are the
groddle decos gz_ai_rg_bulb_off/lit, used as they are, so nothing is written for them).

Drop: research/art-briefs/glitchmas-tree-2026-12-04/drop/ (B-bulbs.png, C-star.png; A ornaments and
D the String of Lights icon wait for slice 2/3), and Tiny Speck's red ornament_xmas (CC0) for the trimmed tree. Each piece is cut by its alpha (GPT Image's alpha
stops at 254: anything from 249 up is made fully opaque), placed on a fixed canvas so the off and
on pictures swap without moving (the bulb's socket top, the star's collar foot are the anchors the
game uses: js/glitchmas-tree.js TREE_ART), drawn at 3x, lossless WebP (the game loads the @3x file at 1x size).

  python3 -I tools/glitchmas-art/build.py            write the files and built.json
  python3 -I tools/glitchmas-art/build.py --check    exit 1 when a file or an input changed

GRODDLE_GLITCHMAS_DROP overrides the drop folder (default beside the game: ../research/...).
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUB = os.path.join(ROOT, 'public')
BRIEF = os.environ.get('GRODDLE_GLITCHMAS_DROP') or os.path.join(
    os.path.expanduser('~/Documents/glitch-audit/research/art-briefs/glitchmas-tree-2026-12-04'))
DROP = os.path.join(BRIEF, 'drop')
FELT_STAR = os.path.join(BRIEF, 'ref', 'felt-star-from-tree_xmas@8x-cc0.webp')
# Tiny Speck's ornament_xmas (glitch-items misc/ornament_xmas, CC0; rendered at 4x by the 12-04 mockup's FFDec export).
ORNAMENT = os.path.join(BRIEF, 'ref', 'ornament_xmas@4x-cc0.png')
OUT = 'assets/sprites/made/glitchmas'
BUILT = os.path.join(HERE, 'built.json')

COLOURS = ['gold', 'red', 'green', 'ice', 'pink']
# Canvas sizes at 1x (the 3x file is three times): the body box inside, and the anchor.
BULB = dict(w=30, h=36, body_h=18, top=9)  # socket top at (15, 9); body 18 tall (brief: 12 x 18)
STAR = dict(w=100, h=96, body_w=70, body_h=66)  # body centred, collar foot at the body box's bottom


def sha(b):
    return hashlib.sha256(b).hexdigest()


def opaque(a):
    """GPT Image's alpha tops out at 254: lift 249 and up to 255."""
    a = a.copy()
    a[a >= 249] = 255
    return a


def load(name):
    im = np.array(Image.open(os.path.join(DROP, name)).convert('RGBA'))
    im[:, :, 3] = opaque(im[:, :, 3])
    return im


def runs(v):
    out, s = [], None
    for i, b in enumerate(v):
        if b and s is None:
            s = i
        if not b and s is not None:
            out.append((s, i - 1))
            s = None
    if s is not None:
        out.append((s, len(v) - 1))
    return out


def bodies(a, th=200):
    """The solid pieces' boxes, left to right, top to bottom: [(x0, y0, x1, y1)] (inclusive)."""
    m = a > th
    boxes = []
    for (y0, y1) in runs(m.any(1)):
        band = m[y0:y1 + 1]
        for (x0, x1) in runs(band.any(0)):
            ys = np.where(band[:, x0:x1 + 1].any(1))[0]
            boxes.append((x0, y0 + ys.min(), x1, y0 + ys.max()))
    return boxes


def place(src, scale, cw, ch, ax, ay, bx, by, fade=0):
    """src (H, W, 4) uint8 scaled by `scale` onto a cw x ch canvas so the source point (bx, by) lands
    on (ax, ay); returns an RGBA Image. fade: soften the canvas edge over that many px (lit halos)."""
    img = Image.fromarray(src)
    W, H = img.size
    big = img.resize((max(1, round(W * scale)), max(1, round(H * scale))), Image.LANCZOS)
    ox, oy = round(ax - bx * scale), round(ay - by * scale)
    canvas = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    canvas.paste(big, (ox, oy))
    if fade:
        a = np.array(canvas)
        yy, xx = np.mgrid[0:ch, 0:cw]
        d = np.minimum.reduce([xx, yy, cw - 1 - xx, ch - 1 - yy]).astype(float)
        k = np.clip(d / fade, 0, 1)
        a[:, :, 3] = (a[:, :, 3] * k).astype(np.uint8)
        canvas = Image.fromarray(a)
    return canvas


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def bulbs():
    a = load('B-bulbs.png')
    boxes = bodies(a[:, :, 3])
    lit, off = boxes[:5], boxes[5:10]
    assert len(boxes) == 10, boxes
    out = {}
    cw, ch = BULB['w'] * 3, BULB['h'] * 3
    for i, c in enumerate(COLOURS):
        for state, (x0, y0, x1, y1), fade in (('on', lit[i], 18), ('off', off[i], 0)):
            # The off picture is the body alone (it carries no halo: alpha falls from 251 to 3 in one
            # px); the lit one keeps its halo around the same body box.
            s = (BULB['body_h'] * 3) / (y1 - y0 + 1)
            src = a.copy()
            if state == 'off':
                # only this bulb's own cell
                m = np.zeros(src.shape[:2], bool)
                m[y0:y1 + 1, x0:x1 + 1] = True
                src[~m] = 0
            else:
                # Its own halo only: alpha fades to nothing 55 source px out from its body box, so
                # the next bulb (73 px away) never shows at the edge.
                yy, xx = np.mgrid[0:src.shape[0], 0:src.shape[1]]
                dx = np.maximum(np.maximum(x0 - xx, xx - x1), 0)
                dy = np.maximum(np.maximum(y0 - yy, yy - y1), 0)
                k = np.clip(1 - np.hypot(dx, dy) / 55.0, 0, 1)
                src[:, :, 3] = (src[:, :, 3] * k).astype(np.uint8)
            img = place(src, s, cw, ch, cw / 2, BULB['top'] * 3, (x0 + x1 + 1) / 2, y0, fade)
            out[f'xmas_bulb_{c}_{state}'] = img
    return out


def stars():
    a = load('C-star.png')
    boxes = bodies(a[:, :, 3])
    assert len(boxes) == 2, boxes
    out = {}
    cw, ch = STAR['w'] * 3, STAR['h'] * 3
    for state, (x0, y0, x1, y1), fade in (('off', boxes[0], 0), ('lit', boxes[1], 30)):
        s = min(STAR['body_w'] * 3 / (x1 - x0 + 1), STAR['body_h'] * 3 / (y1 - y0 + 1))
        src = a.copy()
        m = np.zeros(src.shape[:2], bool)
        if state == 'off':
            m[y0:y1 + 1, x0:x1 + 1] = True
            # Its baked glow (pack 2 asks C2 for a star with none): only the solid star and collar stay.
            a3 = src[:, :, 3].astype(float)
            src[:, :, 3] = (np.clip((a3 - 170) / 70.0, 0, 1) * 255).astype(np.uint8)
        else:
            m[:, (boxes[0][2] + boxes[1][0]) // 2:] = True
        src[~m] = 0
        foot = ch / 2 + STAR['body_h'] * 3 / 2  # the collar's foot: the body box's bottom middle
        img = place(src, s, cw, ch, cw / 2, foot, (x0 + x1 + 1) / 2, y1 + 1, fade)
        out[f'xmas_star_topper_{state}'] = img
    return out


def felt_star():
    """The fallback star: Tiny Speck's stitched star from tree_xmas (CC0), and a lit copy with a
    soft gold halo drawn from its own shape (ours)."""
    src = Image.open(FELT_STAR).convert('RGBA')
    x0, y0, x1, y1 = src.getbbox()
    a = np.array(src)
    cw, ch = STAR['w'] * 3, STAR['h'] * 3
    s = min(STAR['body_w'] * 3 / (x1 - x0), STAR['body_h'] * 3 / (y1 - y0))
    foot = ch / 2 + STAR['body_h'] * 3 / 2
    off = place(a, s, cw, ch, cw / 2, foot, (x0 + x1) / 2, y1, 0)
    halo = Image.new('RGBA', off.size, (248, 232, 72, 0))
    alpha = off.getchannel('A').filter(ImageFilter.GaussianBlur(18))
    halo.putalpha(alpha.point(lambda v: min(255, int(v * 1.3))))
    lit = Image.alpha_composite(halo, off)
    # brighten the star itself a little (pale centre, as a lit star reads)
    l = np.array(lit).astype(float)
    body = np.array(off)[:, :, 3] > 0
    l[body, :3] = l[body, :3] * 0.7 + 255 * 0.3
    return {'xmas_star_felt_off': off, 'xmas_star_felt_lit': Image.fromarray(l.clip(0, 255).astype(np.uint8))}


def ornament():
    """Tiny Speck's red ornament (CC0) at its own 35 x 52 (105 x 156 at 3x): the trimmed tree's (phase 2)."""
    src = Image.open(ORNAMENT).convert('RGBA')
    src = src.crop(src.getbbox())
    k = min(105 / src.width, 156 / src.height)
    big = src.resize((round(src.width * k), round(src.height * k)), Image.LANCZOS)
    canvas = Image.new('RGBA', (105, 156), (0, 0, 0, 0))
    canvas.paste(big, ((105 - big.width) // 2, 0))
    return {'ornament_xmas': canvas}


def build():
    pieces = {}
    pieces.update(ornament())
    pieces.update(bulbs())
    pieces.update(stars())
    pieces.update(felt_star())
    files = {}
    for name, img3 in sorted(pieces.items()):
        # The @3x file only: the game loads it at its 1x logical size (textures.js resolutionOfUrl).
        files[f'{OUT}/{name}@3x.webp'] = webp(img3)
    return files


def inputs():
    out = {}
    for f in ('drop/B-bulbs.png', 'drop/C-star.png', 'ref/felt-star-from-tree_xmas@8x-cc0.webp', 'ref/ornament_xmas@4x-cc0.png'):
        with open(os.path.join(BRIEF, f), 'rb') as fh:
            out[f] = sha(fh.read())
    with open(__file__, 'rb') as fh:
        out['tool'] = sha(fh.read())
    return out


def main():
    check = '--check' in sys.argv
    if check:
        try:
            built = json.load(open(BUILT))
        except FileNotFoundError:
            print('glitchmas-art: built.json missing')
            return 1
        bad = []
        for rel, h in built['files'].items():
            p = os.path.join(PUB, rel)
            if not os.path.exists(p) or sha(open(p, 'rb').read()) != h:
                bad.append(rel)
        if os.path.isdir(DROP):
            for k, v in inputs().items():
                if built['inputs'].get(k) != v:
                    bad.append(f'input {k}')
        else:
            print('glitchmas-art: drop folder not here; checked the files only')
        if bad:
            print('glitchmas-art: out of date:', ', '.join(bad))
            return 1
        print(f'glitchmas-art: {len(built["files"])} files up to date')
        return 0
    files = build()
    os.makedirs(os.path.join(PUB, OUT), exist_ok=True)
    for rel, b in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    json.dump({
        'about': 'Written by tools/glitchmas-art/build.py (G1375). Do not edit: rerun it. inputs: the drop pictures, the felt star and the tool; files: each output and its sha256.',
        'inputs': inputs(),
        'files': {rel: sha(b) for rel, b in sorted(files.items())},
    }, open(BUILT, 'w'), indent=1)
    open(BUILT, 'a').write('\n')
    print(f'glitchmas-art: wrote {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
