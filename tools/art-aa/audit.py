"""Measure anti-aliasing seams in the game's raster art (issue #3, Children of Ur). Read-only on assets.

    python3 -I tools/art-aa/audit.py [--out FILE.json] [--jobs N] [--folder sprites/icons ...]
    python3 -I tools/art-aa/audit.py FILE ...        # score single files, one line each
    python3 -I tools/art-aa/audit.py --summary FILE.json

What it measures. Two ways FFDec's plain export renderer (not its MSAA one) leaves vector art jagged:

1. Seams. It anti-aliases every shape on its own, so where two shapes of a picture meet each covers
   the edge pixel only partly and the background shows through: a hairline of partial alpha (two
   half covers leave about 190) along the colour edges inside the art. Over the game's backgrounds
   it reads as a thin dark or light rim (the cheese), and drawn large it stair-steps. FFDec calls it
   antialias conflation; tools/deco-pipeline seals it for decos (seal_seams, G1162).
2. No anti-aliasing at all. Some sprites (the cubimals) come out of the plain renderer with hard
   0/255 outlines and colour steps.

Per file:
- `seams`: pixels with alpha in SEAM_ALPHA lying between two opaque pixels (alpha >= 250) one or two
  pixels away on either side, along a row, a column or a diagonal: hairlines inside the art, not
  its outline. `edges`: the art's inner colour-edge pixels (premultiplied step >= EDGE_STEP to an art
  neighbour) plus the seams. `share` = seams / edges, the part of the inner edges that are seams.
  Genuinely see-through hairlines (a gap in leaves) count too: Tiny Speck's own 1x files score
  about 0..0.05, which is why trial.py compares the same frame under both renderers.
- `soft`: of the outline pixels (3x3 alpha span >= 128), the share with partial alpha. A drawn,
  anti-aliased outline is about 0.3..0.5; under ALIASED it was not anti-aliased.
- `ramp`: of the strong colour steps inside the art (luma difference >= 32 across three pixels,
  composited over mid grey, seam pixels left out), the share whose middle pixel is in between.
- `seam1k`: seams per 1,000 opaque pixels (for reference; it depends on the picture's scale).

The verdict per file (verdict_of): `aliased` when soft < ALIASED (with MIN_OUTLINE outline pixels),
else `seamed` at share >= SEAMED, `clean` under CLEAN, `some` between, none under MIN_EDGES. Per
folder (renders only): jagged when half the scored renders are aliased or seamed, mixed from 15%,
else smooth. Calibrated on the trial (tools/art-aa/trial.py, see its results.json).

Which files came from vectors: a name with @1.5x/@2x/@3x/@9x (the renders), every file under
decos/ (the 2x deco WebPs are renders too, tools/deco-pipeline), homes/ and page-art/; `tools` lists
the art tools whose source names the file's folder (sprites/<folder>, decos, homes, ...). Everything
else is a 1x file, mostly Tiny Speck's OGA rasters, scored as the Flash baseline.

Without files it scores every PNG and WebP under public/assets, writes the per-file list to --out
(default $TMPDIR/art-aa-audit.json) and prints the counts per folder. --summary FILE.json gives the
verdicts and counts again from a saved run (after a threshold change), without decoding anything.
"""
import json
import os
import re
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
ASSETS = os.path.join(SPIKE, 'public/assets')
TOOLS = os.path.join(SPIKE, 'tools')

SEAM_ALPHA = (96, 240)  # a seam pixel's alpha is in this range (two half covers leave about 190)
OPAQUE = 250            # its neighbours across the seam are at least this
EDGE_STEP = 24          # a colour edge: premultiplied channels differ this much from a neighbour
SEAMED = 0.12           # share of the art's inner edges that are seams: FFDec's plain renderer 0.14..0.37
CLEAN = 0.05            # under this: as clean as MSAA (0..0.07 on the trial) and Tiny Speck's own files
MIN_EDGES = 200         # art with fewer inner edge pixels is scored but given no verdict
ALIASED = 0.15          # outline softness under this: not anti-aliased at all (FFDec's plain renderer on
                        # some art: cubimal 0.02, seed_onion 0.04, apple 0.09; MSAA 0.29..0.84 on the trial)
MIN_OUTLINE = 200       # outline pixels needed to call a file aliased
RENDER_NAME = re.compile(r'@\d+(?:\.\d+)?x\.(png|webp)$')
RENDER_ROOTS = ('decos/', 'homes/', 'page-art/')


def load(path):
    im = Image.open(path)
    im.seek(0)
    return np.asarray(im.convert('RGBA')).astype(np.float32)


def shift(x, dy, dx, fill=0):
    """x moved so out[y, x] = x[y + dy, x + dx] (fill outside)."""
    out = np.full_like(x, fill)
    h, w = x.shape[:2]
    sy, dy_ = (slice(dy, h), slice(0, h - dy)) if dy >= 0 else (slice(0, h + dy), slice(-dy, h))
    sx, dx_ = (slice(dx, w), slice(0, w - dx)) if dx >= 0 else (slice(0, w + dx), slice(-dx, w))
    out[dy_, dx_] = x[sy, sx]
    return out


def seam_mask(alpha):
    hole = (alpha >= SEAM_ALPHA[0]) & (alpha < SEAM_ALPHA[1])
    seam = np.zeros_like(hole)
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        for k in (1, 2):
            seam |= hole & (shift(alpha, dy * k, dx * k) >= OPAQUE) & (shift(alpha, -dy * k, -dx * k) >= OPAQUE)
    return seam


def ramp(rgba, mask, step=32):
    a = rgba[..., 3:] / 255
    luma = (rgba[..., :3] * a + 128 * (1 - a)) @ np.array([0.299, 0.587, 0.114], np.float32)
    total = ramped = 0
    for ax in (0, 1):
        n = luma.shape[ax]
        if n < 3:
            continue
        part = lambda x, i: np.take(x, range(i, n - 2 + i), axis=ax)  # noqa: E731
        lo, mid, hi = part(luma, 0), part(luma, 1), part(luma, 2)
        inside = part(mask, 0) & part(mask, 1) & part(mask, 2)
        d = hi - lo
        big = (np.abs(d) >= step) & inside
        t = (mid - lo) / np.where(d == 0, 1, d)
        total += int(big.sum())
        ramped += int((big & (t > 0.15) & (t < 0.85)).sum())
    return total, (ramped / total if total else None)


def inner_edges(rgba, seams):
    """Pixels of the art (alpha >= 128) on a colour edge with another art pixel, plus the seams."""
    alpha = rgba[..., 3]
    pmc = rgba[..., :3] * alpha[..., None] / 255
    step = np.zeros(alpha.shape, np.float32)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        d = np.abs(shift(pmc, dy, dx) - pmc).max(-1)
        d[shift(alpha, dy, dx) < 128] = 0
        step = np.maximum(step, d)
    return ((alpha >= 128) & (step >= EDGE_STEP)) | seams


def soft_outline(alpha):
    from numpy.lib.stride_tricks import sliding_window_view
    win = sliding_window_view(np.pad(alpha, 1, mode='edge'), (3, 3))  # the canvas edge is no outline (a full tile)
    band = (win.max(axis=(2, 3)) - win.min(axis=(2, 3))) >= 128
    n = int(band.sum())
    return n, (float(((alpha > 8) & (alpha < 247) & band).sum()) / n if n else None)


def score_rgba(rgba):
    alpha = rgba[..., 3]
    seams = seam_mask(alpha)
    opaque = int((alpha >= OPAQUE).sum())
    steps, rmp = ramp(rgba, (alpha >= 128) & ~seams)
    outline, soft = soft_outline(alpha)
    s = int(seams.sum())
    edges = int(inner_edges(rgba, seams).sum())
    seam1k = round(1000 * s / opaque, 2) if opaque else 0.0
    share = round(s / edges, 4) if edges else 0.0
    verdict = verdict_of(share, edges, soft, outline)
    return {'w': int(rgba.shape[1]), 'h': int(rgba.shape[0]), 'opaque': opaque, 'seams': s, 'edges': edges, 'share': share, 'seam1k': seam1k,
            'steps': steps, 'ramp': None if rmp is None else round(rmp, 3),
            'outline': outline, 'soft': None if soft is None else round(soft, 3), 'verdict': verdict}


def verdict_of(share, edges, soft, outline):
    """aliased (no anti-aliasing), seamed (FFDec's seams), clean, some (in between), None (too little art)."""
    if outline >= MIN_OUTLINE and soft is not None and soft < ALIASED:
        return 'aliased'
    if edges < MIN_EDGES:
        return None
    return 'seamed' if share >= SEAMED else 'clean' if share < CLEAN else 'some'


def score(path):
    try:
        return score_rgba(load(path))
    except Exception as e:  # a file PIL can't read is listed, not fatal
        return {'error': str(e)[:200]}


def folder_of(rel):
    """sprites/icons, decos/groddle, homes/wallpaper, page-art/badges, ...: two levels."""
    parts = rel.split('/')
    return '/'.join(parts[:2]) if len(parts) > 2 else parts[0]


def is_render(rel):
    return bool(RENDER_NAME.search(rel)) or rel.startswith(RENDER_ROOTS)


def tool_index():
    """{tool: all its text} for every art tool that runs FFDec through tools/ffdec.* (a tool = a folder or file under tools/)."""
    text = {}
    for root, dirs, names in os.walk(TOOLS):
        dirs[:] = [d for d in dirs if d not in ('node_modules', '__pycache__', 'art-aa')]
        for n in names:
            p = os.path.join(root, n)
            if not n.endswith(('.py', '.mjs', '.js', '.json', '.sh')) or os.path.getsize(p) > 4_000_000:
                continue
            tool = os.path.relpath(p, TOOLS).split(os.sep)[0]
            text[tool] = text.get(tool, '') + open(p, encoding='utf8', errors='ignore').read()
    runs = re.compile(r"import ffdec|ffdec\.mjs'|\b(?:ffdec_tool|audit|build|deco|hires)\.ffdec\b|\bhires\.export\(|\brender_batch\(")
    return {t: s for t, s in text.items() if runs.search(s) and not t.startswith('ffdec.')}


def tools_for(folder, srcs, cache={}):
    """The FFDec tools whose text names the folder (as assets/<folder> or sprites/<name>)."""
    if folder not in cache:
        tail = folder.split('/', 1)[1] if folder.startswith('sprites/') else folder
        needle = re.compile(r'(?<![\w-])(?:assets/)?' + re.escape(folder) + r'(?![\w-])' + (
            r'|sprites/' + re.escape(tail) + r'(?![\w-])' if tail != folder else ''))
        cache[folder] = sorted(t for t, s in srcs.items() if needle.search(s))
    return cache[folder]


def walk(folders):
    out = []
    for f in folders:
        base = os.path.join(ASSETS, f)
        for root, _, names in os.walk(base):
            for n in names:
                if n.endswith(('.png', '.webp')):
                    out.append(os.path.relpath(os.path.join(root, n), ASSETS))
    return sorted(out)


def summarize(rows):
    by = {}
    for r in rows:
        f = by.setdefault(r['folder'], {'files': 0, 'renders': 0, 'scored': 0, 'aliased': 0, 'seamed': 0, 'some': 0, 'clean': 0,
                                        'share': [], 'ones_bad': 0, 'ones_scored': 0, 'tools': r.get('tools', [])})
        f['files'] += 1
        if r.get('verdict') is None:
            continue
        if r['render']:
            f['renders'] += 1
            f['scored'] += 1
            f[r['verdict']] += 1
            f['share'].append(r['share'])
        else:
            f['ones_scored'] += 1
            f['ones_bad'] += r['verdict'] in ('seamed', 'aliased')
    for f in by.values():
        s = sorted(f.pop('share'))
        f['median_share'] = s[len(s) // 2] if s else None
        share = (f['seamed'] + f['aliased']) / f['scored'] if f['scored'] else None
        f['bad_share'] = None if share is None else round(share, 3)
        f['call'] = (None if share is None else 'jagged' if share >= 0.5 else 'mixed' if share >= 0.15 else 'smooth')
    return by


def main(argv):
    files = [a for i, a in enumerate(argv) if not a.startswith('--') and os.path.isfile(a) and (i == 0 or not argv[i - 1].startswith('--'))]
    if files:
        for f in files:
            r = score(f)
            print(f"{f}: {json.dumps(r)}")
        return
    opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d  # noqa: E731
    if '--summary' in argv:  # verdicts and counts again from a saved run (thresholds changed)
        saved = json.load(open(opt('--summary')))
        rows = saved['files']
        srcs = tool_index()
        for r in rows:
            r['tools'] = tools_for(r['folder'], srcs)
            if 'error' not in r:
                r['verdict'] = verdict_of(r['share'], r['edges'], r['soft'], r['outline'])
        report(rows, summarize(rows), opt('--out', opt('--summary')))
        return
    out = opt('--out', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'art-aa-audit.json'))
    jobs = int(opt('--jobs', str(max(1, (os.cpu_count() or 2) - 2))))
    folders = [argv[i + 1] for i, a in enumerate(argv) if a == '--folder'] or [
        d for d in sorted(os.listdir(ASSETS)) if os.path.isdir(os.path.join(ASSETS, d)) and d not in ('audio', 'fonts', 'content', 'streets')]
    rels = walk(folders)
    srcs = tool_index()
    with Pool(jobs) as pool:
        scores = pool.map(score, [os.path.join(ASSETS, r) for r in rels], chunksize=8)
    rows = []
    for rel, s in zip(rels, scores):
        folder = folder_of(rel)
        rows.append({'file': rel, 'folder': folder, 'render': is_render(rel), 'tools': tools_for(folder, srcs), **s})
    report(rows, summarize(rows), out)


def report(rows, by, out):
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    json.dump({'thresholds': {'seamed': SEAMED, 'clean': CLEAN, 'minEdges': MIN_EDGES, 'aliased': ALIASED, 'minOutline': MIN_OUTLINE}, 'folders': by, 'files': rows},
              open(out, 'w'), indent=0)
    print(f"{'folder':30s} {'files':>6s} {'renders':>7s} {'aliased':>7s} {'seamed':>6s} {'some':>5s} {'clean':>5s} {'med':>6s} {'1x bad':>8s}  call")
    for k in sorted(by, key=lambda k: (-(by[k]['bad_share'] or -1), k)):
        f = by[k]
        print(f"{k:30s} {f['files']:6d} {f['renders']:7d} {f['aliased']:7d} {f['seamed']:6d} {f['some']:5d} {f['clean']:5d} "
              f"{'' if f['median_share'] is None else f['median_share']:>6} {f['ones_bad']:3d}/{f['ones_scored']:<4d}  {f['call'] or '-'}")
    bad = [r for r in rows if r['render'] and r.get('verdict') in ('seamed', 'aliased')]
    print(f"\n{len(rows)} files, {sum(1 for r in rows if r['render'])} renders: {sum(1 for r in bad if r['verdict'] == 'aliased')} aliased, "
          f"{sum(1 for r in bad if r['verdict'] == 'seamed')} seamed -> {out}")


if __name__ == '__main__':
    main(sys.argv[1:])
