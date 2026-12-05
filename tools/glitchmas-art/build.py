#!/usr/bin/env python3
"""
The Glitchmas Tree's art (ours, G1375 slice 1): the town pine's string-light bulbs (five colours,
off and on) and its star topper (off and lit), cut from Grok Bot's 2026-12-03 drop, and the
fallback set from Tiny Speck's own CC0 art (the felt star cut from tree_xmas; the bulbs are the
groddle decos gz_ai_rg_bulb_off/lit, used as they are, so nothing is written for them).

Drop: research/art-briefs/glitchmas-tree-2026-12-04/drop/ (B-bulbs.png; A ornaments and D the
String of Lights icon wait for slice 2/3), pack 2's research/art-briefs/glitchmas-tree-pack2-2026-12-05/drop/
(E-garlands.png the three tinsel swags, F-stand.png the tree's stand, G-site.png the empty site,
C2-star.png the star off and lit, replacing pack 1's C; H-badge.png the Tree Lighter badge's centre
picture), and Tiny Speck's red ornament_xmas (CC0) for the trimmed tree. Each piece is cut by its alpha (GPT Image's alpha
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
PACK2 = os.environ.get('GRODDLE_GLITCHMAS_PACK2') or os.path.join(
    os.path.expanduser('~/Documents/glitch-audit/research/art-briefs/glitchmas-tree-pack2-2026-12-05'))
DROP2 = os.path.join(PACK2, 'drop')
FELT_STAR = os.path.join(BRIEF, 'ref', 'felt-star-from-tree_xmas@8x-cc0.webp')
# Tiny Speck's ornament_xmas (glitch-items misc/ornament_xmas, CC0; rendered at 4x by the 12-04 mockup's FFDec export).
ORNAMENT = os.path.join(BRIEF, 'ref', 'ornament_xmas@4x-cc0.png')
OUT = 'assets/sprites/made/glitchmas'
BUILT = os.path.join(HERE, 'built.json')

COLOURS = ['gold', 'red', 'green', 'ice', 'pink']
# Canvas sizes at 1x (the 3x file is three times): the body box inside, and the anchor.
BULB = dict(w=30, h=36, body_h=18, top=9)  # socket top at (15, 9); body 18 tall (brief: 12 x 18)
STAR = dict(w=100, h=96, body_w=70, body_h=66)  # body centred, collar foot at the body box's bottom
# Pack 2's widths at 1x (the README's at a 440 px pine, times 264 / 440 for the game's pine): the
# swags E1 to E3, the stand F, the site G. Each is trimmed to its picture (no fixed canvas).
TINSEL_W = [90, 144, 207]
STAND_W = 180
SITE_W = 240
BADGE_BOX = 396  # the badge's centre picture fits this square, as Pot Luck's (tools/badge-art)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def opaque(a):
    """GPT Image's alpha tops out at 254: lift 249 and up to 255."""
    a = a.copy()
    a[a >= 249] = 255
    return a


def load(name, drop=None):
    im = np.array(Image.open(os.path.join(drop or DROP, name)).convert('RGBA'))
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
    a = load('C2-star.png', DROP2)  # pack 2's C2: the off star has no glow of its own
    boxes = bodies(a[:, :, 3])
    assert len(boxes) == 2, boxes
    out = {}
    cw, ch = STAR['w'] * 3, STAR['h'] * 3
    for state, (x0, y0, x1, y1), fade in (('off', boxes[0], 0), ('lit', boxes[1], 30)):
        s = min(STAR['body_w'] * 3 / (x1 - x0 + 1), STAR['body_h'] * 3 / (y1 - y0 + 1))
        src = a.copy()
        m = np.zeros(src.shape[:2], bool)
        if state == 'off':
            m[max(0, y0 - 24):y1 + 25, max(0, x0 - 24):x1 + 25] = True  # the star and its collar, nothing of the lit one's halo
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


def components(a, th=10, step=8, min_cells=60):
    """The pictures in a drop, each a full-size mask: alpha above th, joined 8-way on a 1/step grid
    (so a soft halo stays with its piece); top to bottom, then left to right."""
    h, w = a.shape
    H, W = -(-h // step), -(-w // step)
    pad = np.zeros((H * step, W * step), a.dtype)
    pad[:h, :w] = a
    small = pad.reshape(H, step, W, step).max(axis=(1, 3)) > th
    lab = np.zeros((H, W), np.int32)
    found = []
    for y0, x0 in zip(*np.nonzero(small)):
        if lab[y0, x0]:
            continue
        k = len(found) + 1
        lab[y0, x0] = k
        stack, cells = [(y0, x0)], []
        while stack:
            y, x = stack.pop()
            cells.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and small[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = k
                        stack.append((yy, xx))
        found.append((k, cells))
    out = []
    for k, cells in found:
        if len(cells) < min_cells:
            continue
        big = np.kron((lab == k).astype(np.uint8), np.ones((step, step), np.uint8))[:h, :w].astype(bool)
        ys, xs = np.nonzero(big & (a > 200))
        out.append((ys.min(), xs.min(), big))
    out.sort(key=lambda t: (t[0] // 200, t[1]))
    return [m for _, _, m in out]


def fit(src, mask, width, cut=0, ramp=40):
    """One picture cut out by its mask, trimmed to its alpha and scaled to `width` px; cut: alpha
    under it goes (a soft halo), ramping to opaque over `ramp`."""
    a = src.copy()
    a[~mask] = 0
    if cut:
        al = a[:, :, 3].astype(float)
        a[:, :, 3] = (np.clip((al - cut) / ramp, 0, 1) * 255).astype(np.uint8)
    img = Image.fromarray(a)
    img = img.crop(img.getbbox())
    k = width / img.width
    return img.resize((width, max(1, round(img.height * k))), Image.LANCZOS)


def pack2():
    """Pack 2: the swags (E1 to E3, their gold halo cut so the edge stays crisp on the dark pine),
    the stand (F) and the empty site (G), each at 3x its 1x width; the badge's centre picture (H)."""
    out = {}
    e = load('E-garlands.png', DROP2)
    swags = components(e[:, :, 3])
    assert len(swags) == 3, len(swags)
    for i, m in enumerate(swags):
        out[f'xmas_tinsel_{i + 1}'] = fit(e, m, TINSEL_W[i] * 3, cut=100)
    for name, file, w in (('xmas_tree_stand', 'F-stand.png', STAND_W), ('xmas_tree_site', 'G-site.png', SITE_W)):
        a = load(file, DROP2)
        parts = components(a[:, :, 3])
        m = np.zeros(a.shape[:2], bool)
        for p in parts:
            m |= p
        out[name] = fit(a, m, w * 3, cut=60)
    h = load('H-badge.png', DROP2)
    h[h[:, :, 3] < 8] = 0  # its faint alpha noise off the picture
    img = Image.fromarray(h)
    img = img.crop(img.getbbox())
    k = BADGE_BOX / max(img.size)
    out['badge-tree-lighter'] = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    return out


def build():
    pieces = {}
    pieces.update(ornament())
    pieces.update(bulbs())
    pieces.update(stars())
    pieces.update(felt_star())
    pieces.update(pack2())
    files = {}
    for name, img3 in sorted(pieces.items()):
        # The @3x file only: the game loads it at its 1x logical size (textures.js resolutionOfUrl);
        # the badge's centre picture keeps its name (tools/badge-art reads it at its own size).
        files[f'{OUT}/{name}.webp' if name.startswith('badge-') else f'{OUT}/{name}@3x.webp'] = webp(img3)
    return files


def inputs():
    out = {}
    for f in ('drop/B-bulbs.png', 'ref/felt-star-from-tree_xmas@8x-cc0.webp', 'ref/ornament_xmas@4x-cc0.png'):
        with open(os.path.join(BRIEF, f), 'rb') as fh:
            out[f] = sha(fh.read())
    for f in ('E-garlands.png', 'F-stand.png', 'G-site.png', 'C2-star.png', 'H-badge.png'):
        with open(os.path.join(DROP2, f), 'rb') as fh:
            out[f'pack2/{f}'] = sha(fh.read())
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
        if os.path.isdir(DROP) and os.path.isdir(DROP2):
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
