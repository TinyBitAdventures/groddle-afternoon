"""Render the furniture upgrade SWFs in plan.json (tools/furniture-upgrades/build.mjs) to WebP.

    python3 -I tools/furniture-upgrades/render.py [--work DIR] [--force] [key ...]

Each SWF (glitch-items, CC0) is rewritten with a stage three times its size
(tools/icon-hires/swfinfo.rewrite: furniture art runs past its authored stage),
then FFDec (Java 21, -ignorebackground) exports frame 1 at zoom 3 (G448; zoom 2
until then, soft on a 3.3x Retina backing store), one JVM per batch. The render is trimmed to the art: the game draws a piece with the
bottom centre of that box on its foot point (ceiling pieces: the top centre),
which is how the recovered base frames sit (a base SWF at zoom 1 trims to its
OGA x1 frame exactly). The canvas is padded to sides a multiple of 3 so the 1x
size is whole, and written as public/assets/sprites/furniture/upgrades/<class>/<id>@3x.webp
(js/textures.js reads the 3 from the name, so the sprite keeps its 1x size)
(cwebp, quality 88, sharp_yuv, lossless alpha). art.json records each key's
1x size and the SWF's hash; unchanged keys are skipped unless --force.

An embedded bitmap the zoom-3 render would magnify (a painting's picture, a texture) is drawn from a
copy of the SWF in which it is resampled once, Lanczos, to the size it is drawn at, from the FLA's
lossless pixels where the SWF holds a JPEG (tools/swf-bitmaps/bitmaps.py prepare): FFDec draws it
1:1 instead of magnifying it nearest-neighbour into blocks. Such keys record `bitmaps` (its
VERSION) in art.json; a key without the current one is rendered again.

`foot` (1x) is how far the art's bottom sits above the SWF stage's bottom
centre, the point the original placed a piece by (LocationItemstackView.as
_positionViewDO 853-854) and measured its catalog plats from: the trimmed art
loses it, so js/home-decor.js surfaceHeight takes it off a plat (the Basic Wooden
Shelf's plat is 52 over the stage bottom, its art ends 24 px above it, so things
rest 28 px up its 49 px art, on the plank). `cx` (1x) is how far the art's
centre sits right of that point, facing right: the game draws a piece centred on
its x, and tools/furniture-plats/build.mjs moves the catalog plats (where players
stand, #772) by it. Each render records both; to measure them again without
writing art:

    python3 -I tools/furniture-upgrades/render.py --feet [--work DIR]

It is measured at ZOOM, from the same trim (and group crop) as the art, never
at zoom 1: FFDec draws a filter (a drop shadow, a glow) the same number of
device pixels at any zoom, so at zoom 1 a blurred shadow reaches further below
the plank than in the zoom-3 art. The Firebog Shelf trims 4 px taller at zoom 1
and its foot read -1 for art whose bottom is 2 px over the stage bottom, so
things on it stood 3 px behind its plat (#669, shelfk 2026-11-25).

The plain pieces (no upgrade) draw their recovered OGA frame, which is the base
SWF's frame 1 trimmed (glitch-items/furniture/furniture_base/<class>/<class>.swf,
bag_furniture_cabinet_base/ for the storage cabinets). Their feet go in
base.json, for every class build-homes.mjs gives a surface, with the trimmed
SWF size (the Fireplace's OGA frame is drawn about five times the SWF's size,
so build-homes scales by art height over SWF height):

    python3 -I tools/furniture-upgrades/render.py --base [--work DIR] [class ...]

A plan entry may carry `parts` ({placed class: class}, the SWF's exported
symbol names) and `group`. `parts` swaps what the SWF places before it is
rendered, for art whose look the client picks at runtime: a Door style places
door_up and its config shows door_down or door_up_job instead (G1137,
items/furniture_door.js getDefaultUpgradeConfig). Keys sharing a `group` are
rendered in one batch and cropped to the union of their art, so a Door keeps
its place when its role changes. `box` ([w, h, x, y] at ZOOM) crops a key at that box instead of its
own trim: the Firebog Counter keeps the canvas and foot of its earlier render (its MSAA render trims
one row taller and would stand 1 px lower, lifting the Gentle Island drinks counter off its drinks).

The 33 two-frame lamps open on an "iconic" frame, the unlit picture the pack, the shop and the
encyclopedia show, and draw their placed scene "1" on frame 2: lit, with the SWF's own glow (#1060,
Austin 2026-12-08: placed lamps show lit, as Glitch did). That frame is written beside the art as
<id>-lit@3x.webp, laid on the unlit art's body (body_shift: the placed frame stands a lamp's body
lower on the stage than the iconic frame, and the remake draws the unlit art where it stands now) and
cropped on its 1x grid. art.json's `lit` {w, h, x, y} gives its size and where its top-left sits from
the unlit art's top-left (1x px), so a room draws it over the same body: the base stays put and the
glow grows outward. The Rook Claw Ceiling Lamp's iconic frame draws it at about half its placed size:
its `lit.scale` (1.92) is how much larger a room draws its unlit art, the body, as Glitch placed it,
and its offsets are from that scaled art. Size, cx, plats and the
hit box stay the unlit art's. The foot of a lamp that stands (STANDING: floor and table lamps) is the
placed frame's, as Glitch stood it: `drop` is how much lower that frame draws the body (#1903: measured
from the iconic frame, 11 floor lamps hung 9 to 28 px over the floor). To measure only those again:

    python3 -I tools/furniture-upgrades/render.py --drops [--work DIR]
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/icon-hires'))
import swfinfo  # noqa: E402

PLAN = os.path.join(HERE, 'plan.json')
ART = os.path.join(HERE, 'art.json')
OUT = os.path.join(SPIKE, 'public/assets/sprites/furniture/upgrades')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import ffdec  # noqa: E402  (tools/ffdec.py: the tools' one FFDec, Java and render setting)
sys.path.insert(0, os.path.join(SPIKE, 'tools/swf-bitmaps'))
import bitmaps  # noqa: E402  (embedded bitmaps drawn 1:1 at ZOOM, resampled once: tools/swf-bitmaps)
FFDEC = ffdec.FFDEC
ZOOM = 3
BATCH = 80


def symbol_ids(path):
    """Exported class name -> character id (the SWF's SymbolClass tags)."""
    body = swfinfo.swf_body(path)[0]
    out = {}
    for code, q, ln in swfinfo.tags(body, swfinfo.rect_len(body) + 4, len(body)):
        if code != 76:
            continue
        n = int.from_bytes(body[q:q + 2], 'little')
        p = q + 2
        for _ in range(n):
            cid = int.from_bytes(body[p:p + 2], 'little')
            p += 2
            e = body.index(0, p)
            out[body[p:e].decode('latin1')] = cid
            p = e + 1
    return out


def swaps_for(src, parts):
    """`parts` ({class: class}) as character ids for swfinfo.rewrite, or None."""
    if not parts:
        return None
    ids = symbol_ids(src)
    return {ids[a]: ids[b] for a, b in parts.items()}


def batches(todo, plan):
    """BATCH-sized runs of `todo` that never split a `group`."""
    out, cur, last = [], [], None
    for row in todo:
        group = plan[row[0]].get('group')
        if len(cur) >= BATCH and (group is None or group != last):
            out.append(cur)
            cur = []
        cur.append(row)
        last = group
    if cur:
        out.append(cur)
    return out


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def trim_box(path):
    out = subprocess.run(['magick', path, '-format', '%@', 'info:'], capture_output=True, text=True).stdout.strip()
    w, rest = out.split('x', 1)
    h, x, y = rest.replace('+', ' ').split()
    return int(w), int(h), int(x), int(y)


def foot_of(info, y, h, zoom):
    """Stage bottom minus art bottom at 1x: swfinfo.rewrite pads the stage by its own size on every side."""
    x0, x1, y0, y1 = info['rect']
    return round(((y1 - y0) * 2 * zoom - (y + h)) / zoom)


def cx_of(info, x, w, zoom):
    """Art centre minus stage centre at 1x (facing right): the stage is padded by its own size on every side."""
    x0, x1, y0, y1 = info['rect']
    return round(((x + w / 2) - (x1 - x0) * 1.5 * zoom) / zoom)


def placed_frame(src):
    """The SWF frame a placed piece shows: its scene "1" (ItemstackState.getDefaultStrForStack gives a
    stack of one the state "1"). Most SWFs start there; the 33 two-frame lamps open on an "iconic"
    frame (the unlit picture the pack, the shop and the encyclopedia show) and draw their lit, placed
    look on frame 2."""
    return swfinfo.read(src)['scenes'].get('1', 1)


SOLID = 200  # alpha over this is the piece's body (a glow is fainter)
LIT_PAD = 300  # stage px round a lamp's stage in the lit render (its light reaches about 200)
LIT_MATCH = 0.9  # the lit body must cover the unlit body this well (shared px over union)


def body_mask(png):
    import numpy as np
    from PIL import Image
    return np.asarray(Image.open(png).convert('RGBA'))[:, :, 3] > SOLID


def best_shift(a, b, est, reach=6):
    """(dx, dy) that lays body mask b over body mask a best (most shared body px over their union),
    searched `reach` px round `est`."""
    import numpy as np
    H, W = a.shape
    best = None
    for dy in range(est[1] - reach, est[1] + reach + 1):
        for dx in range(est[0] - reach, est[0] + reach + 1):
            # b's px (u, v) is a's (u - dx, v - dy).
            sb = np.zeros_like(a)
            ys, ye = max(0, -dy), min(H, H - dy)
            xs, xe = max(0, -dx), min(W, W - dx)
            if ys >= ye or xs >= xe:
                continue
            sb[ys:ye, xs:xe] = b[ys + dy:ye + dy, xs + dx:xe + dx]
            inter = int((a & sb).sum())
            score = inter / max(1, int((a | sb).sum()))
            if best is None or score > best[0]:
                best = (score, dx, dy)
    return best


def body_shift(png1, png2):
    """How far the placed frame draws the lamp's body from where the iconic frame draws it (render px).
    The two frames place the body differently on the stage (a ceiling lamp's placed frame hangs it
    25-57 px lower, a floor lamp's stands it about 20 lower), and the remake draws the unlit art
    where it stands now, so the lit frame is laid on that body: the base stays put."""
    import numpy as np
    a, b = body_mask(png1), body_mask(png2)
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    # A start: the bodies' bottom centres (a lamp's foot or mount carries no glow at full alpha).
    est = (int(round((xb.min() + xb.max() - xa.min() - xa.max()) / 2)), int(yb.max() - ya.max()))
    score, dx, dy = best_shift(a, b, est)
    return dx, dy, score


def body_fit_scaled(png1, png2):
    """For a lamp whose iconic frame draws it smaller than it is placed (the Rook Claw Ceiling Lamp's
    is about half): the scale k from the iconic body to the placed one, and where the iconic body's
    top-left lands in the placed render once scaled (render px), with how well the bodies then agree."""
    import numpy as np
    from PIL import Image
    a, b = body_mask(png1), body_mask(png2)
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    wa, ha = xa.max() - xa.min() + 1, ya.max() - ya.min() + 1
    wb, hb = xb.max() - xb.min() + 1, yb.max() - yb.min() + 1
    k = (wb / wa + hb / ha) / 2
    crop = a[ya.min():ya.max() + 1, xa.min():xa.max() + 1]
    big = np.asarray(Image.fromarray(crop.astype(np.uint8) * 255).resize((round(wa * k), round(ha * k)), Image.NEAREST)) > 127
    best = None
    for dy in range(-4, 5):
        for dx in range(-4, 5):
            X, Y = int(xb.min()) + dx, int(yb.min()) + dy
            c = b[Y:Y + big.shape[0], X:X + big.shape[1]]
            if c.shape != big.shape:
                continue
            inter = int((c & big).sum())
            score = inter / max(1, int(big.sum()) + int(b.sum()) - inter)
            if best is None or score > best[0]:
                best = (score, X, Y)
    score, X, Y = best
    return k, (int(xa.min()), int(ya.min())), (X, Y), score


def lit_box(png, ox, oy):
    """The lit frame's crop (l, t, r, b at ZOOM) on the unlit art's grid: the unlit art's top-left
    (ox, oy) plus whole 1x px, so the lit art sits on the same registration point to the pixel."""
    w, h, x, y = trim_box(png)
    l = ox + ZOOM * ((x - ox) // ZOOM)
    t = oy + ZOOM * ((y - oy) // ZOOM)
    r = ox + ZOOM * -((ox - x - w) // ZOOM)
    b = oy + ZOOM * -((oy - y - h) // ZOOM)
    return l, t, r, b


def crops(batch, plan, out_dir, names):
    """{key: (w, h, x, y)}: each render's trim at ZOOM, a `group`'s keys cropped to the union of their art."""
    boxes = {}
    for key in batch:
        png = os.path.join(out_dir, names[key], '1.png')
        if os.path.exists(png):
            # `box` (w, h, x, y at ZOOM) pins a key's crop to the art's old trim, so its size, foot and
            # centre stay put when a renderer draws a soft edge pixel more (issue #3, lane smooth2).
            boxes[key] = tuple(plan[key]['box']) if plan[key].get('box') else trim_box(png)
    union = {}
    for key, (w, h, x, y) in boxes.items():
        group = plan[key].get('group')
        if group is None:
            continue
        l, t, r, btm = union.get(group, (x, y, x + w, y + h))
        union[group] = (min(l, x), min(t, y), max(r, x + w), max(btm, y + h))
    for key, (w, h, x, y) in list(boxes.items()):
        group = plan[key].get('group')
        if group in union:
            l, t, r, btm = union[group]
            boxes[key] = (r - l, btm - t, l, t)
    return boxes


STANDING = ('furniture_floorlamp', 'furniture_tablelamp')


def drops(art, work, keys):
    """The placed frame's foot for each two-frame lamp of `keys` that stands (#1903): `drop` (1x px) is how much
    lower it draws the body than the iconic frame, taken off the foot the unlit art measured."""
    plan = json.load(open(PLAN))
    rows = [k for k in keys if k.split('/')[0] in STANDING and placed_frame(os.path.expanduser(plan[k]['swf'])) != 1]
    if not rows:
        return
    src_dir, out_dir = os.path.join(work, 'dropsrc'), os.path.join(work, 'dropout')
    os.makedirs(src_dir, exist_ok=True)
    for key in rows:
        swfinfo.rewrite(os.path.expanduser(plan[key]['swf']), os.path.join(src_dir, key.replace('/', '__') + '.swf'), pad_px=(LIT_PAD, LIT_PAD))
    ffdec.run(['-zoom', '1', '-ignorebackground', '-select', '1-2', '-format', 'frame:png',
               '-export', 'frame', out_dir, src_dir], capture_output=True, text=True)
    for key in rows:
        d = os.path.join(out_dir, key.replace('/', '__') + '.swf')
        _, dy, score = body_shift(os.path.join(d, '1.png'), os.path.join(d, f"{placed_frame(os.path.expanduser(plan[key]['swf']))}.png"))
        if score < LIT_MATCH:
            print(f'  {key}: the placed body matches the iconic only {score:.2f}: its foot stays')
            continue
        art[key]['foot'] += art[key].get('drop', 0) - dy
        art[key]['drop'] = dy
        print(f"  {key}: stands {dy} px lower, foot {art[key]['foot']}")
    shutil.rmtree(src_dir, ignore_errors=True)
    shutil.rmtree(out_dir, ignore_errors=True)


def feet(art, work):
    """Render every key at ZOOM, as its art was, to measure its foot (no art is written)."""
    plan = json.load(open(PLAN))
    todo = [(key,) for key in sorted(art) if key in plan]
    done = 0
    for b, batch in enumerate(batches(todo, plan)):
        keys = [row[0] for row in batch]
        src_dir = os.path.join(work, f'fsrc{b}')
        out_dir = os.path.join(work, f'fout{b}')
        os.makedirs(src_dir, exist_ok=True)
        names, infos = {}, {}
        for key in keys:
            src = os.path.expanduser(plan[key]['swf'])
            names[key] = key.replace('/', '__') + '.swf'
            infos[key] = swfinfo.read(src)
            dst = os.path.join(src_dir, names[key])
            swfinfo.rewrite(src, dst, pad=1.0, swaps=swaps_for(src, plan[key].get('parts')))
            bitmaps.prepare(dst, dst, ZOOM, origin=src)
        ffdec.run(['-zoom', str(ZOOM), '-ignorebackground',
                        '-select', '1', '-format', 'frame:png', '-export', 'frame', out_dir, src_dir],
                       capture_output=True, text=True)
        for key, (w, h, x, y) in crops(keys, plan, out_dir, names).items():
            if (w + (-w % ZOOM)) // ZOOM != art[key]['w'] or (h + (-h % ZOOM)) // ZOOM != art[key]['h']:
                print(f'  {key}: renders {w}x{h} at {ZOOM}x, its art is {art[key]["w"]}x{art[key]["h"]}: render it again')
                continue
            art[key]['foot'] = foot_of(infos[key], y, h, ZOOM) - art[key].get('drop', 0)
            art[key]['cx'] = cx_of(infos[key], x, w, ZOOM)
        shutil.rmtree(src_dir, ignore_errors=True)
        shutil.rmtree(out_dir, ignore_errors=True)
        done += len(keys)
        print(f'  {done}/{len(todo)}')


BASE = os.path.join(HERE, 'base.json')
FURNITURE = os.path.expanduser('~/Documents/glitch-audit/glitch-items/furniture')


def base_swf(cls):
    """<sub>/<class>/<class>.swf, else the one SWF in the class's folder (the Large Cabinet's is
    furniture_largecabinet.swf, the file items/bag_furniture_largecabinet.js asset_swf_v names)."""
    for sub in ('furniture_base', 'bag_furniture_cabinet_base'):
        folder = os.path.join(FURNITURE, sub, cls)
        path = os.path.join(folder, cls + '.swf')
        if os.path.exists(path):
            return path
        swfs = sorted(n for n in os.listdir(folder) if n.endswith('.swf')) if os.path.isdir(folder) else []
        if len(swfs) == 1:
            return os.path.join(folder, swfs[0])
    return None


def base_feet(classes, work):
    """Render each plain piece's base SWF at zoom 1: its trimmed size and foot, into base.json."""
    base = json.load(open(BASE)) if os.path.exists(BASE) else {}
    classes = classes or sorted(base)
    src_dir = os.path.join(work, 'bsrc')
    out_dir = os.path.join(work, 'bout')
    os.makedirs(src_dir, exist_ok=True)
    infos = {}
    for cls in classes:
        src = base_swf(cls)
        if not src:
            print('  no base SWF', cls)
            continue
        infos[cls] = (src, swfinfo.read(src))
        swfinfo.rewrite(src, os.path.join(src_dir, cls + '.swf'), pad=1.0)
    ffdec.run(['-zoom', '1', '-ignorebackground',
                    '-select', '1', '-format', 'frame:png', '-export', 'frame', out_dir, src_dir],
                   capture_output=True, text=True)
    for cls, (src, info) in infos.items():
        png = os.path.join(out_dir, cls + '.swf', '1.png')
        if not os.path.exists(png):
            print('  no render', cls)
            continue
        w, h, x, y = trim_box(png)
        row = base.get(cls, {})
        row.update({'swf': src.replace(os.path.expanduser('~'), '~'), 'sha': sha(src), 'w': w, 'h': h, 'foot': foot_of(info, y, h, 1), 'cx': cx_of(info, x, w, 1)})
        base[cls] = row
    shutil.rmtree(src_dir, ignore_errors=True)
    shutil.rmtree(out_dir, ignore_errors=True)
    json.dump(dict(sorted(base.items())), open(BASE, 'w'), indent=1)
    open(BASE, 'a').write('\n')
    print(f'{len(infos)} base pieces measured into base.json')


def bitmaps_done(row, src):
    """False when the SWF has a bitmap the render magnifies and the art was not drawn with it prepared
    (tools/swf-bitmaps: resampled once to its drawn size) at the current bitmaps.VERSION."""
    return row.get('bitmaps') == bitmaps.VERSION or not bitmaps.plan(src, ZOOM)


def guard():
    load = os.getloadavg()[0]
    free = shutil.disk_usage(os.path.expanduser('~')).free / 1e9
    if free < 4:
        sys.exit(f'stop: {free:.1f} GB free')
    return load


def lit_pass(lamps, art, work, b):
    """The lit placed frames of a batch's two-frame lamps (see the top of this file), written beside
    their unlit art. A second render, its stage padded LIT_PAD px (a ceiling lamp's light runs down past
    one stage size), so the unlit art (rendered as ever, at pad 1) keeps every pixel: its place in this
    render is found by matching it, the lit body by body_shift, and the lit frame cropped on its grid."""
    if not lamps:
        return
    import numpy as np
    from PIL import Image
    src_dir = os.path.join(work, f'litsrc{b}')
    out_dir = os.path.join(work, f'litout{b}')
    os.makedirs(src_dir, exist_ok=True)
    for key, src, *_ in lamps:
        lit_src = os.path.join(src_dir, key.replace('/', '__') + '.swf')
        swfinfo.rewrite(src, lit_src, pad_px=(LIT_PAD, LIT_PAD))
        # The lit frame's bitmaps resampled once too (tools/swf-bitmaps), as the unlit render's are,
        # so its unlit body matches and a lamp's picture or shade has no blocks lit either.
        bitmaps.prepare(lit_src, lit_src, ZOOM, origin=src)
    ffdec.run(['-zoom', str(ZOOM), '-ignorebackground', '-select', '1-2', '-format', 'frame:png',
               '-export', 'frame', out_dir, src_dir], capture_output=True, text=True)
    tmp = os.path.join(work, 'lit.png')
    for key, src, dst, png1, ox, oy, W, H in lamps:
        name = key.replace('/', '__') + '.swf'
        f1 = os.path.join(out_dir, name, '1.png')
        f2 = os.path.join(out_dir, name, f'{placed_frame(src)}.png')
        lit_dst = dst.replace(f'@{ZOOM}x.webp', f'-lit@{ZOOM}x.webp')
        # The unlit art's top-left in this render: the stage moved from one stage size in to LIT_PAD px.
        x0, x1, y0, y1 = swfinfo.read(src)['rect']
        ex, ey = round((LIT_PAD - (x1 - x0)) * ZOOM), round((LIT_PAD - (y1 - y0)) * ZOOM)
        a = np.asarray(Image.open(png1).convert('RGBA'))[oy:oy + H, ox:ox + W].astype(np.int16)
        big = np.asarray(Image.open(f1).convert('RGBA')).astype(np.int16)
        best = None
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                X, Y = ox + ex + dx, oy + ey + dy
                c = big[Y:Y + a.shape[0], X:X + a.shape[1]]
                if c.shape != a.shape:
                    continue
                d = float(np.abs(c - a).mean())
                if best is None or d < best[0]:
                    best = (d, X, Y)
        _, ux, uy = best
        sx, sy, score = body_shift(f1, f2)
        k = 1
        if score >= LIT_MATCH:
            lx, ly = ux + sx, uy + sy
        else:
            # The Rook Claw Ceiling Lamp (661): its iconic frame is the lamp at about half the size it
            # is placed at. The room draws it at Glitch's placed size: the unlit art scaled by k (the
            # piece's body, art.lit.scale) and the lit frame on it, offsets from the scaled art.
            k, (bx, by), (X, Y), score = body_fit_scaled(f1, f2)
            if score < LIT_MATCH:
                print(f'  {key}: the lit body matches the unlit only {score:.2f}: no lit art')
                art[key].pop('lit', None)
                if os.path.exists(lit_dst):
                    os.remove(lit_dst)
                continue
            lx, ly = round(X - k * (bx - ux)), round(Y - k * (by - uy))
            sx, sy = lx - ux, ly - uy
        l, t, r, b2 = lit_box(f2, lx, ly)
        # A border first, so a crop rounded out to the 1x grid past the render's edge stays whole.
        subprocess.run(['magick', f2, '-bordercolor', 'none', '-border', str(ZOOM), '-crop',
                        f'{r - l}x{b2 - t}+{l + ZOOM}+{t + ZOOM}', '+repage', '-strip', tmp], check=True)
        assert np.asarray(Image.open(tmp)).shape[:2] == (b2 - t, r - l), key
        # Light reaching the render's own edge would be cut off: LIT_PAD must grow.
        whole = np.asarray(Image.open(f2).convert('RGBA'))[:, :, 3]
        edge = max(int(whole[0].max()), int(whole[-1].max()), int(whole[:, 0].max()), int(whole[:, -1].max()))
        assert edge <= 8, f"{key}: its light reaches the render edge ({edge})"
        subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                        '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', lit_dst], check=True)
        art[key]['lit'] = {'w': (r - l) // ZOOM, 'h': (b2 - t) // ZOOM, 'x': (l - lx) // ZOOM, 'y': (t - ly) // ZOOM,
                           **({'scale': round(k, 3)} if k != 1 else {})}
        print(f'  {key}: lit body {sx},{sy} render px from the unlit (scale {k:.3f}, match {score:.2f})')
    shutil.rmtree(src_dir, ignore_errors=True)
    shutil.rmtree(out_dir, ignore_errors=True)


def main(args):
    force = '--force' in args
    work = None
    if '--work' in args:
        work = args[args.index('--work') + 1]
    if '--base' in args:
        only = [a for a in args if not a.startswith('--') and a != work]
        base_feet(only, work or tempfile.mkdtemp(prefix='furnbase-'))
        return
    if '--feet' in args:
        art = json.load(open(ART))
        feet(art, work or tempfile.mkdtemp(prefix='furnfeet-'))
        json.dump(dict(sorted(art.items())), open(ART, 'w'), indent=1)
        open(ART, 'a').write('\n')
        return
    only = [a for a in args if not a.startswith('--') and a != work]
    plan = json.load(open(PLAN))
    art = json.load(open(ART)) if os.path.exists(ART) else {}
    work = work or tempfile.mkdtemp(prefix='furnup-')
    os.makedirs(work, exist_ok=True)
    if '--drops' in args:
        drops(art, work, sorted(art))
        json.dump(dict(sorted(art.items())), open(ART, 'w'), indent=1)
        return
    todo = []
    for key, p in sorted(plan.items()):
        if only and key not in only:
            continue
        src = os.path.expanduser(p['swf'])
        digest = sha(src)
        cls, uid = key.split('/')
        dst = os.path.join(OUT, cls, f'{uid}@{ZOOM}x.webp')
        if not force and art.get(key, {}).get('sha') == digest and os.path.exists(dst) and bitmaps_done(art.get(key, {}), src):
            continue
        todo.append((key, src, digest, dst))
    # A group renders whole when any of it is due (its crop is the union of its art).
    due = {plan[key].get('group') for key, *_ in todo} - {None}
    if due:
        have = {key for key, *_ in todo}
        for key, p in sorted(plan.items()):
            if p.get('group') in due and key not in have:
                cls, uid = key.split('/')
                src = os.path.expanduser(p['swf'])
                todo.append((key, src, sha(src), os.path.join(OUT, cls, f'{uid}@{ZOOM}x.webp')))
        todo.sort()
    print(f'{len(todo)} to render in {work}')
    done = 0
    for b, batch in enumerate(batches(todo, plan)):
        while guard() > 40:
            print('load above 40, waiting')
            subprocess.run(['sleep', '60'])
        src_dir = os.path.join(work, f'src{b}')
        out_dir = os.path.join(work, f'out{b}')
        os.makedirs(src_dir, exist_ok=True)
        names, prepared = {}, {}
        for key, src, digest, dst in batch:
            name = key.replace('/', '__') + '.swf'
            names[key] = name
            swfinfo.rewrite(src, os.path.join(src_dir, name), pad=1.0, swaps=swaps_for(src, plan[key].get('parts')))
            prepared[key] = bitmaps.prepare(os.path.join(src_dir, name), os.path.join(src_dir, name), ZOOM, origin=src)
        ffdec.run(['-zoom', str(ZOOM), '-ignorebackground',
                        '-select', '1', '-format', 'frame:png', '-export', 'frame', out_dir, src_dir],
                       capture_output=True, text=True)
        boxes = crops([key for key, *_ in batch], plan, out_dir, names)
        lamps = []
        for key, src, digest, dst in batch:
            png = os.path.join(out_dir, names[key], '1.png')
            if key not in boxes:
                print('  no render', key)
                art.pop(key, None)
                continue
            w, h, x, y = boxes[key]
            if w < 4 or h < 4:
                print('  empty render', key)
                art.pop(key, None)
                continue
            W, H = w + (-w % ZOOM), h + (-h % ZOOM)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            tmp = os.path.join(work, 'tmp.png')
            subprocess.run(['magick', png, '-crop', f'{w}x{h}+{x}+{y}', '+repage', '-background', 'none',
                            '-gravity', 'South', '-extent', f'{W}x{H}', '-strip', tmp], check=True)
            subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                            '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst], check=True)
            art[key] = {'w': W // ZOOM, 'h': H // ZOOM, 'sha': digest, 'foot': foot_of(swfinfo.read(src), y, h, ZOOM), 'cx': cx_of(swfinfo.read(src), x, w, ZOOM)}
            if prepared[key]:
                art[key]['bitmaps'] = bitmaps.VERSION
            if placed_frame(src) != 1:
                # The unlit art's top-left in the render: -extent with gravity South pads (W - w) // 2
                # on the left and H - h on top.
                lamps.append((key, src, dst, png, x - (W - w) // 2, y - (H - h), W, H))
        lit_pass(lamps, art, work, b)
        drops(art, work, [row[0] for row in lamps])
        json.dump(dict(sorted(art.items())), open(ART, 'w'), indent=1)
        open(ART, 'a').write('\n')
        shutil.rmtree(src_dir, ignore_errors=True)
        shutil.rmtree(out_dir, ignore_errors=True)
        done += len(batch)
        print(f'  {done}/{len(todo)}')
    print(f'{len(art)} in art.json')


if __name__ == '__main__':
    main(sys.argv[1:])
