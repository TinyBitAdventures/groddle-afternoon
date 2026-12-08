"""Street items whose resting state Glitch looped (lane animitems, 2026-12-08): render each loop into
band atlases at 1x, 2x and 3x, as tools/furniture-anim does for furniture styles.

    python3 -I tools/item-anim/render.py [--work DIR] [--force]     render, write anim.json and the module
    python3 -I tools/item-anim/render.py --check                    exit 1 when the module is stale or a sheet is missing

The one item so far is the Hyperspacetime Portal Door's "closed" state (items/portal.js sets it when the
door closes). Its SWF is timeline animated (an `animatee` clip, animations closed/opening/open/closing,
loopers ["closed", "open"]): the Glitch client recorded the label's frames and looped it
(ItemFrameCollectionRecorder.as 486-575, SSCollection.as figureDefaultActionForFrameCollection 117-127)
at the stage's 30 fps (TSEngineConstants.TARGET_FRAMERATE). Its rays turn behind the door: 29 frames.
The remake drew SWF frame 1 only (assets/sprites/door-drink/portal_sheet.webp cell 0).

The animatee sprite is exported on its own (FFDec -selectid), laid on the still cell by the door's opaque
body (the sheet was cut from another render, so the rays differ but the body lines up), and only the
band that moves is kept, on the still's 1x grid. js/item-anim.js draws the still cell with the band cut
out and the band's frame over it.
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools'))
import ffdec  # noqa: E402

ITEMS_DIR = os.path.expanduser('~/Documents/glitch-audit/glitch-items')
ANIM = os.path.join(HERE, 'anim.json')
MODULE = os.path.join(SPIKE, 'public/js/item-anim-data.js')
OUT = os.path.join(SPIKE, 'public/assets/sprites/item-anim')
FPS = 30
DIFF = 6
MAX_SIDE = 4096
SCALES = (3, 2, 1)

# key -> the SWF, its animatee sprite, the loop's frames in that sprite, and the still it plays over:
# a cell of a sheet the game draws at `density` px per world px.
ITEMS = {
    'portal/closed': {
        'swf': 'misc/portal/portal.swf', 'sprite': 58, 'frames': [1, 29],
        'still': {'url': 'assets/sprites/door-drink/portal_sheet.webp', 'cell': [0, 0, 274, 333], 'density': 2},
    },
}


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def export(src, sid, zoom, work):
    d = os.path.join(work, f'{os.path.basename(src)[:-4]}-{sid}-z{zoom}')
    stamp = os.path.join(d, 'sha')
    if not (os.path.exists(stamp) and open(stamp).read() == sha(src) + ffdec.TAG):
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        ffdec.run(['-zoom', str(zoom), '-selectid', str(sid), '-format', 'sprite:png', '-export', 'sprite', d, src],
                  capture_output=True, text=True, timeout=1800)
        open(stamp, 'w').write(sha(src) + ffdec.TAG)
    sub = [os.path.join(d, n) for n in os.listdir(d) if os.path.isdir(os.path.join(d, n))][0]
    return lambda f: np.asarray(Image.open(os.path.join(sub, f'{f}.png')).convert('RGBA')).astype(np.int16)


def body_offset(frame, still, guess=None, reach=None):
    """Where the still's top-left sits in the render: the shift laying the door's opaque body best."""
    H, W = still.shape[:2]
    best = None
    ys = range(0, frame.shape[0] - H + 1) if guess is None else range(max(0, guess[1] - reach), min(frame.shape[0] - H, guess[1] + reach) + 1)
    xs = range(0, frame.shape[1] - W + 1) if guess is None else range(max(0, guess[0] - reach), min(frame.shape[1] - W, guess[0] + reach) + 1)
    for oy in ys:
        for ox in xs:
            c = frame[oy:oy + H, ox:ox + W]
            m = (c[:, :, 3] > 250) & (still[:, :, 3] > 250)
            if m.sum() < 0.05 * W * H:
                continue
            d = float(np.abs(c[m] - still[m]).mean())
            if best is None or d < best[0]:
                best = (d, ox, oy)
    return best


def pack(n, cw, ch):
    cols = max(1, min(n, MAX_SIDE // cw))
    while cols > 1 and (cols - 1) * cw >= ((n + cols - 2) // (cols - 1)) * ch:
        cols -= 1
    return cols, (n + cols - 1) // cols


def webp(img, dst, work):
    tmp = os.path.join(work, 'atlas.png')
    img.save(tmp)
    subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                    '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst], check=True)


def still_at(spec, n):
    """The still cell at density n (the sheet's own density, or area-resized to it)."""
    sheet = Image.open(os.path.join(SPIKE, 'public', spec['url'])).convert('RGBA')
    x, y, w, h = spec['cell']
    cell = sheet.crop((x, y, x + w, y + h))
    k = n / spec['density']
    if k != 1:
        cell = cell.convert('RGBa').resize((round(w * k), round(h * k)), Image.BOX).convert('RGBA')
    return np.asarray(cell).astype(np.int16)


def render(key, spec, work):
    src = os.path.join(ITEMS_DIR, spec['swf'])
    first, last = spec['frames']
    dens = spec['still']['density']
    # The band, measured at the still's own density.
    get = export(src, spec['sprite'], dens, work)
    f1 = get(first)
    still = still_at(spec['still'], dens)
    align, ox, oy = body_offset(f1, still)
    moving = np.zeros(f1.shape[:2], bool)
    for f in range(first, last + 1):
        moving |= (np.abs(get(f) - f1) > DIFF).any(axis=2)
    ys, xs = np.nonzero(moving)
    # On the still's 1x grid.
    bx0 = (int(xs.min()) - ox) // dens
    by0 = (int(ys.min()) - oy) // dens
    bx1 = -((ox - int(xs.max()) - 1) // dens)
    by1 = -((oy - int(ys.max()) - 1) // dens)
    band = [bx0, by0, bx1 - bx0, by1 - by0]
    sheets = {}
    seq = None
    cells_n = cols = rows = None
    for scale in SCALES:
        g = export(src, spec['sprite'], scale, work)
        s = still_at(spec['still'], scale)
        guess = (round(ox * scale / dens), round(oy * scale / dens))
        _, sx, sy = body_offset(g(first), s, guess, 3 * scale)
        X0, Y0 = sx + band[0] * scale, sy + band[1] * scale
        cw, ch = band[2] * scale, band[3] * scale
        cells, sq, index = [], [], {}
        for f in range(first, last + 1):
            im = g(f)
            canvas = np.zeros((ch, cw, 4), np.uint8)
            # The render may stop short of the band on a side: clear there.
            y0, x0 = max(0, Y0), max(0, X0)
            y1, x1 = min(im.shape[0], Y0 + ch), min(im.shape[1], X0 + cw)
            canvas[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = im[y0:y1, x0:x1]
            h = hashlib.sha1(canvas.tobytes()).hexdigest()
            if h not in index:
                index[h] = len(cells)
                cells.append(canvas)
            sq.append(index[h])
        c, r = pack(len(cells), cw, ch)
        if seq is None:
            seq, cells_n = sq, len(cells)
        if cols is None:
            cols, rows = c, r
        cls, state = key.split('/')
        os.makedirs(os.path.join(OUT, cls), exist_ok=True)
        dst = os.path.join(OUT, cls, f'{state}@{scale}x.webp' if scale != 1 else f'{state}.webp')
        if cols * cw > MAX_SIDE or rows * ch > MAX_SIDE:
            if os.path.exists(dst):
                os.remove(dst)
            sheets[str(scale)] = None
            continue
        atlas = Image.new('RGBA', (cols * cw, rows * ch), (0, 0, 0, 0))
        for i, cell in enumerate(cells[:cells_n]):
            atlas.paste(Image.fromarray(cell, 'RGBA'), ((i % cols) * cw, (i // cols) * ch))
        webp(atlas, dst, work)
        sheets[str(scale)] = {'w': atlas.width, 'h': atlas.height, 'bytes': os.path.getsize(dst)}
    x, y, w, h = spec['still']['cell']
    return {
        'sha': sha(src), 'fps': FPS, 'loop': [first, last], 'frames': last - first + 1, 'band': band,
        'still': [w / dens, h / dens], 'stillUrl': spec['still']['url'], 'stillCell': spec['still']['cell'],
        'stillDensity': dens, 'cells': cells_n, 'cols': cols, 'rows': rows, 'seq': seq, 'sheets': sheets,
        'align': round(align, 2),
    }


def module_text(anim):
    rows = []
    for key, a in sorted(anim.items()):
        cls, state = key.split('/')
        sheets = [f'assets/sprites/item-anim/{cls}/{state}{"" if n == 1 else f"@{n}x"}.webp' if a['sheets'].get(str(n)) else None for n in (1, 2, 3)]
        plain = all(c == i for i, c in enumerate(a['seq']))
        seq = f'range({len(a["seq"])})' if plain else json.dumps(a['seq'])
        fields = {'fps': a['fps'], 'swfFrames': a['loop'], 'band': a['band'], 'still': a['still'], 'stillUrl': a['stillUrl'],
                  'stillCell': a['stillCell'], 'stillDensity': a['stillDensity'], 'cols': a['cols'], 'cells': a['cells'], 'sheets': sheets}
        rows.append(f'  {json.dumps(key)}: Object.freeze({{ ' + ', '.join(f'{k}: {json.dumps(v)}' for k, v in fields.items()) + f', seq: {seq} }})')
    body = ',\n'.join(rows)
    return f"""/**
 * Generated by tools/item-anim/render.py from tools/item-anim/anim.json (the glitch-items SWFs, CC0).
 * Do not edit by hand.
 *
 * ITEM_ANIM["<class>/<state>"]: a street item's resting state Glitch looped (js/item-anim.js), in the
 * shape of FURNITURE_ANIM (js/furniture-anim-data.js): fps 30; band [x, y, w, h] in 1x px of the still;
 * still [w, h] the still cell in 1x px; stillUrl / stillCell / stillDensity the sheet cell the game draws
 * at rest ([x, y, w, h] in that sheet's px, drawn at stillDensity px per world px); cols / cells / seq
 * the atlas grid; sheets the band atlas at [1x, 2x, 3x].
 */

const range = (n) => Object.freeze(Array.from({{ length: n }}, (_, i) => i));

export const ITEM_ANIM = Object.freeze({{
{body},
}});
"""


def main(args):
    if '--check' in args:
        anim = json.load(open(ANIM))
        problems = []
        if not os.path.exists(MODULE) or open(MODULE).read() != module_text(anim):
            problems.append('public/js/item-anim-data.js is stale: run python3 -I tools/item-anim/render.py')
        for key, a in anim.items():
            cls, state = key.split('/')
            for n, v in a['sheets'].items():
                p = os.path.join(OUT, cls, f'{state}{"" if n == "1" else f"@{n}x"}.webp')
                if v and not os.path.exists(p):
                    problems.append(f'missing {p}')
        if problems:
            sys.exit('\n'.join(problems))
        print(f'ok: {len(anim)} item loops')
        return
    work = args[args.index('--work') + 1] if '--work' in args else tempfile.mkdtemp(prefix='itemanim-')
    anim = json.load(open(ANIM)) if os.path.exists(ANIM) else {}
    for key, spec in ITEMS.items():
        have = anim.get(key)
        if have and have['sha'] == sha(os.path.join(ITEMS_DIR, spec['swf'])) and '--force' not in args:
            continue
        row = render(key, spec, work)
        anim[key] = row
        print(key, row['frames'], 'frames', row['cells'], 'cells band', row['band'], 'align', row['align'],
              {s: v and v['bytes'] for s, v in row['sheets'].items()}, flush=True)
    for key in list(anim):
        if key not in ITEMS:
            anim.pop(key)
    json.dump(dict(sorted(anim.items())), open(ANIM, 'w'), indent=1)
    open(ANIM, 'a').write('\n')
    open(MODULE, 'w').write(module_text(anim))
    print(f'{len(anim)} item loops written')


if __name__ == '__main__':
    main(sys.argv[1:])
