#!/usr/bin/env python3
"""The Greenhouse Wall wallpaper's pictures (idea I887, inventions greenhouse-wall): our own drawing, in the wood
of Tiny Speck's test_greenhouse_ceiling (its colours read off that art), as SVG drawn by rsvg-convert.

Frames, the wallpaper's pieces (js/greenhouse-wall.js GREENHOUSE_WALL_MAP; the shapes of every other wallpaper's,
tools/home-wallpaper/build.py WALL_FIELDS): wood, with frosted panes you see through. A left-open end's doorpost and
hinges are Tiny Speck's, cut from dark_uralia_left_open, as every wallpaper's is that same post.
Views, drawn behind the frames and tinted by the sky's look (js/greenhouse-wall-view.js): the soft hills (three wall
segments that join end to end, and an end wall's in perspective), two segments with soft clouds, and the plain backings
the sky is painted on (a frame's own outline, two pixels in): the room's night shade goes by a room's pictures
(js/home-night.js drawShapes), so what is seen through the glass takes it as the frame does.

Usage: python3 tools/greenhouse-wall/build.py    (writes public/assets/homes/greenhouse/*.webp)
"""
import io
import math
import os
import random
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
HOMES = os.path.join(HERE, '..', '..', 'public', 'assets', 'homes')
OUT = os.path.join(HOMES, 'greenhouse')

# The ceiling's wood, dark to light.
W = {'deep': '#45402b', 'dark': '#514434', 'shade': '#5f553b', 'mid': '#6b6545', 'wood': '#786f52', 'light': '#8c7e57', 'edge': '#998b64'}
SEG, WALL_H = 150, 300
END_W, END_H, END_X = 150, 458, 133  # an end wall's stage, and how wide its wall is on it
END_AT = 17  # where on the stage the wall starts (the room's frame stands before that)
RAIL = (130, 137)   # the rail across the panes
SILL = (258, 266)   # the sill's top board; the low panel under it goes to the floor
TOP = 7
HALF = 5.5          # half a post, at a segment's edge
POST = 9            # a whole post, where a run of the wall begins or ends


def svg(w, h, body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{defs}</defs>{body}</svg>'


def render(text, w, h, scale):
    with tempfile.NamedTemporaryFile('w', suffix='.svg', delete=False) as f:
        f.write(text)
    try:
        png = subprocess.run(['rsvg-convert', '-w', str(round(w * scale)), '-h', str(round(h * scale)), f.name], check=True, capture_output=True).stdout
    finally:
        os.unlink(f.name)
    return Image.open(io.BytesIO(png)).convert('RGBA')


def save(im, name, scale, quality=88):
    im.save(os.path.join(OUT, f'{name}@{scale}x.webp'), 'WEBP', quality=quality, alpha_quality=100, method=6)


class Flat:
    """The back wall: x, y as they are."""
    def pt(self, x, y):
        return x, y

    def size(self, x):
        return 1.0


class End:
    """The left end wall in perspective: u 0 (nearest you) .. 1 (the back corner), v 0 .. WALL_H as the back wall's y."""
    def pt(self, x, y):
        top = 50 * x / END_X
        bot = END_H - (END_H - 350) * x / END_X
        return x + END_AT, top + (bot - top) * y / WALL_H

    def size(self, x):
        return (END_H - (END_H - 300) * x / END_X) / WALL_H


def poly(view, pts, fill, alpha=1.0, extra=''):
    d = ' '.join(f'{view.pt(x, y)[0]:.2f},{view.pt(x, y)[1]:.2f}' for x, y in pts)
    return f'<polygon points="{d}" fill="{fill}" fill-opacity="{alpha:.3f}" {extra}/>'


def quad(view, x0, y0, x1, y1, fill, alpha=1.0, extra=''):
    return poly(view, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], fill, alpha, extra)


def grain(view, x0, y0, x1, y1, seed, along='x', n=3):
    """A few short, uneven grain lines, as the ceiling's beams have."""
    r = random.Random(seed)
    out = []
    for i in range(n):
        if along == 'x':
            y = y0 + (y1 - y0) * (i + 0.6 + r.random() * 0.4) / (n + 0.5)
            a = x0 + (x1 - x0) * r.random() * 0.5
            b = a + (x1 - a) * (0.35 + r.random() * 0.6)
            p = [(a, y), ((a + b) / 2, y + r.uniform(-0.5, 0.5)), (b, y)]
        else:
            x = x0 + (x1 - x0) * (i + 0.6 + r.random() * 0.4) / (n + 0.5)
            a = y0 + (y1 - y0) * r.random() * 0.5
            b = a + (y1 - a) * (0.3 + r.random() * 0.6)
            p = [(x, a), (x + r.uniform(-0.4, 0.4), (a + b) / 2), (x, b)]
        q = [view.pt(*c) for c in p]
        out.append(f'<path d="M{q[0][0]:.2f} {q[0][1]:.2f} Q{q[1][0]:.2f} {q[1][1]:.2f} {q[2][0]:.2f} {q[2][1]:.2f}" fill="none" stroke="{r.choice([W["shade"], W["dark"]])}" stroke-width="0.7" stroke-opacity="0.55" stroke-linecap="round"/>')
    return ''.join(out)


def pane(view, x0, y0, x1, y1, uid, sheen=True):
    """One frosted pane: a pale wash, whiter at its rim, the frame's shadow inside it, and the ceiling's slanting shine."""
    out = [quad(view, x0, y0, x1, y1, '#f2f7ee', 0.10)]
    for k, a in ((11, 0.022), (9.2, 0.022), (7.4, 0.024), (5.7, 0.026), (4.1, 0.03), (2.7, 0.036), (1.5, 0.045)):
        out.append(quad(view, x0, y0, x0 + k, y1, '#ffffff', a) + quad(view, x1 - k, y0, x1, y1, '#ffffff', a)
                   + quad(view, x0 + k, y0, x1 - k, y0 + k, '#ffffff', a) + quad(view, x0 + k, y1 - k, x1 - k, y1, '#ffffff', a))
    if sheen:
        w, h = x1 - x0, y1 - y0
        lean = h * 0.26
        for at, wide, a in ((0.24, 0.13, 0.17), (0.41, 0.05, 0.12), (0.74, 0.09, 0.11)):
            a0, a1 = x0 + w * at + lean / 2, x0 + w * (at + wide) + lean / 2
            pts = [(min(x1, max(x0, a0)), y0), (min(x1, max(x0, a1)), y0), (min(x1, max(x0, a1 - lean)), y1), (min(x1, max(x0, a0 - lean)), y1)]
            out.append(poly(view, pts, '#ffffff', a))
    # The frame's own shadow on the glass, and the light on its lower edge.
    out.append(quad(view, x0, y0, x1, y0 + 2.6, '#2b2a18', 0.20) + quad(view, x0, y0 + 2.6, x0 + 1.8, y1, '#2b2a18', 0.14))
    out.append(quad(view, x0 + 1.8, y1 - 1.1, x1, y1, '#ffffff', 0.30))
    return ''.join(out)


def board(view, x0, y0, x1, y1, seed, tone='wood', light=1.3, dark=1.5):
    """A beam lying across: lit along its top, shaded along its foot."""
    return (quad(view, x0, y0, x1, y1, W[tone]) + quad(view, x0, y0, x1, y0 + light, W['edge']) + quad(view, x0, y1 - dark, x1, y1, W['deep'])
            + grain(view, x0, y0 + light, x1, y1 - dark, seed, n=2))


def post(view, x0, x1, y0, y1, seed, left=True, right=True):
    """A post standing up: lit down its left side, shaded down its right. A half post has one side only."""
    out = quad(view, x0, y0, x1, y1, W['mid'])
    if left:
        out += quad(view, x0, y0, x0 + 1.5, y1, W['light'])
    if right:
        out += quad(view, x1 - 1.9, y0, x1, y1, W['deep'])
    return out + grain(view, x0 + (1.5 if left else 0), y0, x1 - (1.9 if right else 0), y1, seed, along='y', n=2)


def low(view, x0, x1, seed):
    """Under the sill: its board, and a plain low panel down to the floor."""
    y0, y1 = SILL
    return (quad(view, x0, y1, x1, WALL_H, W['shade']) + quad(view, x0, y1, x1, y1 + 3.2, W['deep'], 0.75)
            + quad(view, x0 + 0, y1 + 13, x1, y1 + 14, W['dark'], 0.8) + quad(view, x0, y1 + 14, x1, y1 + 14.8, W['wood'], 0.5)
            + grain(view, x0, y1 + 4, x1, y1 + 12, seed + 'a', n=2) + grain(view, x0, y1 + 16, x1, WALL_H - 4, seed + 'b', n=2)
            + quad(view, x0, WALL_H - 4.4, x1, WALL_H, W['dark']) + quad(view, x0, WALL_H - 4.4, x1, WALL_H - 3.6, W['wood'])
            + board(view, x0, y0, x1, y1, seed + 'c', tone='light'))


def wall(left, right, seed):
    """A back wall segment: a window bay between two posts, half a post (HALF) where the wall goes on past it."""
    v = Flat()
    body = [pane(v, left, TOP, SEG - right, RAIL[0], seed + 't'), pane(v, left, RAIL[1], SEG - right, SILL[0], seed + 'b'),
            board(v, 0, 0, SEG, TOP, seed + 'top', tone='shade', light=0.9), board(v, 0, RAIL[0], SEG, RAIL[1], seed + 'rail'), low(v, 0, SEG, seed)]
    # Its shadow falls to the right on the glass.
    body.append(quad(v, left, TOP, left + 2.2, SILL[0], '#2b2a18', 0.16))
    body.append(post(v, 0, left, 0, WALL_H, seed + 'pl', left=left > HALF, right=True))
    body.append(post(v, SEG - right, SEG, 0, WALL_H, seed + 'pr', left=True, right=right > HALF))
    return svg(SEG, WALL_H, ''.join(body))


def end(opened=False):
    """The left end wall: two bays in perspective, a post at the corner. `opened`: over and beside the open side's doorway."""
    v = End()
    seed = 'end'
    a, m0, m1, b = 0, 66, 77, END_X - 4.5
    body = [pane(v, a, TOP, m0, RAIL[0], 'e1'), pane(v, m1, TOP, b, RAIL[0], 'e2'), pane(v, a, RAIL[1], m0, SILL[0], 'e3'), pane(v, m1, RAIL[1], b, SILL[0], 'e4'),
            board(v, 0, 0, END_X, TOP, seed + 'top', tone='shade', light=0.9), board(v, 0, RAIL[0], END_X, RAIL[1], seed + 'rail'), low(v, 0, END_X, seed),
            post(v, m0, m1, 0, WALL_H, seed + 'm'), post(v, b, END_X, 0, WALL_H, seed + 'c', right=False)]
    # The side wall stands a little in its own shade, so the corner reads.
    body.append(quad(v, 0, 0, END_X, WALL_H, '#1f2414', 0.10))
    if not opened:
        return svg(END_W, END_H, ''.join(body))
    # Over the doorway: the wall stops at a lintel; the post beside it is Tiny Speck's (door_post).
    d = lambda pts: ' '.join(f'{x + END_AT},{y}' for x, y in pts)
    lintel = [(0, 218), (77, 201.5), (77, 210.5), (0, 227.5)]
    clip = f'<clipPath id="o"><polygon points="{d([(0, 0), (133, 50), (133, 350), (77, 393), (77, 210), (0, 227)])}"/></clipPath>'
    beam = (f'<polygon points="{d(lintel)}" fill="{W["wood"]}"/><polygon points="{d([(0, 218), (77, 201.5), (77, 202.9), (0, 219.6)])}" fill="{W["edge"]}"/>'
            f'<polygon points="{d([(0, 225.4), (77, 208.6), (77, 210.5), (0, 227.5)])}" fill="{W["deep"]}"/>')
    return svg(END_W, 393, f'<g clip-path="url(#o)">{"".join(body)}{beam}</g>', clip)


def door_post(scale):
    """The doorpost and hinges every wallpaper's left_open has, off dark_uralia's."""
    src = Image.open(os.path.join(HOMES, 'wallpaper', f'dark_uralia_left_open@{scale}x.webp')).convert('RGBA')
    k = scale / 2
    keep = Image.new('RGBA', src.size, (0, 0, 0, 0))
    px, out = src.load(), keep.load()
    for y in range(round(418 * k), src.size[1]):
        for x in range(round(148 * k), min(src.size[0], round(188.5 * k))):
            r, g, b, a = px[x, y]
            # Not the night sky beside it: that is purple, the post and its steel hinges are not.
            if a and not (b > g + 8 and r + g + b < 330) and (x >= 156 * k or y > 460 * k):
                out[x, y] = (r, g, b, a)
    return keep


def bumps(n, base, amp, seed, width, step=6):
    """A soft skyline that joins itself at `width`: a few slow waves and round treetops on them."""
    r = random.Random(seed)
    waves = [(k, r.uniform(0.4, 1.0) / k ** 0.5, r.random() * math.tau) for k in range(1, n + 1)]
    total = sum(a for _, a, _ in waves)
    pts = []
    for i in range(-12, int(width / step) + 13):
        x = i * step
        y = base - amp * sum(a * math.sin(math.tau * k * x / width + p) for k, a, p in waves) / total
        pts.append((x, y))
    return pts


def trees(seed, line, width, n, size):
    r = random.Random(seed)
    out = []
    for i in range(n):
        x = width * (i + r.random() * 0.7) / n
        y = min(line, key=lambda p: abs(p[0] - x))[1]
        s = size * r.uniform(0.7, 1.25)
        for shift in (-width, 0, width):
            out.append(f'<ellipse cx="{x + shift:.1f}" cy="{y + s * 0.25:.1f}" rx="{s:.1f}" ry="{s * 0.8:.1f}"/><ellipse cx="{x + shift + s * 0.9:.1f}" cy="{y + s * 0.5:.1f}" rx="{s * 0.7:.1f}" ry="{s * 0.55:.1f}"/>')
    return ''.join(out)


# The hills far to near: (skyline y, height, seed, waves, top colour, foot colour, trees, tree size, blur).
HILLS = (
    (166, 26, 'far', 3, '#b3cdb6', '#a6c7a6', 0, 0, 3.4),
    (190, 20, 'mid', 4, '#93bb8d', '#86b27f', 7, 11, 3.0),
    (220, 13, 'near', 3, '#74a56c', '#649660', 5, 14, 2.6),
)


def hills():
    width = SEG * 3
    defs, body = '', ''
    for base, amp, seed, n, top, foot, count, size, blur in HILLS:
        line = bumps(n, base, amp, seed, width)
        d = 'M' + ' L'.join(f'{x},{y:.1f}' for x, y in line) + f' L{width + 80},{WALL_H + 60} L-80,{WALL_H + 60} Z'
        defs += (f'<linearGradient id="g{seed}" gradientUnits="userSpaceOnUse" x1="0" y1="{base - amp}" x2="0" y2="{base + 60}"><stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{foot}"/></linearGradient>'
                 f'<filter id="f{seed}" filterUnits="userSpaceOnUse" x="-80" y="0" width="{width + 160}" height="{WALL_H + 60}"><feGaussianBlur stdDeviation="{blur}"/></filter>')
        body += f'<g filter="url(#f{seed})" fill="url(#g{seed})"><path d="{d}"/>{trees(seed, line, width, count, size) if count else ""}</g>'
    # Drawn wider than it is and cut, so no edge is blurred against nothing.
    pad = 40
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} 0 {width + 2 * pad} {WALL_H + 20}"><defs>{defs}</defs>{body}</svg>'


def hills_strip(scale):
    pad = 40
    im = render(hills(), SEG * 3 + 2 * pad, WALL_H + 20, scale)
    return im.crop((pad * scale, 0, (pad + SEG * 3) * scale, WALL_H * scale))


def in_perspective(flat, scale):
    """The flat hills (a segment and a bit of them) on the end wall: each column at that column's height."""
    out = Image.new('RGBA', (round(END_W * scale), round(END_H * scale)), (0, 0, 0, 0))
    v = End()
    for cx in range(math.ceil(END_X * scale)):
        x = cx / scale
        # Nearer the back corner the wall is farther off, so its picture runs by faster.
        u = SEG * 1.2 * (1 - (1 - x / END_X) ** 0.82)
        col = flat.crop((round(u * scale), 0, round(u * scale) + 1, flat.size[1]))
        top, bot = v.pt(x, 0)[1] * scale, v.pt(x, WALL_H)[1] * scale
        out.paste(col.resize((1, max(1, round(bot - top))), Image.LANCZOS), (cx + round(END_AT * scale), round(top)))
    return out


def backing(frame, scale):
    """All of a frame's outline filled in, panes too, and drawn in by 2 px so none shows past the wood."""
    w, h = frame.size
    inside = Image.new('L', (w + 2, h + 2), 255)
    inside.paste(frame.getchannel('A').point(lambda a: 0 if a > 8 else 255), (1, 1))
    ImageDraw.floodfill(inside, (0, 0), 128)
    shape = inside.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(4 * scale + 1)).crop((1, 1, w + 1, h + 1))
    im = Image.new('RGBA', (w, h), (255, 255, 255, 0))
    im.putalpha(shape)
    return im


# Each cloud: where its middle is on a segment, and its size.
CLOUDS = (((58, 58, 1.0), (118, 96, 0.55)), ((104, 44, 0.8),))


def clouds(spots):
    puffs = ((-26, 5, 17, 5.5), (-8, 0, 17, 8), (9, -3, 15, 9.5), (22, 2, 13, 6.5))
    body = ''.join(f'<ellipse cx="{cx + x * k:.1f}" cy="{cy + y * k:.1f}" rx="{rx * k:.1f}" ry="{ry * k:.1f}"/>' for cx, cy, k in spots for x, y, rx, ry in puffs)
    return svg(SEG, WALL_H, f'<g filter="url(#c)" fill="#ffffff">{body}</g>', f'<filter id="c" filterUnits="userSpaceOnUse" x="0" y="0" width="{SEG}" height="{WALL_H}"><feGaussianBlur stdDeviation="2.6"/></filter>')


def swatch(scale):
    """50 x 50: a bay's corner by day, sky, hills and all, for the Decorate tray."""
    w = 50 * scale
    sky = Image.new('RGBA', (w, w))
    for y in range(w):
        t = y / w
        sky.paste(tuple(round(a + (b - a) * t) for a, b in zip((0x7c, 0xc3, 0xea), (0xcb, 0xee, 0xff))) + (255,), (0, y, w, y + 1))
    full = hills_strip(scale)
    k = 0.3
    part = full.crop((round(60 * scale), round(105 * scale), round((60 + 50 / k) * scale), round((105 + 50 / k) * scale))).resize((w, w), Image.LANCZOS)
    sky.alpha_composite(part)
    v = Flat()
    body = (pane(v, 0, 4, 50, 22, 's1', sheen=False) + pane(v, 0, 26, 50, 42, 's2', sheen=False)
            + poly(v, [(15, 4), (21, 4), (12, 42), (6, 42)], '#ffffff', 0.22) + poly(v, [(24, 4), (26, 4), (17, 42), (15, 42)], '#ffffff', 0.16)
            + board(v, 0, 0, 50, 4, 's3', tone='shade', light=0.8, dark=0.9) + board(v, 0, 22, 50, 26, 's4', light=0.9, dark=1)
            + quad(v, 0, 45, 50, 50, W['shade']) + board(v, 0, 42, 50, 45.6, 's5', tone='light', light=0.8, dark=0.9) + post(v, 33, 38, 0, 50, 's6'))
    sky.alpha_composite(render(svg(50, 50, body), 50, 50, scale))
    return sky


def main():
    os.makedirs(OUT, exist_ok=True)
    frames = {
        'greenhouse_wall': (SEG, WALL_H, wall(HALF, HALF, 'w')),
        'greenhouse_wall_first': (SEG, WALL_H, wall(POST, HALF, 'wl')),
        'greenhouse_wall_last': (SEG, WALL_H, wall(HALF, POST, 'wr')),
        'greenhouse_wall_single': (SEG, WALL_H, wall(POST, POST, 'ws')),
        'greenhouse_end': (END_W, END_H, end()),
        'greenhouse_end_open': (END_W, 393, end(opened=True)),
    }
    for scale in (2, 3):
        for name, (w, h, text) in frames.items():
            im = render(text, w, h, scale)
            if name == 'greenhouse_end_open':
                im.alpha_composite(door_post(scale).resize(im.size))
            save(im, name, scale)
            if scale == 2 and name in ('greenhouse_end', 'greenhouse_end_open'):
                save(backing(im, scale), name.replace('_end', '_sky_end'), scale, 80)
    save(Image.new('RGBA', (SEG * 2, WALL_H * 2), (255, 255, 255, 255)), 'greenhouse_sky', 2, 80)
    soft = hills_strip(2)
    for i in range(3):
        save(soft.crop((SEG * 2 * i, 0, SEG * 2 * (i + 1), WALL_H * 2)), f'greenhouse_hills_{i + 1}', 2, 80)
    side = in_perspective(soft, 2)
    save(side, 'greenhouse_hills_end', 2, 80)
    # The open side's: nothing of them in the doorway (x 77 of the wall, its lintel at y 227 to 210).
    way = side.crop((0, 0, side.width, 393 * 2))
    px = way.load()
    for y in range(way.height):
        for x in range(way.width):
            u = x / 2 - END_AT
            if u < 77 and y / 2 > 226 - 17 * u / 77:
                px[x, y] = (0, 0, 0, 0)
    save(way, 'greenhouse_hills_end_open', 2, 80)
    for i, spots in enumerate(CLOUDS):
        save(render(clouds(spots), SEG, WALL_H, 2), f'greenhouse_clouds_{i + 1}', 2, 80)
    save(swatch(2), 'greenhouse_wall_swatch', 2)


if __name__ == '__main__':
    main()
