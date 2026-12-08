#!/usr/bin/env python3
"""
Homes at night (ours): where each light source's light comes from and its colour, read from the art.

Reads a JSON list of candidates on stdin (tools/home-night/build.mjs writes it) and prints one JSON
result per candidate: the glow's centre as a fraction of the frame a room draws (the lit frame where a
lamp has one, else the piece's art) and its colour.

- A lamp with a lit frame (art.lit, #1060): the light is what the lit frame adds over the unlit art
  laid in its place (lit.x, lit.y, lit.scale): every pixel's gain in brightness weights its colour and
  position, so the Red Fringe Floor Lamp's pink shade lights pink and a white halo stays white.
- Any other piece: its brightest pixels (the top tenth by value), weighted by brightness and colour.
- A colour with little colour in it (saturation under 0.14) takes the kind's own: warm for a lamp or a
  fire, the light the art paints for a screen. Every colour is lifted to full brightness and mixed a
  sixth toward white, so the light tints the room and never paints it.

With --night <window art> <out> it also paints a window's night glass (tools/home-night/build.mjs): the
glass (light, grey, opaque pixels) filled with a night sky and a few stars, the frame left clear.
"""
import json
import sys
import colorsys
import random
from PIL import Image, ImageFilter

PUBLIC = sys.argv[sys.argv.index('--public') + 1] if '--public' in sys.argv else 'public'

WARM = (255, 206, 150)
FIRE = (255, 150, 72)
MOON = (170, 196, 255)


def load(path):
    """The art at 3x where it exists, and the factor from its pixels to 1x."""
    p = path if '@3x' in path else path.replace('.webp', '@3x.webp')
    try:
        return Image.open(f'{PUBLIC}/{p}').convert('RGBA'), 3
    except FileNotFoundError:
        return Image.open(f'{PUBLIC}/{path}').convert('RGBA'), 1


def weighted(pixels, weights, w, h):
    tw = sx = sy = 0.0
    cr = cg = cb = 0.0
    for i, wt in enumerate(weights):
        if wt <= 0:
            continue
        r, g, b, a = pixels[i]
        x, y = i % w, i // w
        tw += wt
        sx += x * wt
        sy += y * wt
        cr += r * wt
        cg += g * wt
        cb += b * wt
    if tw <= 0:
        return None
    return (sx / tw / w, sy / tw / h, (cr / tw, cg / tw, cb / tw), tw)


def luma(r, g, b):
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def lit_gain(c):
    """Centre and colour from what the lit frame adds over the unlit art (both at 3x)."""
    lit, k = load(c['lit']['path'])
    unlit, ku = load(c['art']['path'])
    scale = float(c['lit'].get('scale') or 1)
    # The unlit art in the lit frame's pixels: its top-left at (-lit.x, -lit.y) 1x px, `scale` larger.
    uw, uh = round(c['art']['w'] * scale * k), round(c['art']['h'] * scale * k)
    under = Image.new('RGBA', lit.size, (0, 0, 0, 0))
    under.alpha_composite(unlit.resize((uw, uh), Image.LANCZOS), (round(-c['lit']['x'] * k), round(-c['lit']['y'] * k)))
    small = (max(1, lit.width // 3), max(1, lit.height // 3))
    lp = list(lit.resize(small, Image.BILINEAR).getdata())
    up = list(under.resize(small, Image.BILINEAR).getdata())
    weights = []
    for (r, g, b, a), (r2, g2, b2, a2) in zip(lp, up):
        gain = luma(r, g, b) * a / 255 - luma(r2, g2, b2) * a2 / 255
        weights.append(max(0.0, gain) ** 1.5)
    return weighted(lp, weights, small[0], small[1])


def brightest(c):
    img, k = load(c['art']['path'])
    small = (max(1, img.width // 3), max(1, img.height // 3))
    px = list(img.resize(small, Image.BILINEAR).getdata())
    vals = sorted((max(r, g, b) * a / 255 for r, g, b, a in px if a > 160), reverse=True)
    if not vals:
        return None
    cut = vals[max(0, len(vals) // 10 - 1)]
    weights = []
    for r, g, b, a in px:
        v = max(r, g, b) * a / 255
        s = (max(r, g, b) - min(r, g, b)) / max(1, max(r, g, b))
        weights.append((v - cut + 1) * (0.5 + s) if a > 160 and v >= cut else 0)
    return weighted(px, weights, small[0], small[1])


def light_colour(rgb, kind):
    r, g, b = (x / 255 for x in rgb)
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if s < 0.14:
        if kind in ('fire',):
            return FIRE
        if kind in ('lamp',):
            # A white lamp: warm unless the art itself leans cool (the Fluorescent, Powder Blue).
            return WARM if not (b > r * 1.04) else (214, 228, 255)
        if kind == 'window':
            return MOON
        s = 0.0
    s = min(1.0, max(s, 0.42 if kind != 'disco' else 0.0))
    if kind == 'fire':
        # A fire's light is its flame's, never its stone or soot.
        h = h if 0.0 <= h <= 0.14 or h >= 0.95 else 0.07
    r, g, b = colorsys.hsv_to_rgb(h, s, 1.0)
    mix = lambda x: round(255 * (x * 0.85 + 0.15))
    return (mix(r), mix(g), mix(b))


def analyse(c):
    kind = c['kind']
    got = None
    frame = 'art'
    if c.get('lit'):
        got = lit_gain(c)
        frame = 'lit'
    if not got:
        got = brightest(c)
        # A piece's brightest pixels show where it lights from up and down; across, a highlight on one
        # edge would pull the light off the piece, so it stands over the middle.
        if got:
            got = (0.5,) + tuple(got[1:])
    fx, fy, rgb = (0.5, 0.5, (255, 255, 255)) if not got else got[:3]
    if kind == 'fire' and c['classTsid'] == 'furniture_fireplace':
        # A fireplace's fire burns in its firebox, low in the middle, painted or not.
        fx, fy, rgb = 0.5, 0.74, rgb if got and colorsys.rgb_to_hsv(*(x / 255 for x in rgb))[1] > 0.3 else FIRE
    if kind == 'window':
        fx, fy, rgb = 0.5, 0.6, MOON
    col = light_colour(rgb, kind)
    return {'key': c['key'], 'kind': kind, 'frame': frame, 'fx': round(fx, 3), 'fy': round(fy, 3), 'color': '%02x%02x%02x' % col}


def night_glass(src, out):
    """A window's glass at night: the light grey glass filled with a night sky and a few stars."""
    img, k = load(src)
    w, h = img.size
    mask = Image.new('L', (w, h), 0)
    mp = mask.load()
    ip = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = ip[x, y]
            v = max(r, g, b)
            s = (v - min(r, g, b)) / max(1, v)
            if a > 200 and v > 150 and s < 0.16:
                mp[x, y] = 255
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    sky = Image.new('RGBA', (w, h))
    sp = sky.load()
    top, bottom = (14, 22, 52), (40, 56, 102)
    for y in range(h):
        t = y / max(1, h - 1)
        col = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(w):
            sp[x, y] = col + (255,)
    rnd = random.Random(src)
    for _ in range(max(3, (w * h) // 9000)):
        x, y = rnd.randrange(w), rnd.randrange(int(h * 0.8))
        if mask.getpixel((x, y)) > 250:
            for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                if x + dx < w and y + dy < h:
                    sp[x + dx, y + dy] = (236, 240, 255, 255)
    sky.putalpha(mask)
    sky.save(f'{PUBLIC}/{out}', 'WEBP', lossless=True)


if __name__ == '__main__':
    if '--night' in sys.argv:
        i = sys.argv.index('--night')
        night_glass(sys.argv[i + 1], sys.argv[i + 2])
        sys.exit(0)
    cands = json.load(sys.stdin)
    print(json.dumps([analyse(c) for c in cands]))
