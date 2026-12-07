"""The Emotional Bear's four emotes (hug, high five, moon, kiss), drawn from Tiny Speck's CC0 SWF.

Source: glitch-items misc/emotional_bear/emotional_bear.swf (CC0; the .fla beside it is the same
art). glitch-GameServerJS items/emotional_bear.js sends the one hugged, high-fived, mooned or kissed
a vp_overlay of item_class emotional_bear in state hug (5 s), high_5 (4 s), moon (6 s) or kiss
(3 s). Those states are scenes of the SWF's root timeline (DefineSceneAndFrameLabelData): hug
10-100, moon 101-245, high_5 246-322, kiss 323-391, each fading in from an empty first frame and out
to an empty last one. The kiss scene draws its own lips; misc/lips/lips.swf is the Lips item only.

The art leaves the SWF's 300 x 300 stage (the bear swells up to the camera), so FFDec renders a
copy whose stage grows by one stage size on every side (tools/icon-hires/swfinfo.py rewrite, as
tools/vector-sprites padStage). Each emote is drawn at the zoom that fits its scene's art (the
union of every frame's alpha box) in FIT, the 220 x 226 box the solo game shows it in (style.css
.emotional-bear-fx img), cropped to that union, and written as a lossy WebP (lossless alpha) that
plays once, as Glitch played it: at the SWF's 30 frames a second (33, 33 and 34 ms in turn; the
2012 kiss recording, emo_bear_kiss.mp4, is 73 frames at 30 fps), each scene's last frame (empty) a
stop() (MainTimeline frame100, frame245, frame322, frame391), held for the rest of the overlay.

bears.json records, per emote, the scene, zoom, crop, size, frame time, every frame's alpha box in
the render and the file's sha256. --check decodes each shipped file and compares the picture shown
during each scene frame with the render (when Java, FFDec and glitch-items are on this machine) or
with the recorded alpha boxes (otherwise): a file cut from the wrong cells, or drawn over its own
earlier frames (the trails the first files had, #530), fails either way.

Sharp copies (lane bearanim1206, Austin 2026-12-06 on a 2x Mac: Anthropomorphize "looks like it could
be upscaled"). The emotes are drawn bigger than FIT: Anthropomorphize scales the box by 1.18
(style.css .emotional-bear-fx.is-anthropomorphize; GSJS sends it as a window_overlay at 50%, the
others at 25%) and the online target's overlay is min(46vw, 260px) wide (player-verbs-mp-feature),
so up to 260 css px, 520 device px on a 2x screen from a 219 px file. Each emote also ships as
<stem>@3x.webp: the same scene at HIRES times the zoom, cropped to its own alpha union (inside HIRES
times FIT, a few px of antialiasing aside): about 660 px, more than the 520 a 2x screen needs at 260
css px, and 1.2 device px for each of its own on a 3x phone (Austin 2026-12-06 chose 3x over 4x for the
download: the four @4x files were 11.5 MB). js/emotional-bear.js emotionalBearAnimationUrl picks it
when the 1x file would be stretched (ART_SLACK). The four pack
icon states (iconic_plain, iconic_kiss, iconic_moon, iconic_moon_kiss, the SWF's first scenes;
the 1x files are Tiny Speck's OGA PNGs) get iconic_<state>@3x.webp from the same SWF through
tools/icon-hires/hires.py (render, aspect and diff checks, placed on a canvas exactly 3x the 1x),
routed by js/icon-hires.js hiresIconUrl.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
TOOLS = os.path.dirname(HERE)
META = os.path.join(HERE, 'bears.json')
SWF_REL = 'misc/emotional_bear/emotional_bear.swf'
FIT = (220, 226)
QUALITY = 85
# Alpha above this counts as drawn when boxes are measured (lossy colour; the alpha is lossless).
ALPHA_MIN = 16
# A shipped frame's alpha box may differ from the render's by this many pixels on a side.
BOX_SLACK = 2
# Mean absolute difference (0-255, premultiplied RGBA) a shipped frame may have from its render.
MAD_MAX = 6.0
# The sharp copy's scale (Austin 2026-12-06: 3x, not 4x): 260 css px (the largest the game draws an
# emote) x 2 device px / 220 = 2.4, with room to spare; a 3x phone gets 1.2 device px per file px.
HIRES = 3
# Pixels the @3x copy may spill past HIRES x FIT (antialiasing at the larger zoom).
HIRES_SLACK = 4
# The pack icon states: emotional_bear.swf scenes iconic_<state> (frames 1, 3, 4, 5).
ICON_STATES = ('plain', 'kiss', 'moon', 'moon_kiss')
# state -> (file stem, overlay ms): items/emotional_bear.js announce_vp_overlay durations.
EMOTES = {
    'hug': ('hug', 5000),
    'high_5': ('high-five', 4000),
    'moon': ('moon', 6000),
    'kiss': ('kiss', 3000),
}


def items_dir():
    for d in (os.environ.get('GLITCH_ITEMS'), os.path.join(os.path.dirname(SPIKE), 'glitch-items'),
              os.path.expanduser('~/Documents/glitch-audit/glitch-items')):
        if d and os.path.isfile(os.path.join(d, SWF_REL)):
            return d
    return None


def ffdec():
    sys.path.insert(0, TOOLS)
    import ffdec as tool  # noqa: E402  (tools/ffdec.py: the tools' one FFDec, Java and render setting)
    return tool


def java():
    java = ffdec().JAVA
    return shutil.which(java) or (java if os.path.isfile(java) else None)


def can_render():
    return bool(items_dir() and os.path.isfile(ffdec().FFDEC) and java())


def out_path(stem):
    return os.path.join(SPIKE, 'public', 'assets', 'sprites', 'emotional-bear', f'{stem}.webp')


def hires_path(stem):
    return out_path(f'{stem}@{HIRES}x')


def icon_path(state, x3=False):
    return out_path(f'iconic_{state}' + ('@3x' if x3 else ''))


def scenes(swf):
    sys.path.insert(0, os.path.join(TOOLS, 'icon-hires'))
    import swfinfo  # noqa: E402
    info = swfinfo.read(swf)
    starts = sorted(info['scenes'].items(), key=lambda kv: kv[1])
    out = {}
    for i, (name, start) in enumerate(starts):
        end = (starts[i + 1][1] if i + 1 < len(starts) else info['frames'] + 1) - 1
        out[name] = (start, end)
    return out


FPS = 30


def frame_ms(k):
    # 30 frames a second: 33, 33 and 34 ms in turn.
    return 34 if k % 3 == 2 else 33


def durations(overlay, count):
    """Each frame at 30 fps; the last (the scene's stop(), empty) holds until the overlay ends."""
    head = [frame_ms(k) for k in range(count - 1)]
    return head + [overlay - sum(head)]


def box(img, floor=ALPHA_MIN):
    return img.getchannel('A').point(lambda a: 255 if a > floor else 0).getbbox()


def union(boxes):
    got = [b for b in boxes if b]
    return (min(b[0] for b in got), min(b[1] for b in got), max(b[2] for b in got), max(b[3] for b in got))


def render(swf, first, last, zoom, work):
    """FFDec's frames first..last of the root timeline at `zoom`, transparent, as RGBA images."""
    from PIL import Image
    out = os.path.join(work, f'{first}-{last}z{zoom:.6f}')
    if not os.path.isdir(out):
        tmp = out + '.tmp'
        shutil.rmtree(tmp, ignore_errors=True)
        ffdec().run(['-zoom', f'{zoom:.6f}', '-select', f'{first}-{last}',
                        '-ignorebackground', '-format', 'frame:png', '-export', 'frame', os.path.join(tmp, 'root'), swf],
                       check=True, capture_output=True)
        os.replace(tmp, out)
    return [Image.open(os.path.join(out, 'root', f'{k}.png')).convert('RGBA') for k in range(first, last + 1)]


def padded(work):
    sys.path.insert(0, os.path.join(TOOLS, 'icon-hires'))
    import swfinfo  # noqa: E402
    src = os.path.join(items_dir(), SWF_REL)
    swf = os.path.join(work, 'emotional_bear.pad1.swf')
    swfinfo.rewrite(src, swf, pad=1.0)
    return src, swf


def cut(swf, state, first, last, work, zoom=None, fit=FIT):
    """The scene's frames at the zoom that fits `fit` (or at `zoom`), cropped to their union."""
    fixed = zoom is not None
    if not fixed:
        b = union([box(f, 0) for f in render(swf, first, last, 1.0, work)])
        zoom = round(min(fit[0] / (b[2] - b[0]), fit[1] / (b[3] - b[1])), 6)
    for _ in range(6):
        frames = render(swf, first, last, zoom, work)
        crop = union([box(f, 0) for f in frames])
        w, h = crop[2] - crop[0], crop[3] - crop[1]
        if w <= fit[0] and h <= fit[1]:
            return zoom, crop, [f.crop(crop) for f in frames]
        if fixed:
            break
        # Antialiasing spills a pixel past the zoomed box: draw a little smaller.
        zoom = round(zoom * min(fit[0] / w, fit[1] / h) * 0.999, 6)
    raise SystemExit(f'{state}: {w} x {h} at zoom {zoom:.6f} does not fit {fit[0]} x {fit[1]}')


def premul(img):
    """Premultiplied RGBA: the colour under a transparent pixel does not count."""
    from PIL import Image, ImageChops
    r, g, b, a = img.split()
    return Image.merge('RGBA', [ImageChops.multiply(c, a) for c in (r, g, b)] + [a])


def mad(a, b):
    from PIL import ImageChops, ImageStat
    d = ImageChops.difference(premul(a), premul(b))
    return sum(ImageStat.Stat(d).mean) / 4


def shown(path, durs):
    """The picture on screen during each scene frame's own time (the encoder may join same frames)."""
    from PIL import Image, ImageSequence
    im = Image.open(path)
    pics = []
    for f in ImageSequence.Iterator(im):
        f.load()
        pics.append((f.info.get('duration') or 0, f.convert('RGBA')))
    out, at, i, end = [], 0, 0, pics[0][0] if pics else 0
    for d in durs:
        while i < len(pics) - 1 and at >= end:
            i += 1
            end += pics[i][0]
        out.append(pics[i][1])
        at += d
    return out, sum(d for d, _ in pics), im.size, im.info.get('loop')


def encode(frames, durs, dst):
    with tempfile.TemporaryDirectory() as tmp:
        args = ['img2webp', '-loop', '1', '-lossy', '-q', str(QUALITY), '-m', '6']
        for k, (f, d) in enumerate(zip(frames, durs)):
            p = os.path.join(tmp, f'{k:03d}.png')
            f.save(p)
            args += ['-d', str(d), p]
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        subprocess.run(args + ['-o', dst + '.tmp'], check=True, capture_output=True)
        os.replace(dst + '.tmp', dst)


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def build(work, fresh=False):
    """Writes the emotes, their @3x copies and the 3x icons; a 1x emote bears.json describes is kept unless `fresh`."""
    src, swf = padded(work)
    table = scenes(src)
    meta = {
        'about': 'The Emotional Bear emotes (tools/emote-art/bears.py): scenes of glitch-items ' + SWF_REL + ' (CC0) rendered by FFDec '
                 'on a stage padded by one stage size, at the zoom that fits the scene\'s art in the fit box, cropped to its alpha union, '
                 'lossy WebP at the given quality (lossless alpha), played once. frames: the scene\'s root timeline range, played at fps (the SWF\'s '
                 'rate) and stopped on the last (empty) frame, which holds until overlayMs; boxes: each rendered frame\'s alpha box.',
        'swf': SWF_REL, 'swfSha256': sha(src), 'fit': list(FIT), 'quality': QUALITY, 'emotes': {},
    }
    old = json.load(open(META)).get('emotes', {}) if os.path.exists(META) and not fresh else {}
    for state, (stem, overlay) in EMOTES.items():
        first, last = table[state]
        dst = out_path(stem)
        was = old.get(state)
        if was and was.get('frames') == [first, last] and os.path.exists(dst) and sha(dst) == was.get('sha256'):
            # The shipped 1x file is kept byte for byte (another libwebp encodes the same frames differently).
            meta['emotes'][state] = {k: v for k, v in was.items() if k != 'hires'}
            zoom = was['zoom']
            print(f'{dst}: kept')
            meta['emotes'][state]['hires'] = build_hires(swf, state, stem, first, last, zoom, overlay, work)
            continue
        zoom, crop, frames = cut(swf, state, first, last, work)
        durs = durations(overlay, len(frames))
        encode(frames, durs, dst)
        meta['emotes'][state] = {
            'file': os.path.relpath(dst, os.path.join(SPIKE, 'public')), 'scene': state, 'frames': [first, last], 'count': len(frames),
            'overlayMs': overlay, 'fps': FPS, 'zoom': zoom, 'crop': list(crop), 'size': list(frames[0].size),
            'boxes': [list(b) if b else None for b in (box(f) for f in frames)], 'sha256': sha(dst),
        }
        print(f'{dst}: {len(frames)} frames of {frames[0].size[0]}x{frames[0].size[1]} at zoom {zoom:.4f}, {os.path.getsize(dst)} bytes')
        meta['emotes'][state]['hires'] = build_hires(swf, state, stem, first, last, zoom, overlay, work)
    meta['hires'] = HIRES
    meta['icons'] = build_icons(work)
    write_meta(meta)
    return len(EMOTES)


def build_hires(swf, state, stem, first, last, zoom, overlay, work):
    """<stem>@3x.webp: the scene at HIRES x the 1x zoom, cropped to its own union (inside HIRES x FIT)."""
    fit = hires_fit()
    zoom4, crop, frames = cut(swf, state, first, last, work, zoom=round(zoom * HIRES, 6), fit=fit)
    dst = hires_path(stem)
    encode(frames, durations(overlay, len(frames)), dst)
    print(f'{dst}: {len(frames)} frames of {frames[0].size[0]}x{frames[0].size[1]} at zoom {zoom4:.4f}, {os.path.getsize(dst)} bytes')
    return {'file': os.path.relpath(dst, os.path.join(SPIKE, 'public')), 'zoom': zoom4, 'crop': list(crop), 'size': list(frames[0].size),
            'boxes': [list(b) if b else None for b in (box(f) for f in frames)], 'sha256': sha(dst)}


def hires_fit():
    return (FIT[0] * HIRES + HIRES_SLACK, FIT[1] * HIRES + HIRES_SLACK)


def icon_plan(work):
    """tools/icon-hires plan for the four pack icon states, checked against the shipped 1x files."""
    plan = {f'emotional_bear_iconic_{s}': {'swf': os.path.join(items_dir(), SWF_REL), 'frame': f'iconic_{s}', 'oga': icon_path(s)}
            for s in ICON_STATES}
    path = os.path.join(work, 'bear-icons-plan.json')
    json.dump(plan, open(path, 'w'), indent=1)
    return path


def build_icons(work):
    """iconic_<state>@3x.webp by tools/icon-hires/hires.py (dry run into work/icons/hi, then copied here)."""
    sys.path.insert(0, os.path.join(TOOLS, 'icon-hires'))
    import hires  # noqa: E402
    icons = os.path.join(work, 'icons')
    hires.run(icon_plan(work), icons, False, None)
    report = json.load(open(os.path.join(icons, 'report.json')))
    out = {}
    for s in ICON_STATES:
        rep = report.get(f'emotional_bear_iconic_{s}') or {}
        if not rep.get('ok'):
            raise SystemExit(f'iconic_{s}: {rep.get("why", "not rendered")}')
        dst = icon_path(s, True)
        shutil.copyfile(rep['out'], dst)
        from PIL import Image
        out[s] = {'file': os.path.relpath(dst, os.path.join(SPIKE, 'public')), 'scene': f'iconic_{s}', 'size': list(Image.open(dst).size),
                  'diff': rep.get('diff'), 'sha256': sha(dst)}
        print(f'{dst}: {out[s]["size"][0]}x{out[s]["size"][1]}, diff {rep.get("diff")}')
    return out


def write_meta(meta):
    """bears.json, with each list of numbers (a box, a size, a range) on one line."""
    text = json.dumps(meta, indent=1)
    text = re.sub(r'\[\s*(-?[\d.]+(?:,\s*-?[\d.]+)*)\s*\]', lambda m: '[' + ', '.join(x.strip() for x in m.group(1).split(',')) + ']', text)
    open(META, 'w').write(text + '\n')


def check(work):
    """Problems with the shipped emotes (empty when current), and whether the render was compared."""
    from PIL import Image
    stale = []
    if not os.path.exists(META):
        return ['bears.json is missing'], False
    meta = json.load(open(META))
    rendering = can_render()
    if rendering:
        src, swf = padded(work)
        if sha(src) != meta['swfSha256']:
            stale.append(f'{SWF_REL} is not the SWF bears.json was built from')
        table = scenes(src)
    if set(meta['emotes']) != set(EMOTES):
        stale.append('bears.json does not list hug, high_5, moon and kiss')
    if meta.get('hires') != HIRES:
        stale.append(f'bears.json was built for @{meta.get("hires")}x copies, not @{HIRES}x')
    for state, (stem, overlay) in EMOTES.items():
        e = meta['emotes'].get(state)
        if not e:
            continue
        count = e['frames'][1] - e['frames'][0] + 1
        if e['count'] != count or len(e['boxes']) != count or e['overlayMs'] != overlay or e.get('fps') != FPS:
            stale.append(f'{stem}: bears.json frames or overlay time are wrong')
            continue
        if rendering and tuple(table.get(state, ())) != tuple(e['frames']):
            stale.append(f'{stem}: the SWF\'s {state} scene is {table.get(state)}, not {e["frames"]}')
            continue
        hi = e.get('hires') or {}
        if not hi:
            stale.append(f'{stem}: bears.json has no @{HIRES}x copy')
        elif round(e['zoom'] * HIRES, 6) != hi.get('zoom'):
            stale.append(f'{stem}@{HIRES}x: zoom {hi.get("zoom")} is not {HIRES} x {e["zoom"]}')
        elif hi['size'][0] > hires_fit()[0] or hi['size'][1] > hires_fit()[1] or hi['size'][0] < e['size'][0] * (HIRES - 0.1):
            stale.append(f'{stem}@{HIRES}x: {hi["size"]} is not about {HIRES} x {e["size"]} inside {HIRES} x {FIT}')
        for path, entry, fit, label in ((out_path(stem), e, FIT, stem), (hires_path(stem), hi, hires_fit(), f'{stem}@{HIRES}x')):
            if entry:
                stale += check_file(path, entry, state, overlay, e['frames'], fit, label, rendering and swf, work)
    icons = meta.get('icons') or {}
    for state in ICON_STATES:
        ic, path, one = icons.get(state), icon_path(state, True), icon_path(state)
        if not ic or not os.path.exists(path):
            stale.append(f'iconic_{state}@3x.webp is missing')
            continue
        if sha(path) != ic['sha256']:
            stale.append(f'bears.json does not describe iconic_{state}@3x.webp')
        w, h = Image.open(one).size
        if list(Image.open(path).size) != [w * 3, h * 3]:
            stale.append(f'iconic_{state}@3x.webp is not 3 x the {w} x {h} icon')
    return stale, rendering


def check_file(path, e, state, overlay, span, fit, label, swf, work):
    """Problems with one shipped emote file against its bears.json entry (and a fresh render when swf is given)."""
    stale, count = [], span[1] - span[0] + 1
    if not os.path.exists(path):
        return [f'{label}.webp is missing']
    if sha(path) != e['sha256']:
        stale.append(f'bears.json does not describe {label}.webp')
    if len(e['boxes']) != count:
        return stale + [f'{label}: bears.json lists {len(e["boxes"])} frames, not {count}']
    durs = durations(overlay, count)
    got, total, size, loop = shown(path, durs)
    if total != overlay or list(size) != e['size'] or loop != 1:
        return stale + [f'{label}.webp: {total} ms, {size[0]} x {size[1]}, loop {loop}; want {overlay} ms, {e["size"]}, loop 1']
    if swf:
        _, crop, frames = cut(swf, state, *span, work, zoom=e['zoom'], fit=fit)
        if list(crop) != e['crop']:
            return stale + [f'{label}: the render crops to {crop}, bears.json says {e["crop"]}']
        bad = [k for k, (g, s) in enumerate(zip(got, frames)) if mad(g, s) > MAD_MAX]
        if bad:
            stale.append(f'{label}.webp: frames {bad[:8]} are not the SWF\'s {state} scene')
        want = [box(f) for f in frames]
    else:
        want = [tuple(b) if b else None for b in e['boxes']]
    off = []
    for k, (g, w) in enumerate(zip(got, want)):
        b = box(g)
        if (b is None) != (w is None) or (b and any(abs(x - y) > BOX_SLACK for x, y in zip(b, w))):
            off.append(k)
    if off:
        stale.append(f'{label}.webp: frames {off[:8]} do not draw where the scene does (mis-cut or drawn over earlier frames)')
    return stale
