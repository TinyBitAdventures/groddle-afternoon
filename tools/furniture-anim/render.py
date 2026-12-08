"""Animated furniture styles (idea I394, #1060): render each animated upgrade SWF's loop into atlases.

    python3 -I tools/furniture-anim/render.py [--work DIR] [--force] [key ...]

33 of the upgrade SWFs in tools/furniture-upgrades/plan.json have a timeline Glitch played in rooms
(the Fish Tank Coffee Table, the Fireplaces, the firefly jars...). The remake's still is frame 1
(tools/furniture-upgrades/render.py). Here every frame of the loop is rendered the same way (the SWF
rewritten with a padded stage, FFDec at zoom 3, MSAA as tools/ffdec.json sets), and only the band
that moves is kept: the bounding box of every pixel that differs from frame 1 over the whole loop,
on the 1x grid of the still. The game draws the still with that band cut out and the band's frame
over it (js/furniture-anim.js), so a piece costs its band, not its whole picture.

Which frames loop (Glitch, glitch-client):
- A placed stack's state is String(count), scene "1" (ItemstackState.as getDefaultStrForStack
  202-209); ItemFrameCollectionRecorder.as 375-400 records every frame of that scene, and the SWF's
  frame script sets loopers = ["1"] (MainTimeline frame1), so the scene loops
  (SSCollection.as figureDefaultActionForFrameCollection 117-127). The "iconic" scene (the pack
  still) is not part of it.
- Five SWFs are timeline animated (an `animatee` clip and `animations` labels): the loop is the
  label their frame script plays (`myAnim`, also in `loopers`): Creepy Candlestick "burn", Bamboo
  Tabletop Fountain and Lion Head Fountain "on", Firebog Hanging Charms "loop" (frames 1-90, not its
  "poke" reaction). Wind Chimes' frame script names "still" with no loopers; LOOPS gives them their
  "gentle" sway (117-300), Austin's call to animate all 33 (2026-12-08).
- Sheets advanced one frame per stage frame (ItemSSManager.onEnterFrame), and the stage ran at
  TSEngineConstants.TARGET_FRAMERATE 30, so every loop plays at 30 fps, the 24 fps SWFs too.

Frames that repeat are packed once (`seq` lists each loop frame's cell). The atlas is written at
3x (as the still), 2x and 1x (the 3x cells area-averaged), WebP at the still's settings, rows of
cells no wider than MAX_SIDE; a density whose atlas would pass MAX_SIDE either way is not written
(the game uses the next one down). anim.json records per key: fps, the loop's SWF frames, the band [x, y, w, h]
at 1x from the still's top-left, the cell grid, the sheets' sizes and the SWF's hash, and `align`,
the mean difference (0-255) between frame 1 and the shipped still over the still's box (one a
pixel off scores far higher); past ALIGN_MAX the band takes in the whole still, so no seam shows
where the still meets the frames (tests/furniture-anim.test.js).
Then `node tools/furniture-anim/build.mjs` writes public/js/furniture-anim-data.js.

Plain pieces (lane animitems, 2026-12-08): a class whose base SWF (tools/furniture-upgrades/base.json)
loops is keyed "<class>/base", its still the class's own art (assets/sprites/furniture/<class>.webp).
Of the base SWFs only the Fireplace's loops: scene "1", 22 frames, loopers ["1"], the firelight
flickering on its hearth (the OGA sheet Tiny Speck exported for it holds the same 22 frames).
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/icon-hires'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/furniture-upgrades'))
sys.path.insert(0, os.path.join(SPIKE, 'tools'))
import swfinfo  # noqa: E402
import ffdec  # noqa: E402

PLAN = os.path.join(SPIKE, 'tools/furniture-upgrades/plan.json')
UP_ART = os.path.join(SPIKE, 'tools/furniture-upgrades/art.json')
ANIM = os.path.join(HERE, 'anim.json')
OUT = os.path.join(SPIKE, 'public/assets/sprites/furniture/anim')
STILLS = os.path.join(SPIKE, 'public/assets/sprites/furniture/upgrades')
BASE_STILLS = os.path.join(SPIKE, 'public/assets/sprites/furniture')
BASE = os.path.join(SPIKE, 'tools/furniture-upgrades/base.json')
# A plain piece (no upgrade) is keyed "<class>/base": its still is assets/sprites/furniture/<class>.webp
# (the recovered OGA frame 1, 3x from tools/vector-sprites/stills.json), its SWF the class's base SWF.
BASE_ID = 'base'
ZOOM = 3
FPS = 30
MAX_SIDE = 4096
SCALES = (3, 2, 1)  # the atlas densities: 1x for a back buffer at 1 px per world px, 2x to 2, 3x above
ALIGN_MAX = 4  # frame 1 against the still (mean 0-255) past which the frames replace the whole still
DIFF = 6  # a channel this far from frame 1 counts as moving (MSAA edges render alike frame to frame)

# Loops that are not the whole "1" scene: the label the SWF's frame script plays ([first, last] SWF frames).
LOOPS = {
    'furniture_ceilingdeco/379': [1, 90],     # charms_mc "loop" (MainTimeline frame1 myAnim / loopers)
    'furniture_ceilingdeco/189': [117, 300],  # windChimes_mc "gentle" (myAnim "still" has no loop)
}


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def animated_keys(plan):
    """Plan keys whose SWF has a loop: more than 2 root frames (2 is an iconic frame + one placed frame)."""
    out = []
    for key, p in sorted(plan.items()):
        if p.get('group'):
            continue
        info = swfinfo.read(os.path.expanduser(p['swf']))
        if info['frames'] > 2:
            out.append(key)
    return out


def base_plan():
    """The plain pieces whose base SWF loops (animitems, 2026-12-08): "<class>/base" -> a plan row.
    Only the Fireplace's base SWF has one (22 frames: the firelight flickering on its hearth, the
    OGA sheet Tiny Speck exported holds all 22); every other base SWF in tools/furniture-upgrades/base.json
    has a single placed frame."""
    out = {}
    base = json.load(open(BASE))
    for cls, row in sorted(base.items()):
        src = os.path.expanduser(row['swf'])
        if not os.path.exists(src) or swfinfo.read(src)['frames'] <= 2:
            continue
        out[f'{cls}/{BASE_ID}'] = {'swf': row['swf']}
    return out


def still_path(cls, uid):
    if uid == BASE_ID:
        return os.path.join(BASE_STILLS, f'{cls}@3x.webp')
    return os.path.join(STILLS, cls, f'{uid}@3x.webp')


def still_size(key, up_art):
    """The still's 1x [w, h]: art.json for a style, the 1x file for a plain piece."""
    cls, uid = key.split('/')
    if uid == BASE_ID:
        return list(Image.open(os.path.join(BASE_STILLS, f'{cls}.webp')).size)
    return [up_art[key]['w'], up_art[key]['h']]


def loop_range(key, info):
    if key in LOOPS:
        return LOOPS[key]
    scenes = info['scenes']
    first = scenes.get('1', 1)
    ends = sorted(v for v in scenes.values() if v > first)
    last = (ends[0] - 1) if ends else info['frames']
    return [first, last]


def swf_fps(path):
    body = swfinfo.swf_body(path)[0]
    nbits = body[0] >> 3
    rb = (5 + 4 * nbits + 7) // 8
    return body[rb + 1] + body[rb] / 256


def load(path):
    return np.asarray(Image.open(path).convert('RGBA'))


def trim(a):
    ys, xs = np.nonzero(a[:, :, 3])
    return int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)


def still_origin(frame1, box, still):
    """Where the still's top-left sits in the render (render.py pads the trim to whole 1x with gravity South)."""
    w, h, x, y = box
    H, W = still.shape[0], still.shape[1]
    best = None
    for padl in range(0, W - w + 1):
        ox, oy = x - padl, y - (H - h)
        crop = frame1[oy:oy + H, ox:ox + W].astype(np.int16)
        if crop.shape != still.shape:
            continue
        d = float(np.abs(crop - still.astype(np.int16)).mean())
        if best is None or d < best[0]:
            best = (d, ox, oy)
    return best[1], best[2]


def pack(n, cw, ch):
    cols = max(1, min(n, MAX_SIDE // cw))
    # Rows as near square as the cell count allows.
    while cols > 1 and (cols - 1) * cw >= ((n + cols - 2) // (cols - 1)) * ch:
        cols -= 1
    rows = (n + cols - 1) // cols
    return cols, rows


def webp(img, dst, work):
    tmp = os.path.join(work, 'atlas.png')
    img.save(tmp)
    subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                    '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst], check=True)


def render_key(key, p, up_art, work):
    src = os.path.expanduser(p['swf'])
    info = swfinfo.read(src)
    first, last = loop_range(key, info)
    d = os.path.join(work, key.replace('/', '__'))
    frames = sorted({1, *range(first, last + 1)})
    out = os.path.join(d, 'out', 'a.swf')
    stamp = os.path.join(d, 'sha')
    fresh = os.path.exists(stamp) and open(stamp).read() == sha(src) + ffdec.TAG and all(
        os.path.exists(os.path.join(out, f'{f}.png')) for f in frames)
    if not fresh:
        # The frames stay in --work (keyed by the SWF's hash and the FFDec setting) for the next run.
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(os.path.join(d, 'src'))
        swfinfo.rewrite(src, os.path.join(d, 'src', 'a.swf'), pad=1.0)
        ffdec.run(['-zoom', str(ZOOM), '-ignorebackground', '-select', f'{min(frames)}-{max(frames)}',
                   '-format', 'frame:png', '-export', 'frame', os.path.join(d, 'out'), os.path.join(d, 'src')],
                  capture_output=True, text=True, timeout=1800)
        open(stamp, 'w').write(sha(src) + ffdec.TAG)
    imgs = {f: load(os.path.join(out, f'{f}.png')) for f in frames}
    f1 = imgs[1]
    box = tuple(p['box']) if p.get('box') else (lambda t: (t[2], t[3], t[0], t[1]))(trim(f1))
    cls, uid = key.split('/')
    still = load(still_path(cls, uid))
    ox, oy = still_origin(f1, box, still)
    # The moving band over the loop, in render pixels.
    moving = np.zeros(f1.shape[:2], bool)
    for f in range(first, last + 1):
        moving |= (np.abs(imgs[f].astype(np.int16) - f1.astype(np.int16)) > DIFF).any(axis=2)
    if not moving.any():
        # Every frame of the loop matches frame 1 (the Fireplaces: their fire is its own piece).
        return {'sha': sha(src), 'swfFps': swf_fps(src), 'loop': [first, last], 'frames': last - first + 1, 'moves': False}
    ys, xs = np.nonzero(moving)
    # On the still's 1x grid (whole 1x pixels from its top-left), so 2x and 3x cut alike.
    bx0 = (int(xs.min()) - ox) // ZOOM
    by0 = (int(ys.min()) - oy) // ZOOM
    bx1 = -((ox - int(xs.max()) - 1) // ZOOM)
    by1 = -((oy - int(ys.max()) - 1) // ZOOM)
    # Frame 1 against the shipped still over the still's whole box: how well the part of the still
    # that stays drawn lines up with the frames. A still from an older render (the Fish Mobile, the
    # Wind Chimes: the same pose drawn a pixel or two apart) would show a seam at the band's edge, so
    # for those the band takes in the whole still and the frames replace it outright.
    H, W = still.shape[:2]
    align = round(float(np.abs(f1[oy:oy + H, ox:ox + W].astype(np.int16) - still.astype(np.int16)).mean()), 2)
    if align > ALIGN_MAX:
        bx0, by0 = min(bx0, 0), min(by0, 0)
        bx1, by1 = max(bx1, W // ZOOM), max(by1, H // ZOOM)
    band = [bx0, by0, bx1 - bx0, by1 - by0]
    X0, Y0 = ox + bx0 * ZOOM, oy + by0 * ZOOM
    cw, ch = band[2] * ZOOM, band[3] * ZOOM
    cells, seq, index = [], [], {}
    for f in range(first, last + 1):
        cell = imgs[f][Y0:Y0 + ch, X0:X0 + cw]
        h = hashlib.sha1(cell.tobytes()).hexdigest()
        if h not in index:
            index[h] = len(cells)
            cells.append(cell)
        seq.append(index[h])
    cols, rows = pack(len(cells), cw, ch)
    sheets = {}
    os.makedirs(os.path.join(OUT, cls), exist_ok=True)
    for scale in SCALES:
        k = scale / ZOOM
        w, h = round(cw * k), round(ch * k)
        dst = os.path.join(OUT, cls, f'{uid}@{scale}x.webp' if scale != 1 else f'{uid}.webp')
        if cols * w > MAX_SIDE or rows * h > MAX_SIDE:
            # Past what every GPU takes in one texture: this density falls back to the next one down.
            if os.path.exists(dst):
                os.remove(dst)
            sheets[str(scale)] = None
            continue
        atlas = Image.new('RGBA', (cols * w, rows * h), (0, 0, 0, 0))
        for i, cell in enumerate(cells):
            im = Image.fromarray(cell, 'RGBA')
            if scale != ZOOM:
                # Premultiplied area average, so no ringing and no colour from transparent pixels.
                im = im.convert('RGBa').resize((w, h), Image.BOX).convert('RGBA')
            atlas.paste(im, ((i % cols) * w, (i // cols) * h))
        webp(atlas, dst, d)
        sheets[str(scale)] = {'w': atlas.width, 'h': atlas.height, 'bytes': os.path.getsize(dst)}
    return {
        'sha': sha(src), 'swfFps': swf_fps(src), 'fps': FPS, 'loop': [first, last], 'frames': last - first + 1,
        'band': band, 'still': still_size(key, up_art), 'cells': len(cells), 'cols': cols, 'rows': rows,
        'seq': seq, 'sheets': sheets, 'align': align,
    }


def main(args):
    force = '--force' in args
    work = args[args.index('--work') + 1] if '--work' in args else tempfile.mkdtemp(prefix='furnanim-')
    only = [a for a in args if not a.startswith('--') and a != work]
    plan = json.load(open(PLAN))
    plan.update(base_plan())
    up_art = json.load(open(UP_ART))
    anim = json.load(open(ANIM)) if os.path.exists(ANIM) else {}
    keys = sorted(animated_keys({k: v for k, v in plan.items() if not k.endswith('/' + BASE_ID)}) + list(base_plan()))
    for key in list(anim):
        if key not in keys:
            anim.pop(key)
    for key in keys:
        if only and key not in only:
            continue
        cls, uid = key.split('/')
        have = anim.get(key)
        done = have and have['sha'] == sha(os.path.expanduser(plan[key]['swf'])) and (have.get('moves') is False or all(
            os.path.exists(os.path.join(OUT, cls, f'{uid}@{s}x.webp' if s != '1' else f'{uid}.webp'))
            for s, v in have.get('sheets', {}).items() if v))
        if done and not force:
            continue
        if shutil.disk_usage(os.path.expanduser('~')).free < 4e9:
            sys.exit('stop: under 4 GB free')
        row = render_key(key, plan[key], up_art, work)
        anim[key] = row
        if row.get('moves') is False:
            print(key, 'nothing moves', flush=True)
        else:
            print(key, row['frames'], 'frames', row['cells'], 'cells band', row['band'], 'align', row['align'],
                  {s: v and v['bytes'] for s, v in row['sheets'].items()}, flush=True)
        json.dump(dict(sorted(anim.items())), open(ANIM, 'w'), indent=1)
        open(ANIM, 'a').write('\n')
    print(f'{len(anim)} animated styles in anim.json')


if __name__ == '__main__':
    main(sys.argv[1:])
