"""The Fire Egg's flicker (ours, Austin 2026-12-28): a loop made from its own still.

    python3 -I tools/furniture-anim/fire-egg.py            the atlases
    python3 -I tools/furniture-anim/fire-egg.py --look F   also a strip of frames on a wall colour, to look at

The Fire Egg (furniture_roomdeco 9324, the Testers' Lab) is Tiny Speck's own unused style, CC0
(glitch-items furniture_roomdeco_fire_egg.swf). Its SWF holds one frame, where its sister the Firebog Fire Bowl
(furniture_tabledeco 358) burns over 15: Tiny Speck never got to its flicker. Here the still's own flames lean and
lick: each pixel over the petals is moved a little, more towards the tips, by waves that close over the loop.
Nothing is drawn that is not in the still, and the bowl, the petals and the plate stay as they are.

Read by public/js/furniture-anim-made.js (its numbers are checked by tests/fire-egg.test.js).
"""
import math, os, subprocess, sys, tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '../../public'))
STILL = os.path.join(PUBLIC, 'assets/sprites/furniture/lab/lab_deco_fire_egg@3x.webp')
OUT = os.path.join(PUBLIC, 'assets/sprites/furniture/anim/furniture_roomdeco')
ZOOM = 3
BAND = (6, 0, 68, 55)  # x, y, w, h at 1x: the flames, down to the petals' tips
FRAMES = 24
COLS = 6
SWAY = 9.0  # the most a tip moves sideways, px at 3x
DIP = 10.0  # the most a tip drops, px at 3x (never up: the still's tips are at its top edge)


def frame(still, t):
    """The band at time t (0..1): the still sampled where each pixel came from."""
    bx, by, bw, bh = (v * ZOOM for v in BAND)
    ys, xs = np.mgrid[by:by + bh, bx:bx + bw].astype(float)
    k = np.clip((by + bh - ys) / bh, 0, 1)  # 0 at the petals, 1 at the tips
    w = 2 * math.pi
    lean = np.sin(w * (t - 0.8 * k) + xs / 34) + 0.45 * np.sin(w * (2 * t - 1.3 * k) - xs / 17)
    dip = 0.5 + 0.5 * np.sin(w * (t + 0.1) + xs / 21) * 0.6 + 0.2 * np.sin(w * 3 * t + xs / 11)
    sx = xs - SWAY / 1.45 * k ** 1.4 * lean
    sy = ys - DIP * k ** 1.6 * np.clip(dip, 0, 1)
    # Above the still there is nothing.
    out = sample(still, sx, sy)
    return out


def sample(a, x, y):
    """Bilinear, premultiplied, clear outside."""
    H, W = a.shape[:2]
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)))
    x = np.clip(x + 1, 0, W + 0.999)
    y = np.clip(y + 1, 0, H + 0.999)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    x1, y1 = np.minimum(x0 + 1, W + 1), np.minimum(y0 + 1, H + 1)
    return (p[y0, x0] * (1 - fx) + p[y0, x1] * fx) * (1 - fy) + (p[y1, x0] * (1 - fx) + p[y1, x1] * fx) * fy


def image(pre):
    a = pre[..., 3:4]
    rgb = np.where(a > 0, pre[..., :3] / np.maximum(a, 1e-6) * 255, 0)
    return Image.fromarray(np.clip(np.concatenate([rgb, a], axis=2) + 0.5, 0, 255).astype(np.uint8), 'RGBA')


def main():
    s = np.asarray(Image.open(STILL).convert('RGBA')).astype(float)
    pre = np.concatenate([s[..., :3] * s[..., 3:4] / 255, s[..., 3:4]], axis=2)
    cells = [image(frame(pre, i / FRAMES)) for i in range(FRAMES)]
    cw, ch = BAND[2] * ZOOM, BAND[3] * ZOOM
    rows = -(-FRAMES // COLS)
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        for scale in (3, 2, 1):
            w, h = BAND[2] * scale, BAND[3] * scale
            atlas = Image.new('RGBA', (COLS * w, rows * h))
            for i, c in enumerate(cells):
                if scale != ZOOM:
                    c = c.convert('RGBa').resize((w, h), Image.BOX).convert('RGBA')
                atlas.paste(c, ((i % COLS) * w, (i // COLS) * h))
            tmp = os.path.join(work, 'a.png')
            atlas.save(tmp)
            dst = os.path.join(OUT, '9324.webp' if scale == 1 else f'9324@{scale}x.webp')
            subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv', '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst], check=True)
            print(os.path.relpath(dst, PUBLIC), atlas.size, os.path.getsize(dst))
    if '--look' in sys.argv:
        o = Image.new('RGBA', (260 * 6, 310 * 2), (90, 140, 125, 255))
        base = Image.open(STILL).convert('RGBA')
        for n, i in enumerate(range(0, FRAMES, 2)):
            im = base.copy()
            im.paste(cells[i], (BAND[0] * ZOOM, BAND[1] * ZOOM))
            o.alpha_composite(im, ((n % 6) * 260 + 5, (n // 6) * 310 + 5))
        o.save(sys.argv[sys.argv.index('--look') + 1])


main()
