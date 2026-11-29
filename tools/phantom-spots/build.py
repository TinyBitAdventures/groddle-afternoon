#!/usr/bin/env python3
"""
Where Notice the Unnoticeable's half-forgotten Glitch stands on each street that can be one of a
player's cold spots (report #801, Austin 2026-11-29: "one dark spot per street, behind the scenery,
as Glitch's quest_spawner did").

Glitch put the ghost at the street's own quest_spawner item, under the decos (phantom_glitch.js
onEnterLocation 410-439, showPhantom 447-461 under_decos: true; locations/inc_quests.js
quests_get_spawners 74-85). Those items' x and y were never archived, so:

  1. Glitch's spot, read off the wiki's picture of the ghost on that street
     (tools/phantom-spots/glitch-spots.json, 40 of the 50 haunting streets): cam + at.
  2. Every other street a hunt can use (the 10 haunts with no picture, and the streets of the
     haunts' regions a player who cannot reach enough haunts hunts on instead, ghost-quest.js
     choosePhantomHaunts) gets a spot chosen from its own art: a dark place on a floor the
     player cannot miss but has to look for, behind some of the street's decos, away from where
     the player walks in. The inventions register lists that choice (phantom-spot-chosen).

Chosen spot, per street (world coordinates, the street JSON's):
  - candidates: every 30 px along each floor an item rests on (street-model.js isItemFloor),
    at least 120 px inside the street's ends;
  - dark: the mean light of the street's loading strip (tools/loading-strips, the street's own
    layers as the game draws them) over the ghost's box, 80 x 120 px above its feet, against the
    darkest and lightest candidates of the same street;
  - behind the scenery: how much of that box the street's 1:1 decos cover (they draw over the
    ghost), best near COVER_AIM and never over COVER_MAX, so the shape still shows;
  - away from the entry: the distance to the nearest signpost or door (ENTRY_FAR or more when
    the street has room). Glitch's own 40 spots measured this way: cover 0 to 0.3, 200 to
    2300 px from the nearest entry (half of them over 750), in the darkest part of the view.

Writes public/js/phantom-spots-data.js. Needs Pillow and numpy.
  python3 -I tools/phantom-spots/build.py           write
  python3 -I tools/phantom-spots/build.py --check   exit 1 when the file is stale
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUBLIC = os.path.join(ROOT, 'public')
OUT = os.path.join(PUBLIC, 'js', 'phantom-spots-data.js')

S = 0.25            # composite scale for the cover test
BOX_W, BOX_H = 80, 120
STEP = 30
END_INSET = 120
COVER_AIM = 0.2
COVER_MAX = 0.7
ENTRY_FAR = 450


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def official_haunts():
    src = open(os.path.join(PUBLIC, 'js', 'ghost-quest.js'), encoding='utf-8').read()
    block = src[src.index('OFFICIAL_PHANTOM_HAUNTS = Object.freeze'):]
    block = block[:block.index(']);')]
    return re.findall(r"'(L[A-Z0-9]+)'", block)


def aliases(tsid):
    out = [tsid, 'G' + tsid[1:]]
    if tsid.startswith('LLI'):
        out.append('GLI' + tsid[3:])
    return out


def is_item_floor(p):
    perm = p.get('pc_perm')
    item = p.get('item_perm', perm)
    return perm not in (0, 1) and item not in (0, 1)


def floor_points(street):
    b = street['bounds']
    pts = []
    for p in street.get('platforms', []):
        if not is_item_floor(p):
            continue
        x1, y1, x2, y2 = p['x1'], p['y1'], p['x2'], p['y2']
        if x2 < x1:
            x1, y1, x2, y2 = x2, y2, x1, y1
        if x2 - x1 < 1:
            continue
        x = (int(x1) // STEP + 1) * STEP
        while x < x2:
            if b['l'] + END_INSET <= x <= b['r'] - END_INSET:
                y = y1 + (y2 - y1) * (x - x1) / (x2 - x1)
                pts.append((x, round(y)))
            x += STEP
    return pts


_decos = {}


def deco_alpha(name):
    if name in _decos:
        return _decos[name]
    img = None
    for ext in ('.webp', '.png'):
        p = os.path.join(PUBLIC, 'assets', 'decos', 'groddle', name + ext)
        if os.path.exists(p):
            img = Image.open(p).convert('RGBA').getchannel('A')
            break
    _decos[name] = img
    return img


def cover_map(street):
    """Alpha of the decos drawn at the ghost's depth or over it at 1:1: the middleground and
    layers the street's own size (middleplus), at scale S."""
    b = street['bounds']
    W, H = b['r'] - b['l'], b['b'] - b['t']
    canvas = Image.new('L', (max(1, int(W * S)), max(1, int(H * S))), 0)
    for layer in street.get('layers', []):
        mg = layer.get('name') == 'middleground'
        if not mg and (abs((layer.get('w') or 0) - W) > 2 or abs((layer.get('h') or 0) - H) > 2):
            continue
        if not mg and (layer.get('z') or 0) < 0:
            continue
        for d in layer.get('decos', []):
            a = deco_alpha(d.get('sprite', ''))
            if a is None:
                continue
            w, h = max(1, int(d['w'] * S)), max(1, int(d['h'] * S))
            im = a.resize((w, h))
            if d.get('flip'):
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            x = d['x'] - (b['l'] if mg else 0)
            y = d['y'] - (b['t'] if mg else 0)
            px, py = int(x * S - w / 2), int(y * S - h)
            if d.get('r'):
                big = Image.new('L', (w * 3, h * 3), 0)
                big.paste(im, (w, h))
                im = big.rotate(-d['r'], center=(w * 1.5, h * 2))
                px, py = px - w, py - h
            canvas.paste(Image.fromarray(np.maximum(
                np.asarray(canvas.crop((px, py, px + im.width, py + im.height))), np.asarray(im))), (px, py))
    return np.asarray(canvas, dtype=np.float32) / 255.0


def strip_light(tsid, street):
    p = os.path.join(PUBLIC, 'assets', 'loading-strips', tsid + '.jpg')
    if not os.path.exists(p):
        return None
    im = np.asarray(Image.open(p).convert('L'), dtype=np.float32)
    b = street['bounds']
    W = b['r'] - b['l']
    s = im.shape[1] / W

    def light(x, y):
        x0 = int((x - BOX_W / 2 - b['l']) * s)
        x1 = int((x + BOX_W / 2 - b['l']) * s) + 1
        y0 = int(im.shape[0] - (b['b'] - (y - BOX_H)) * s)
        y1 = int(im.shape[0] - (b['b'] - y) * s) + 1
        if y1 <= 0:
            return None
        x0, x1 = max(0, x0), min(im.shape[1], x1)
        y0, y1 = max(0, y0), min(im.shape[0], y1)
        if x1 <= x0 or y1 <= y0:
            return None
        return float(im[y0:y1, x0:x1].mean()) / 255.0
    return light


def entries(street):
    b = street['bounds']
    out = [(s['x'], s['y']) for s in street.get('signposts', [])]
    # doors are stored in screen space (build-street-navigation.mjs)
    out += [(d['x'] + b['l'], d['y'] + b['t']) for d in street.get('doors', []) if 'x' in d]
    return out


def choose(tsid, street):
    pts = floor_points(street)
    if not pts:
        return None
    b = street['bounds']
    cover = cover_map(street)
    light = strip_light(tsid, street)
    ents = entries(street)
    rows = []
    for x, y in pts:
        cx0 = int((x - BOX_W / 2 - b['l']) * S)
        cy0 = int((y - BOX_H - b['t']) * S)
        win = cover[max(0, cy0):max(0, cy0 + int(BOX_H * S)), max(0, cx0):max(0, cx0 + int(BOX_W * S))]
        c = float(win.mean()) if win.size else 0.0
        far = min((((x - ex) ** 2 + (y - ey) ** 2) ** 0.5 for ex, ey in ents), default=2000.0)
        lit = light(x, y) if light else None
        rows.append((x, y, c, far, lit))
    seen = [r for r in rows if r[2] <= COVER_MAX] or rows
    farthest = max(r[3] for r in seen)
    pool = [r for r in seen if r[3] >= min(ENTRY_FAR, farthest * 0.8)]

    lits = [r[4] for r in pool if r[4] is not None]
    lo, hi = (min(lits), max(lits)) if lits else (0.0, 1.0)

    def score(r):
        x, y, c, far, lit = r
        # darkness against the street's own light (the strips of night and cave streets are all dim)
        dark = 0.5 if lit is None or hi - lo < 1e-6 else 1.0 - (lit - lo) / (hi - lo)
        tucked = 1.0 - min(1.0, abs(c - COVER_AIM) / COVER_AIM)
        return dark * 1.0 + tucked * 0.6 + min(far, 1500.0) / 1500.0 * 0.4
    best = max(pool, key=lambda r: (round(score(r), 6), -abs(r[0])))
    return best[0], best[1]


def build():
    idx = read_json(os.path.join(PUBLIC, 'assets', 'streets', 'index.json'))['streets']
    glitch = {r['tsid']: r for r in read_json(os.path.join(HERE, 'glitch-spots.json'))['spots']}
    official = official_haunts()
    resolved = {}
    for t in official:
        g = next((a for a in aliases(t) if a in idx), None)
        if g:
            resolved[g] = t
    hubs = {str(idx[g].get('hubId')) for g in resolved}
    streets = set(resolved)
    for g, row in idx.items():
        if '_' in g or str(row.get('hubId')) not in hubs:
            continue
        if re.search(r'subway station|machine room', str(row.get('label', '')), re.I):
            continue
        streets.add(g)
    spots = {}
    for g in sorted(streets):
        src = glitch.get(resolved.get(g, ''))
        if src:
            spots[g] = (src['cam'][0] + src['at'][0], src['cam'][1] + src['at'][1], 'glitch')
            continue
        street = read_json(os.path.join(PUBLIC, 'assets', 'streets', g + '.json'))
        at = choose(g, street)
        if at:
            spots[g] = (at[0], at[1], 'chosen')
    lines = [
        '/**',
        ' * GENERATED by tools/phantom-spots/build.py: do not edit. Where the half-forgotten Glitch of',
        ' * Notice the Unnoticeable stands on each street a hunt can use (report #801), in street (world)',
        " * coordinates: [x, y of its feet, 'glitch' | 'chosen']. 'glitch' is the street's quest_spawner",
        ' * read off the wiki picture (tools/phantom-spots/glitch-spots.json); \'chosen\' is a dark spot',
        ' * behind the scenery picked from the street\'s own art (inventions register phantom-spot-chosen).',
        ' */',
        'export const PHANTOM_SPOTS = Object.freeze({',
    ]
    for g in sorted(spots):
        x, y, kind = spots[g]
        lines.append(f"  {g}: [{int(x)}, {int(y)}, '{kind}'],")
    lines.append('});')
    return '\n'.join(lines) + '\n'


def main():
    text = build()
    if '--check' in sys.argv:
        old = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
        if old != text:
            print('phantom-spots-data.js is stale: run python3 -I tools/phantom-spots/build.py')
            sys.exit(1)
        print('phantom-spots-data.js is current')
        return
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(text)
    n = text.count("'glitch'],")
    print(f'wrote {OUT}: {text.count("],")} streets, {n} from Glitch')


if __name__ == '__main__':
    main()
