"""Render 3x pack icons from tinyspeck/glitch-items SWFs (CC0) for a plan.

    python3 -I tools/icon-hires/hires.py tools/icon-hires/plan.json WORKDIR [--write] [--reseed] [id ...]
    python3 -I tools/icon-hires/hires.py --list      # regenerate js/icon-hires.js

A plan maps icon ids to their vector source (paths may start with ~):
    "furniture_bed":     {"swf": ".../furniture_base/furniture_bed/furniture_bed.swf"}
    "frying_pan_broken": {"swf": ".../frying_pan.swf", "frame": "broken_iconic"}
    "npc_fox":           {"swf": ".../npc_fox.swf", "sprite": 151, "frame": "iconic"}
    "firefly_jar":       {"swf": ".../firefly_jar.swf", "swap": {"10": 8}}
    "npc_kitty_chicken": {"swf": ".../npc_kitty_chicken.swf", "sprite": 114, "flop": true}
- `frame`: a frame number or a scene / frame label (default 1), of the root
  timeline or of `sprite` (a DefineSprite character id; labels from swfinfo.py).
- `swap`: PlaceObject character ids to replace before rendering, for items whose
  icon state is picked by code (see swfinfo.rewrite).
- `flop`: mirror the render, for OGA icons drawn facing the other way.

Items with no 1x icon yet (register G174) name where it comes from:
    "rock_beryl_2": {"swf": ".../rock_beryl_2.swf", "frame": "iconic",
                     "oga": "~/.../opengameart/extracted_g174/.../rock_beryl_2__x1_iconic_png_1354831453.png"}
    "mental_hope":  {"swf": ".../mental_hope.swf", "seed": true}
    "bag_cabinet_ok_4_4": {"swf": "...", "seed": true, "ref": "~/.../bag_cabinet_ok_4_4__x1_1_png_1354832280.png"}
- `oga`: a Tiny Speck OGA PNG (CC0) that becomes the 1x icon byte for byte;
  the 3x render is checked against it and placed exactly as for any other icon.
- `seed`: no OGA PNG fits (none exists, or it is an animation sheet or larger
  than SEED_MAX), so the 1x is made from the same render: its zoom-1 size
  (Flash's own pixel size, which is what OGA's 1x files are), shrunk so the
  longest side is at most SEED_MAX, on a tight canvas like the OGA icons; the
  3x file is exactly three times it. `ref` (optional) is an OGA PNG of the same
  state to check the render against (both shrunk to the 1x size).
plan-sharp.json is the plan for the earlier 3x icons (1944cb8), found by name: each item's own SWF in
glitch-items, its `iconic` scene or frame 1 (`broken_iconic` of the plain item's SWF for a _broken
icon); re-rendered with MSAA for issue #3 and kept where the render matched the shipped icon.
Both write the 1x file only when the 3x render is accepted. Once a seed's 1x is shipped it is the
icon the next render is checked against and kept byte for byte; --reseed cuts it again from the new
render on the same canvas and trim box (issue #3: 1x icons cut from FFDec's plain renderer).

Each SWF is rewritten with a stage three times the size (furniture registers at
its bottom centre, lamps hang above the stage, so a plain frame export clips
them), then FFDec (Java 21, -ignorebackground) exports the frame at a zoom large
enough that the trimmed art is at least 3x the OGA 1x icon (a second, larger
pass runs when the first comes out small). The render is checked against the 1x
icon (aspect within 12%, and `diff`: RMSE of the render shrunk to 1x against the
1x art, on white and on black, 0..1, at most MAX_DIFF) and placed on a canvas
exactly 3x the 1x file so sizes and anchors do not move. Without --write the
results go to WORKDIR/hi; WORKDIR/report.json lists every id with its diff.
Look at a contact sheet before shipping: a low diff does not prove the right art.

Embedded bitmaps (a portrait, a texture) that the export zoom would magnify are drawn from a copy of
the SWF in which they are resampled once, Lanczos, to the size they are drawn at (from the FLA's
lossless pixels when the SWF holds a JPEG: tools/swf-bitmaps/bitmaps.py prepare), not blown up by
FFDec nearest-neighbour. Icons written so are listed in bitmaps.json ({id: bitmaps.VERSION});
tools/swf-bitmaps/sweep.py --check asks for every icon whose SWF has such a bitmap.

Moment card art (lane momentart, 2026-11-15: the Feat Completed card stretched the 60 px rock
over about 500 device px on an iPhone):
    python3 -I tools/icon-hires/hires.py --moment tools/icon-hires/moment-plan.json WORKDIR [--write] [id ...]
renders each plan id the same way (same SWF rewrite, FFDec, aspect and diff checks against its
small art: `one`, a path from the repo root, default the pack icon icons/<id>.webp) but at a zoom
whose trimmed render is at least MOMENT_SIDE px on its long side, then trims it and fits the long
side to MOMENT_SIDE (the card draws art at --moment-art 166 CSS px, 498 device px at 3x). Written
as public/assets/sprites/moment/<id>.webp (lossless WebP); the pack icons are never touched.
With --write it also rewrites js/moment-art-list.js (MOMENT_SHARP) from the files on disk.
"""
import json, glob, math, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import swfinfo  # noqa: E402
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import webp_lossless  # noqa: E402  (pack icons ship as lossless WebP)

SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
ICONS = os.path.join(SPIKE, 'public/assets/sprites/icons')
HIRES_JS = os.path.join(SPIKE, 'public/js/icon-hires.js')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import ffdec as ffdec_tool  # noqa: E402  (tools/ffdec.py: the tools' one FFDec, Java and render setting)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'swf-bitmaps'))
import bitmaps  # noqa: E402  (embedded bitmaps drawn 1:1 at the render zoom: tools/swf-bitmaps)
FFDEC = ffdec_tool.FFDEC
MAX_DIFF = 0.16
SEED_MAX = 160  # the largest OGA pack icons (still, metalmaker, rock_*_1) are about 160 px
MOMENT = os.path.join(SPIKE, 'public/assets/sprites/moment')
MOMENT_JS = os.path.join(SPIKE, 'public/js/moment-art-list.js')
MOMENT_SIDE = 498  # js/ui/moment-card.js: --moment-art 166 CSS px at 3x
MOMENT_ZOOM_MAX = 60  # a 20 px icon needs about 27


def box(path):
    """Trim box of a PNG: (w, h, x, y, canvas_w, canvas_h)."""
    out = subprocess.run(['magick', path, '-format', '%@ %w %h', 'info:'], capture_output=True, text=True).stdout.strip()
    g = re.match(r'(\d+)x(\d+)\+(\d+)\+(\d+) (\d+) (\d+)', out)
    return tuple(map(int, g.groups())) if g else None


def diff(render, icon, w, h, flop=False):
    """RMSE (0..1) of the trimmed render shrunk to w x h against the trimmed 1x icon."""
    scores = []
    for bg in ('white', 'black'):
        cmd = ['magick',
               '(', icon, '-trim', '+repage', '-background', bg, '-flatten', ')',
               '(', render, *(['-flop'] if flop else []), '-trim', '+repage', '-filter', 'Lanczos',
               '-resize', f'{w}x{h}!', '-background', bg, '-flatten', ')',
               '-metric', 'RMSE', '-compare', '-format', '%[distortion]', 'info:']
        r = subprocess.run(cmd, capture_output=True, text=True)
        m = re.search(r'([0-9.]+)', r.stdout or r.stderr)
        scores.append(float(m.group(1)) if m else 1.0)
    return round(max(scores), 4)


def diff_ref(render, ref, w, h, flop=False):
    """diff() for a seed icon: the render and an OGA reference of any size, both trimmed and shrunk to w x h."""
    scores = []
    for bg in ('white', 'black'):
        cmd = ['magick',
               '(', ref, '-trim', '+repage', '-filter', 'Lanczos', '-resize', f'{w}x{h}!', '-background', bg, '-flatten', ')',
               '(', render, *(['-flop'] if flop else []), '-trim', '+repage', '-filter', 'Lanczos',
               '-resize', f'{w}x{h}!', '-background', bg, '-flatten', ')',
               '-metric', 'RMSE', '-compare', '-format', '%[distortion]', 'info:']
        r = subprocess.run(cmd, capture_output=True, text=True)
        m = re.search(r'([0-9.]+)', r.stdout or r.stderr)
        scores.append(float(m.group(1)) if m else 1.0)
    return round(max(scores), 4)


def seed_size(r, zoom):
    """1x size of a seed icon: the trimmed render at zoom 1, longest side at most SEED_MAX."""
    w, h = r[0] / zoom, r[1] / zoom
    s = min(1.0, SEED_MAX / max(w, h))
    return max(1, round(w * s)), max(1, round(h * s))


def one_x(i, p):
    """The 1x icon a render is checked against and placed on: the shipped file, else the plan's OGA PNG, else None (seed)."""
    icon = os.path.join(ICONS, f'{i}.webp')
    if os.path.exists(icon):
        return icon
    return os.path.expanduser(p['oga']) if p.get('oga') else None


def ffdec(*args):
    ffdec_tool.run(args, capture_output=True, text=True)


BITMAPS_JSON = os.path.join(HERE, 'bitmaps.json')
PREPARED = {}  # id -> what bitmaps.prepare did for its latest export ([] when nothing)


def sharp_swf(i, j):
    """The SWF to export: a copy whose bitmaps this zoom would magnify are resampled once to their
    drawn size (tools/swf-bitmaps/bitmaps.py prepare), else the rewritten SWF itself."""
    out = j['swf'][:-4] + f'.bm-z{j["zoom"]}.swf'
    rows = bitmaps.prepare(j['swf'], out, j['zoom'], j.get('sprite'), origin=j.get('src'))
    PREPARED[i] = rows
    return out if rows else j['swf']


def icon_zoom(p, info, one):
    """The first export's zoom for a plan entry (`one`: the 1x icon or None for a seed)."""
    sw, sh = info['stage']
    if one:
        ow, oh = box(one)[:2]
        return p.get('zoom') or max(1, min(8, math.ceil(3.3 * max(ow / max(sw, 1), oh / max(sh, 1)))))
    return p.get('zoom') or max(1, min(8, math.ceil(3.3 * min(1.0, SEED_MAX / max(sw, sh, 1)))))


def record_bitmaps(written):
    """bitmaps.json: {id: bitmaps.VERSION} for every written icon drawn with prepared bitmaps."""
    rec = json.load(open(BITMAPS_JSON)) if os.path.exists(BITMAPS_JSON) else {}
    for i in written:
        if PREPARED.get(i):
            rec[i] = bitmaps.VERSION
        else:
            rec.pop(i, None)
    json.dump(dict(sorted(rec.items())), open(BITMAPS_JSON, 'w'), indent=1)
    open(BITMAPS_JSON, 'a').write('\n')


def export(jobs, work, tag):
    """jobs: [(id, job)] with job = {swf (rewritten), frame (number), zoom, sprite?} -> {id: png path}.
    Root frames: one JVM per (zoom, frame) group. Sprites: one JVM each (FFDec exports every frame)."""
    found, groups = {}, {}
    jobs = [(i, {**j, 'swf': sharp_swf(i, j)}) for i, j in jobs]
    for i, j in jobs:
        if j.get('sprite'):
            out = os.path.join(work, f'out-{tag}-sprite', i)
            ffdec('-zoom', j['zoom'], '-selectid', j['sprite'], '-format', 'sprite:png', '-export', 'sprite', out, j['swf'])
            pngs = glob.glob(os.path.join(out, f'DefineSprite_{j["sprite"]}*', f'{j["frame"]}.png'))
            if pngs:
                found[i] = pngs[0]
        else:
            groups.setdefault((j['zoom'], j['frame']), []).append((i, j['swf']))
    for (zoom, frame), items in sorted(groups.items()):
        src = os.path.join(work, f'src-{tag}-z{zoom}-f{frame}')
        out = os.path.join(work, f'out-{tag}-z{zoom}-f{frame}')
        os.makedirs(src, exist_ok=True)
        for i, swf in items:
            link = os.path.join(src, f'{i}.swf')
            if os.path.lexists(link):
                os.remove(link)
            os.symlink(swf, link)
        ffdec('-zoom', zoom, '-ignorebackground', '-select', frame, '-format', 'frame:png', '-export', 'frame', out, src)
        for i, _ in items:
            png = os.path.join(out, f'{i}.swf', f'{frame}.png')
            if os.path.exists(png):
                found[i] = png
    return found


def run(plan_path, work, write, only, reseed=False):
    plan = json.load(open(plan_path))
    if only:
        plan = {i: p for i, p in plan.items() if i in only}
    os.makedirs(os.path.join(work, 'hi'), exist_ok=True)
    os.makedirs(os.path.join(work, 'swf'), exist_ok=True)
    jobs, report, ones = [], {}, {}
    for i, p in sorted(plan.items()):
        src = os.path.expanduser(p['swf'])
        info = swfinfo.read(src)
        frame = p.get('frame', 1)
        if not isinstance(frame, int):
            names = info['sprites'].get(p['sprite'], {}).get('labels', {}) if p.get('sprite') else {**info['labels'], **info['scenes']}
            frame = names.get(frame)
            if not frame:
                report[i] = {'ok': False, 'why': f'no label {p["frame"]!r} in {os.path.basename(src)}'}
                continue
        one = ones[i] = one_x(i, p)
        if not one and not p.get('seed'):
            report[i] = {'ok': False, 'why': 'no 1x icon: give the plan an `oga` PNG or `seed`'}
            continue
        swf = os.path.join(work, 'swf', f'{i}.swf')
        swfinfo.rewrite(src, swf, pad=1.0, swaps=p.get('swap'))
        zoom = icon_zoom(p, info, one)
        jobs.append((i, {'swf': swf, 'src': src, 'frame': frame, 'zoom': zoom, 'sprite': p.get('sprite')}))
        report[i] = {'swf': src, 'frame': frame, 'sprite': p.get('sprite'), 'zoom': zoom,
                     'one': 'shipped' if one and one.startswith(ICONS) else 'oga' if one else 'seed'}
    renders = export(jobs, work, 'a')

    def target(i, j, r):
        """The 1x size the render must be at least three times."""
        return box(ones[i])[:2] if ones[i] else seed_size(r, j['zoom'])
    # Art smaller than the 3x target (content smaller than the stage) goes again, bigger.
    again = []
    for i, j in jobs:
        r = renders.get(i) and box(renders[i])
        if not r or r[0] < 3 or r[1] < 3:
            continue
        ow, oh = target(i, j, r)
        if (r[0] < ow * 3 or r[1] < oh * 3) and j['zoom'] < 12:
            j2 = {**j, 'zoom': min(12, math.ceil(j['zoom'] * 1.1 * max(ow * 3 / r[0], oh * 3 / r[1])))}
            again.append((i, j2))
    renders.update(export(again, work, 'b'))
    zooms = {i: j['zoom'] for i, j in jobs}
    zooms.update({i: j['zoom'] for i, j in again})
    for i, j in jobs:
        rep, flop, p = report[i], bool(plan[i].get('flop')), plan[i]
        rep['zoom'] = zooms[i]
        src = renders.get(i)
        r = src and box(src)
        if not r or r[0] < 3 or r[1] < 3:
            rep.update(ok=False, why='empty render'); continue
        rw, rh = r[0], r[1]
        one = ones[i]
        if one and box(one)[0] < 1:
            rep.update(ok=False, why='the 1x icon is empty'); continue
        if one:
            ow, oh, ox, oy, w, h = box(one)
            aspect = abs(rw / rh - ow / oh) / (ow / oh)
            d = diff(src, one, ow, oh, flop)
        else:
            # A seed has its 1x cut from this render (r at the zoom it was exported with), on a tight canvas.
            ow, oh = seed_size(r, zooms[i])
            ox, oy, w, h = 0, 0, ow, oh
            ref = p.get('ref') and os.path.expanduser(p['ref'])
            if ref:
                rb = box(ref)
                aspect = abs(rw / rh - rb[0] / rb[1]) / (rb[0] / rb[1])
                d = diff_ref(src, ref, ow, oh, flop)
            else:
                aspect, d = 0.0, None
        rep.update(render=[rw, rh], icon=[ow, oh], aspect=round(aspect, 3), diff=d, png=src)
        if rw < ow * 3 or rh < oh * 3:
            rep.update(ok=False, why=f'render {rw}x{rh} smaller than 3x the icon'); continue
        if aspect > 0.12:
            rep.update(ok=False, why=f'aspect: icon {ow}x{oh}, render {rw}x{rh}'); continue
        if d is not None and d > MAX_DIFF:
            rep.update(ok=False, why=f'art differs from the 1x icon (diff {d})'); continue
        out = ICONS if write else os.path.join(work, 'hi')
        dst = os.path.join(out, f'{i}@3x.webp')
        tmp = os.path.join(work, f'{i}.tmp.png')
        subprocess.run(['magick', src, *(['-flop'] if flop else []), '-trim', '+repage', '-filter', 'Lanczos',
                        '-resize', f'{ow * 3}x{oh * 3}!', '-background', 'none', '-gravity', 'NorthWest',
                        '-extent', f'{w * 3}x{h * 3}-{ox * 3}-{oy * 3}',
                        '-define', 'png:compression-level=9', '-strip', tmp], check=True)
        webp_lossless.encode(tmp, dst)
        dst1 = os.path.join(out, f'{i}.webp')
        if one and reseed and p.get('seed'):
            # --reseed: a seed's shipped 1x was cut from an earlier render; cut it again from this one,
            # on the same canvas and trim box, so nothing that lays it out moves.
            subprocess.run(['magick', src, *(['-flop'] if flop else []), '-trim', '+repage', '-filter', 'Lanczos',
                            '-resize', f'{ow}x{oh}!', '-background', 'none', '-gravity', 'NorthWest',
                            '-extent', f'{w}x{h}-{ox}-{oy}', '-define', 'png:compression-level=9', '-strip', tmp], check=True)
            webp_lossless.encode(tmp, dst1)
            rep['reseeded'] = True
        elif not one:
            subprocess.run(['magick', src, *(['-flop'] if flop else []), '-trim', '+repage', '-filter', 'Lanczos',
                            '-resize', f'{ow}x{oh}!', '-define', 'png:compression-level=9', '-strip', tmp], check=True)
            webp_lossless.encode(tmp, dst1)
        elif one != dst1:
            # the shipped icon (dry run), byte for byte, or the OGA PNG's pixels as lossless WebP
            shutil.copyfile(one, dst1) if one.endswith('.webp') else webp_lossless.encode(one, dst1)
        if os.path.exists(tmp):
            os.unlink(tmp)
        rep.update(ok=True, out=dst, bitmaps=PREPARED.get(i) or None)
    if write:
        record_bitmaps([i for i, r in report.items() if r.get('ok')])
    json.dump(report, open(os.path.join(work, 'report.json'), 'w'), indent=1)
    ok = [i for i, r in report.items() if r.get('ok')]
    print(f'{len(ok)} placed, {len(report) - len(ok)} rejected')
    for i, r in sorted(report.items()):
        print(('  ok  ' if r.get('ok') else '  --  ') + i, r.get('one', ''), r.get('diff', ''), r.get('why', ''))


def write_list():
    """Rewrite the HIRES_ICONS set in js/icon-hires.js from the @3x files on disk."""
    ids = sorted(f[:-8] for f in os.listdir(ICONS) if f.endswith('@3x.webp') and os.path.exists(os.path.join(ICONS, f[:-8] + '.webp')))
    src = open(HIRES_JS).read()
    line = 'export const HIRES_ICONS = new Set(' + json.dumps(ids, separators=(', ', ': ')) + ');'
    src, n = re.subn(r'^export const HIRES_ICONS = new Set\(.*\);$', lambda _: line, src, count=1, flags=re.M)
    assert n == 1, 'HIRES_ICONS line not found'
    open(HIRES_JS, 'w').write(src)
    print(f'{len(ids)} icons listed in {HIRES_JS}')


def moment(plan_path, work, write, only):
    """Moment card art: each plan id rendered so its long side is MOMENT_SIDE px (see the docstring)."""
    plan = json.load(open(plan_path))
    if only:
        plan = {i: p for i, p in plan.items() if i in only}
    work = os.path.abspath(work)  # export() symlinks the rewritten SWFs by this path
    os.makedirs(os.path.join(work, 'swf'), exist_ok=True)
    out_dir = MOMENT if write else os.path.join(work, 'moment')
    os.makedirs(out_dir, exist_ok=True)
    jobs, report, ones = [], {}, {}
    for i, p in sorted(plan.items()):
        src = os.path.expanduser(p['swf'])
        info = swfinfo.read(src)
        frame = p.get('frame', 1)
        if not isinstance(frame, int):
            frame = {**info['labels'], **info['scenes']}.get(frame)
            if not frame:
                report[i] = {'ok': False, 'why': f'no label {p["frame"]!r} in {os.path.basename(src)}'}
                continue
        one = os.path.join(SPIKE, p['one']) if p.get('one') else os.path.join(ICONS, f'{i}.webp')
        if not os.path.exists(one):
            report[i] = {'ok': False, 'why': f'no small art {one}'}
            continue
        ones[i] = one
        swf = os.path.join(work, 'swf', f'm-{i}.swf')
        swfinfo.rewrite(src, swf, pad=1.0, swaps=p.get('swap'))
        ow, oh = box(one)[:2]
        zoom = p.get('zoom') or min(MOMENT_ZOOM_MAX, math.ceil(1.1 * MOMENT_SIDE / max(ow, oh, 1)))
        jobs.append((i, {'swf': swf, 'src': src, 'frame': frame, 'zoom': zoom}))
        report[i] = {'swf': src, 'frame': frame, 'zoom': zoom, 'one': os.path.relpath(one, SPIKE)}
    renders = export(jobs, work, 'm')
    again = []
    for i, j in jobs:
        r = renders.get(i) and box(renders[i])
        if r and r[0] >= 3 and r[1] >= 3 and max(r[0], r[1]) < MOMENT_SIDE and j['zoom'] < MOMENT_ZOOM_MAX:
            again.append((i, {**j, 'zoom': min(MOMENT_ZOOM_MAX, math.ceil(j['zoom'] * 1.1 * MOMENT_SIDE / max(r[0], r[1])))}))
    renders.update(export(again, work, 'm2'))
    zooms = {i: j['zoom'] for i, j in jobs}
    zooms.update({i: j['zoom'] for i, j in again})
    for i, _ in jobs:
        rep, p = report[i], plan[i]
        rep['zoom'] = zooms[i]
        src = renders.get(i)
        r = src and box(src)
        if not r or r[0] < 3 or r[1] < 3:
            rep.update(ok=False, why='empty render'); continue
        rw, rh = r[0], r[1]
        ow, oh = box(ones[i])[:2]
        aspect = abs(rw / rh - ow / oh) / (ow / oh)
        d = diff(src, ones[i], ow, oh, bool(p.get('flop')))
        rep.update(render=[rw, rh], icon=[ow, oh], aspect=round(aspect, 3), diff=d)
        if max(rw, rh) < MOMENT_SIDE:
            rep.update(ok=False, why=f'render {rw}x{rh} smaller than {MOMENT_SIDE} px'); continue
        if aspect > 0.12:
            rep.update(ok=False, why=f'aspect: small art {ow}x{oh}, render {rw}x{rh}'); continue
        if d > MAX_DIFF:
            rep.update(ok=False, why=f'art differs from its small art (diff {d})'); continue
        dst = os.path.join(out_dir, f'{i}.webp')
        tmp = os.path.join(work, f'm-{i}.tmp.png')
        subprocess.run(['magick', src, *(['-flop'] if p.get('flop') else []), '-trim', '+repage', '-filter', 'Lanczos',
                        '-resize', f'{MOMENT_SIDE}x{MOMENT_SIDE}', '-define', 'png:compression-level=9', '-strip', tmp], check=True)
        webp_lossless.encode(tmp, dst)
        os.unlink(tmp)
        rep.update(ok=True, out=dst, size=list(box(dst)[4:6]))
    json.dump(report, open(os.path.join(work, 'moment-report.json'), 'w'), indent=1)
    ok = [i for i, r in report.items() if r.get('ok')]
    print(f'{len(ok)} moment renders, {len(report) - len(ok)} rejected')
    for i, r in sorted(report.items()):
        print(('  ok  ' if r.get('ok') else '  --  ') + i, r.get('size', ''), r.get('diff', ''), r.get('why', ''))
    if write:
        write_moment_list()


def write_moment_list():
    """Rewrite js/moment-art-list.js (MOMENT_SHARP) from the files in assets/sprites/moment."""
    ids = sorted(f[:-5] for f in os.listdir(MOMENT) if f.endswith('.webp'))
    src = ('/**\n'
           ' * Moment card art with a sharp render (assets/sprites/moment/<id>.webp, about 498 px on the long\n'
           ' * side): Tiny Speck\'s vector SWFs (glitch-items, CC0) rendered by tools/icon-hires/hires.py\n'
           ' * --moment from tools/icon-hires/moment-plan.json. js/ui/moment-card.js momentSharpUrl swaps a\n'
           ' * small icon for its render on the award card. Generated; do not edit by hand.\n'
           ' */\n'
           'export const MOMENT_SHARP = new Set(' + json.dumps(ids, separators=(', ', ': ')) + ');\n')
    open(MOMENT_JS, 'w').write(src)
    print(f'{len(ids)} moment renders listed in {MOMENT_JS}')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--list']:
        write_list()
    elif args[:1] == ['--moment']:
        rest = [a for a in args[3:] if a != '--write']
        moment(args[1], args[2], '--write' in args[3:], set(rest))
    else:
        rest = [a for a in args[2:] if a not in ('--write', '--reseed')]
        run(args[0], args[1], '--write' in args[2:], set(rest), '--reseed' in args[2:])
