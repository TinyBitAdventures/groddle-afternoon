#!/usr/bin/env python3.11
"""Sharp street decos: SVG or a sized WebP for decos the streets draw larger than their files.

build.py ships every deco at 2x (<name>.webp) and most at 3x (<name>@1.5x.webp), which is plenty
for a deco drawn at about half its PNG size. Some placements stretch a small deco far past that:
Guillermo Gamera Way's chimney_yellow_front_01 (front layer) is 268 x 887 world px from a 3x file
of 171 x 573, about 6x magnified on a 4x backing store. This tool finds those and ships a copy
sized to the need, from the same CC0 bundle SWF (tinyspeck/glitch-locations; FFDec reads it, never
runs it).

Measure (no rendering): every drawn deco on every street in index.json, every deco a home
street or back-yard style draws (js/home-styles-data.js looks, home_placements) and every deco a
rebuilt quest room draws with js/quest-rooms/kit.js deco() (room_placements), every room and race course drawn from a
measured layout (measured_streets, layer by layer as a street), the house on a home or
neighbour's street (house_placements), middleground and the
layers drawn in front of it (layers behind it load the 2x file on purpose, js/street-render.js;
blurred layers bake at reduced resolution; hidden layers never draw). Parallax and T_ layers are
only offset, never scaled, so a deco's w x h is its on-screen size in view px. The renderer draws
R backing px per view px (css width / 960 x devicePixelRatio, capped at 4: js/render-density.js);
worst case R = 4. ratio = w x R / texels of the file loaded there (3x where it has one), max of
both axes. Candidates: ratio >= `ratio_min`, or ratio >= `front_min` on a layer that draws over the
avatars, with hard edges in the shipped file (`edge` >= `edge_min`: 99th percentile neighbour step,
0-255; skies, glows and gradients score under 20 and look the same magnified), or, drawn well above
their size on a near or home placement (ratio >= `outline_ratio`), a hard outline (`outline`: the
99.9th percentile, which a big flat deco's crisp outline reaches though its inside has no steps:
G1172; far and blurred placements keep the edge rule but for SEALED_OUTLINE). Decos with no SWF
or a kept PNG (build.py mode png) are listed as skipped.

Format, decided per deco by measurement against FFDec's raster render:
- svg: FFDec's SVG export (stage viewBox added, FFDec attributes stripped), rasterised by
  Chromium the way the game does it (Image -> canvas drawImage at the asked size). Shipped when it
  has no embedded bitmaps and matches the raster render (`svg_rgb`, `svg_alpha`, `svg_bad`):
  FFDec's SVG export drops some placement colour transforms (alpha) and draws masks differently.
  Bytes are tiny; the game rasterises it at the screen's need (js/deco-hires.js sharpDeco).
  Seams (G1162): Chromium's raster must be as solid inside as the PNG (build.seam_gaps <= build.py
  `seam_max`; where the PNG is other art, as FFDec's sealed render); an export with FFDec's seams ships sealed (seal_svg: each opaque region gets a thin
  stroke of its own fill, so shared edges are solid as Flash drew them; `sealed` in
  the row) when that copy passes the same checks, else the WebP ships. The FFDec check
  render and the WebPs come from the sealed raster render (build.seal_seams).
- aligned webp (ALIGN_TO_PNG): a deco kept as its PNG only because the PNG frames the same art a
  few px off the SWF's stage gets the raster render registered onto the PNG's frame.
- webp: otherwise the raster render sized to `target` texels per view px at the largest near
  placement, <name>@<res>x.webp (res texels per logical px, steps of 0.25, longest side at most
  `webp_max_side`), encoded like build.py.

Usage (python3.11 has numpy + Pillow; FFDec needs Java 21; cwebp 1.6; node + Playwright):
  python3.11 -I tools/deco-pipeline/sharp.py --measure [--out report.json]   (ranked report only)
  python3.11 -I tools/deco-pipeline/sharp.py --work <scratch dir> [--only a,b] [--force]
  python3.11 -I tools/deco-pipeline/sharp.py --check        (no rendering; exit 1 on any problem)
The build is incremental (a deco is redone when its SWF, the shipped file it was measured on or the
settings change). Set BROWSER_LOCK=<dir> to take a mkdir lock around the Chromium step.
"""
import argparse, collections, concurrent.futures, hashlib, itertools, json, math, os, re, shutil, subprocess, sys, time

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import build  # noqa: E402  (deco-pipeline: paths, encode, stage_resample, FFDec helpers)
audit = build.audit

PUBLIC = build.PUBLIC
OUT = build.OUT
STREETS = build.STREETS
SHARP_PLAN = os.path.join(HERE, 'plan-sharp.json')
SHARP_JS = os.path.join(PUBLIC, 'js', 'deco-sharp-list.js')
RASTER_JS = os.path.join(HERE, 'svg-raster.mjs')
SPIKE = build.SPIKE

SETTINGS = {
    'version': 1,
    'R': 4.0,             # worst-case backing px per view px (render-density.js MAX_RENDER_RESOLUTION)
    'ratio_min': 1.5,     # needed / available texels at R that counts as blurry
    'front_min': 1.0,     # the same on a layer drawn over the avatars
    'edge_min': 40.0,     # hard-edge score of the shipped file (0-255) below which magnifying shows nothing
    'outline_ratio': 2.0, # ratio at or above which a deco also counts by its outline score (G1172)
    'target': 3.0,        # WebP texels per view px at the largest near placement: what a 3x deco drawn at half its PNG size gets
    'webp_max_side': 4096,
    'svg_rgb': 2.0,       # SVG (Chromium) vs FFDec raster: mean premultiplied RGB difference, visible px
    'svg_alpha': 3.0,     #                                  mean alpha difference
    'svg_bad': 3.0,       #                                  % of visible px off by more than 32 (both after check_box)
    'check_side': 1200,   # longest side of the SVG check renders
    'check_box': 4,       # box filter (px) both check renders get before they are compared
    'seal_stroke': 0.75,  # stage px (the SVG's own px) of the own-colour stroke seal_svg gives each opaque region (G1162)
}


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def blur_size(filters):
    try:
        n = int(float((filters or {}).get('blur') or 0))
    except (TypeError, ValueError):
        n = 0
    return n if n > 1 else 0


def deco_twins():
    text = open(os.path.join(PUBLIC, 'js', 'street-render.js')).read()
    m = re.search(r'export const DECO_TWINS = Object\.freeze\(\{(.*?)\}\);', text, re.S)
    return dict(re.findall(r"(\w+):\s*'(\w+)'", m.group(1))) if m else {}


def shipped_file(row):
    """(path, size) of the file the game loads for a near layer (3x where there is one)."""
    if row.get('hires'):
        return os.path.join(OUT, row['name'] + '@1.5x.webp'), row['size3']
    return os.path.join(OUT, row['name'] + '.webp'), row['size2']


# ---------- measure ----------

LUM = (0.212671, 0.71516, 0.072169)


def _mul(cur, oth):
    out = [0.0] * 20
    for y in range(4):
        for x in range(5):
            i = y * 5
            out[i + x] = oth[i] * cur[x] + oth[i + 1] * cur[x + 5] + oth[i + 2] * cur[x + 10] + oth[i + 3] * cur[x + 15] + (oth[i + 4] if x == 4 else 0)
    return out


def layer_matrix(f):
    """js/street-render.js glitchLayerMatrix (quasimondo's ColorMatrix: colorize, contrast,
    saturation, brightness), or None."""
    f = f or {}
    num = lambda k: float(f.get(k) or 0)
    b, c, sat, ta, tc = num('brightness'), num('contrast'), num('saturation'), num('tintAmount'), int(num('tintColor'))
    if not (b or c or sat or ta):
        return None
    m = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]
    if ta:
        a = ta / 100
        r, g, bl = ((tc >> 16) & 255) / 255, ((tc >> 8) & 255) / 255, (tc & 255) / 255
        inv = 1 - a
        m = _mul(m, [inv + a * r * LUM[0], a * r * LUM[1], a * r * LUM[2], 0, 0, a * g * LUM[0], inv + a * g * LUM[1], a * g * LUM[2], 0, 0,
                     a * bl * LUM[0], a * bl * LUM[1], inv + a * bl * LUM[2], 0, 0, 0, 0, 0, 1, 0])
    if c:
        k = c / 100 + 1
        o = 128 * (1 - k)
        m = _mul(m, [k, 0, 0, 0, o, 0, k, 0, 0, o, 0, 0, k, 0, o, 0, 0, 0, 1, 0])
    if sat:
        sv = sat / 100 + 1
        inv = 1 - sv
        ir, ig, ib = inv * LUM[0], inv * LUM[1], inv * LUM[2]
        m = _mul(m, [ir + sv, ig, ib, 0, 0, ir, ig + sv, ib, 0, 0, ir, ig, ib + sv, 0, 0, 0, 0, 0, 1, 0])
    if b:
        m = _mul(m, [1, 0, 0, 0, b, 0, 1, 0, 0, b, 0, 0, 1, 0, b, 0, 0, 0, 1, 0])
    return m


def matrix_gain(f):
    """How much a layer's colour matrix scales a grey edge (1 without one): a contrast of -50
    halves every step, so the deco's art shows half as sharp an edge."""
    m = layer_matrix(f)
    if not m:
        return 1.0
    return max(abs(m[i * 5] + m[i * 5 + 1] + m[i * 5 + 2]) for i in range(3))


def blur_bake_res(size, R=4.0):
    """js/street-render.js blurBakeResolution: texels per layer px a blurred layer is baked at."""
    want = min(R, 4 / size)
    return 2 if want >= 2 else 1 if want >= 1 else 0.5


MEASURED_JS = """
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const js = process.argv[1];
const { measuredStreet } = await import(pathToFileURL(`${js}/measured-room.js`));
const out = [];
for (const dir of ['quest-rooms', 'races', '.']) {
  for (const f of readdirSync(`${js}/${dir}`).filter((n) => /-(art|layout)\\.js$/.test(n)).sort()) {
    for (const [name, layout] of Object.entries(await import(pathToFileURL(`${js}/${dir}/${f}`)))) {
      if (!Array.isArray(layout?.size) || !Array.isArray(layout.layers) || !Array.isArray(layout.sky)) continue;
      const label = `measured ${f.replace(/-(art|layout)\\.js$/, '')}${name === 'LAYOUT' ? '' : ` ${name}`}`;
      out.push(measuredStreet(layout, { tsid: label, label }));
    }
  }
}
process.stdout.write(JSON.stringify(out));
"""


def measured_streets():
    """The rooms and race courses drawn from a measured layout (js/measured-room.js), as the street JSON the street
    renderer gets: their pieces take a street's sharp copies, so they are measured as a street's."""
    r = subprocess.run(['node', '--input-type=module', '-e', MEASURED_JS, os.path.join(PUBLIC, 'js')], capture_output=True, text=True, check=True)
    return [(st['tsid'], st) for st in json.loads(r.stdout)]


def placements(plan):
    """Every drawn deco: dict(sprite, tsid, street, layer, cls, blur (box px, 0 for none), gain, w, h)."""
    idx = json.load(open(os.path.join(STREETS, 'index.json')))['streets']
    manifest = set(json.load(open(build.MANIFEST)))
    twins = deco_twins()
    out = []
    streets = ((tsid, os.path.join(PUBLIC, meta['file'])) for tsid, meta in sorted(idx.items()))
    streets = ((tsid, json.load(open(path))) for tsid, path in streets if os.path.exists(path))
    for tsid, st in itertools.chain(streets, measured_streets()):
        layers = st.get('layers') or []
        mz = next((l.get('z', i) for i, l in enumerate(layers) if l.get('id') == 'middleground'), None)
        for i, l in enumerate(layers):
            if l.get('id') != 'middleground' and l.get('hidden') is True:
                continue
            z = l.get('z', i)
            if l.get('id') == 'middleground' or mz is None:
                cls = 'middle'
            elif z > mz:
                cls = 'front'
            elif z < mz:
                cls = 'far'
            else:
                cls = 'middle'
            blur = blur_size(l.get('filters'))
            blurred = blur > 0
            gain = round(matrix_gain(l.get('filters')), 3)
            for d in l.get('decos') or []:
                # A deco naming its own file (src: the subway's subway1.swf art, js/subway.js) is not the library's.
                if d.get('src'):
                    continue
                sp = d.get('sprite')
                sp = sp if sp in manifest else twins.get(sp, sp)
                if sp not in manifest or sp not in plan:
                    continue
                L = plan[sp]['size2']
                out.append(dict(sprite=sp, tsid=tsid, street=st.get('label'), layer=l.get('id'), cls=cls, blurred=blurred, blur=blur, gain=gain,
                                w=abs(d.get('w') or 0) or L[0], h=abs(d.get('h') or 0) or L[1], sized=bool(d.get('w')) and bool(d.get('h'))))
    return out


HOME_STYLES_JS = os.path.join(PUBLIC, 'js', 'home-styles-data.js')


def home_placements(plan):
    """Every deco a built home street or back-yard look draws (js/features/homes-feature.js
    drawLandscape: parallax layers, the field's near row and the street's trim). Those sprites load
    the deco's usual file (3x where it has one) on every layer and are never blurred or recoloured
    by a matrix, so all count as near; w x h is item w x h x scale in view px. A `.svg` item (a
    hand-exported SVG) is measured as its deco. Same dicts as placements(), cls 'home'."""
    out = []
    for line in open(HOME_STYLES_JS, encoding='utf-8'):
        line = line.strip()
        if not line.startswith('{"key"'):
            continue
        row = json.loads(line.rstrip(','))
        look = row.get('look')
        if not row.get('built') or not look:
            continue
        groups = [(f'layer {i}', l.get('items') or []) for i, l in enumerate(look.get('layers') or [])]
        groups += [('near', look.get('near') or []), ('trim', look.get('trim') or [])]
        for layer, items in groups:
            for it in items:
                for v in [it] + [dict(it, **a) for a in it.get('alts') or []]:
                    sp = re.sub(r'\.svg$', '', v['s'])
                    if sp not in plan:
                        continue
                    k = float(v.get('scale') or 1)
                    out.append(dict(sprite=sp, tsid=row['key'], street=f"home style {row['label']}", layer=layer, cls='home',
                                    blurred=False, blur=0, gain=1.0, w=round(v['w'] * k, 2), h=round(v['h'] * k, 2), sized=True))
    return out


HOUSE_FILES = (os.path.join(PUBLIC, 'js', 'features', 'homes-feature.js'), os.path.join(PUBLIC, 'js', 'neighbours.js'))
HOUSE_ROW = re.compile(r"path: '(door_asset_house_\w+)', w: (\d+(?:\.\d+)?), h: (\d+(?:\.\d+)?), scale: (\d+(?:\.\d+)?)")


def house_placements(plan):
    """The house on a home street (homes-feature.js HOUSES, drawn through its landscape artist) and
    on a neighbour's street (neighbours.js, features/neighbour-scene.js): w x h x scale in view px,
    near, cls 'home'."""
    out = []
    for path in HOUSE_FILES:
        text = open(path, encoding='utf-8').read()
        for m in HOUSE_ROW.finditer(text):
            sp, w, h, k = m.group(1), float(m.group(2)), float(m.group(3)), float(m.group(4))
            if sp not in plan:
                continue
            out.append(dict(sprite=sp, tsid=f'{os.path.basename(path)}:{text.count(chr(10), 0, m.start()) + 1}', street=f'home house {sp}',
                            layer='house', cls='home', blurred=False, blur=0, gain=1.0, w=round(w * k, 2), h=round(h * k, 2), sized=True))
    return out


QUEST_ROOMS = os.path.join(PUBLIC, 'js', 'quest-rooms')
NUM = re.compile(r'^-?\d+(?:\.\d+)?$')


def _call_args(text, start):
    """The top-level arguments of the call whose '(' is at text[start], or None."""
    depth, args, cur, i, quote = 0, [], [], start, None
    while i < len(text):
        c = text[i]
        if quote:
            cur.append(c)
            if c == '\\':
                cur.append(text[i + 1])
                i += 1
            elif c == quote:
                quote = None
        elif c in '\'"`':
            quote = c
            cur.append(c)
        elif c in '([{':
            depth += 1
            if depth > 1:
                cur.append(c)
        elif c in ')]}':
            depth -= 1
            if depth == 0:
                args.append(''.join(cur).strip())
                return args
            cur.append(c)
        elif c == ',' and depth == 1:
            args.append(''.join(cur).strip())
            cur = []
        else:
            cur.append(c)
        i += 1
    return None


def _room_scale(expr):
    """A kit.deco scale written in the room's source: a number, a number over a number, or
    `a + (i % n) * b` (its largest value, i up to n - 1); None for anything else."""
    expr = (expr or '').strip()
    if NUM.match(expr):
        return float(expr)
    m = re.match(r'^(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)$', expr)
    if m:
        return float(m.group(1)) / float(m.group(2))
    m = re.match(r'^(\d+(?:\.\d+)?)\s*\+\s*\(\w+ % (\d+)\)\s*\*\s*(\d+(?:\.\d+)?)$', expr)
    if m:
        return float(m.group(1)) + (int(m.group(2)) - 1) * float(m.group(3))
    m = re.match(r'^[\w.% ]+\?\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$', expr)
    if m:
        return max(float(m.group(1)), float(m.group(2)))
    return None


def room_placements(plan):
    """Every deco a rebuilt quest room draws with js/quest-rooms/kit.js deco() (js/deco-hires.js
    sharpRoomDeco picks its copy for the placement's own scale, as homes do): the deco names are
    the string literals of the call's name argument, its scale and sy the options' (1 when left
    out); a scale the source computes at run time is not measured. Rooms draw their world at one
    view px per world px and never blur a deco, so all count as near; same dicts as placements(),
    cls 'home' (the list's sh is the largest of home and room placements)."""
    out = []
    for fn in sorted(os.listdir(QUEST_ROOMS)):
        if not fn.endswith('.js') or fn == 'kit.js':
            continue
        text = open(os.path.join(QUEST_ROOMS, fn), encoding='utf-8').read()
        for m in re.finditer(r'\bkit\.deco\(', text):
            args = _call_args(text, m.end() - 1)
            if not args or len(args) < 2:
                continue
            names = re.findall(r"'([A-Za-z0-9_]+)'", args[1])
            opts = args[4] if len(args) > 4 else ''
            if 'dir:' in opts:
                continue
            sm = re.search(r'\bscale:\s*([^,}]+)', opts)
            ym = re.search(r'\bsy:\s*([^,}]+)', opts)
            k = _room_scale(sm.group(1)) if sm else 1.0
            ky = _room_scale(ym.group(1)) if ym else k
            if k is None or ky is None:
                continue
            line = text.count('\n', 0, m.start()) + 1
            for sp in names:
                if sp not in plan:
                    continue
                L = plan[sp]['size2']
                out.append(dict(sprite=sp, tsid=f'{fn}:{line}', street=f'quest room {fn[:-3]}', layer='room', cls='home',
                                blurred=False, blur=0, gain=1.0, w=round(L[0] * abs(k), 2), h=round(L[1] * abs(ky), 2), sized=True))
    return out


def edge_score(path):
    """(edge, outline): the 99th and 99.9th percentile of the largest premultiplied channel step to
    the right/lower neighbour (0-255) over covered pixels; a centre crop of at most 2048 px keeps
    texel steps for big files. The 99th percentile misses the outline of a big flat-coloured deco
    (a hill, a rock wall: its outline is well under 1% of its pixels), which FFDec's seams used to
    stand in for until they were sealed (G1162); the 99.9th catches it, while skies, glows and
    gradients, whose file edges are not steps, stay low (G1172)."""
    im = Image.open(path)
    w, h = im.size
    cw, ch = min(w, 2048), min(h, 2048)
    if (cw, ch) != (w, h):
        im = im.crop(((w - cw) // 2, (h - ch) // 2, (w - cw) // 2 + cw, (h - ch) // 2 + ch))
    a = build.premult(im.convert('RGBA'))
    dx = np.abs(np.diff(a, axis=1)).max(axis=2)[:-1, :]
    dy = np.abs(np.diff(a, axis=0)).max(axis=2)[:, :-1]
    d = np.maximum(dx, dy)
    vis = a[:-1, :-1, 3] > 4
    v = d[vis] if vis.any() else d.ravel()
    if not v.size:
        return 0.0, 0.0
    return round(float(np.percentile(v, 99)), 1), round(float(np.percentile(v, 99.9)), 1)


# Decos that had sharp copies until their seams were sealed (G1162: the seams were their only
# steps at the 99th percentile). Their outline counts on every placement, far and blurred ones
# included, once one draws them outline_ratio times their file (G1172), as their copies did
# before; street far budgets (FAR_SHARP_BUDGET_BYTES, tests/far-sharp-slack.test.js) were set
# with them in. Any other deco's outline counts on near and home placements only: far layers
# share one budget per street, and Ilmenskie's distant hills alone would take half of it.
SEALED_OUTLINE = {
    'apartment_hall_floor_piece_1', 'apartment_hall_floor_piece_2', 'apartment_hall_wall_piece_2',
    'bck_hill_6', 'cliff_cover_1', 'cliff_cover_3', 'cliff_cover_4', 'cliff_cover_5',
    'cliff_cover_door_1', 'cliff_cover_door_offside_g1', 'cliff_face_mountaineering_01b_al1',
    'cliffside_1b_al1', 'cliffside_1c_al1', 'cliffside_patch_1a_al1',
    'clouds_bg_middleplus_01a_newxp', 'crosssection_patch', 'dirt_mountain_1',
    'door_asset_alakol_door', 'door_asset_elevator_door', 'ground_back_top_04',
    'ground_frontNew_top_04', 'ground_grass_patch_1', 'ground_mid_top_04', 'heights_face_1',
    'heights_mound_2', 'heights_mound_3', 'heights_platform_lip_1', 'heights_platform_rock_2',
    'hill_11', 'jethimadh_frame_wall', 'mound_dirt_3', 'mound_dirt_4', 'penaltybox_cell_background',
    'platform_icy_1b_al1', 'subway_platform_1', 'tree_background_tile_01a_et1',
    'treehouse_trunk_base', 'ug_wall_heights', 'wall_1', 'wallpaper_tree_short_1',
    'wallpaper_tree_short_2',
    # Issue #3 (lane smooth2, 2026-12-03): the same after FFDec's MSAA re-render took the seams away.
    'corey3_mountain_cut2', 'groddle_mountain_cut3', 'groddle_mountains_cutout', 'mountains_cutout',
}

# Front-layer decos whose sharp copy (a vector SVG) counted by an edge score that came from FFDec's
# seams: the MSAA re-render (issue #3, lane smooth2, 2026-12-03) took the seams away and with them
# the score, though the copy still draws their magnified front placements crisper than the 3x file.
# Their near placements keep counting as hard.
KEEP_SHARP = {'ug_exface1', 'ug_exface2'}


def measure(plan, old=None):
    """Ranked per-sprite report (worst ratio first). Three kinds of placement, each with its own
    need in texels per view px at R:
    - near (middleground and in front, unblurred): R, against the file loaded there (3x where
      there is one); the deco counts at ratio_min, or front_min on a front layer;
    - far (behind the middleground, unblurred): R, against the 2x file those layers load;
    - blurred (any layer with a box blur of 2+): the blur bake's own density (blur_bake_res:
      2, 1 or 0.5), since the bake keeps nothing finer, against the file loaded there.
    Far and blurred placements count at ratio_min and only where the art's edge survives the
    layer's colour matrix (edge x matrix_gain >= edge_min): washed-out hills look the same
    magnified. Hard edges: the edge score (99th percentile step) at edge_min, or, on near and
    home placements of a deco one of them draws well above its size (ratio >= outline_ratio), its
    outline score (99.9th) at edge_min: a big flat deco's crisp outline stair-steps when magnified
    though its inside has no steps (G1172). SEALED_OUTLINE decos count by the outline on far and
    blurred placements too. s, sf and sb are the largest view px per logical px over the near placements, and
    over the far and blurred placements that count."""
    S = SETTINGS
    old_edges = {r['name']: r for r in ((old or {}).get('decos') or []) + ((old or {}).get('skipped') or []) + ((old or {}).get('soft') or [])}
    by = collections.defaultdict(list)
    for p in placements(plan) + home_placements(plan) + house_placements(plan) + room_placements(plan):
        by[p['sprite']].append(p)
    rows = []
    for sp, ps in by.items():
        row = plan[sp]
        L = row['size2']
        path, f3 = shipped_file(row)
        for p in ps:
            p['kind'] = 'home' if p['cls'] == 'home' else 'blur' if p['blurred'] else 'far' if p['cls'] == 'far' else 'near'
            avail = L if p['cls'] == 'far' else f3
            dens = blur_bake_res(p['blur'], S['R']) if p['blurred'] else S['R']
            p['ratio'] = round(max(p['w'] * dens / avail[0], p['h'] * dens / avail[1]), 3)
            p['scale'] = max(p['w'] / L[0], p['h'] / L[1])
            p['dens'] = dens
        near = [p for p in ps if p['kind'] == 'near']
        front = max([p['ratio'] for p in near if p['cls'] == 'front'] or [0])
        near_blurry = bool(near) and (max(p['ratio'] for p in near) >= S['ratio_min'] or front >= S['front_min'])
        other = [p for p in ps if p['kind'] not in ('near', 'home') and p['ratio'] >= S['ratio_min']]
        home = [p for p in ps if p['kind'] == 'home']
        home_blurry = any(p['ratio'] >= S['ratio_min'] for p in home)
        if not near_blurry and not other and not home_blurry:
            continue
        fsha = row.get('sha3') if row.get('hires') else row.get('sha2')
        o = old_edges.get(sp)
        edge, outline = (o['edge'], o['outline']) if o and o.get('edge_of') == fsha and 'outline' in o else edge_score(path)

        # The outline counts on near and home placements once one of them draws the deco
        # outline_ratio times its file; far and blurred placements are judged by the edge score
        # alone, except for the SEALED_OUTLINE decos (judged by it everywhere once any placement
        # reaches outline_ratio).
        sealed = sp in SEALED_OUTLINE
        top = max([p['ratio'] for p in (ps if sealed else near + home)] or [0])

        def hard(gain=1.0, far=False):
            if edge * gain >= S['edge_min'] or (sp in KEEP_SHARP and not far):
                return True
            return (sealed or not far) and top >= S['outline_ratio'] and outline * gain >= S['edge_min']
        counted = [p for p in other if hard(p['gain'], far=True)]
        near_hard = near_blurry and hard()
        if near_hard:
            counted += near
        if home_blurry and hard():
            counted += home
        pool = counted or (near if near_blurry else other or home)
        worst = max(pool, key=lambda p: p['ratio'])
        sf = max([p['scale'] for p in counted if p['kind'] == 'far'] or [0])
        sb = max([p['scale'] for p in counted if p['kind'] == 'blur'] or [0])
        sh = max([p['scale'] for p in counted if p['kind'] == 'home'] or [0])
        bneed = max([p['scale'] * p['dens'] for p in counted if p['kind'] == 'blur'] or [0])
        r = dict(name=sp, ratio=worst['ratio'], front=front, placements=len(ps),
                 over=sum(1 for p in pool if p['ratio'] >= S['ratio_min']),
                 worst={k: worst[k] for k in ('tsid', 'street', 'layer', 'cls', 'w', 'h', 'blur', 'gain')},
                 file=os.path.basename(path if worst['cls'] != 'far' else path.replace('@1.5x.webp', '.webp')),
                 texels=(L if worst['cls'] == 'far' else f3), need=[round(worst['w'] * worst['dens']), round(worst['h'] * worst['dens'])],
                 s=round(max([max(p['w'] / L[0], p['h'] / L[1]) for p in near] or [0]), 4) if near_hard else 0,
                 sf=round(sf, 4), sb=round(sb, 4), sh=round(sh, 4), bneed=round(bneed, 4), size2=L,
                 counted=bool(counted), unsized=sum(1 for p in counted if not p['sized']), source=row['mode'] == 'swf' or sp in ALIGN_TO_PNG,
                 edge=edge, outline=outline, edge_of=fsha)
        rows.append(r)
    rows.sort(key=lambda r: -r['ratio'])
    return rows


def classify(rows, plan):
    """(candidates, skipped (no usable source), soft (blurry but no hard edges)) by the settings."""
    S = SETTINGS
    cand, skipped, soft = [], [], []
    for r in rows:
        if not r['counted']:
            soft.append(r)
        elif not r['source']:
            skipped.append(dict(r, reason=plan[r['name']].get('reason') or 'no SWF'))
        elif r['unsized']:
            skipped.append(dict(r, reason='placed without w x h somewhere (natural size depends on the file)'))
        elif webp_res(r, 1.5 if plan[r['name']].get('hires') else 1) is None:
            skipped.append(dict(r, reason=f"cap: {SETTINGS['webp_max_side']} px on the longest side is no sharper than the file it has"))
        else:
            cand.append(r)
    return cand, skipped, soft


# ---------- aligned copies ----------

# Decos kept as their old PNG (build.py: the SWF render differs) only because the PNG frames the
# same art a few px off the SWF's stage. Their copy is the SWF render registered onto the PNG's
# frame (fit_to_png), so it lines up with the 2x file, its For Sale sign variants and every
# position measured on it; shipped only when the registered render matches the PNG (same_art).
ALIGN_TO_PNG = {
    'door_asset_house_medium_03': "the PNG frames the art 12 px right of the SWF's stage",
    'door_asset_house_large_05': "the PNG frames the art 4 px right of the SWF's stage",
}


def _profile_fit(a, b):
    """(s, d): b's profile mapped by p = s * r + d onto a's with the least mean difference."""
    p = np.arange(len(a), dtype=np.float64)
    r = np.arange(len(b), dtype=np.float64)
    best = None
    for s in np.arange(0.95, 1.0501, 0.0025):
        for d in np.arange(-40, 40.01, 0.5):
            e = float(np.abs(a - np.interp((p - d) / s, r, b, left=0, right=0)).mean())
            if best is None or e < best[0] - 1e-9:
                best = (e, float(s), float(d))
    return round(best[1], 4), best[2]


def fit_to_png(render, stage, zoom, src):
    """[sx, dx, sy, dy] in the PNG's px: where the render's stage, resampled to the PNG's size,
    lands on the PNG (alpha profiles along each axis)."""
    base = build.stage_resample(render, stage, zoom, src.size)
    a = np.asarray(src, dtype=np.float32)[..., 3]
    b = np.asarray(base, dtype=np.float32)[..., 3]
    sx, dx = _profile_fit(a.sum(axis=0), b.sum(axis=0))
    sy, dy = _profile_fit(a.sum(axis=1), b.sum(axis=1))
    return [sx, dx, sy, dy]


def aligned_resample(render, stage, zoom, logical, fit, size, pad=256):
    """The render resampled to `size` over the PNG's frame (`logical` px) by `fit`."""
    sx, dx, sy, dy = fit
    kx, ky = stage[0] * zoom / logical[0], stage[1] * zoom / logical[1]
    big = Image.new('RGBA', (render.width + 2 * pad, render.height + 2 * pad), (0, 0, 0, 0))
    big.paste(render, (pad, pad))
    box = (-dx / sx * kx + pad, -dy / sy * ky + pad, (logical[0] - dx) / sx * kx + pad, (logical[1] - dy) / sy * ky + pad)
    return big.resize(tuple(size), Image.LANCZOS, box=box)


# ---------- SVG ----------

# Decos with a hand-exported SVG under the same name (Paradise's moons, see the skill): never overwritten.
HAND_SVGS = {'moon_asset_smile', 'moon_asset_plain'}

SAFE_HREF = re.compile(r'(?:xlink:)?href="(?!#)[^"]*"')


def tidy_svg(text, stage, past=(0, 0, 0, 0)):
    """FFDec's frame SVG with a stage viewBox (so it scales when drawn larger) and its own
    attributes stripped. Returns None for anything but plain vector shapes. `past`: how far the art
    runs past each edge of the stage, stage px (whole_svg); the viewBox takes that in."""
    if re.search(r'<script|<foreignObject|javascript:|<image|data:', text, re.I) or SAFE_HREF.search(text):
        return None
    text = re.sub(r'<\?xml[^>]*\?>\s*', '', text)
    text = re.sub(r'\s+ffdec:[A-Za-z]+="[^"]*"', '', text)
    text = re.sub(r'\s+xmlns:ffdec="[^"]*"', '', text)
    text = re.sub(r'>\s+<', '><', text).strip()
    l, t, rt, b = past
    w, h = stage[0] + l + rt, stage[1] + t + b
    text = re.sub(r'<svg ', f'<svg viewBox="{0 - l:g} {0 - t:g} {w:g} {h:g}" preserveAspectRatio="none" ', text, count=1)
    if any(past):
        text = re.sub(r'(<svg [^>]*?) height="[^"]*" width="[^"]*"', rf'\1 height="{h:g}px" width="{w:g}px"', text, count=1)
    return text + '\n'


def whole_svg(r, text):
    """The SVG a deco ships: the page's (checked against the raster render), its viewBox wider where
    the art runs past the page (build.BLEEDS, I1607), as its WebPs are. The list's w x h stays the
    page's: the game draws the file by js/deco-bleed-data.js."""
    past = build.BLEEDS.get(r['name'])
    if not past or not text:
        return text and tidy_svg(text, r['stage'])
    sx, sy = r['stage'][0] / r['size2'][0], r['stage'][1] / r['size2'][1]
    return tidy_svg(text, r['stage'], (past[0] * sx, past[1] * sy, past[2] * sx, past[3] * sy))


CLIP = re.compile(r'<clipPath\b.*?</clipPath>', re.S)
GRADIENT = re.compile(r'<(linear|radial)Gradient\b[^>]*\bid="([^"]+)"[^>]*>(.*?)</\1Gradient>', re.S)
FILLED = re.compile(r'<path\b[^>]*>')


def seal_svg(text):
    """Seal FFDec's seams in an SVG the way seal_seams does in a raster (G1162, #624): FFDec exports
    each Flash colour region as its own path, so where two regions share an edge each is
    anti-aliased to part coverage and the background shows through between them; Flash drew the
    edge once. Every opaque filled path (a solid colour or a gradient with no see-through stop, no
    fill-opacity, not a clip path) gets a stroke of its own fill with round joins, `seal_stroke` px of
    the SVG's own viewport (the deco's stage px) wide through any nested sprite transform
    (vector-effect non-scaling-stroke; drawn larger, the whole picture scales, so the check render
    shows it as the game does), which covers the shared edge from both sides. Semi-transparent fills are left alone: a stroke would draw over their own
    edge twice."""
    solid = {gid for _, gid, body in GRADIENT.findall(text)
             if not any(float(v) < 1 for v in re.findall(r'stop-opacity="([\d.]+)"', body))}
    w = SETTINGS['seal_stroke']

    def path(m):
        tag = m.group(0)
        if 'stroke="none"' not in tag or 'fill-opacity=' in tag or 'opacity=' in tag.replace('fill-opacity=', ''):
            return tag
        f = re.search(r'\bfill="(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|url\(#([^)]+)\))"', tag)
        if not f or (f.group(2) and f.group(2) not in solid):
            return tag
        return tag.replace('stroke="none"', f'stroke="{f.group(1)}" stroke-width="{w:g}" stroke-linejoin="round" vector-effect="non-scaling-stroke"', 1)

    out, last = [], 0
    for c in CLIP.finditer(text):
        out.append(FILLED.sub(path, text[last:c.start()]))
        out.append(c.group(0))
        last = c.end()
    out.append(FILLED.sub(path, text[last:]))
    return ''.join(out)


def render_rows(work, z, rows):
    """build.render_batch for sharp rows: a SCRIPT_MASKS deco's art render with its alpha multiplied
    by its mask's render (build.script_mask_composite, G1173)."""
    items = [(r['name'], r['_swf']) for r in rows] + [(r['name'] + '__mask', r['_mask_swf']) for r in rows if r.get('_mask_swf')]
    found, tmp = build.render_batch(work, z, items)
    for r in rows:
        if r.get('_mask_swf') and r['name'] in found and r['name'] + '__mask' in found:
            found[r['name']] = build.script_mask_composite(found[r['name']], found.pop(r['name'] + '__mask'),
                                                           os.path.join(work, f"{r['name']}-z{z}-masked.png"))
    return found, tmp


def script_mask_svg(text, masked, mask):
    """FFDec's SVG of a deco whose code masks root child `masked` with root child `mask` (build.py
    SCRIPT_MASKS, G1173): the mask's <use> moves into an alpha <mask> that the masked <use> takes,
    so the browser draws what Flash did (FFDec's export draws the mask as art)."""
    use = re.search(r'<use\b[^>]*\bid="' + re.escape(mask) + r'"[^>]*/>', text)
    art = re.search(r'<use\b[^>]*\bid="' + re.escape(masked) + r'"[^>]*/>', text)
    if not use or not art:
        raise ValueError(f'script mask: no <use id="{masked}"> and <use id="{mask}">')
    mid = f'script-mask-{mask}'
    box = 'x="-100000" y="-100000" width="200000" height="200000"'
    defs = f'<mask id="{mid}" maskUnits="userSpaceOnUse" {box} style="mask-type:alpha">{use.group(0)}</mask>'
    text = text.replace(use.group(0), '', 1)
    # On a group round the masked <use>, so the mask is in the space the two siblings share (on the
    # <use> itself the browser measures it in the <use>'s own space).
    text = text.replace(art.group(0), f'<g mask="url(#{mid})">{art.group(0)}</g>', 1)
    return text.replace('<defs>', '<defs>' + defs, 1) if '<defs>' in text else text.replace('</svg>', f'<defs>{defs}</defs></svg>', 1)


def export_svgs(work, items):
    """items [(name, swf)] -> {name: svg text}; one JVM per batch."""
    src = os.path.join(work, 'src-svg')
    out = os.path.join(work, 'svg')
    shutil.rmtree(out, ignore_errors=True)
    audit.link_batch(src, items)
    build.ffdec('-zoom', 1, '-ignorebackground', '-select', 1, '-format', 'frame:svg', '-export', 'frame', out, src)
    found = {}
    for n, _ in items:
        p = os.path.join(out, n + '.swf', '1.svg')
        if os.path.exists(p):
            found[n] = open(p, encoding='utf-8', errors='replace').read()
    shutil.rmtree(out, ignore_errors=True)
    shutil.rmtree(src, ignore_errors=True)
    return found


def browser_raster(work, jobs):
    """jobs [(svg path, png path, w, h)]: Chromium draws each SVG at w x h (svg-raster.mjs)."""
    path = os.path.join(work, 'raster-jobs.json')
    json.dump([dict(svg=a, png=b, width=w, height=h) for a, b, w, h in jobs], open(path, 'w'))
    lock = os.environ.get('BROWSER_LOCK')
    if lock:
        for _ in range(900):
            try:
                os.mkdir(lock)
                break
            except FileExistsError:
                time.sleep(2)
        else:
            raise SystemExit('browser lock busy')
    try:
        subprocess.run(['timeout', '1800', 'node', RASTER_JS, path], cwd=SPIKE, check=True)
    finally:
        if lock:
            os.rmdir(lock)


def box(x, k):
    h, w = x.shape[0] // k * k, x.shape[1] // k * k
    return x[:h, :w].reshape(h // k, k, w // k, k, x.shape[2]).mean(axis=(1, 3))


def visible_diff(ref, other, k=None):
    """Mean premultiplied RGB and alpha difference and % of pixels off by more than 32, over pixels
    visible in either, after a k x k box filter (`check_box`): Chromium and FFDec anti-alias edges
    differently by a pixel, which is noise at the check size; missing alpha, shapes or colours
    are not."""
    k = k or SETTINGS['check_box']
    a, b = box(build.premult(ref), k), box(build.premult(other), k)
    d = np.abs(a - b)
    vis = (a[..., 3] > 8) | (b[..., 3] > 8)
    if not vis.any():
        return 0.0, 0.0, 0.0
    e = d.max(axis=2)[vis]
    return (round(float(d[..., :3][vis].mean()), 2), round(float(d[..., 3][vis].mean()), 2),
            round(float((e > 32).mean() * 100), 2))


# ---------- build ----------

def small_copies():
    """File names of small-gpu.py's copies (<name>@<res>x.webp, res under 1): not this tool's to remove."""
    path = os.path.join(HERE, 'plan-small.json')
    if not os.path.exists(path):
        return set()
    return {f"{n}@{r['res']:g}x.webp" for n, r in json.load(open(path))['decos'].items()}


def read_sharp():
    if not os.path.exists(SHARP_PLAN):
        return {'settings': None, 'decos': [], 'skipped': [], 'soft': []}
    return json.load(open(SHARP_PLAN))


def write_sharp(p):
    rows = sorted(p['decos'], key=lambda r: r['name'])
    head = {k: v for k, v in p.items() if k not in ('decos', 'skipped', 'soft')}
    head['summary'] = {
        'svg': sum(1 for r in rows if r['kind'] == 'svg'), 'webp': sum(1 for r in rows if r['kind'] == 'webp'),
        'svg_bytes': sum(r['bytes'] for r in rows if r['kind'] == 'svg'),
        'webp_bytes': sum(r['bytes'] for r in rows if r['kind'] == 'webp'),
        'skipped': len(p.get('skipped') or []), 'soft': len(p.get('soft') or []),
    }
    with open(SHARP_PLAN, 'w') as f:
        f.write(json.dumps(head, separators=(',', ':'))[:-1])
        for key, rs in (('decos', rows), ('skipped', p.get('skipped') or []), ('soft', p.get('soft') or [])):
            f.write(f',"{key}":[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rs) + '\n]')
        f.write('}\n')


# Settings that only pick candidates or size the WebP: a WebP row is redone when its res changes
# (webp_res), an SVG row never needs them.
SIZING = ('R', 'ratio_min', 'front_min', 'edge_min', 'outline_ratio', 'target', 'webp_max_side')


def row_key(r, prow):
    keep = {k: SETTINGS[k] for k in SETTINGS if k not in SIZING}
    parts = [r['name'], prow.get('swf_sha'), r.get('edge_of'), keep]
    # G1173: a deco its own code masks (build.py SCRIPT_MASKS) is redone when that changes.
    parts += [['script_mask', list(build.SCRIPT_MASKS[r['name']])]] if r['name'] in build.SCRIPT_MASKS else []
    parts += [['bleed', build.BLEEDS[r['name']]]] if r['name'] in build.BLEEDS else []
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:20]


def out_files(r):
    if r['kind'] == 'svg':
        return [os.path.join(OUT, r['name'] + '.svg')]
    return [os.path.join(OUT, f"{r['name']}@{r['res']:g}x.webp")]


def webp_res(r, base):
    """Texels per logical px for the WebP: `target` per view px at the largest near or far
    placement that counts, or a blurred one's bake density, whichever needs most, in
    steps of 0.25, at most `webp_max_side` on the longest side. None when that is no more than the
    file the game already loads (`base`: 1.5 with a 3x file, else 1). Never 1.5: that name is the
    3x file's."""
    L = r['size2']
    need = max(r['s'] * SETTINGS['target'], r.get('sf', 0) * SETTINGS['target'], r.get('sh', 0) * SETTINGS['target'], r.get('bneed', 0))
    res = math.ceil(need * 4 - 1e-6) / 4
    cap = SETTINGS['webp_max_side'] / max(L)
    if res > cap:
        res = math.floor(cap * 4) / 4
    if res == 1.5:
        res = 1.75 if 1.75 <= cap else 1.25
    return res if res > base else None


def cmd_build(args):
    work = os.path.abspath(args.work)
    os.makedirs(work, exist_ok=True)
    plan = build.read_plan()['decos']
    old = read_sharp()
    rows = measure(plan, old)
    cand, skipped, soft = classify(rows, plan)
    olds = {r['name']: r for r in old.get('decos') or []}
    only = set(args.only.split(',')) if args.only else None
    index = audit.bundle_index()
    todo = []
    keep = []
    for r in cand:
        prow = plan[r['name']]
        r['swf_sha'] = prow.get('swf_sha')
        r['key'] = row_key(r, prow)
        o = olds.get(r['name'])
        fresh = (o and o.get('key') == r['key'] and not args.force and all(os.path.exists(f) for f in out_files(o))
                 and (o['kind'] != 'webp' or o.get('res') == webp_res(r, 1.5 if prow.get('hires') else 1)))
        if o and (only and r['name'] not in only or fresh):
            keep.append(dict(o, ratio=r['ratio'], front=r['front'], placements=r['placements'], over=r['over'], worst=r['worst'], outline=r['outline'],
                             s=r['s'], sf=r['sf'], sb=r['sb'], sh=r['sh'], bneed=r['bneed']))
            continue
        if only and r['name'] not in only:
            continue
        # In the state the client drew it by default (build.py HIDDEN_BY_DEFAULT: no For Sale sign).
        r['_swf'] = build.default_state(audit.swf_path(prow['swf'], work, index), work)[0]
        if r['name'] in build.SCRIPT_MASKS:
            # G1173: the SVG from the whole deco (its mask becomes an SVG mask, script_mask_svg), the
            # rasters from its art and its mask apart, the alphas multiplied (render_rows).
            r['_svg_swf'] = r['_swf']
            r['_swf'], r['_mask_swf'] = build.script_mask_state(r['name'], r['_swf'], work)
        r['base'] = 1.5 if prow.get('hires') else 1
        r['stage'] = prow['stage']
        r['_prow'] = prow
        todo.append(r)
    print(f'{len(rows)} decos drawn near; {len(cand)} sharp candidates, {len(skipped)} without a source, '
          f'{len(soft)} soft; to do {len(todo)}', flush=True)
    done = []
    for i in range(0, len(todo), args.batch):
        chunk = todo[i:i + args.batch]
        done += build_chunk(work, chunk, args)
        sharp = dict(settings=SETTINGS, generated=time.strftime('%Y-%m-%d'), tools=build.tool_versions(),
                     decos=keep + done, skipped=skipped, soft=soft_rows(soft))
        write_sharp(sharp)
        print(f'  {min(i + args.batch, len(todo))}/{len(todo)}', flush=True)
        if args.max_load and os.getloadavg()[0] > args.max_load:
            while os.getloadavg()[0] > args.max_load * 0.8:
                print(f'  load {os.getloadavg()[0]:.0f}, pausing', flush=True)
                time.sleep(60)
    live = {r['name'] for r in keep + done}
    # Files of decos that are no longer candidates.
    for o in old.get('decos') or []:
        if o['name'] not in live:
            for f in out_files(o):
                # Never a build.py file (a 3x WebP, or a hand-made SVG).
                if f.endswith('@1.5x.webp') or os.path.basename(f)[:-4] in HAND_SVGS:
                    continue
                if os.path.exists(f):
                    os.remove(f)
    sharp = dict(settings=SETTINGS, generated=time.strftime('%Y-%m-%d'), tools=build.tool_versions(),
                 decos=keep + done, skipped=skipped, soft=soft_rows(soft))
    write_sharp(sharp)
    write_js(sharp)
    print('summary', json.load(open(SHARP_PLAN))['summary'])


def soft_rows(soft):
    return [{k: r[k] for k in ('name', 'ratio', 'front', 'edge', 'outline', 'edge_of', 'worst')} for r in soft]


def seam_reference(r, refs):
    """(image, shift) a sharp copy's inside is measured against (build.seam_gaps): the PNG where it
    is the SWF's art (an aligned copy is on the PNG's frame), else, where the PNG is other art
    (build.py reason 'corrected'), FFDec's sealed check render."""
    prow = r['_prow']
    if r['name'] in ALIGN_TO_PNG:
        return build.load(build.src_png(r['name'])), None
    if str(prow.get('reason', 'swf')).startswith('swf') or r['name'] not in refs:
        return build.load(build.src_png(r['name'])), prow.get('shift')
    return build.load(refs[r['name']]), None


def build_chunk(work, chunk, args):
    S = SETTINGS
    items = [(r['name'], r.get('_svg_swf') or r['_swf']) for r in chunk]
    svgs = export_svgs(work, items)
    for r in chunk:
        if r['name'] in build.SCRIPT_MASKS and svgs.get(r['name']):
            svgs[r['name']] = script_mask_svg(svgs[r['name']], *build.SCRIPT_MASKS[r['name']])
    # Check renders: FFDec raster at a zoom giving check_side, stage resampled to the check size.
    groups = collections.defaultdict(list)
    for r in chunk:
        L = r['size2']
        c = max(1.0, S['check_side'] / max(L))
        r['_check'] = [max(1, round(L[0] * c)), max(1, round(L[1] * c))]
        z = max(3, math.ceil(max(r['_check'][0] / r['stage'][0], r['_check'][1] / r['stage'][1]) - 0.02))
        groups[z].append(r)
    refs = {}
    cdir = os.path.join(work, 'check')
    shutil.rmtree(cdir, ignore_errors=True)
    os.makedirs(cdir)
    for z, rs in groups.items():
        found, tmp = render_rows(work, z, rs)
        for r in rs:
            if r['name'] in found:
                # Seams sealed as in build.py's files (G1162): the SVG is checked against the art Flash drew.
                ren = build.render_sealed(r['name'], r['_prow'], build.load(found[r['name']]), r['stage'], z)
                ref = build.stage_resample(ren, r['stage'], z, r['_check'])
                p = os.path.join(cdir, r['name'] + '.ref.png')
                ref.save(p, compress_level=1)
                refs[r['name']] = p
        for p in tmp:
            shutil.rmtree(p, ignore_errors=True)
    jobs = []
    for r in chunk:
        text = svgs.get(r['name'])
        r['_svg'] = tidy_svg(text, r['stage']) if text and r['name'] not in HAND_SVGS and r['name'] not in ALIGN_TO_PNG else None
        if r['_svg'] and r['name'] in refs:
            # Drawn as exported and sealed (seal_svg, G1162); the sealed copy ships only where the
            # export has seams, since its strokes also widen every outer edge a fraction of a px.
            for tag, text in (('svg', r['_svg']), ('sealed.svg', seal_svg(r['_svg']))):
                p = os.path.join(cdir, f"{r['name']}.{tag}")
                open(p, 'w').write(text)
                jobs.append((p, p + '.png', *r['_check']))
    if jobs:
        browser_raster(work, jobs)
    webps = []
    for r in chunk:
        if r['name'] not in refs:
            r['kind'] = None
            r['why'] = 'FFDec produced no frame'
            continue
        ok = False
        r['svg_check'] = None
        for tag in ('svg', 'sealed.svg') if r['_svg'] else ():
            svgpng = os.path.join(cdir, f"{r['name']}.{tag}.png")
            if not os.path.exists(svgpng):
                continue
            raster = build.load(svgpng)
            r['svg_check'] = list(visible_diff(build.load(refs[r['name']]), raster))
            # As solid inside as the PNG (G1162), measured on Chromium's raster.
            r['seam'] = build.seam_gaps(raster, *seam_reference(r, refs))
            r['sealed'] = tag == 'sealed.svg'
            ok = (r['svg_check'][0] <= S['svg_rgb'] and r['svg_check'][1] <= S['svg_alpha'] and r['svg_check'][2] <= S['svg_bad']
                  and r['seam'] <= build.SETTINGS['seam_max'])
            if ok:
                break
        if ok:
            r['kind'] = 'svg'
            dst = os.path.join(OUT, r['name'] + '.svg')
            svg = whole_svg(r, svgs[r['name']])
            open(dst, 'w').write(seal_svg(svg) if r['sealed'] else svg)
            r['bytes'] = os.path.getsize(dst)
            r['sha'] = sha(dst)
            stale = [f for f in os.listdir(OUT) if f.startswith(r['name'] + '@') and f.endswith('x.webp') and f != r['name'] + '@1.5x.webp' and f not in small_copies()]
            for f in stale:
                os.remove(os.path.join(OUT, f))
        elif r['name'] in build.BLEEDS:
            # No sized WebP of art past its page yet (none needs one): it keeps its 2x and 3x files, whole.
            r['kind'] = None
            r['why'] = 'its art runs past its page and its SVG does not match'
        else:
            r['kind'] = 'webp'
            r.pop('sealed', None)
            r['why'] = ('aligned: ' + ALIGN_TO_PNG[r['name']] if r['name'] in ALIGN_TO_PNG
                        else 'bitmap or not plain vector' if not r['_svg']
                        else 'SVG see-through inside' if r.get('seam', 0) > build.SETTINGS['seam_max'] and r.get('svg_check') else 'SVG differs from the raster render')
            webps.append(r)
    # WebP fallbacks: the raster render sized to the need.
    g2 = collections.defaultdict(list)
    for r in webps:
        r['res'] = webp_res(r, r['base'])
        L = r['size2']
        r['size'] = [max(1, round(L[0] * r['res'])), max(1, round(L[1] * r['res']))]
        z = max(3, math.ceil(max(r['size'][0] / r['stage'][0], r['size'][1] / r['stage'][1]) - 0.02))
        g2[z].append(r)
    for z, rs in g2.items():
        for j in range(0, len(rs), 8):
            sub = rs[j:j + 8]
            found, tmp = render_rows(work, z, sub)
            for r in sub:
                if r['name'] not in found:
                    r['kind'] = None
                    r['why'] = 'FFDec produced no frame'
                    continue
                ren = build.render_sealed(r['name'], r['_prow'], build.load(found[r['name']]), r['stage'], z)
                if r['name'] in ALIGN_TO_PNG:
                    src = build.load(build.src_png(r['name']))
                    r['fit'] = fit_to_png(ren, r['stage'], z, src)
                    r['aligned_diff'] = list(build.compare(aligned_resample(ren, r['stage'], z, r['size2'], r['fit'], src.size), src))
                    if not build.same_art(r['aligned_diff']):
                        r['kind'] = None
                        r['why'] = f"aligned render still differs from the PNG {r['aligned_diff']}"
                        continue
                    img = aligned_resample(ren, r['stage'], z, r['size2'], r['fit'], r['size'])
                else:
                    img = build.stage_resample(ren, r['stage'], z, r['size'])
                dst = os.path.join(OUT, f"{r['name']}@{r['res']:g}x.webp")
                for f in os.listdir(OUT):
                    if f.startswith(r['name'] + '@') and f.endswith('x.webp') and f not in (r['name'] + '@1.5x.webp', os.path.basename(dst)) and f not in small_copies():
                        os.remove(os.path.join(OUT, f))
                svg_old = os.path.join(OUT, r['name'] + '.svg')
                if os.path.exists(svg_old) and r['name'] not in HAND_SVGS:
                    os.remove(svg_old)
                r['bytes'], r['lossless'], r['err'] = build.encode(img, dst, os.path.join(work, 'enc'))
                r['sha'] = sha(dst)
                r['seam'] = build.seam_gaps(img, *seam_reference(r, refs))
            for p in tmp:
                shutil.rmtree(p, ignore_errors=True)
    if os.environ.get('SHARP_KEEP_CHECK'):
        shutil.copytree(cdir, os.environ['SHARP_KEEP_CHECK'], dirs_exist_ok=True)
    shutil.rmtree(cdir, ignore_errors=True)
    out = []
    for r in chunk:
        if not r.get('kind'):
            continue
        keep = ('name', 'kind', 's', 'sf', 'sb', 'sh', 'bneed', 'size2', 'ratio', 'front', 'placements', 'over', 'worst', 'edge', 'outline', 'edge_of', 'swf_sha',
                'key', 'svg_check', 'seam', 'sealed', 'why', 'fit', 'aligned_diff', 'res', 'size', 'bytes', 'sha', 'lossless', 'err')
        out.append({k: r[k] for k in keep if k in r and r[k] is not None})
    return out


# ---------- runtime list ----------

def js_text(p):
    rows = sorted(p['decos'], key=lambda r: r['name'])
    ents = []
    for r in rows:
        v = [r['kind'], r['s'], r['size2'][0], r['size2'][1], r.get('res', 0) if r['kind'] == 'webp' else 0, r.get('sf', 0), r.get('sb', 0)]
        if r.get('sh'):
            v.append(r['sh'])
        ents.append(json.dumps([r['name'], v], separators=(',', ':')))
    return (
        '/**\n'
        ' * Street decos some street draws much larger than their 2x/3x WebPs (tools/deco-pipeline/sharp.py):\n'
        ' * name -> [kind, s, w, h, res, sf, sb, sh?]. kind "svg": assets/decos/groddle/<name>.svg, rasterised at\n'
        " * the screen's need; \"webp\": <name>@<res>x.webp (res 0 for svg). s, sf, sb: the largest view px per\n"
        ' * logical px over its near, far (behind the middleground) and blurred placements that need it\n'
        ' * (0: none, that kind keeps the 2x/3x file); w x h the logical size (the 2x file). sh, only when\n'
        ' * a home street or back-yard look (js/features/homes-feature.js) or a quest room (js/quest-rooms/kit.js)\n'
        ' * needs it: the same over those.\n'
        ' * Generated by sharp.py; do not edit by hand.\n'
        ' */\n'
        'export const SHARP_DECOS = new Map([\n' + ',\n'.join(ents) + '\n]);\n'
    )


def write_js(p):
    open(SHARP_JS, 'w').write(js_text(p))


# ---------- check ----------

def cmd_check(args):
    problems = []
    p = read_sharp()
    if p.get('settings') != SETTINGS:
        problems.append('plan-sharp.json was built with other settings; rebuild')
    plan = build.read_plan()['decos']
    rows = measure(plan, p)
    cand, skipped, soft = classify(rows, plan)
    have = {r['name']: r for r in p.get('decos') or []}
    want = {r['name']: r for r in cand}
    for n in sorted(set(want) - set(have)):
        problems.append(f'{n}: blurry (ratio {want[n]["ratio"]}) but not built')
    for n in sorted(set(have) - set(want)):
        problems.append(f'{n}: built but no longer a candidate')
    for n, r in have.items():
        prow = plan.get(n)
        if not prow:
            problems.append(f'{n}: not in plan.json')
            continue
        if prow.get('swf_sha') != r.get('swf_sha'):
            problems.append(f'{n}: SWF changed since the sharp build')
        if r['kind'] == 'webp' and n in want and r.get('res') != webp_res(want[n], 1.5 if prow.get('hires') else 1):
            problems.append(f'{n}: built at res {r.get("res")}, the rule now gives {webp_res(want[n], 1.5 if prow.get("hires") else 1)}')
        for k in ('s', 'sf', 'sb', 'sh', 'bneed'):
            if n in want and abs(want[n][k] - r.get(k, 0)) > 1e-6:
                problems.append(f'{n}: placements changed ({k} {r.get(k, 0)} -> {want[n][k]})')
        for f in out_files(r):
            if not os.path.exists(f):
                problems.append(f'{n}: missing {os.path.basename(f)}')
            elif sha(f) != r.get('sha'):
                problems.append(f'{n}: {os.path.basename(f)} is not the built file')
            elif r['kind'] == 'webp':
                w, h = Image.open(f).size
                if [w, h] != r['size'] or abs(w / r['res'] - r['size2'][0]) > 0.5 or abs(h / r['res'] - r['size2'][1]) > 0.5:
                    problems.append(f'{n}: {os.path.basename(f)} is {w}x{h}, expected {r["size"]} at res {r["res"]}')
            else:
                text = open(f).read()
                if tidy_svg(text, [1, 1]) is None or 'viewBox=' not in text:
                    problems.append(f'{n}: {os.path.basename(f)} is not a plain vector SVG with a viewBox')
                elif r.get('sealed') and seal_svg(text) != text:
                    problems.append(f'{n}: {os.path.basename(f)} has unsealed opaque regions (seal_svg, G1162)')
        # Interior as solid as the PNG (G1162): the SVG's Chromium raster or the WebP, measured at build.
        if r.get('seam') is None or r['seam'] > build.SETTINGS['seam_max']:
            problems.append(f"{n}: {r.get('seam')}% of the inside is see-through where the PNG is solid (seams; rebuild)")
    shipped = set()
    for r in have.values():
        shipped |= {os.path.basename(f) for f in out_files(r)}
    extra_svgs = {'moon_asset_smile.svg', 'moon_asset_plain.svg'}  # hand-exported, see the skill (Paradise)
    shipped |= small_copies()  # small-gpu.py's (its --check covers them)
    for f in os.listdir(OUT):
        if f.endswith('.svg') and f not in shipped and f not in extra_svgs:
            problems.append(f'{f}: stray SVG')
        if re.search(r'@[\d.]+x\.webp$', f) and not f.endswith('@1.5x.webp') and f not in shipped:
            problems.append(f'{f}: stray sized WebP')
    if not os.path.exists(SHARP_JS) or open(SHARP_JS).read() != js_text(p):
        problems.append('js/deco-sharp-list.js is stale (sharp.py --write-js)')
    for x in problems[:60]:
        print('  ' + x)
    s = json.load(open(SHARP_PLAN))['summary'] if os.path.exists(SHARP_PLAN) else {}
    print(f"{len(have)} sharp decos ({s.get('svg', 0)} svg, {s.get('webp', 0)} webp), {len(skipped)} without a source; {len(problems)} problems")
    return 1 if problems else 0


def cmd_measure(args):
    plan = build.read_plan()['decos']
    rows = measure(plan, read_sharp())
    cand, skipped, soft = classify(rows, plan)
    if args.out:
        json.dump(dict(settings=SETTINGS, rows=rows), open(args.out, 'w'), indent=0)
    print(f'{len(rows)} decos drawn near; {len(cand)} candidates, {len(skipped)} blurry without a usable source, {len(soft)} soft')
    for r in [r for r in rows if r.get('edge', 0) >= SETTINGS['edge_min']][:args.top]:
        w = r['worst']
        print(f"{r['ratio']:6.2f} {r['name']:40s} {w['street'][:26]:26s} {w['layer'][:16]:16s} {w['cls']:6s} "
              f"{w['w']}x{w['h']} need {r['need'][0]}x{r['need'][1]} have {r['texels'][0]}x{r['texels'][1]} ({r['file']}) "
              f"source={'yes' if r['source'] else 'no'}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--only')
    ap.add_argument('--batch', type=int, default=60)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--max-load', type=float, default=40)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--measure', action='store_true')
    ap.add_argument('--out')
    ap.add_argument('--top', type=int, default=30)
    ap.add_argument('--write-js', action='store_true')
    args = ap.parse_args()
    if args.check:
        sys.exit(cmd_check(args))
    if args.measure:
        return cmd_measure(args)
    if args.write_js:
        return write_js(read_sharp())
    if not args.work:
        ap.error('--work is required to build')
    cmd_build(args)


if __name__ == '__main__':
    main()
