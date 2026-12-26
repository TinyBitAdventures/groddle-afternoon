#!/usr/bin/env python3.11
"""Render the 25 uncataloged CC0 Glitch furniture SWFs for The Testers' Lab Tiers 3 & 4.

    python3.11 -I tools/tester-lab-art/build.py [--force] [--check] [--work DIR]

Uses the exact same 3x WebP rendering pipeline and coordinate conventions as
tools/furniture-upgrades/render.py + tools/furniture-upgrades/tops.mjs:
- Rewrites each SWF with a 3x stage (tools/icon-hires/swfinfo.rewrite, pad=1.0) so
  art extending past its authored stage is never clipped.
- Resamples magnified embedded bitmaps once with Lanczos (tools/swf-bitmaps/bitmaps.py).
- Exports frame 1 at ZOOM=3 via FFDec (tools/ffdec.py, Java 21, MSAA grid 4, -ignorebackground).
- Alpha-trims, pads South-aligned to a multiple of 3 so 1x dimensions are whole integers,
  and encodes to public/assets/sprites/furniture/lab/<id>@3x.webp with cwebp
  (quality 88, method 4, sharp_yuv, lossless alpha).
- Measures 1x w, h, foot (stage bottom minus art bottom), cx (art centre minus stage centre),
  and top (median first >=128 alpha row over middle 40% columns) for surface-bearing classes.
- For two-frame pieces whose placed scene "1" is on frame 2 (e.g. lab_pedestal_spotlight),
  also renders <id>-lit@3x.webp aligned to the unlit body and records art.lit.
- Writes tools/tester-lab-art/art.json and generates public/js/tester-lab-furniture-data.js.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(SPIKE, 'tools/icon-hires'))
import swfinfo  # noqa: E402
sys.path.insert(0, os.path.join(SPIKE, 'tools'))
import ffdec  # noqa: E402
sys.path.insert(0, os.path.join(SPIKE, 'tools/swf-bitmaps'))
import bitmaps  # noqa: E402

FURNITURE_ROOT = os.environ.get('GLITCH_ITEMS') or os.path.expanduser(
    '~/Documents/glitch-audit/glitch-items/furniture'
)
OUT_DIR = os.path.join(SPIKE, 'public/assets/sprites/furniture/lab')
ART_URL_PREFIX = 'assets/sprites/furniture/lab'
ART_JSON = os.path.join(HERE, 'art.json')
DATA_JS = os.path.join(SPIKE, 'public/js/tester-lab-furniture-data.js')

ZOOM = 3
SOLID = 200
LIT_PAD = 300
LIT_MATCH = 0.9
MIDDLE = (0.3, 0.7)
TOP_ALPHA = 128

# Classes in FURNITURE_CATALOG that have `surface` (items can rest on top).
SURFACE_CLASSES = frozenset({
    'bag_furniture_smallcabinet',
    'furniture_sidetable',
    'furniture_table',
    'furniture_coffeetable',
    'bag_furniture_cabinet',
})

# #1893: walldeco_tii.swf was authored ~1.55x taller (124 px) than the other 10 Giant Wall Crests
# (74-88 px, median 80 px). Normalize its height so all 11 crests match when displayed together.
MAX_HEIGHT_1X = {
    'lab_crest_tii': 80,
}

# The 25 uncataloged CC0 Glitch furniture SWFs for The Testers' Lab Tiers 3 & 4.
ITEMS = (
    # Tier 3 Pack (16 styles)
    ('lab_crest_alph', 'furniture_walldeco', 'Alph Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_furniture_walldeco_alph.swf'),
    ('lab_crest_cosma', 'furniture_walldeco', 'Cosma Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_cosma.swf'),
    ('lab_crest_friendly', 'furniture_walldeco', 'Friendly Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_friendly.swf'),
    ('lab_crest_grendaline', 'furniture_walldeco', 'Grendaline Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_grendaline.swf'),
    ('lab_crest_humbaba', 'furniture_walldeco', 'Humbaba Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_humbaba.swf'),
    ('lab_crest_lem', 'furniture_walldeco', 'Lem Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_lem.swf'),
    ('lab_crest_mab', 'furniture_walldeco', 'Mab Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_mab.swf'),
    ('lab_crest_pot', 'furniture_walldeco', 'Pot Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_pot.swf'),
    ('lab_crest_spriggan', 'furniture_walldeco', 'Spriggan Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_spriggan.swf'),
    ('lab_crest_tii', 'furniture_walldeco', 'Tii Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_tii.swf'),
    ('lab_crest_zille', 'furniture_walldeco', 'Zille Wall Crest', 3,
     'furniture_walldeco/furniture_walldeco_walldeco_zille.swf'),
    ('lab_sdb_diorama_blue', 'bag_furniture_sdb', 'Blue Diorama Display Box', 3,
     'bag_furniture_sdb/bag_furniture_sdb_blue_diorama_display_box.swf'),
    ('lab_sdb_diorama_grey', 'bag_furniture_sdb', 'Grey Diorama Display Box', 3,
     'bag_furniture_sdb/bag_furniture_sdb_grey_diorama_display_box.swf'),
    ('lab_sdb_diorama_white', 'bag_furniture_sdb', 'White Diorama Display Box', 3,
     'bag_furniture_sdb/bag_furniture_sdb_white_diorama_display_box.swf'),
    ('lab_cab_thought_bubble', 'bag_furniture_wallcabinet', 'Thought Bubble Wall Cabinet', 3,
     'bag_furniture_wallcabinet/bag_furniture_wallcabinet_thought_bubble_wall_cabinet.swf'),
    ('lab_lamp_mangosteen', 'furniture_ceilinglamp', 'Mangosteen Lamp', 3,
     'furniture_ceilinglamp/furniture_ceilinglamp_mangosteen_lamp.swf'),
    # Tier 4 Pack (9 styles)
    ('lab_chest_treasure', 'bag_furniture_smallcabinet', 'Treasure Chest', 4,
     'bag_furniture_smallcabinet/bag_furniture_smallcabinet_treasure_chest.swf'),
    ('lab_chest_pig', 'bag_furniture_smallcabinet', 'Pig Treasure Chest', 4,
     'bag_furniture_smallcabinet/bag_furniture_smallcabinet_pig_treasure_chest.swf'),
    ('lab_trunk_antique', 'bag_furniture_smallcabinet', 'Antique Trunk', 4,
     'bag_furniture_smallcabinet/bag_furniture_smallcabinet_antique_trunk.swf'),
    ('lab_pedestal_golden', 'furniture_sidetable', 'Golden Pedestal', 4,
     'furniture_sidetable/furniture_sidetable_golden_pedestal.swf'),
    ('lab_pedestal_spotlight', 'furniture_sidetable', 'Spotlight Pedestal', 4,
     'furniture_sidetable/furniture_sidetable_spotlight_pedestal.swf'),
    ('lab_table_pig', 'furniture_table', 'Pig Table', 4,
     'furniture_table/furniture_table_pig_table.swf'),
    ('lab_table_tea', 'furniture_coffeetable', 'Japanese Tea Table', 4,
     'furniture_coffeetable/furniture_coffeetable_japanese_tea_table.swf'),
    ('lab_deco_fire_egg', 'furniture_roomdeco', 'Fire Egg', 4,
     'furniture_roomdeco/furniture_roomdeco_fire_egg.swf'),
    ('lab_cab_eggplant', 'bag_furniture_cabinet', 'Eggplant Cabinet', 4,
     'bag_furniture_cabinet/bag_furniture_cabinet_eggplant_cabinet.swf'),
)


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:16]


def trim_box(path):
    out = subprocess.run(
        ['magick', path, '-format', '%@', 'info:'],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    w, rest = out.split('x', 1)
    h, x, y = rest.replace('+', ' ').split()
    return int(w), int(h), int(x), int(y)


def foot_of(info, y, h, zoom):
    """Stage bottom minus art bottom at 1x (matches tools/furniture-upgrades/render.py)."""
    _x0, _x1, y0, y1 = info['rect']
    return round(((y1 - y0) * 2 * zoom - (y + h)) / zoom)


def cx_of(info, x, w, zoom):
    """Art centre minus stage centre at 1x, facing right (matches render.py)."""
    x0, x1, _y0, _y1 = info['rect']
    return round(((x + w / 2) - (x1 - x0) * 1.5 * zoom) / zoom)


def placed_frame(src):
    """Scene '1' frame index (1 for static pieces, 2 for iconic + lit two-frame pieces)."""
    return swfinfo.read(src)['scenes'].get('1', 1)


def visible_top(webp_path, h_1x):
    """Median first row with alpha >= TOP_ALPHA over middle 40% columns, in 1x px (matches tops.mjs)."""
    import math
    import numpy as np
    from PIL import Image
    alpha = np.asarray(Image.open(webp_path).convert('RGBA'))[:, :, 3]
    h, w = alpha.shape
    c0 = math.floor(w * MIDDLE[0])
    c1 = math.ceil(w * MIDDLE[1])
    rows = []
    for x in range(c0, c1):
        col = alpha[:, x]
        hits = np.flatnonzero(col >= TOP_ALPHA)
        if hits.size:
            rows.append(int(hits[0]))
    if not rows:
        return None
    rows.sort()
    med = rows[len(rows) // 2]
    k = h / h_1x
    return math.floor(med / k)


def body_mask(png):
    import numpy as np
    from PIL import Image
    return np.asarray(Image.open(png).convert('RGBA'))[:, :, 3] > SOLID


def best_shift(a, b, est, reach=6):
    import numpy as np
    H, W = a.shape
    best = None
    for dy in range(est[1] - reach, est[1] + reach + 1):
        for dx in range(est[0] - reach, est[0] + reach + 1):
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
    import numpy as np
    a, b = body_mask(png1), body_mask(png2)
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    est = (int(round((xb.min() + xb.max() - xa.min() - xa.max()) / 2)), int(yb.max() - ya.max()))
    score, dx, dy = best_shift(a, b, est)
    return dx, dy, score


def body_fit_scaled(png1, png2):
    import numpy as np
    from PIL import Image
    a, b = body_mask(png1), body_mask(png2)
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    wa, ha = xa.max() - xa.min() + 1, ya.max() - ya.min() + 1
    wb, hb = xb.max() - xb.min() + 1, yb.max() - yb.min() + 1
    k = (wb / wa + hb / ha) / 2
    crop = a[ya.min():ya.max() + 1, xa.min():xa.max() + 1]
    big = np.asarray(
        Image.fromarray(crop.astype(np.uint8) * 255).resize((round(wa * k), round(ha * k)), Image.NEAREST)
    ) > 127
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
    w, h, x, y = trim_box(png)
    l = ox + ZOOM * ((x - ox) // ZOOM)
    t = oy + ZOOM * ((y - oy) // ZOOM)
    r = ox + ZOOM * -((ox - x - w) // ZOOM)
    b = oy + ZOOM * -((oy - y - h) // ZOOM)
    return l, t, r, b


def lit_pass(lamps, art, work):
    """Render placed lit frame 2 for two-frame pieces (identical to tools/furniture-upgrades/render.py)."""
    if not lamps:
        return
    import numpy as np
    from PIL import Image
    src_dir = os.path.join(work, 'litsrc')
    out_dir = os.path.join(work, 'litout')
    os.makedirs(src_dir, exist_ok=True)
    for item_id, src, *_ in lamps:
        lit_src = os.path.join(src_dir, item_id + '.swf')
        swfinfo.rewrite(src, lit_src, pad_px=(LIT_PAD, LIT_PAD))
        bitmaps.prepare(lit_src, lit_src, ZOOM, origin=src)
    ffdec.run(
        ['-zoom', str(ZOOM), '-ignorebackground', '-select', '1-2', '-format', 'frame:png',
         '-export', 'frame', out_dir, src_dir],
        capture_output=True, text=True, check=True,
    )
    tmp = os.path.join(work, 'lit.png')
    for item_id, src, dst, png1, ox, oy, W, H in lamps:
        name = item_id + '.swf'
        f1 = os.path.join(out_dir, name, '1.png')
        f2 = os.path.join(out_dir, name, f'{placed_frame(src)}.png')
        lit_dst = dst.replace(f'@{ZOOM}x.webp', f'-lit@{ZOOM}x.webp')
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
            k, (bx, by), (X, Y), score = body_fit_scaled(f1, f2)
            if score < LIT_MATCH:
                print(f'  {item_id}: lit body matches unlit only {score:.2f}: skipping lit art')
                art[item_id].pop('lit', None)
                if os.path.exists(lit_dst):
                    os.remove(lit_dst)
                continue
            lx, ly = round(X - k * (bx - ux)), round(Y - k * (by - uy))
            sx, sy = lx - ux, ly - uy
        l, t, r, b2 = lit_box(f2, lx, ly)
        subprocess.run(
            ['magick', f2, '-bordercolor', 'none', '-border', str(ZOOM), '-crop',
             f'{r - l}x{b2 - t}+{l + ZOOM}+{t + ZOOM}', '+repage', '-strip', tmp],
            check=True,
        )
        assert np.asarray(Image.open(tmp)).shape[:2] == (b2 - t, r - l), item_id
        whole = np.asarray(Image.open(f2).convert('RGBA'))[:, :, 3]
        edge = max(int(whole[0].max()), int(whole[-1].max()), int(whole[:, 0].max()), int(whole[:, -1].max()))
        assert edge <= 8, f'{item_id}: light reaches render edge ({edge})'
        subprocess.run(
            ['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
             '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', lit_dst],
            check=True,
        )
        art[item_id]['lit'] = {
            'w': (r - l) // ZOOM,
            'h': (b2 - t) // ZOOM,
            'x': (l - lx) // ZOOM,
            'y': (t - ly) // ZOOM,
            **({'scale': round(k, 3)} if k != 1 else {}),
        }
        print(f'  {item_id}: lit body {sx},{sy} render px from unlit (scale {k:.3f}, match {score:.2f})')
    shutil.rmtree(src_dir, ignore_errors=True)
    shutil.rmtree(out_dir, ignore_errors=True)


def bitmaps_done(row, src):
    return row.get('bitmaps') == bitmaps.VERSION or not bitmaps.plan(src, ZOOM)


def render_data_module(art):
    """Build the JS text for public/js/tester-lab-furniture-data.js."""
    entries = {}
    for item_id, cls, name, tier, _rel in ITEMS:
        a = art[item_id]
        art_obj = {
            'path': f'{ART_URL_PREFIX}/{item_id}@{ZOOM}x.webp',
            'w': a['w'],
            'h': a['h'],
            'foot': a['foot'],
        }
        if 'top' in a and a['top'] is not None:
            art_obj['top'] = a['top']
        if 'lit' in a:
            lit = a['lit']
            art_obj['lit'] = {
                'path': f'{ART_URL_PREFIX}/{item_id}-lit@{ZOOM}x.webp',
                'w': lit['w'],
                'h': lit['h'],
                'x': lit['x'],
                'y': lit['y'],
                **({'scale': lit['scale']} if 'scale' in lit else {}),
            }
        entries[item_id] = {
            'id': item_id,
            'cls': cls,
            'name': name,
            'tier': tier,
            'art': art_obj,
        }
    body = json.dumps(entries, indent=1)
    return (
        '/**\n'
        ' * Generated by tools/tester-lab-art/build.py from uncataloged CC0 Glitch furniture SWFs\n'
        ' * (glitch-items/furniture) for The Testers\' Lab Tiers 3 & 4. Do not edit by hand.\n'
        ' *\n'
        ' * TESTER_LAB_EXTRA_FURNITURE[id] = { id, cls, name, tier, art }\n'
        ' *   art matches js/furniture-upgrades-data.js row.art:\n'
        ' *     { path, w, h, foot[, top][, lit] }\n'
        ' *     - path: 3x WebP under public/ (textures.js reads @3x from the filename)\n'
        ' *     - w, h: trimmed 1x logical size\n'
        ' *     - foot: 1x px from SWF stage bottom centre to art bottom (render.py convention)\n'
        ' *     - top: 1x px from art top edge to visible surface over middle 40% (surface classes)\n'
        ' *     - lit: optional two-frame placed lit art { path, w, h, x, y[, scale] }\n'
        ' */\n\n'
        f'export const TESTER_LAB_EXTRA_FURNITURE = Object.freeze({body});\n\n'
        'export const TESTER_LAB_EXTRA_FURNITURE_LIST = Object.freeze(Object.values(TESTER_LAB_EXTRA_FURNITURE));\n'
    )


def check_outputs(art):
    problems = []
    for item_id, cls, _name, _tier, rel in ITEMS:
        a = art.get(item_id)
        if not a:
            problems.append(f'{item_id}: missing in art.json')
            continue
        dst = os.path.join(OUT_DIR, f'{item_id}@{ZOOM}x.webp')
        if not os.path.exists(dst):
            problems.append(f'{item_id}: missing {dst}')
        if 'lit' in a:
            lit_dst = os.path.join(OUT_DIR, f'{item_id}-lit@{ZOOM}x.webp')
            if not os.path.exists(lit_dst):
                problems.append(f'{item_id}: missing {lit_dst}')
        if cls in SURFACE_CLASSES and a.get('top') is None:
            problems.append(f'{item_id}: surface class {cls} missing top')
        src = os.path.join(FURNITURE_ROOT, rel)
        if os.path.exists(src) and a.get('sha') != sha(src):
            problems.append(f'{item_id}: SWF hash changed')
    expected_js = render_data_module(art) if not problems else ''
    if not problems:
        if not os.path.exists(DATA_JS) or open(DATA_JS, encoding='utf-8').read() != expected_js:
            problems.append(f'{os.path.relpath(DATA_JS, SPIKE)} is stale')
    if problems:
        print('\n'.join(problems), file=sys.stderr)
        sys.exit(1)
    print(f'ok: {len(ITEMS)} Tester Lab furniture styles verified')


def main(args):
    force = '--force' in args
    check = '--check' in args
    work = None
    if '--work' in args:
        work = args[args.index('--work') + 1]

    art = json.load(open(ART_JSON, encoding='utf-8')) if os.path.exists(ART_JSON) else {}
    if check:
        check_outputs(art)
        return

    todo = []
    for item_id, cls, name, tier, rel in ITEMS:
        src = os.path.join(FURNITURE_ROOT, rel)
        if not os.path.exists(src):
            sys.exit(f'missing SWF: {src}')
        digest = sha(src)
        dst = os.path.join(OUT_DIR, f'{item_id}@{ZOOM}x.webp')
        row = art.get(item_id, {})
        needs_lit = placed_frame(src) != 1 and not os.path.exists(dst.replace(f'@{ZOOM}x.webp', f'-lit@{ZOOM}x.webp'))
        needs_top = cls in SURFACE_CLASSES and row.get('top') is None
        needs_scale = item_id in MAX_HEIGHT_1X and row.get('h') != MAX_HEIGHT_1X[item_id]
        if not force and row.get('sha') == digest and os.path.exists(dst) and bitmaps_done(row, src) and not needs_lit and not needs_top and not needs_scale:
            continue
        todo.append((item_id, cls, name, tier, src, digest, dst))

    if todo:
        own_work = work is None
        work = work or tempfile.mkdtemp(prefix='testerlab-art-')
        os.makedirs(work, exist_ok=True)
        src_dir = os.path.join(work, 'src')
        out_dir = os.path.join(work, 'out')
        os.makedirs(src_dir, exist_ok=True)
        os.makedirs(OUT_DIR, exist_ok=True)
        print(f'Rendering {len(todo)}/{len(ITEMS)} SWFs at {ZOOM}x in {work}...')

        prepared = {}
        infos = {}
        for item_id, _cls, _name, _tier, src, _digest, _dst in todo:
            infos[item_id] = swfinfo.read(src)
            rewritten = os.path.join(src_dir, item_id + '.swf')
            swfinfo.rewrite(src, rewritten, pad=1.0)
            prepared[item_id] = bitmaps.prepare(rewritten, rewritten, ZOOM, origin=src)

        ffdec.run(
            ['-zoom', str(ZOOM), '-ignorebackground', '-select', '1',
             '-format', 'frame:png', '-export', 'frame', out_dir, src_dir],
            capture_output=True, text=True, check=True,
        )

        lamps = []
        tmp = os.path.join(work, 'tmp.png')
        for item_id, cls, _name, _tier, src, digest, dst in todo:
            png = os.path.join(out_dir, item_id + '.swf', '1.png')
            if not os.path.exists(png):
                sys.exit(f'FFDec produced no frame 1 for {item_id}')
            w, h, x, y = trim_box(png)
            if w < 4 or h < 4:
                sys.exit(f'Empty render ({w}x{h}) for {item_id}')
            scale = 1.0
            max_h_1x = MAX_HEIGHT_1X.get(item_id)
            if max_h_1x and h > max_h_1x * ZOOM:
                target_h = max_h_1x * ZOOM
                target_w = max(ZOOM, round(w * target_h / h))
                scale = target_h / h
                W, H = target_w + (-target_w % ZOOM), target_h
                subprocess.run(
                    ['magick', png, '-crop', f'{w}x{h}+{x}+{y}', '+repage',
                     '-filter', 'Lanczos', '-resize', f'{target_w}x{target_h}!',
                     '-background', 'none', '-gravity', 'South', '-extent', f'{W}x{H}',
                     '-strip', tmp],
                    check=True,
                )
            else:
                W, H = w + (-w % ZOOM), h + (-h % ZOOM)
                subprocess.run(
                    ['magick', png, '-crop', f'{w}x{h}+{x}+{y}', '+repage',
                     '-background', 'none', '-gravity', 'South', '-extent', f'{W}x{H}',
                     '-strip', tmp],
                    check=True,
                )
            subprocess.run(
                ['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4',
                 '-sharp_yuv', '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst],
                check=True,
            )
            info = infos[item_id]
            w_1x, h_1x = W // ZOOM, H // ZOOM
            row = {
                'w': w_1x,
                'h': h_1x,
                'sha': digest,
                'foot': round(foot_of(info, y, h, ZOOM) * scale),
                'cx': round(cx_of(info, x, w, ZOOM) * scale),
            }
            if prepared[item_id]:
                row['bitmaps'] = bitmaps.VERSION
            if cls in SURFACE_CLASSES:
                row['top'] = visible_top(dst, h_1x)
            art[item_id] = row
            if placed_frame(src) != 1:
                lamps.append((item_id, src, dst, png, x - (W - w) // 2, y - (H - h), W, H))
            print(f'  {item_id:25s} {w_1x:3d}x{h_1x:<3d} (3x {W}x{H}) foot={row["foot"]:4d} cx={row["cx"]:3d}'
                  + (f' top={row["top"]}' if 'top' in row else ''))

        lit_pass(lamps, art, work)

        if own_work:
            shutil.rmtree(work, ignore_errors=True)
    else:
        print(f'All {len(ITEMS)} SWFs up to date.')

    ordered_art = {item_id: art[item_id] for item_id, *_ in ITEMS}
    with open(ART_JSON, 'w', encoding='utf-8') as f:
        json.dump(ordered_art, f, indent=1)
        f.write('\n')

    js_text = render_data_module(ordered_art)
    with open(DATA_JS, 'w', encoding='utf-8') as f:
        f.write(js_text)
    print(f'Wrote {os.path.relpath(ART_JSON, SPIKE)} and {os.path.relpath(DATA_JS, SPIKE)} ({len(ordered_art)} items)')


if __name__ == '__main__':
    main(sys.argv[1:])
