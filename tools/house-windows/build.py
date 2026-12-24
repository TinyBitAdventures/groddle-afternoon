#!/usr/bin/env python3
"""The windows of every house front (idea I417, ours: windows glow at night while a lamp is on inside).

Traces the glass in Tiny Speck's house pieces and lot houses and writes public/js/house-windows-data.js, which
js/house-windows.js fills with light. Each window is found from a few points on its glass (SPEC, 1x art px):
the paint of the same colour joined to them, then its outline, thinned.

  python3 tools/house-windows/build.py            write the data
  python3 tools/house-windows/build.py --check    exit 1 when it is not what the art gives
  python3 tools/house-windows/build.py --sheet=d  contact sheets in folder d, the traced glass over the art
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '../../public'))
OUT = os.path.join(PUBLIC, 'js/house-windows-data.js')
HOUSE = os.path.join(PUBLIC, 'assets/sprites/home-house')
DECO = os.path.join(PUBLIC, 'assets/decos/groddle')

from spec import SPEC, SIZES  # noqa: E402


def art_of(name):
    """The sharpest file of a piece and its px per 1x px."""
    w = SIZES[name][0]
    for path in (os.path.join(HOUSE, name + '@3x.webp'), os.path.join(DECO, name + '.webp')):
        if os.path.exists(path):
            im = Image.open(path).convert('RGBA')
            return im, im.width / w
    raise SystemExit('no art for ' + name)


def flood(px, seed, tol, clip):
    h, w = px.shape[:2]
    sx, sy = seed
    if not (0 <= sx < w and 0 <= sy < h):
        raise SystemExit('seed off the art')
    l, t, r, b = clip
    near = (np.abs(px[:, :, :3].astype(int) - px[sy, sx, :3].astype(int)).max(axis=2) <= tol) & (px[:, :, 3] > 200)
    box = np.zeros_like(near)
    box[max(0, t):b, max(0, l):r] = True
    near &= box
    out = np.zeros_like(near)
    out[sy, sx] = near[sy, sx]
    while True:
        grown = out.copy()
        grown[1:] |= out[:-1]
        grown[:-1] |= out[1:]
        grown[:, 1:] |= out[:, :-1]
        grown[:, :-1] |= out[:, 1:]
        grown &= near
        if grown.sum() == out.sum():
            return out
        out = grown


def grow(m, n):
    for _ in range(n):
        g = m.copy()
        g[1:] |= m[:-1]
        g[:-1] |= m[1:]
        g[:, 1:] |= m[:, :-1]
        g[:, :-1] |= m[:, 1:]
        m = g
    return m


def shrink(m, n):
    return ~grow(~m, n)


def outlines(m):
    """Every outer outline of a mask, as pixel-corner loops, biggest first (holes are filled)."""
    h, w = m.shape
    pad = np.zeros((h + 2, w + 2), bool)
    pad[1:-1, 1:-1] = m
    nxt = {}
    ys, xs = np.nonzero(pad)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if not pad[y - 1, x]:
            nxt.setdefault((x, y), []).append((x + 1, y))
        if not pad[y, x + 1]:
            nxt.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if not pad[y + 1, x]:
            nxt.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if not pad[y, x - 1]:
            nxt.setdefault((x, y + 1), []).append((x, y))
    loops = []
    while nxt:
        start = next(iter(nxt))
        loop, at = [], start
        while at in nxt:
            to = nxt[at].pop()
            if not nxt[at]:
                del nxt[at]
            loop.append((at[0] - 1, at[1] - 1))
            at = to
            if at == start:
                break
        a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(loop, loop[1:] + loop[:1])) / 2
        if a > 0:
            loops.append((a, loop))
    return [l for _, l in sorted(loops, key=lambda v: -v[0])], [a for a, _ in sorted(loops, key=lambda v: -v[0])]


def thin(pts, eps):
    """Ramer-Douglas-Peucker on a closed loop."""
    def rdp(p):
        if len(p) < 3:
            return p
        a, b = np.array(p[0], float), np.array(p[-1], float)
        q = np.array(p[1:-1], float)
        d = b - a
        n = np.hypot(*d)
        dist = np.hypot(*(q - a).T) if n == 0 else np.abs(d[0] * (q[:, 1] - a[1]) - d[1] * (q[:, 0] - a[0])) / n
        i = int(dist.argmax())
        if dist[i] <= eps:
            return [p[0], p[-1]]
        return rdp(p[:i + 2])[:-1] + rdp(p[i + 1:])
    far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    return rdp(pts[:far + 1])[:-1] + rdp(pts[far:] + pts[:1])[:-1]


def trace(name):
    # `like`: the same drawing in other colours, traced where its frame and glass are easier to tell apart.
    same = SPEC[name].get('like') if isinstance(SPEC[name], dict) else None
    if same:
        if max(abs(a - b) for a, b in zip(SIZES[same], SIZES[name])) > 1:
            raise SystemExit(f'{name} is not the size of {same}')
        return trace(same)
    im, k = art_of(name)
    px = np.array(im)
    out = []
    for win in SPEC[name]:
        if 'poly' in win:
            out.append([round(v, 1) for p in win['poly'] for v in p])
            continue
        clip = [int(v * k) for v in win.get('clip', (0, 0, *SIZES[name]))]
        m = np.zeros(px.shape[:2], bool)
        if 'inside' in win:
            # Everything in a hand-drawn outline that is not the warm brown of its frame (or a flower of that hue).
            im2 = Image.new('1', im.size, 0)
            ImageDraw.Draw(im2).polygon([(p[0] * k, p[1] * k) for p in win['inside']], fill=1)
            c = px[:, :, :3].astype(int)
            m |= np.array(im2) & (c[:, :, 0] - c[:, :, 2] < win.get('warm', 16)) & (c[:, :, 2] - c[:, :, 0] <= win.get('cool', 255)) & (c.min(axis=2) <= win.get('light', 255)) & (c.max(axis=2) <= win.get('dark', 255)) & (c.max(axis=2) - c.min(axis=2) <= win.get('grey', 255)) & (px[:, :, 3] > 200)
        for s in win.get('at', ()):
            m |= flood(px, (int(s[0] * k), int(s[1] * k)), win.get('tol', 22), clip)
        n = win.get('close', 1)
        m = shrink(grow(m, n + 1), n)
        loops, areas = outlines(m)
        for loop, a in zip(loops, areas):
            if a < 12 * k * k:
                continue
            out.append([round(v / k, 1) for p in thin(loop, 0.55 * k) for v in p])
    return out


def main():
    sheet = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--sheet=')), None)
    only = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--only=')), '')
    data = {n: trace(n) for n in SPEC if n.startswith(only)}
    like = {n: SPEC[n]['like'] for n in SPEC if isinstance(SPEC[n], dict)}
    if sheet:
        for n, polys in data.items():
            im, k = art_of(n)
            base = Image.new('RGBA', im.size, (40, 60, 80, 255))
            base.alpha_composite(im)
            lit = Image.new('RGBA', im.size, (0, 0, 0, 0))
            d = ImageDraw.Draw(lit)
            for p in polys:
                d.polygon([(p[i] * k, p[i + 1] * k) for i in range(0, len(p), 2)], fill=(255, 200, 90, 215))
            base.alpha_composite(lit)
            base.convert('RGB').save(os.path.join(sheet, n + '.png'))
        return
    num = lambda v: int(v) if v == int(v) else v
    show = lambda p: json.dumps([[num(v) for v in q] for q in p], separators=(',', ':'))
    rows = ',\n'.join(f"  {n}: {show(p)}" for n, p in data.items() if n not in like)
    same = ',\n'.join(f"  {n}: '{m}'" for n, m in like.items())
    text = f'''/**
 * Generated by tools/house-windows/build.py from Tiny Speck's house art (CC0). Do not edit by hand.
 *
 * HOUSE_WINDOWS[<picture>] = the glass of each window in that picture, one outline a pane: [x, y, x, y, ...] in
 * 1x art px from its top-left corner. The picture is a house piece's file (js/home-house-art.js) or a lot house's
 * deco, without its extension. A picture with no windows is not here. HOUSE_WINDOWS_LIKE: the same drawing in other
 * colours, whose windows are the other picture's.
 */

export const HOUSE_WINDOWS = Object.freeze({{
{rows},
}});

export const HOUSE_WINDOWS_LIKE = Object.freeze({{
{same},
}});
'''
    if '--check' in sys.argv:
        ok = os.path.exists(OUT) and open(OUT).read() == text
        print('up to date' if ok else 'stale: run tools/house-windows/build.py')
        sys.exit(0 if ok else 1)
    open(OUT, 'w').write(text)
    print(len(data), 'pictures,', sum(len(v) for v in data.values()), 'panes,', len(text), 'bytes')


main()
