"""A lit Fireplace's fire (#1173, ours: Austin 2026-12-10, light and put out a fireplace).

    python3 -I tools/fireplace-fire/render.py [--work DIR]

Glitch's Fireplaces never drew a fire: players set the Tabletop Decoration "Fire" (708) in the
hearth by hand. Tiny Speck did draw a lit fire for two of them and never shipped it (CC0):

- the plain Fireplace: furniture_fireplace_base_fireplace.swf (May 2012), symbol 58 `fireplace`,
  labels "off" (frame 1, logs laid) and "on" (frame 2 on: the logs catch, frames 4-12, then burn).
  Its stonework round the firebox is not the shipped plain Fireplace's (the firebox is smaller), so
  only the fire is taken: the firebox's middle, feathered at its sides and top, laid over the
  shipped still's own larger firebox. The loop is the burning run, frames 13-38.
- the Solid Stone Fireplace (413): furniture_fireplace_fireplace.swf (the Rustic Fireplace's SWF)
  holds an unplaced symbol 37 `fireplace`, the Solid Stone Fireplace with a fire burning in it, 22
  frames. It lines up with the shipped 413 still (furniture_fireplace_rocky_fireplace.swf symbol
  20, the same art unlit), so the firebox's band is taken whole.

Each symbol's frames are exported by FFDec at zoom 3 (the still's density), lined up with the
shipped still by the offset that matches best (mean RGBA difference), and the overlay's frames
packed as tools/furniture-anim/render.py packs a loop (cells that repeat once, 3x, 2x and 1x
atlases) with its first frame as its own still (what reduced motion and lite graphics show). Writes
tools/fireplace-fire/fire.json; `node tools/fireplace-fire/build.mjs` writes public/js/fireplace-fire-data.js.
"""
import hashlib, importlib.util, json, os, sys, tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools'))
import ffdec  # noqa: E402

# tools/furniture-anim/render.py's packing and WebP writing (loaded by path: this file has the same name).
_spec = importlib.util.spec_from_file_location('furniture_anim_render', os.path.join(SPIKE, 'tools/furniture-anim/render.py'))
_anim = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_anim)
pack, webp, MAX_SIDE = _anim.pack, _anim.webp, _anim.MAX_SIDE

GI = os.path.expanduser('~/Documents/glitch-audit/glitch-items/furniture/furniture_fireplace')
FURN = os.path.join(SPIKE, 'public/assets/sprites/furniture')
OUT = os.path.join(FURN, 'anim/furniture_fireplace')
JSON_OUT = os.path.join(HERE, 'fire.json')
ZOOM = 3
FPS = 30
SCALES = (3, 2, 1)

# upgrade id ('' the plain Fireplace) -> the symbol, its loop, the overlay's box on the still (1x px
# from its top-left: x, y, w, h) and the feather (1x px; 0 takes the band whole).
STYLES = {
    '': {'swf': 'furniture_fireplace_base_fireplace.swf', 'symbol': 58, 'loop': [13, 38],
         'still': 'furniture_fireplace@3x.webp', 'box': [70, 74, 54, 46], 'feather': 8},
    '413': {'swf': 'furniture_fireplace_fireplace.swf', 'symbol': 37, 'loop': [1, 22],
            'still': 'upgrades/furniture_fireplace/413@3x.webp', 'box': [75, 58, 61, 61], 'feather': 0},
}


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def load(path):
    return np.asarray(Image.open(path).convert('RGBA'))


def export(key, row, work):
    src = os.path.join(GI, row['swf'])
    d = os.path.join(work, f"s{row['symbol']}_{sha(src)}")
    folder = None
    if os.path.isdir(d):
        folder = next((os.path.join(d, f) for f in os.listdir(d) if f.startswith(f"DefineSprite_{row['symbol']}_")), None)
    if not folder:
        ffdec.run(['-zoom', str(ZOOM), '-selectid', str(row['symbol']), '-format', 'sprite:png', '-export', 'sprite', d, src],
                  capture_output=True, text=True, timeout=1800)
        folder = next(os.path.join(d, f) for f in os.listdir(d) if f.startswith(f"DefineSprite_{row['symbol']}_"))
    return folder, sha(src)


def line_up(frame, still):
    """The offset (x, y) of the still's top-left in the frame that matches best."""
    H, W = still.shape[:2]
    s = still.astype(np.int16)
    best = None
    for oy in range(0, frame.shape[0] - H + 1):
        for ox in range(0, frame.shape[1] - W + 1):
            v = float(np.abs(frame[oy:oy + H, ox:ox + W].astype(np.int16) - s).mean())
            if best is None or v < best[0]:
                best = (v, ox, oy)
    return best


def feather_alpha(w, h, f):
    """1 inside, easing to 0 over f px at the sides and the top (the bottom stays: the logs sit on the hearth)."""
    if f <= 0:
        return np.ones((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.minimum.reduce([xx, w - 1 - xx, yy]).astype(np.float32)
    a = np.clip(d / f, 0, 1)
    return a * a * (3 - 2 * a)


def render(key, row, work):
    folder, src_sha = export(key, row, work)
    still = load(os.path.join(FURN, row['still']))
    first, last = row['loop']
    ref = load(os.path.join(folder, f'{first}.png'))
    diff, ox, oy = line_up(ref, still)
    bx, by, bw, bh = row['box']
    X0, Y0, cw, ch = ox + bx * ZOOM, oy + by * ZOOM, bw * ZOOM, bh * ZOOM
    alpha = feather_alpha(cw, ch, row['feather'] * ZOOM)
    cells, seq, index = [], [], {}
    for f in range(first, last + 1):
        cell = load(os.path.join(folder, f'{f}.png'))[Y0:Y0 + ch, X0:X0 + cw].copy()
        cell[..., 3] = np.round(cell[..., 3].astype(np.float32) * alpha).astype(np.uint8)
        h = hashlib.sha1(cell.tobytes()).hexdigest()
        if h not in index:
            index[h] = len(cells)
            cells.append(cell)
        seq.append(index[h])
    name = f'lit{key}'
    cols, rows = pack(len(cells), cw, ch)
    os.makedirs(OUT, exist_ok=True)
    sheets = {}
    for scale in SCALES:
        k = scale / ZOOM
        w, h = round(cw * k), round(ch * k)
        dst = os.path.join(OUT, f'{name}@{scale}x.webp' if scale != 1 else f'{name}.webp')
        if cols * w > MAX_SIDE or rows * h > MAX_SIDE:
            sheets[str(scale)] = None
            continue
        atlas = Image.new('RGBA', (cols * w, rows * h), (0, 0, 0, 0))
        for i, cell in enumerate(cells):
            im = Image.fromarray(cell, 'RGBA')
            if scale != ZOOM:
                im = im.convert('RGBa').resize((w, h), Image.BOX).convert('RGBA')
            atlas.paste(im, ((i % cols) * w, (i // cols) * h))
        webp(atlas, dst, work)
        sheets[str(scale)] = {'w': atlas.width, 'h': atlas.height, 'bytes': os.path.getsize(dst)}
    webp(Image.fromarray(cells[seq[0]], 'RGBA'), os.path.join(OUT, f'{name}-still@3x.webp'), work)
    return {
        'sha': src_sha, 'symbol': row['symbol'], 'swf': row['swf'], 'fps': FPS, 'loop': [first, last],
        'box': row['box'], 'feather': row['feather'], 'align': round(diff, 2), 'cells': len(cells),
        'cols': cols, 'rows': rows, 'seq': seq, 'sheets': sheets, 'name': name,
    }


def main(args):
    work = args[args.index('--work') + 1] if '--work' in args else tempfile.mkdtemp(prefix='fireplace-fire-')
    out = {}
    for key, row in STYLES.items():
        out[key] = render(key, row, work)
        r = out[key]
        print(repr(key), r['cells'], 'cells, align', r['align'], {s: v and v['bytes'] for s, v in r['sheets'].items()}, flush=True)
    json.dump(out, open(JSON_OUT, 'w'), indent=1)
    open(JSON_OUT, 'a').write('\n')


if __name__ == '__main__':
    main(sys.argv[1:])
