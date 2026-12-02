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
  - behind the scenery: how much of that box the street's decos cover (they draw over the
    ghost), best near COVER_AIM and never over COVER_MAX, so the shape still shows. That is the
    middleground and street-sized layers at 1:1, and every layer in front of the middleground
    that slides against it (a foreground wider than the street) where it is drawn at every camera
    from which any of the ghost is on screen (each CAM_STEP px, at each of VIEWS, the views stageFor
    gives 1352 x 802 to 1920 x 1080 windows at every zoom: street-render.js parallaxLayerOffset); that
    front art alone never covers more than FRONT_MAX of it at the worst of them (report #864: Vekke
    Vets' 4400 px foreground put a pillar over 99% of the ghost; the review of its fix: a mean over
    nine cameras still let its dark spike cover half of it at several). The rocks the street plans
    (tools/phantom-spots/planned.mjs, game.js enterStreet's planner) stand in front of it too: those
    never cover more than THINGS_MAX; its planned shrine, Street Spirit and trees are kept THING_GAP
    px from the ghost's feet, so its glow is not taken for theirs;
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
import subprocess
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
FRONT_MAX = 0.08    # the most of the ghost sliding front art may cover, at any camera that shows it (#864 review)
THINGS_MAX = 0.2    # the most of it the street's planned rocks may cover (#864)
# #864 review: the ghost's feet stay this far from a planned shrine's, Street Spirit's or tree's box, so
# its glow is never read as theirs (Vekke Vets' spot stood against the shrine).
THING_GAP = 160
THING_GAP_KINDS = ('shrine', 'vendor', 'trees')
ENTRY_FAR = 450
# Views the front layers are measured at (#864 review): the world px (location view, under the pack)
# js/location-view.js stageFor gives the players' usual windows, 1352 x 802, 1536 x 897 and
# 1920 x 1080, at Wide, halfway and Original zoom; the camera holds the feet at 0.75 of its height.
VIEWS = ((1352, 670), (1163, 557), (1000, 461), (1459, 720), (1208, 573), (1000, 451),
         (1515, 720), (1231, 560), (1000, 430))
CAM_ANCHOR = 0.75
# Every camera from which some of the ghost is on screen, each CAM_STEP px: its centre within half a
# view and the ghost's half-width (GHOST_HALF_W) of it, inside the street's camera clamp.
CAM_STEP = 10
GHOST_HALF_W = 30
# The ghost as an echo draws it (game.js spawnPhantomQuestEncounter: phantomAppear's last frame at
# 0.62, standing on its foot, js/sprite-feet-data.js): the front art and planned things are measured
# over its own shape, not the box, since a pillar narrower than the box can hide all of it.
GHOST_SHEET = os.path.join(PUBLIC, 'assets', 'sprites', 'quests', 'phantom-appear.webp')
GHOST_CELL, GHOST_COLS, GHOST_FRAME, GHOST_FOOT, GHOST_SCALE = (147, 214), 6, 45, (85.5, 193), 0.62
GHOST_BODY = 40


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


def paint(canvas, decos, ox, oy):
    """Each deco's alpha into canvas (scale S), deco x - ox, y - oy (bottom-centre, as the layers draw them)."""
    for d in decos:
        a = deco_alpha(d.get('sprite', ''))
        if a is None:
            continue
        w, h = max(1, int(d['w'] * S)), max(1, int(d['h'] * S))
        im = a.resize((w, h))
        if d.get('flip'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        px, py = int((d['x'] - ox) * S - w / 2), int((d['y'] - oy) * S - h)
        if d.get('r'):
            big = Image.new('L', (w * 3, h * 3), 0)
            big.paste(im, (w, h))
            im = big.rotate(-d['r'], center=(w * 1.5, h * 2))
            px, py = px - w, py - h
        canvas.paste(Image.fromarray(np.maximum(
            np.asarray(canvas.crop((px, py, px + im.width, py + im.height))), np.asarray(im))), (px, py))


def middle_z(street):
    for layer in street.get('layers', []):
        if layer.get('name') == 'middleground':
            return layer.get('z') or 0
    return 0


def street_sized(layer, W, H):
    return abs((layer.get('w') or 0) - W) <= 2 and abs((layer.get('h') or 0) - H) <= 2


def cover_map(street):
    """Alpha of the decos drawn at the ghost's depth or over it at 1:1: the middleground and
    layers the street's own size (middleplus), at scale S."""
    b = street['bounds']
    W, H = b['r'] - b['l'], b['b'] - b['t']
    canvas = Image.new('L', (max(1, int(W * S)), max(1, int(H * S))), 0)
    for layer in street.get('layers', []):
        mg = layer.get('name') == 'middleground'
        if not mg and not street_sized(layer, W, H):
            continue
        if not mg and (layer.get('z') or 0) < 0:
            continue
        paint(canvas, layer.get('decos', []), b['l'] if mg else 0, b['t'] if mg else 0)
    return np.asarray(canvas, dtype=np.float32) / 255.0


def ghost_reach(arr, weights):
    """The cover of the ghost (weights) with its window's top-left on each pixel of arr (scale S):
    out[v, u] = sum(weights * arr[v:v+gh, u:u+gw]), by FFT."""
    gh, gw = weights.shape
    H, W = arr.shape
    fh, fw = H + gh, W + gw
    a = np.fft.rfft2(arr, (fh, fw))
    k = np.fft.rfft2(weights[::-1, ::-1], (fh, fw))
    full = np.fft.irfft2(a * k, (fh, fw))
    out = full[gh - 1:gh - 1 + H, gw - 1:gw - 1 + W]
    return np.clip(out, 0.0, 1.0).astype(np.float32)


def front_maps(street):
    """#864: the layers drawn in front of the middleground (layerDrawsInFront) that are not the
    street's size, so they slide against it: (w, h, alpha at scale S in the layer's own coordinates,
    the ghost's cover with its window's top-left on each of its pixels)."""
    b = street['bounds']
    W, H = b['r'] - b['l'], b['b'] - b['t']
    mz = middle_z(street)
    out = []
    for layer in street.get('layers', []):
        if layer.get('name') == 'middleground' or (layer.get('z') or 0) <= mz or street_sized(layer, W, H):
            continue
        lw, lh = layer.get('w') or W, layer.get('h') or H
        canvas = Image.new('L', (max(1, int(lw * S)), max(1, int(lh * S))), 0)
        paint(canvas, layer.get('decos', []), 0, 0)
        arr = np.asarray(canvas, dtype=np.float32) / 255.0
        out.append((lw, lh, arr, ghost_reach(arr, ghost_shape()[0])))
    return out


def layer_at(lw, lh, gx, gy, W, H, vw, vh):
    """Where a sliding layer's top-left is, in street-local px, with the camera on the street-local
    point (gx, gy): street-render.js parallaxLayerOffset (the slide, or parallaxRestX/Y on a street
    no bigger than the view)."""
    max_x, max_y = W - vw, H - vh
    if max_x > 0:
        cx = min(max_x, max(0.0, gx - vw / 2))
        x = cx + cx / max_x * (vw - lw)
    else:
        x = (W - lw) / 2
    if max_y > 0:
        cy = min(max_y, max(0.0, gy - vh * CAM_ANCHOR))
        y = cy + cy / max_y * (vh - lh)
    else:
        y = H - lh
    return x, y


_ghost = []


def ghost_shape():
    """The echo's alpha at scale S, and its top-left from its feet in world px: (weights, ox, oy)."""
    if not _ghost:
        cw, ch = GHOST_CELL
        c, r = GHOST_FRAME % GHOST_COLS, GHOST_FRAME // GHOST_COLS
        cell = Image.open(GHOST_SHEET).getchannel('A').crop((c * cw, r * ch, c * cw + cw, r * ch + ch))
        # Its body: the faint glow round it (alpha under GHOST_BODY) hides nothing when covered.
        cell = cell.point(lambda v: v if v >= GHOST_BODY else 0)
        l, t, rr, b = cell.getbbox()
        k = GHOST_SCALE * S
        im = cell.crop((l, t, rr, b)).resize((max(1, round((rr - l) * k)), max(1, round((b - t) * k))))
        w = np.asarray(im, dtype=np.float32) / 255.0
        _ghost.append((w / w.sum(), (l - GHOST_FOOT[0]) * GHOST_SCALE, (t - GHOST_FOOT[1]) * GHOST_SCALE))
    return _ghost[0]


def sample(arr, x0, y0, shape):
    """arr's window of `shape` (scale S) from (x0, y0) px, zeros past its edges."""
    bh, bw = shape
    out = np.zeros((bh, bw), dtype=np.float32)
    ix, iy = int(round(x0 * S)), int(round(y0 * S))
    sx0, sy0 = max(0, ix), max(0, iy)
    sx1, sy1 = min(arr.shape[1], ix + bw), min(arr.shape[0], iy + bh)
    if sx1 > sx0 and sy1 > sy0:
        out[sy0 - iy:sy1 - iy, sx0 - ix:sx1 - ix] = arr[sy0:sy1, sx0:sx1]
    return out


def front_cover(fronts, gx, gy, W, H):
    """How much of the ghost (feet at street-local gx, gy) the sliding front layers cover, at the
    worst camera from which any of it is on screen (#864 review: Vekke Vets' dark spike slid over the
    ghost at several camera positions; a mean over a few let it through), at each of VIEWS. The
    camera's centre runs every CAM_STEP px over the stretch that shows the ghost, clamped to the
    street as CameraMan does, the feet held at CAM_ANCHOR. Layers add (a cap of 1).
    Returns that worst cover and the ghost's window of front art there (for the under-decos cover)."""
    weights, ox, oy = ghost_shape()
    gh, gw = weights.shape
    worst, worst_at = -1.0, None
    for vw, vh in VIEWS:
        max_x, max_y = W - vw, H - vh
        if max_x > 0:
            lo = max(vw / 2, gx - vw / 2 - GHOST_HALF_W)
            hi = min(W - vw / 2, gx + vw / 2 + GHOST_HALF_W)
            cams = np.arange(lo, hi + CAM_STEP, CAM_STEP) if hi >= lo else np.array([lo])
            cams = np.minimum(cams, hi)
        else:
            cams = np.array([W / 2])
        total = np.zeros(cams.shape, dtype=np.float32)
        for lw, lh, _arr, reach in fronts:
            if max_x > 0:
                cx = cams - vw / 2
                lx = cx + cx / max_x * (vw - lw)
            else:
                lx = np.full(cams.shape, (W - lw) / 2)
            _x, ly = layer_at(lw, lh, gx, gy, W, H, vw, vh)
            u = np.rint((gx + ox - lx) * S).astype(int)
            v = int(round((gy + oy - ly) * S))
            got = np.zeros(cams.shape, dtype=np.float32)
            if 0 <= v < reach.shape[0]:
                ok = (u >= 0) & (u < reach.shape[1])
                got[ok] = reach[v, u[ok]]
            # A window starting left of or above the layer still overlaps its edge: measure those directly.
            edge = ~((u >= 0) & (u < reach.shape[1])) | (v < 0) | (v >= reach.shape[0])
            for i in np.nonzero(edge)[0]:
                got[i] = float((sample(_arr, (gx + ox - lx[i]), gy + oy - ly, weights.shape) * weights).sum())
            total += got
        i = int(np.argmax(total))
        c = min(1.0, float(total[i]))
        if c > worst:
            worst, worst_at = c, (vw, vh, float(cams[i]))
    win = np.zeros(weights.shape, dtype=np.float32)
    if worst_at:
        vw, vh, cam = worst_at
        for lw, lh, arr, _reach in fronts:
            max_x = W - vw
            cx = cam - vw / 2
            lx = cx + cx / max_x * (vw - lw) if max_x > 0 else (W - lw) / 2
            _x, ly = layer_at(lw, lh, gx, gy, W, H, vw, vh)
            np.maximum(win, sample(arr, gx + ox - lx, gy + oy - ly, weights.shape), out=win)
    return max(0.0, worst), win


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


def planned_things(tsids):
    """#864: each street's planned trees, Street Spirit, shrine and rocks as the game lays them out
    (tools/phantom-spots/planned.mjs): {tsid: [[x, y, w, h, kind], ...]}, world coordinates."""
    if not tsids:
        return {}
    run = subprocess.run(['node', os.path.join(HERE, 'planned.mjs')], input='\n'.join(sorted(tsids)),
                         capture_output=True, text=True, cwd=ROOT, check=True)
    return json.loads(run.stdout)


def thing_gap(things, x, y):
    """#864 review: how far the ghost's feet (world x, y) are from the nearest planned shrine's,
    Street Spirit's or tree's box (0 inside one); 9999 with none on the street."""
    best = 9999.0
    for tx, ty, w, h, kind in things:
        if kind not in THING_GAP_KINDS:
            continue
        dx = max(tx - w / 2 - x, 0.0, x - (tx + w / 2))
        dy = max(ty - h - y, 0.0, y - ty)
        best = min(best, (dx * dx + dy * dy) ** 0.5)
    return best


def things_cover(things, x, y):
    """How much of the ghost (feet at world x, y) the planned rocks' boxes cover (the shrine, Street
    Spirit and trees are kept THING_GAP away, thing_gap)."""
    weights, ox, oy = ghost_shape()
    gh, gw = weights.shape
    mask = np.zeros(weights.shape, dtype=bool)
    for tx, ty, w, h, kind in things:
        if kind in THING_GAP_KINDS:
            continue
        x0, x1 = int(round((tx - w / 2 - (x + ox)) * S)), int(round((tx + w / 2 - (x + ox)) * S))
        y0, y1 = int(round((ty - h - (y + oy)) * S)), int(round((ty - (y + oy)) * S))
        x0, x1, y0, y1 = max(0, x0), min(gw, x1), max(0, y0), min(gh, y1)
        if x1 > x0 and y1 > y0:
            mask[y0:y1, x0:x1] = True
    return float((mask * weights).sum())


def choose(tsid, street, things=()):
    """The spot (x, y, over): over is True where no floor leaves the ghost showing under the
    middleground's decos (a street drawn as one rock mass, Vekke Vets), so it stands over them."""
    pts = floor_points(street)
    if not pts:
        return None
    b = street['bounds']
    W, H = b['r'] - b['l'], b['b'] - b['t']
    cover = cover_map(street)
    fronts = front_maps(street)
    weights, ox, oy = ghost_shape()
    light = strip_light(tsid, street)
    ents = entries(street)
    rows = {False: [], True: []}
    blocked = {}
    for x, y in pts:
        gx, gy = x - b['l'], y - b['t']
        front, fwin = front_cover(fronts, gx, gy, W, H) if fronts else (0.0, np.zeros(weights.shape, np.float32))
        mg = sample(cover, gx + ox, gy + oy, weights.shape)
        c = float((np.maximum(mg, fwin) * weights).sum())
        far = min((((x - ex) ** 2 + (y - ey) ** 2) ** 0.5 for ex, ey in ents), default=2000.0)
        lit = light(x, y) if light else None
        rows[False].append((x, y, c, far, lit))
        rows[True].append((x, y, front, far, lit))
        # #864: how far over its limit the front art or a planned thing is (1 = at the limit).
        gap = thing_gap(things, x, y)
        near = 1.0 if gap >= THING_GAP else 1.0 + (THING_GAP - gap) / THING_GAP
        blocked[(x, y)] = max(front / FRONT_MAX, things_cover(things, x, y) / THINGS_MAX, near)
    over = False
    seen = [r for r in rows[False] if r[2] <= COVER_MAX and blocked[(r[0], r[1])] <= 1]
    if not seen:
        # #864: under the decos it would be hidden on every floor: it stands over them (Glitch's
        # other overlay place, AnnouncementController.as at_bottom: above the decos, under items).
        over = True
        seen = [r for r in rows[True] if blocked[(r[0], r[1])] <= 1]
        if not seen:
            least = min(blocked.values())
            seen = [r for r in rows[True] if blocked[(r[0], r[1])] <= least + 1e-6]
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
    return best[0], best[1], over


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
    things = planned_things([g for g in streets if not glitch.get(resolved.get(g, ''))])
    for g in sorted(streets):
        src = glitch.get(resolved.get(g, ''))
        if src:
            spots[g] = (src['cam'][0] + src['at'][0], src['cam'][1] + src['at'][1], 'glitch')
            continue
        street = read_json(os.path.join(PUBLIC, 'assets', 'streets', g + '.json'))
        at = choose(g, street, things.get(g, []))
        if at:
            spots[g] = (at[0], at[1], 'chosen', 'over') if at[2] else (at[0], at[1], 'chosen')
    lines = [
        '/**',
        ' * GENERATED by tools/phantom-spots/build.py: do not edit. Where the half-forgotten Glitch of',
        ' * Notice the Unnoticeable stands on each street a hunt can use (report #801), in street (world)',
        " * coordinates: [x, y of its feet, 'glitch' | 'chosen'(, 'over')]. 'glitch' is the street's quest_spawner",
        ' * read off the wiki picture (tools/phantom-spots/glitch-spots.json); \'chosen\' is a dark spot',
        ' * behind the scenery picked from the street\'s own art (inventions register phantom-spot-chosen);',
        " * 'over': no floor of the street shows it under the middleground's decos, so it stands over them (#864).",
        ' */',
        'export const PHANTOM_SPOTS = Object.freeze({',
    ]
    for g in sorted(spots):
        x, y, kind = spots[g][:3]
        more = ''.join(f", '{v}'" for v in spots[g][3:])
        lines.append(f"  {g}: [{int(x)}, {int(y)}, '{kind}'{more}],")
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
