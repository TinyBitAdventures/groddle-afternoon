"""Render a sample of shipped art under FFDec's plain renderer, MSAA 4, MSAA 8 and a 4x supersampled
reference, and compare (issue #3). Read-only on assets: renders go to WORK.

    python3 -I tools/art-aa/trial.py WORK [--sheet OUT.png] [--only name,...]
    python3 -I tools/art-aa/trial.py WORK --hires [--only id,...]    # icons through icon-hires/hires.py

The sample (SAMPLE below, filled by sample()): the issue's icons (cheese, seed_onion, flummery) and
30 more pack icons, world art, furniture upgrades, and one sprite each of a cubimal, an animal, a
vendor, a shrine, a quest-room button, a trant, a hi sign, plus decos that already look smooth.

Raw mode: each sample's SWF frame is exported the way its tool does (the stage padded as
swfinfo.rewrite does, -ignorebackground, zoom 3) once per variant:
    aa      GRODDLE_FFDEC_MSAA=0 (what shipped)
    msaa4   the new default
    msaa8   msaaGridForExport=8
    ref     GRODDLE_FFDEC_MSAA=0 at zoom 12, Lanczos to the zoom-3 size (16 samples a pixel)
Per variant: time, canvas, trim box, the audit's scores (share, soft, ramp, verdict) and `err`, the mean
premultiplied RGBA difference from ref over the art (0..255), `err_edge` the same over the pixels
where ref has an edge. results.json in WORK, and a contact sheet: shipped | MSAA 4 | reference at
1:1 and a 4x zoom on the spot where plain and reference differ most (a sprite sheet shows the frame's
own cell; a split sheet (.p1) and a mirrored one do not line up). --reuse keeps earlier renders.

--hires runs tools/icon-hires/hires.py itself (no --write) for the sample's icon ids under each
variant, so the placed 3x files can be compared with the shipped ones: the same canvas (the placement
gate) and how far the pixels moved.
"""
import glob
import json
import os
import shutil
import subprocess
import sys
import time

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
TOOLS = os.path.join(SPIKE, 'tools')
sys.path.insert(0, HERE)
sys.path.insert(0, TOOLS)
sys.path.insert(0, os.path.join(TOOLS, 'icon-hires'))
import audit as aa  # noqa: E402  (tools/art-aa/audit.py: the scores)
import ffdec  # noqa: E402  (tools/ffdec.py)
import swfinfo  # noqa: E402

ASSETS = os.path.join(SPIKE, 'public/assets')
ITEMS = os.path.normpath(os.path.join(SPIKE, '..', 'glitch-items'))
if not os.path.isdir(ITEMS):
    ITEMS = os.path.expanduser('~/Documents/glitch-audit/glitch-items')
VARIANTS = {
    'aa': {'msaa': 0, 'supersample': 1},
    'msaa4': {'msaa': 4, 'supersample': 1},
    'msaa8': {'msaa': 8, 'supersample': 1},
    'ref': {'msaa': 0, 'supersample': 4},
}
ZOOM = 3
REUSE = '--reuse' in sys.argv
ISSUE_ICONS = ['cheese', 'seed_onion', 'flummery']


def find_swf(stem):
    hits = sorted(glob.glob(os.path.join(ITEMS, '**', stem + '.swf'), recursive=True))
    hits = [h for h in hits if '/achievements/' not in h]
    return hits[0] if hits else None


def frame_for(swf, label):
    info = swfinfo.read(swf)
    return {**info['labels'], **info['scenes']}.get(label, 1)


def sample():
    """The sample, deterministic: [{name, kind, shipped, swf, sprite?, frame}]."""
    out = []
    icons = sorted(f[:-len('@3x.webp')] for f in os.listdir(os.path.join(ASSETS, 'sprites/icons')) if f.endswith('@3x.webp'))
    picked = list(ISSUE_ICONS)
    step = max(1, len(icons) // 60)
    for i in icons[::step]:
        if len(picked) >= 33:
            break
        if i not in picked and not i.endswith('_broken') and find_swf(i):
            picked.append(i)
    for i in picked:
        swf = find_swf(i)
        if swf:
            out.append({'name': i, 'kind': 'icons', 'shipped': f'sprites/icons/{i}@3x.webp', 'swf': swf,
                        'frame': frame_for(swf, 'iconic')})
    art = json.load(open(os.path.join(TOOLS, 'world-art/art.json')))
    for k in ['cheese', 'apple', 'pick', 'bean_bean', 'watering_can']:
        row = art.get(k)
        if row and os.path.exists(os.path.join(ASSETS, f'sprites/world/{k}/1@3x.webp')):
            swf = os.path.join(ITEMS, row['swf'])
            out.append({'name': f'world {k}', 'kind': 'world', 'shipped': f'sprites/world/{k}/1@3x.webp', 'swf': swf,
                        'frame': frame_for(swf, '1')})
    plan = json.load(open(os.path.join(TOOLS, 'furniture-upgrades/plan.json')))
    for k in list(plan)[::max(1, len(plan) // 3)][:3]:
        cls, n = k.split('/')
        shipped = f'sprites/furniture/upgrades/{cls}/{n}@3x.webp'
        if os.path.exists(os.path.join(ASSETS, shipped)):
            out.append({'name': f'furniture {k}', 'kind': 'furniture', 'shipped': shipped,
                        'swf': os.path.expanduser(plan[k]['swf']), 'frame': 1})
    for manifest, job, kind in [('cubimals', 'cubimal_batterfly', 'cubimals'), ('animals', 'piggy', 'animals'),
                                ('characters', 'meal-vendor', 'vendors'), ('shrines-regional', 'shrine-firebog-alph', 'shrines'),
                                ('sharp-sweep', 'wall-button-clubhouse', 'quest-rooms'), ('harvestables', 'trant-bean-m1', 'trants'),
                                ('hi-signs', 'hi-bats', 'hi-signs'), ('characters', 'juju-bandit-red-blue', 'juju_bandit')]:
        jobs = json.load(open(os.path.join(TOOLS, f'vector-sprites/{manifest}.json')))['jobs']
        j = next((x for x in jobs if x['name'].startswith(job)), None)
        if not j:
            continue
        sh = j['sheets'][0]
        swf = j['swf'] if os.path.isabs(j['swf']) else os.path.normpath(os.path.join(ITEMS, j['swf']))
        if not os.path.exists(swf):
            continue
        sprite = j.get('sprite', 0)
        info = swfinfo.read(swf)
        labels = info['sprites'].get(sprite, {}).get('labels', {}) if sprite else {**info['labels'], **info['scenes']}
        first = labels.get(sh.get('label'), 1) if sh.get('label') else 1
        frames = sh.get('frames', 1)
        shipped = sh['path'].replace('assets/', '', 1).rsplit('.', 1)[0] + '@3x.webp'
        if not os.path.exists(os.path.join(ASSETS, shipped)):
            parts = sorted(glob.glob(os.path.join(ASSETS, shipped.replace('@3x.webp', '.p1@3x.webp'))))
            shipped = os.path.relpath(parts[0], ASSETS) if parts else None
        k = min(frames - 1, frames // 2)
        cell = None
        if shipped and '.p' not in shipped:  # the 3x cell of that frame in the shipped sheet (parts are laid out anew)
            one = Image.open(os.path.join(SPIKE, 'public', sh['path']))
            cols = sh.get('cols') or max(1, one.width // sh['fw'])
            cell = [(k % cols) * sh['fw'] * 3, (k // cols) * sh['fh'] * 3, sh['fw'] * 3, sh['fh'] * 3]
        out.append({'name': f'{kind} {j["name"]}', 'kind': kind, 'shipped': shipped, 'swf': swf, 'sprite': sprite,
                    'frame': first + k, 'zoom': j.get('zoom', ZOOM), 'cell': cell})
    import importlib.util  # tools/deco-audit/audit.py, under its own name (this tool's audit is art-aa's)
    spec = importlib.util.spec_from_file_location('deco_audit', os.path.join(TOOLS, 'deco-audit/audit.py'))
    deco_audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(deco_audit)
    plan = {r['name']: r for r in json.load(open(os.path.join(TOOLS, 'deco-pipeline/plan.json')))['decos']}
    index = None
    for d in ['bush_3', 'groddle_grass_2', 'tree_coniferous_fg_1', 'Brain_stem_large']:
        row = plan.get(d)
        if not row or not str(row.get('swf', '')).startswith('bundle:'):
            continue
        index = index or deco_audit.bundle_index()
        bundle, name = row['swf'][len('bundle:'):].split('#')
        swf = deco_audit.bundled_swf(os.path.join(os.environ.get('TMPDIR', '/tmp'), 'art-aa-decos'), bundle, name, index)
        shipped = f'decos/groddle/{d}@1.5x.webp'
        out.append({'name': f'deco {d}', 'kind': 'decos', 'shipped': shipped if os.path.exists(os.path.join(ASSETS, shipped)) else None,
                    'swf': swf, 'frame': 1})
    return out


def render(entry, variant, work):
    """Export one frame under a variant -> (png path or None, seconds)."""
    setting = VARIANTS[variant]
    d = os.path.join(work, variant, entry['name'].replace(' ', '_').replace('/', '__'))
    done = os.path.join(d, 'secs.txt')
    if REUSE and os.path.exists(done):  # --reuse: a render (and its time) from an earlier run
        pngs = sorted(glob.glob(os.path.join(d, 'out', '**', '*.png'), recursive=True))
        return (pngs[0] if pngs else None), float(open(done).read())
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    src = os.path.join(d, 'src.swf')
    zoom = entry.get('zoom', ZOOM)
    sprite = entry.get('sprite', 0)
    if sprite:
        shutil.copy(entry['swf'], src)
        args = ['-zoom', zoom, '-ignorebackground', '-selectid', sprite, '-select', f"{sprite}:{entry['frame']}-{entry['frame']}",
                '-format', 'sprite:png', '-export', 'sprite', os.path.join(d, 'out'), src]
    elif entry['kind'] == 'decos':  # tools/deco-pipeline renders a deco's own stage (render_batch)
        shutil.copy(entry['swf'], src)
        args = ['-zoom', zoom, '-ignorebackground', '-select', entry['frame'], '-format', 'frame:png', '-export', 'frame',
                os.path.join(d, 'out'), src]
    else:
        swfinfo.rewrite(entry['swf'], src, pad=1.0)
        args = ['-zoom', zoom, '-ignorebackground', '-select', entry['frame'], '-format', 'frame:png', '-export', 'frame',
                os.path.join(d, 'out'), src]
    t = time.time()
    subprocess.run(ffdec.argv(args, setting=setting), capture_output=True, text=True)
    if setting['supersample'] > 1:
        ffdec.shrink_supersampled([os.path.join(d, 'out')], t, setting['supersample'])
    secs = time.time() - t
    open(done, 'w').write(f'{secs:.3f}')
    pngs = sorted(glob.glob(os.path.join(d, 'out', '**', '*.png'), recursive=True))
    return (pngs[0] if pngs else None), secs


def rgba(path):
    return aa.load(path)


def trim(a):
    ys, xs = np.nonzero(a[..., 3] > 8)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1) if len(xs) else (0, 0, 0, 0)


def pm(a):
    return np.concatenate([a[..., :3] * a[..., 3:] / 255, a[..., 3:]], -1)


def compare(a, ref):
    h, w = min(a.shape[0], ref.shape[0]), min(a.shape[1], ref.shape[1])
    d = np.abs(pm(a[:h, :w]) - pm(ref[:h, :w])).mean(-1)
    art = (a[:h, :w, 3] > 8) | (ref[:h, :w, 3] > 8)
    r = pm(ref[:h, :w])
    g = np.abs(np.diff(r, axis=0, prepend=r[:1])).max(-1) + np.abs(np.diff(r, axis=1, prepend=r[:, :1])).max(-1)
    edge = art & (g >= 24)
    return (round(float(d[art].mean()), 2) if art.any() else 0.0, round(float(d[edge].mean()), 2) if edge.any() else 0.0)


def hot_spot(aa_img, ref_img, size=40):
    """Top-left of the size x size window where plain and reference differ most (relative to ref's trim box)."""
    h, w = min(aa_img.shape[0], ref_img.shape[0]), min(aa_img.shape[1], ref_img.shape[1])
    d = np.abs(pm(aa_img[:h, :w]) - pm(ref_img[:h, :w])).mean(-1)
    if h <= size or w <= size:
        return 0, 0
    c = np.cumsum(np.cumsum(np.pad(d, ((1, 0), (1, 0))), 0), 1)
    s = c[size:, size:] - c[:-size, size:] - c[size:, :-size] + c[:-size, :-size]
    y, x = np.unravel_index(np.argmax(s), s.shape)
    return int(x), int(y)


def run_raw(work, only):
    entries = sample()
    if only:
        entries = [e for e in entries if any(o in e['name'] for o in only)]
    results = []
    totals = {v: 0.0 for v in VARIANTS}
    for e in entries:
        row = {k: e.get(k) for k in ('name', 'kind', 'shipped', 'frame', 'sprite', 'cell')}
        row['swf'] = os.path.relpath(e['swf'], os.path.dirname(ITEMS)) if e['swf'].startswith(os.path.dirname(ITEMS)) else os.path.basename(e['swf'])
        imgs = {}
        for v in VARIANTS:
            png, secs = render(e, v, work)
            totals[v] += secs
            row[v] = {'secs': round(secs, 2)}
            if png:
                imgs[v] = rgba(png)
                row[v]['png'] = png
        if 'ref' in imgs and 'aa' in imgs:  # the art and a margin only (a padded stage is mostly empty)
            x0, y0, x1, y1 = trim(imgs['ref'])
            ax0, ay0, ax1, ay1 = trim(imgs['aa'])
            box = (max(0, min(x0, ax0) - 4), max(0, min(y0, ay0) - 4), max(x1, ax1) + 4, max(y1, ay1) + 4)
            row['crop'] = list(box)
            for v in list(imgs):
                row[v]['trim_full'] = list(trim(imgs[v]))
                row[v]['canvas_full'] = [imgs[v].shape[1], imgs[v].shape[0]]
                imgs[v] = imgs[v][box[1]:box[3], box[0]:box[2]]
        if 'ref' not in imgs or 'aa' not in imgs:
            row['error'] = 'no render'
            results.append(row)
            print(f"{e['name']}: no render")
            continue
        for v, a in imgs.items():
            s = aa.score_rgba(a)
            err, err_edge = compare(a, imgs['ref'])
            row[v].update(canvas=[a.shape[1], a.shape[0]], trim=list(trim(a)), share=s['share'], seam1k=s['seam1k'], ramp=s['ramp'], soft=s['soft'], verdict=s['verdict'],
                          err=err, err_edge=err_edge)
        if e.get('shipped') and os.path.exists(os.path.join(ASSETS, e['shipped'])):
            s = aa.score_rgba(rgba(os.path.join(ASSETS, e['shipped'])))
            row['shipped_score'] = {k: s[k] for k in ('w', 'h', 'share', 'seam1k', 'ramp', 'soft', 'verdict')}
        row['spot'] = hot_spot(imgs['aa'], imgs['ref'])
        results.append(row)
        print(f"{e['name'][:34]:34s} " + '  '.join(f"{v}: {row[v].get('share', '-'):>6}/{row[v].get('soft', '-'):<5} e{row[v].get('err_edge', '-'):<5}"
                                              for v in VARIANTS) + f"  {row['aa'].get('canvas')} vs {row['msaa4'].get('canvas')}")
    json.dump({'variants': VARIANTS, 'totals': {k: round(v, 1) for k, v in totals.items()}, 'results': results},
              open(os.path.join(work, 'results.json'), 'w'), indent=1)
    print('seconds per variant:', {k: round(v, 1) for k, v in totals.items()})
    return results


# ---------- contact sheet ----------

def flat(a, bg=(214, 214, 226)):
    rgb = a[..., :3] * a[..., 3:] / 255 + np.array(bg, np.float32) * (1 - a[..., 3:] / 255)
    return Image.fromarray(np.clip(rgb + 0.5, 0, 255).astype(np.uint8), 'RGB')


def cell(a, box, rel, size, zoom):
    """The crop of a at rel (fractions of its trim box) of size px, zoomed (nearest)."""
    x0, y0, x1, y1 = box
    cx = int(x0 + rel[0] * max(1, x1 - x0))
    cy = int(y0 + rel[1] * max(1, y1 - y0))
    im = Image.new('RGB', (size, size), (214, 214, 226))
    src = flat(a)
    x0c, y0c = max(0, cx), max(0, cy)
    x1c, y1c = min(src.width, cx + size), min(src.height, cy + size)
    if x1c > x0c and y1c > y0c:
        im.paste(src.crop((x0c, y0c, x1c, y1c)), (x0c - cx, y0c - cy))
    return im.resize((size * zoom, size * zoom), Image.NEAREST)


def sheet(results, out):
    rows = [r for r in results if 'ref' in r and r['ref'].get('png') and r.get('shipped')]
    W1, Z, ZS = 168, 4, 42
    cols = ['shipped', 'MSAA 4', 'reference']
    width = 170 + 3 * (W1 + 6) + 3 * (ZS * Z + 6)
    heights = [max(W1, ZS * Z) + 18 for _ in rows]
    img = Image.new('RGB', (width, 24 + sum(heights)), (250, 250, 250))
    dr = ImageDraw.Draw(img)
    for i, c in enumerate(cols):
        dr.text((170 + i * (W1 + 6), 6), f'{c} 1:1', fill=(0, 0, 0))
        dr.text((170 + 3 * (W1 + 6) + i * (ZS * Z + 6), 6), f'{c} 4x', fill=(0, 0, 0))
    y = 24
    for r, h in zip(rows, heights):
        ship = rgba(os.path.join(ASSETS, r['shipped']))
        if r.get('cell'):
            cx, cy, cw, ch = r['cell']
            ship = ship[cy:cy + ch, cx:cx + cw]
        x0, y0, x1, y1 = r['crop']
        m4 = rgba(r['msaa4']['png'])[y0:y1, x0:x1]
        ref = rgba(r['ref']['png'])[y0:y1, x0:x1]
        boxes = [trim(ship), trim(m4), trim(ref)]
        rb = boxes[2]
        sx, sy = r['spot']
        rel_zoom = ((sx - rb[0]) / max(1, rb[2] - rb[0]), (sy - rb[1]) / max(1, rb[3] - rb[1]))
        # 1:1: a W1 window starting where the zoom spot is, clamped into the art
        rel_one = (max(0.0, min(rel_zoom[0], 1 - W1 / max(1, rb[2] - rb[0]))), max(0.0, min(rel_zoom[1], 1 - W1 / max(1, rb[3] - rb[1]))))
        sh, ms = r.get('shipped_score', {}), r['msaa4']
        dr.text((6, y + 2), r['name'][:26], fill=(0, 0, 0))
        dr.text((6, y + 16), f"shipped: {sh.get('verdict')}", fill=(120, 40, 40))
        dr.text((6, y + 30), f"seams {sh.get('share', '-')} soft {sh.get('soft', '-')}", fill=(120, 40, 40))
        dr.text((6, y + 44), f"MSAA: seams {ms.get('share')} soft {ms.get('soft')}", fill=(40, 90, 40))
        dr.text((6, y + 58), f"ref:  seams {r['ref'].get('share')} soft {r['ref'].get('soft')}", fill=(40, 40, 120))
        dr.text((6, y + 72), f"edge err vs ref: plain {r['aa'].get('err_edge')}", fill=(40, 40, 120))
        dr.text((6, y + 86), f"  MSAA {ms.get('err_edge')}", fill=(40, 40, 120))
        for i, (a, box) in enumerate(zip((ship, m4, ref), boxes)):
            img.paste(cell(a, box, rel_one, W1, 1), (170 + i * (W1 + 6), y))
            img.paste(cell(a, box, rel_zoom, ZS, Z), (170 + 3 * (W1 + 6) + i * (ZS * Z + 6), y))
        y += h
    img.save(out)
    print('sheet', out, img.size)


# ---------- --hires ----------

def run_hires(work, only):
    ids = [e['name'] for e in sample() if e['kind'] == 'icons']
    if only:
        ids = [i for i in ids if i in only]
    plan = {}
    for i in ids:
        swf = find_swf(i)
        info = swfinfo.read(swf)
        frame = 'iconic' if 'iconic' in {**info['labels'], **info['scenes']} else 1
        plan[i] = {'swf': swf, 'frame': frame}
    os.makedirs(work, exist_ok=True)
    plan_path = os.path.join(work, 'hires-plan.json')
    json.dump(plan, open(plan_path, 'w'), indent=1)
    out = {}
    for v, setting in VARIANTS.items():
        env = dict(os.environ, GRODDLE_FFDEC_MSAA=str(setting['msaa']), GRODDLE_FFDEC_SUPERSAMPLE=str(setting['supersample']))
        wd = os.path.join(work, f'hires-{v}')
        shutil.rmtree(wd, ignore_errors=True)
        t = time.time()
        subprocess.run([sys.executable, '-I', os.path.join(TOOLS, 'icon-hires/hires.py'), plan_path, wd, *ids], env=env,
                       capture_output=True, text=True)
        out[v] = {'secs': round(time.time() - t, 1), 'dir': wd}
        print(v, out[v]['secs'], 's')
    rows = []
    for i in ids:
        ship = os.path.join(ASSETS, f'sprites/icons/{i}@3x.webp')
        row = {'id': i}
        files = {v: (glob.glob(os.path.join(out[v]['dir'], 'hi', f'{i}@3x.*')) or [None])[0] for v in VARIANTS}
        if not files['aa'] or not files['ref']:
            row['error'] = 'not rendered'
            rows.append(row)
            continue
        s = rgba(ship)
        ref = rgba(files['ref'])
        row['shipped'] = {'canvas': [s.shape[1], s.shape[0]], **{k: aa.score_rgba(s)[k] for k in ('share', 'soft', 'verdict')}}
        for v, f in files.items():
            if not f:
                row[v] = None
                continue
            a = rgba(f)
            err, err_edge = compare(a, ref)
            same_canvas = a.shape[:2] == s.shape[:2]
            moved = compare(a, s)[0] if same_canvas else None
            row[v] = {'canvas': [a.shape[1], a.shape[0]], 'same_canvas': same_canvas, 'trim': list(trim(a)),
                      'trim_shipped': list(trim(s)), 'vs_shipped': moved, **{k: aa.score_rgba(a)[k] for k in ('share', 'soft', 'verdict')},
                      'err': err, 'err_edge': err_edge}
        rows.append(row)
    json.dump({'times': out, 'icons': rows}, open(os.path.join(work, 'hires-results.json'), 'w'), indent=1)
    ok = [r for r in rows if 'error' not in r]
    print(f'{len(ok)}/{len(rows)} icons placed under every variant')
    for v in VARIANTS:
        same = sum(1 for r in ok if r.get(v) and r[v]['same_canvas'])
        trims = sum(1 for r in ok if r.get(v) and r[v]['trim'] != r[v]['trim_shipped'])
        seams = sorted(r[v]['share'] for r in ok if r.get(v))
        bad = sum(1 for r in ok if r.get(v) and r[v]['verdict'] in ('seamed', 'aliased'))
        print(f"{v:6s} same canvas as shipped {same}/{len(ok)}, trim box moved {trims}, median seam share {seams[len(seams) // 2] if seams else '-'}, bad {bad}")
    return rows


def main(argv):
    if not argv or argv[0].startswith('--'):
        sys.exit(__doc__)
    work = os.path.abspath(argv[0])
    opt = lambda k: argv[argv.index(k) + 1] if k in argv else None  # noqa: E731
    only = [s for s in (opt('--only') or '').split(',') if s]
    if '--hires' in argv:
        run_hires(work, only)
        return
    results = run_raw(work, only)
    sheet(results, opt('--sheet') or os.path.join(work, 'aa-compare.png'))


if __name__ == '__main__':
    main(sys.argv[1:])
