#!/usr/bin/env python3.11
"""Street deco textures as WebP at 2x and 3x, rendered from Tiny Speck's SWFs (register row G31).

Every street deco ships as public/assets/decos/groddle/<name>.webp (the 2x art, the same pixel size
as the old PNG) and, where a sharper copy pays off, <name>@1.5x.webp (the 3x art). A deco's logical
size in Pixi stays the old PNG's pixel size, so the 3x file carries resolution 1.5 in its name
(js/textures.js reads `@1.5x`); js/deco-hires.js routes the game's `assets/decos/groddle/<name>.png`
URLs to the right file for the screen.

Sources
- The deco SWF that the street bundle embeds (tinyspeck/glitch-locations, CC0; see
  tools/deco-audit/audit.py bundle_index), rendered once per deco with FFDec at zoom 3 (more for
  decos whose PNG was drawn denser than 2x). The client scaled the SWF stage to the placed w x h, so
  the render's stage rectangle is resampled (Lanczos) onto the 2x and 3x pixel sizes.
- assets-src/decos/groddle/<name>.png: the PNGs the game shipped until G31 (Children of Ur
  _png-2x exports plus the deco audit's re-renders). Not shipped; used as the reference every SWF
  render is compared against, and as the pixels of the decos kept as they were:
  verdicts.json `kept` (FFDec misrenders, animated first frames, the ambiguous Ix decos), decos
  with no SWF, and decos whose SWF render differs from the PNG by more than anti-aliasing and
  gradient noise (`same_colour` / `same_alpha`) unless FFDec's two renderers (raster, and SVG drawn
  by Chromium, --svgcheck) agree, which means the PNG was other art and the SWF wins
  (`corrected`). Kept decos get no 3x file. Small art offsets between the PNG and the SWF stage
  (`shift`, up to a few px) follow the SWF: that is where the client drew the art.

Past the page (I1607): a few drawings run past the edge of their SWF's stage and the client drew all of
it. BLEEDS (bleeds.json) lists them: they are rendered with a wider page and their files hold the whole
drawing (`bleed` in the row; size2, size3 and every measure stay the page's), and --write-js writes
js/deco-bleed-data.js, which js/street-render.js places them by.

Blurs (I1608): Flash drew a BlurFilter a fixed number of px wide, and FFDec draws that same number of
render px, so at zoom 3 the blur came out a third as soft (and with Flash's quality 3 weaker still). So a
deco whose blurs sit on its own timeline is taken apart (blur_layers): each child is rendered without its
filter on a wider page, blurred here at blur x zoom (box_blur) and laid over the ones under it. The row
records `blur`; a row with none keeps the file it has until --force --only asks for it. A blur inside a child, or under a mask or a blend mode, is still FFDec's.

Default state: a static render shows every child on the deco's stage, but some decos hide one
from their code. HIDDEN_BY_DEFAULT names those (the POL houses' For Sale `sign`): they are taken
off the root timeline before rendering (swfinfo.drop_root_places), the row records `hidden`, and
the decos' source PNGs are door-signs.py's sign-free copies (assets-src/decos/door-signs).
OVERLAY_AS_NORMAL names decos whose root overlay glows blended with the street behind them in
Flash: they render normal at part of their alpha (row `overlay`), not as FFDec's black halo.

Seams (G1162, #624): FFDec draws each Flash colour region as its own anti-aliased path, so where two
regions share an edge the background shows through in a light hairline; Flash drew the edge once and
the art was solid. Every render is sealed before it is resampled (seal_seams: a small grey closing
of the alpha, capped by the PNG's alpha where it is the same art, so the PNG's real gaps stay open),
and --check measures each shipped 2x file against its PNG (seam_gaps: % of the PNG's solid interior
left see-through in thin lines) and fails over `seam_max`.

3x files are left out where they cannot be seen: decos only placed on blurred layers (baked at half
resolution), decos every street places at 2/3 of the PNG size or less (the 2x file already has 3
texels per world pixel), decos whose 3x render adds almost nothing over the 2x one upscaled
(skies, soft gradients), and 3x renders over 8192 px on a side. 3x files over 4096 px are flagged
`big`: the runtime only uses them where the GPU takes 8192 px textures.

WebP: lossy quality 82, sharp YUV, lossless alpha; lossless where the lossy file's mean error over
visible pixels is over 4.5 (small art with hard edges).

Usage (python3.11 has numpy + Pillow; FFDec needs Java 21; cwebp 1.6):
  python3.11 -I tools/deco-pipeline/build.py --work <scratch dir> [--only a,b] [--batch 60] [--force]
  python3.11 -I tools/deco-pipeline/build.py --svgcheck --work <scratch dir>   (then build again)
  python3.11 -I tools/deco-pipeline/build.py --check        (no rendering; exit 1 on any problem)
The build is incremental: a deco is redone when its SWF, source PNG or the settings change.
plan.json records every deco's inputs, mode, metrics and output hashes; --write-js regenerates
js/deco-hires-list.js from it. A full build is about an hour on a busy machine (it pauses while
the load average is over --max-load). Glitch-locations is data only: SWFs are read by FFDec, never executed.
"""
import argparse, collections, concurrent.futures, glob, hashlib, json, math, os, shutil, struct, subprocess, sys, time

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, os.path.join(SPIKE, 'tools', 'deco-audit'))
sys.path.insert(0, os.path.join(SPIKE, 'tools', 'icon-hires'))
import audit  # noqa: E402
import swfinfo  # noqa: E402

PUBLIC = os.path.join(SPIKE, 'public')
SRC = os.environ.get('DECO_SRC') or os.path.join(SPIKE, 'assets-src', 'decos', 'groddle')
# Sign-free copies of the source PNGs of decos with a hidden state child (tools/deco-pipeline/door-signs.py).
STATE_SRC = os.path.join(os.path.dirname(SRC), 'door-signs')
OUT = os.environ.get('DECO_OUT') or os.path.join(PUBLIC, 'assets', 'decos', 'groddle')
MANIFEST = os.path.join(PUBLIC, 'assets', 'decos', 'manifest.json')
STREETS = os.path.join(PUBLIC, 'assets', 'streets')
PLAN = os.path.join(HERE, 'plan.json')
HIRES_JS = os.path.join(PUBLIC, 'js', 'deco-hires-list.js')
BLEED_JS = os.path.join(PUBLIC, 'js', 'deco-bleed-data.js')
VERDICTS = os.path.join(SPIKE, 'tools', 'deco-audit', 'verdicts.json')
JAVA = audit.JAVA
FFDEC = audit.FFDEC

# State children a deco's code hides by default, dropped from the SWF before it is rendered. The
# POL house decos (pol_ext_meadow door_asset_house_*) carry a `sign` (For Sale) MovieClip; the
# client hid it unless the house was for sale (glitch-client DoorView.as 50-56, 228-232:
# `_decoAsset.sign.visible = _door.for_sale`; server location.js 2313/2436, inc_pols.js
# pols_is_for_sale). Their `plate` stays: blank until showNumber() writes digits on it, which
# DoorView.as 234-235 only does for a numbered door. The For Sale art is door-signs.py's.
HIDDEN_BY_DEFAULT = ('sign',)

# Decos that ship the SWF render although it differs from the old PNG and --svgcheck does not pass
# (FFDec's SVG export loses some multiply strata and overlay highlights). Firebog's ground fronts: their siblings with the same multiply/overlay structure
# (front_ground_2, _3, _set_3) already ship FFDec's raster, which draws them like those.
SWF_WINS = {
    'skyCrack_01_masked': "the old PNG draws the deco's mask (topmask, a white fade) as art; its code masks the crack with it (SCRIPT_MASKS)",
    'front_ground_1': 'the old PNG draws the overlay highlight columns opaque (its siblings and FFDec do not)',
    'front_ground_set_1': "the old PNG is the same art about 10 px lower and 3% taller than the SWF's stage",
    'front_ground_set_2': "the old PNG is front_ground_set_1's art",
    # Grimssea Hollow's bark: FFDec's raster and SVG agree but for anti-aliasing on a 25 px wide
    # deco (alpha 6.2 against svg_alpha 5).
    'tree_knot_01b_et1': 'the old PNG is the same knot drawn wider and blockier',
    # G1169/G1170: Children of Ur PNG exports that lost the SWF's bitmap fill (wood grain, stone
    # texture) and came out as flat colour; FFDec's SVG export drops bitmap fills too, so only the
    # raster render has them. The 2012 street templates show the textured hut, leg and body3.
    'bottletree_burb_wndw_1': 'the old PNG lost the wood-grain bitmap fill (a flat orange blob)',
    'legs_front_1_small': 'the old PNG lost the bark bitmap fill (a flat olive pipe, no spots)',
    'column1': 'the old PNG lost the wood-grain bitmap fill (flat brown)',
    'column3': 'the old PNG lost the wood-grain bitmap fill (flat red)',
    'column_plain': 'the old PNG lost the wood-grain bitmap fill (flat red)',
    'adobe_2_short': 'the old PNG lost the plaster bitmap fill (flat tan)',
    'archway_x_middleplus': 'the old PNG lost the stone bitmap fill (flat tan)',
    'door_asset_gray': 'the old PNG lost the stone bitmap fill (flat grey)',
    'bottletree_body3': 'the old PNG is yellow with spots; the SWF and the 2012 templates draw brown wood grain',
    # G1172: background decos the streets draw 4-35x their PNG's pixel size, where the PNG is a
    # small low-resolution export of the same art (blocky edges, lost detail), so it differs from
    # the SWF render by more than same_colour / same_alpha although nothing but resolution and
    # a px or two of framing changed. FFDec's SVG export drops the hills' multiply shading, so
    # --svgcheck never agreed. The 2012 street templates (Onto Parada, Tuntsa Coze) draw the hills
    # as the SWF does, darker shading down both sides included.
    'backhill1_green': "a low-resolution export of the SWF's hill, without the dark shading down its sides",
    'backhill2_green': "a low-resolution export of the SWF's hill, without the dark shading down its sides",
    'backhill3_green': "a low-resolution export of the SWF's hill, without the dark shading down its sides",
    'plant_fern_3': "a low-resolution export of the SWF's fern (blocky at 12x)",
    'plant_fern_5': "a low-resolution export of the SWF's fern (blocky at 8x)",
    'plant_grass_3': "a low-resolution export of the SWF's grass blades (blocky at 7x)",
    'puzzletube_off_tube_starter': "a low-resolution export of the SWF's tube (6 px tall, drawn 35x)",
    'miniparty_miner': "a 42 x 40 px export of the SWF's miner (blocky at 15x)",
    'mountain_flora_01d_al1': "a low-resolution export of the SWF's bush",
    'bling_mushroom_beech_1': "a low-resolution export of the SWF's mushrooms",
    'window_stick': "a low-resolution export of the SWF's stick, its rounded end cut off",
    'graffiti_hell': "a low-resolution export of the SWF's graffiti",
    'ground_rootpipe1': "a low-resolution export of the SWF's root pipe",
    'tree_9_part1': "a low-resolution export of the SWF's log",
    'snow_patch_1': "a low-resolution export of the SWF's snow patch, its left tip cut off",
    'crate_1': "a low-resolution export of the SWF's crate",
    # The bog willows' lights: the 2012 Tuntsa Coze template draws them yellow and orange, as the
    # SWF does; the old PNGs are green. Their glows are OVERLAY_AS_NORMAL.
    'underground_bogwillow_2': 'the old PNG draws the yellow and orange lights green',
    'underground_bogwillow_3': 'the old PNG draws the yellow and orange lights green',
}

# Decos whose root timeline places glows with the overlay blend (13): in Flash they blended with
# the street behind the deco, brightening it yellow round each light; FFDec draws overlay on its
# transparent canvas as black, a dark halo. These render them with the normal blend at the given
# share of their alpha (swfinfo.root_blend_normal), which brightens a dark street about as much as
# the overlay did (G1172: 2012 Tuntsa Coze template, the halo's 95th/99th percentile red step over
# the ground within a few levels of the render's at 0.5).
OVERLAY_AS_NORMAL = {
    'underground_bogwillow_1': 0.5,
    'underground_bogwillow_2': 0.5,
    'underground_bogwillow_3': 0.5,
}

# Decos whose own code masks one root child with another (G1173): Flash drew `masked` with its alpha
# multiplied by `mask`'s (both cacheAsBitmap, an alpha mask) and drew `mask` itself not at all, while
# FFDec's static render draws both. Each is rendered twice, without its mask child and with only it,
# and the two alphas multiplied (script_mask_composite). A sweep of every location SWF's ABC for the
# `mask` property (2026-11-24, 6055 SWFs) finds one deco: skyCrack_01_masked (MainTimeline frame1:
# masked.mask = topmask; Groddle Ladder, before its starry sky). tests/deco-script-masks.test.js.
SCRIPT_MASKS = {
    'skyCrack_01_masked': ('masked', 'topmask'),
}

# Decos whose art runs past their page (I1607): name -> [left, top, right, bottom], px of the 2x file.
BLEEDS = json.load(open(os.path.join(HERE, 'bleeds.json')))['decos']

SETTINGS = {
    'version': 1,
    'zoom': 3,              # FFDec zoom for the render both sizes come from (more for denser PNGs)
    'quality': 82,          # cwebp lossy quality (sharp_yuv, method 4, lossless alpha)
    'lossless_over': 4.5,   # mean premultiplied error (0-255) over visible pixels above which lossless is used
    'same_colour': 8.0,     # SWF render vs PNG: mean premultiplied RGB difference (0-255, 2x2 box)
    'same_alpha': 12.0,     #                    mean alpha difference (0-255, 2x2 box)
    'svg_colour': 4.0,      # FFDec raster vs FFDec SVG (--svgcheck), same measures
    'svg_alpha': 5.0,
    'min_gain': 6.0,        # 3x render vs 2x upscaled: 99th percentile difference (0-255, visible px) to ship 3x
    'dense': 2.9,           # texels per world pixel at which the 2x file is already enough
    'max_3x': 8192,         # longest side of a 3x file
    'big_3x': 4096,         # 3x files longer than this only load where MAX_TEXTURE_SIZE allows
    'seam_radius': 3,       # grey closing (render px) that seals FFDec's hairline seams (seal_seams, G1162), capped by the PNG
    'seam_radius_free': 2,  # the same where the PNG is other art (no cap: only narrower gaps close)
    'seam_min': 4,          # least alpha a seam pixel must gain to be changed (0-255)
    'seam_max': 0.2,        # --check: most % of the PNG's interior a shipped 2x file may leave see-through (seam_gaps)
}


# ---------- inputs ----------

def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def src_png(n):
    """The source PNG of deco n: door-signs.py's sign-free copy when it has one, else the old PNG."""
    p = os.path.join(STATE_SRC, n + '.png')
    return p if os.path.exists(p) else os.path.join(SRC, n + '.png')


def default_state(swf, work):
    """(SWF to render, hidden names): the deco in the state the client drew it in by default, with
    the root-timeline children named in HIDDEN_BY_DEFAULT taken off the stage, and its overlay
    glows drawn normal where it is in OVERLAY_AS_NORMAL."""
    hide = sorted({n for n in swfinfo.root_names(swf) if n in HIDDEN_BY_DEFAULT})
    soft = OVERLAY_AS_NORMAL.get(os.path.basename(swf)[:-len('.swf')])
    if not hide and not soft:
        return swf, []
    out = os.path.join(work, 'default-state', os.path.basename(os.path.dirname(swf)), os.path.basename(swf))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    src = swf
    if hide:
        swfinfo.drop_root_places(src, out, set(hide))
        src = out
    if soft:
        swfinfo.root_blend_normal(src, out, 13, soft)
    return out, hide


def script_mask_state(name, swf, work):
    """(art SWF, mask SWF) for a SCRIPT_MASKS deco: the deco without its mask child, and with only it."""
    masked, mask = SCRIPT_MASKS[name]
    base = os.path.join(work, 'script-mask', name)
    os.makedirs(base, exist_ok=True)
    art, only = os.path.join(base, 'art.swf'), os.path.join(base, 'mask.swf')
    swfinfo.drop_root_places(swf, art, {mask})
    swfinfo.drop_root_places(swf, only, {masked})
    return art, only


def script_mask_composite(art_png, mask_png, out_png):
    """The art render with its alpha multiplied by the mask render's (Flash's alpha mask)."""
    art = np.asarray(Image.open(art_png).convert('RGBA')).copy()
    mask = np.asarray(Image.open(mask_png).convert('RGBA'))
    h, w = min(art.shape[0], mask.shape[0]), min(art.shape[1], mask.shape[1])
    alpha = np.zeros(art.shape[:2], np.float32)
    alpha[:h, :w] = mask[:h, :w, 3] / 255.0
    art[..., 3] = np.round(art[..., 3] * alpha).astype(np.uint8)
    Image.fromarray(art, 'RGBA').save(out_png)
    return out_png


def png_size(path):
    b = open(path, 'rb').read(24)
    return list(struct.unpack('>II', b[16:24]))


def tool_versions():
    cw = subprocess.run(['cwebp', '-version'], capture_output=True, text=True).stdout.split()[0]
    jar = os.path.realpath(FFDEC)
    return {'cwebp': cw, 'ffdec_jar_sha': sha(jar)[:16], 'ffdec_render': audit.ffdec_tool.TAG}


def placement_stats():
    """sprite -> {count, density (lowest texels per world pixel over placements, from the PNG size),
    blurred_only}. Decos are drawn stretched to their placed w x h."""
    idx = json.load(open(os.path.join(STREETS, 'index.json')))
    out = {}
    for meta in idx.get('streets', {}).values():
        path = os.path.join(PUBLIC, meta['file'])
        if not os.path.exists(path):
            continue
        street = json.load(open(path))
        for layer in street.get('layers') or []:
            blurred = (Number(layer.get('filters') or {}, 'blur')) > 0
            for d in layer.get('decos') or []:
                sp = d.get('sprite')
                # A deco naming its own file (src: the subway's subway1.swf art, js/subway.js) is not the library's.
                if not sp or d.get('src'):
                    continue
                e = out.setdefault(sp, {'count': 0, 'sizes': collections.Counter(), 'sharp': 0})
                e['count'] += 1
                e['sizes'][(abs(d.get('w') or 0), abs(d.get('h') or 0))] += 1
                if not blurred:
                    e['sharp'] += 1
    return out


def Number(obj, key):
    try:
        return float(obj.get(key) or 0)
    except (TypeError, ValueError):
        return 0.0


def density(size2, sizes):
    """Lowest texels per world pixel the 2x file gives over the given placed sizes (None: unplaced)."""
    best = None
    for (w, h) in sizes:
        if not w or not h:
            continue
        d = min(size2[0] / w, size2[1] / h)
        best = d if best is None else min(best, d)
    return best


# ---------- images ----------

def load(path):
    im = Image.open(path)
    im.load()
    return im.convert('RGBA')


def premult(a):
    """uint8 RGBA image -> float32 premultiplied RGBA array (0-255)."""
    x = np.asarray(a, dtype=np.float32)
    x[..., :3] *= x[..., 3:4] / 255
    return x


def box2(x):
    h, w = x.shape[0] // 2 * 2, x.shape[1] // 2 * 2
    x = x[:h, :w]
    return (x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]) / 4


def compare(a, b):
    """Mean premultiplied colour and alpha difference (0-255) after a 2x2 box filter, which keeps
    anti-aliasing noise out of it; a and b are RGBA images of one size."""
    x, y = box2(premult(a)), box2(premult(b))
    if not x.size:
        return 0.0, 0.0
    d = np.abs(x - y)
    return round(float(d[..., :3].mean()), 3), round(float(d[..., 3].mean()), 3)


def best_shift(a, b, r=3):
    """Integer (dx, dy) within r px that best aligns b's alpha onto a's (for the report)."""
    x = np.asarray(a, dtype=np.float32)[..., 3]
    y = np.asarray(b, dtype=np.float32)[..., 3]
    best, at = None, (0, 0)
    h, w = x.shape
    if h <= 2 * r or w <= 2 * r:
        return [0, 0]
    core = x[r:h - r, r:w - r]
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            e = float(np.abs(core - y[r + dy:h - r + dy, r + dx:w - r + dx]).mean())
            if best is None or e < best - 1e-6:
                best, at = e, (dx, dy)
    return list(at)


def visible_error(a, b):
    """Per-pixel largest premultiplied channel difference (0-255) over pixels visible in a."""
    e = np.abs(premult(a) - premult(b)).max(axis=2)
    vis = np.asarray(a)[..., 3] > 8
    return e[vis] if vis.any() else e.ravel()


def gain_3x(img3, img2):
    """How much the 3x render adds over the 2x file drawn at 3x (bicubic upscale): the 99th
    percentile difference over visible pixels, 0-255. Edges of vector art score 8-120; skies,
    glows and blurs, whose 2x file upscales without loss, score under 4."""
    up = img2.resize(img3.size, Image.BICUBIC)
    return round(float(np.percentile(visible_error(img3, up), 99)), 1)


# ---------- seams (G1162) ----------

def _rank(a, r, fn):
    """Grey max (np.maximum) or min (np.minimum) filter of a uint8 array over a (2r+1) square."""
    h, w = a.shape
    p = np.pad(a, r, mode='edge')
    out = p[0:h, 0:w].copy()
    for dy in range(2 * r + 1):
        for dx in range(2 * r + 1):
            if dy or dx:
                fn(out, p[dy:dy + h, dx:dx + w], out=out)
    return out


def _erode_mask(m, r):
    h, w = m.shape
    p = np.pad(m, r, mode='constant', constant_values=False)
    out = m.copy()
    for dy in range(2 * r + 1):
        for dx in range(2 * r + 1):
            out &= p[dy:dy + h, dx:dx + w]
    return out


def ref_alpha(src, shift, size):
    """The reference PNG's alpha moved by the art's `shift` (build.py best_shift: where the SWF
    stage draws the PNG's art) and resized (bilinear) to `size`: uint8."""
    a = np.asarray(src, dtype=np.uint8)[..., 3]
    dx, dy = shift or (0, 0)
    if dx or dy:
        h, w = a.shape
        out = np.zeros_like(a)
        ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
        xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
        out[yd, xd] = a[ys, xs]
        a = out
    im = Image.fromarray(a, 'L')
    if im.size != tuple(size):
        im = im.resize(tuple(size), Image.BILINEAR)
    return np.asarray(im, dtype=np.uint8)


def seal_seams(render, ref=None):
    """Close the see-through hairlines FFDec leaves where two colour regions of the vector art meet.
    Flash drew each shared edge once (the scanline fill had the left and right fill of every edge),
    so the art is solid there; FFDec draws each region as its own anti-aliased path, so a pixel on a
    shared edge is covered c by one side and 1 - c by the other and comes out 1 - c(1 - c) opaque:
    a light line where the background shows through (#624). Pixels whose alpha a grey closing of
    `seam_radius` px raises (the hairline is narrower than the closing) take the closed alpha where
    the art is solid all round them after the closing and `ref` (the reference PNG's alpha at the
    render's size, ref_alpha) is solid there too, so outer edges, concave corners, the space between
    thin branches and any gap the PNG has keep their own pixels (no ref: the PNG is other art, and
    the closing is the smaller `seam_radius_free`). They take the colour of their
    neighbourhood (5 x 5, weighted by alpha squared: FFDec's faint edge pixels carry no reliable
    colour).
    render: RGBA image; returns (image, pixels changed)."""
    x = np.asarray(render, dtype=np.uint8)
    a = x[..., 3]
    r = SETTINGS['seam_radius'] if ref is not None else SETTINGS['seam_radius_free']
    want = _rank(_rank(a, r, np.maximum), r, np.minimum)
    # Only inside solid art: the closed alpha is solid all round the pixel (not a concave outer
    # edge or the space between thin branches), and so is the PNG there.
    solid = _rank(want, 1, np.minimum) >= 250
    if ref is not None:
        h, w = a.shape
        cap = np.zeros_like(a)
        rh, rw = min(h, ref.shape[0]), min(w, ref.shape[1])
        cap[:rh, :rw] = ref[:rh, :rw]
        solid &= cap >= 250
    fill = solid & (want.astype(np.int16) - a >= SETTINGS['seam_min'])
    n = int(fill.sum())
    if not n:
        return render, 0
    ys, xs = np.nonzero(fill)
    h, w = a.shape
    acc = np.zeros((n, 4), np.float32)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            v = x[np.clip(ys + dy, 0, h - 1), np.clip(xs + dx, 0, w - 1)].astype(np.float32)
            wt = (v[:, 3:4] / 255) ** 2
            acc[:, :3] += v[:, :3] * wt
            acc[:, 3:4] += wt
    rgb = np.where(acc[:, 3:4] > 0, acc[:, :3] / np.maximum(acc[:, 3:4], 1e-9), x[ys, xs, :3])
    out = x.copy()
    out[ys, xs, :3] = np.clip(np.rint(rgb), 0, 255).astype(np.uint8)
    out[ys, xs, 3] = want[ys, xs]
    return Image.fromarray(out, 'RGBA'), n


def seam_ref(name, row, size):
    """The reference alpha seal_seams caps a render of deco `name` with at `size` (the render's
    stage at its zoom), or None where the PNG is other art than the SWF (reason 'corrected')."""
    if not str(row.get('reason', 'swf')).startswith('swf'):
        return None
    return ref_alpha(load(src_png(name)), row.get('shift'), size)


def render_sealed(name, row, render, stage, zoom):
    """FFDec's render of a deco with its seams sealed (seal_seams), capped by the PNG where it is the same art."""
    size = (max(1, round(stage[0] * zoom)), max(1, round(stage[1] * zoom)))
    ref = seam_ref(name, row, size)
    return seal_seams(render, ref)[0]


def seam_gaps(img, src, shift):
    """How see-through the inside of a shipped image is where its reference PNG is solid: the % of
    the PNG's interior (alpha >= 250, eroded 2 px; moved by `shift`, resized to img's size) where
    img's alpha is 235 or less in a thin line (img opaque 3 px to both sides across it), the
    hairline a seam leaves (#624, G1162). Wider differences are other art, which same_alpha judges."""
    ref = ref_alpha(src, shift, img.size)
    b = np.asarray(img, dtype=np.uint8)[..., 3]
    core = _erode_mask(ref >= 250, 2)
    if not core.any():
        return 0.0
    bo = b >= 250
    k = 3
    h, w = b.shape
    p = np.pad(bo, k, mode='constant', constant_values=False)
    across = (p[0:h, k:k + w] & p[2 * k:2 * k + h, k:k + w]) | (p[k:k + h, 0:w] & p[k:k + h, 2 * k:2 * k + w])
    thin = core & (b <= 235) & across
    return round(float(thin.sum() * 100 / core.sum()), 3)


def stage_resample(render, stage, zoom, size):
    """The render's stage rectangle (stage w x h at `zoom`, from the origin) resampled to size."""
    box = (0, 0, min(render.width, stage[0] * zoom), min(render.height, stage[1] * zoom))
    return render.resize(tuple(size), Image.LANCZOS, box=box)


# ---------- art past its page (I1607) ----------

def bleed_pad(n, stage, size2):
    """Whole stage px to widen deco n's page by on every side (swfinfo.rewrite pads both sides alike):
    enough for its bleed, (0, 0) for a deco that stays on its page."""
    l, t, r, b = BLEEDS.get(n, (0, 0, 0, 0))
    return [math.ceil(max(l, r) * stage[0] / size2[0]), math.ceil(max(t, b) * stage[1] / size2[1])]


def wide_page(n, swf, stage, size2, work):
    """The SWF to render for deco n: a copy with a wider page where the art runs past it."""
    if n not in BLEEDS:
        return swf
    out = os.path.join(work, 'wide-page', n + '.swf')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    swfinfo.rewrite(swf, out, pad_px=bleed_pad(n, stage, size2))
    return out


def page_render(n, wide, stage, size2, zoom):
    """The page's part of a wide render: what FFDec gives for the SWF as it is."""
    px, py = (v * zoom for v in bleed_pad(n, stage, size2))
    return wide.crop((px, py, px + math.ceil(stage[0] * zoom), py + math.ceil(stage[1] * zoom)))


def whole_resample(n, wide, page, stage, size2, zoom, size):
    """The whole drawing at the density that draws its page at `size`: the page's sealed render `page`
    (render_sealed) in its place on the wide one, whose own seams are sealed without the PNG (it stops
    at the page)."""
    pad = bleed_pad(n, stage, size2)
    full = seal_seams(wide, None)[0].copy()
    full.paste(page, (pad[0] * zoom, pad[1] * zoom))
    l, t, r, b = BLEEDS[n]
    sx, sy = stage[0] * zoom / size2[0], stage[1] * zoom / size2[1]
    x, y = pad[0] * zoom, pad[1] * zoom
    box = (x - l * sx, y - t * sy, min(full.width, x + (size2[0] + r) * sx), min(full.height, y + (size2[1] + b) * sy))
    k = size[0] / size2[0]
    return full.resize((round((size2[0] + l + r) * k), round((size2[1] + t + b) * k)), Image.LANCZOS, box=box)


def page_part(n, img, size2):
    """The page's part of a shipped 2x image (the whole image for a deco that stays on its page)."""
    l, t = BLEEDS.get(n, (0, 0, 0, 0))[:2]
    return img.crop((l, t, l + size2[0], t + size2[1])) if n in BLEEDS else img


def file_size(n, size, size2):
    """[w, h] of deco n's file whose page is `size` px."""
    l, t, r, b = BLEEDS.get(n, (0, 0, 0, 0))
    k = size[0] / size2[0]
    return [size[0] + round((l + r) * k), size[1] + round((t + b) * k)]


# ---------- a deco's own blur (I1608) ----------

# The least blur worth taking a deco apart for, stage px (deco-blurs.py lists the same ones).
MIN_BLUR = 4


def place_filters(body, q):
    """The filters of the PlaceObject3 whose data starts at q: { at, end: the filter list's bytes (end None when
    a filter in it has a length we can't read), blurs: [(blurX, blurY, passes)], others: any other filter,
    clip: it masks what is over it, blend: its blend mode }."""
    f1, f2 = body[q], body[q + 1]
    p = q + 4
    if f2 & 0x08 or (f2 & 0x10 and f1 & 0x02):
        p = body.index(0, p) + 1
    if f1 & 0x02:
        p += 2
    if f1 & 0x04:
        r = swfinfo._Bits(body, p)
        if r.u(1): n = r.u(5); r.u(2 * n)
        if r.u(1): n = r.u(5); r.u(2 * n)
        n = r.u(5); r.u(2 * n)
        p = r.end()
    if f1 & 0x08:
        r = swfinfo._Bits(body, p)
        add, mult, n = r.u(1), r.u(1), r.u(4)
        r.u(4 * n * (add + mult))
        p = r.end()
    if f1 & 0x10:
        p += 2
    if f1 & 0x20:
        p = body.index(0, p) + 1
    clip = bool(f1 & 0x40)
    if clip:
        p += 2
    at, blurs, others = p, [], False
    if f2 & 0x01:
        count = body[p]; p += 1
        sizes = {0: 23, 2: 15, 3: 27}
        for _ in range(count):
            fid = body[p]; p += 1
            if fid == 1:
                bx, by = struct.unpack_from('<ii', body, p)
                blurs.append((bx / 65536, by / 65536, body[p + 8] >> 3))
                p += 9
                continue
            others = True
            if fid not in sizes:
                p = None  # convolution, colour matrix, gradient filters: variable length
                break
            p += sizes[fid]
    blend = body[p] if p is not None and f2 & 0x02 else 0
    return {'at': at, 'end': p, 'blurs': blurs, 'others': others, 'clip': clip, 'blend': blend}


def blur_layers(name, swf):
    """The deco's first frame from the back, as layers to render on their own: [(root places, blur)], where
    `places` are the tags' offsets in the SWF body and `blur` is (blurX, blurY, passes) in stage px or None.
    None: no blur of its own worth it, or one that can't be taken apart (FFDec draws that as it always did)."""
    if name in BLEEDS or name in SCRIPT_MASKS or name in OVERLAY_AS_NORMAL:
        return None
    body, _ = swfinfo.swf_body(swf)
    start = swfinfo.rect_len(body) + 4
    places, inside = [], 0
    for code, q, n in swfinfo.tags(body, start, len(body)):
        if q < inside:
            if code == 70 and place_filters(body, q)['blurs']:
                return None  # a blur inside a child
            continue
        if code == 39:
            inside = q + n
        elif code == 1:
            break
        elif code in (4, 5, 28):
            return None  # an old placement or a removal: none of our blurred decos has one
        elif code == 26:
            if body[q] & 0x40:
                return None
            places.append((struct.unpack_from('<H', body, q + 1)[0], q, None))
        elif code == 70:
            f = place_filters(body, q)
            if f['clip'] or f['blend'] > 1 or f['end'] is None or f['blurs'] and (f['others'] or len(f['blurs']) > 1):
                return None
            places.append((struct.unpack_from('<H', body, q + 2)[0], q, f['blurs'][0] if f['blurs'] else None))
    if max([max(b[:2]) for _, _, b in places if b] or [0]) < MIN_BLUR:
        return None
    out = []
    for _, q, blur in sorted(places):
        if blur is None and out and out[-1][1] is None:
            out[-1][0].append(q)
        else:
            out.append(([q], blur))
    return out


def blur_pad(layers):
    """Whole stage px to widen the page by, so art outside it still blurs into it."""
    return [math.ceil(max([b[i] * b[2] / 2 for _, b in layers if b])) + 2 for i in (0, 1)]


def layer_swfs(name, swf, layers, work):
    """One SWF a layer, with only its places, without their blur, on the wider page."""
    body, ver = swfinfo.swf_body(swf)
    base = os.path.join(work, 'blur-layers', name)
    os.makedirs(base, exist_ok=True)
    every = {q for places, _ in layers for q in places}
    out = []
    for i, (places, blur) in enumerate(layers):
        parts, p = [body[:swfinfo.rect_len(body) + 4]], swfinfo.rect_len(body) + 4
        while p < len(body):
            tag = p
            h = struct.unpack_from('<H', body, p)[0]; p += 2
            code, ln = h >> 6, h & 0x3f
            if ln == 0x3f: ln = struct.unpack_from('<I', body, p)[0]; p += 4
            q, p = p, p + ln
            if q in every and q not in places:
                continue
            if q in places and blur:
                f = place_filters(body, q)
                data = bytearray(body[q:f['at']] + body[f['end']:p])
                data[1] &= 0xfe
                parts.append(struct.pack('<HI', (70 << 6) | 0x3f, len(data)) + bytes(data))
            else:
                parts.append(body[tag:p])
            if code == 0:
                parts.append(body[p:])
                break
        new = b''.join(parts)
        bare = os.path.join(base, f'{i}-page.swf')
        open(bare, 'wb').write(b'FWS' + bytes([ver]) + struct.pack('<I', len(new) + 8) + new)
        out.append(os.path.join(base, f'{i}.swf'))
        swfinfo.rewrite(bare, out[-1], pad_px=blur_pad(layers))
    return out


def box_blur(a, width, passes, axis):
    """`passes` running box blurs of `width` px (fractions count) along an axis of premultiplied float pixels,
    clear outside: Flash's BlurFilter, whose quality is the number of passes."""
    if width <= 1 or passes < 1:
        return a
    a = np.moveaxis(a, axis, 0)
    half = (width - 1) / 2
    k = int(half)
    n = len(a)
    for _ in range(passes):
        pad = np.zeros((n + 2 * k + 3, *a.shape[1:]), np.float64)
        pad[k + 2:k + 2 + n] = a
        run = np.cumsum(pad, axis=0)
        whole = run[2 * k + 2:2 * k + 2 + n] - run[1:1 + n]
        # The box's two part pixels: one before its first whole pixel, one after its last.
        a = (whole + (half - k) * (pad[1:1 + n] + np.concatenate([pad, np.zeros((1, *a.shape[1:]))])[2 * k + 3:2 * k + 3 + n])) / width
    return np.moveaxis(a, 0, axis)


def premult_float(img):
    a = np.asarray(img.convert('RGBA'), dtype=np.float64)
    return np.dstack([a[..., :3] * a[..., 3:4] / 255, a[..., 3]])


def unpremult(a):
    al = a[..., 3:4]
    rgb = np.where(al > 0, a[..., :3] * 255 / np.maximum(al, 1e-9), 0)
    return Image.fromarray(np.clip(np.rint(np.dstack([rgb, al[..., 0]])), 0, 255).astype(np.uint8), 'RGBA')


def blurred_page(renders, layers, stage, zoom):
    """The deco's page with every layer's blur at blur x zoom, from layer_swfs' renders (back to front).
    FFDec's seams are sealed in each layer before it is blurred (render_sealed's job otherwise)."""
    out = None
    for png, (_, blur) in zip(renders, layers):
        a = premult_float(seal_seams(load(png), None)[0])
        if blur:
            a = box_blur(box_blur(a, blur[0] * zoom, blur[2], 1), blur[1] * zoom, blur[2], 0)
        out = a if out is None else a + out * (1 - a[..., 3:4] / 255)
    px, py = (v * zoom for v in blur_pad(layers))
    return unpremult(out[py:py + math.ceil(stage[1] * zoom), px:px + math.ceil(stage[0] * zoom)])


def softened(img, blur, stage):
    """img with the deco's widest blur over it: two copies whose blurs differ then compare by their art."""
    a = premult_float(img)
    a = box_blur(a, blur[0] * img.width / stage[0], blur[2], 1)
    return unpremult(box_blur(a, blur[1] * img.height / stage[1], blur[2], 0))


# ---------- WebP ----------

def cwebp(src_png, dst, lossless=False, quality=None):
    args = ['cwebp', '-quiet', '-metadata', 'none']
    if lossless:
        args += ['-lossless', '-z', '6']
    else:
        args += ['-q', str(quality), '-m', '4', '-sharp_yuv', '-alpha_q', '100', '-alpha_filter', 'best']
    subprocess.run(args + [src_png, '-o', dst], check=True)


def decode_webp(path):
    im = Image.open(path)
    im.load()
    return im.convert('RGBA')


def encode(img, dst, tmp):
    """Lossy WebP unless it shows artefacts (mean premultiplied error over visible pixels above
    `lossless_over`), then lossless. Returns (bytes, lossless, error)."""
    os.makedirs(tmp, exist_ok=True)
    base = os.path.join(tmp, os.path.basename(dst))
    png = base + '.png'
    img.save(png, compress_level=1)
    cwebp(png, dst, quality=SETTINGS['quality'])
    err = visible_error(img, decode_webp(dst))
    p999 = round(float(err.mean()), 2) if err.size else 0.0
    lossless = False
    if p999 > SETTINGS['lossless_over']:
        cwebp(png, dst, lossless=True)
        lossless = True
    os.remove(png)
    return os.path.getsize(dst), lossless, p999


# ---------- FFDec ----------

def ffdec(*args, heap='4g'):
    r = audit.ffdec_tool.run(args, heap=heap, capture_output=True, text=True)
    return r.returncode


def render_batch(work, zoom, items):
    """items [(name, swf)] -> {name: render png}; one JVM per batch."""
    tag = f'z{zoom}'
    src = os.path.join(work, f'src-{tag}')
    out = os.path.join(work, f'out-{tag}')
    shutil.rmtree(out, ignore_errors=True)
    audit.link_batch(src, items)
    ffdec('-zoom', zoom, '-ignorebackground', '-select', 1, '-format', 'frame:png', '-export', 'frame', out, src)
    found = {n: os.path.join(out, n + '.swf', '1.png') for n, _ in items
             if os.path.exists(os.path.join(out, n + '.swf', '1.png'))}
    return found, [src, out]


# ---------- plan ----------

def read_plan():
    if not os.path.exists(PLAN):
        return {'settings': None, 'decos': {}}
    p = json.load(open(PLAN))
    p['decos'] = {r['name']: r for r in p['decos']}
    return p


def write_plan(plan):
    rows = [plan['decos'][n] for n in sorted(plan['decos'])]
    head = {k: v for k, v in plan.items() if k != 'decos'}
    head['summary'] = summarize(rows)
    with open(PLAN, 'w') as f:
        f.write(json.dumps(head, separators=(',', ':'))[:-1] + ',"decos":[\n')
        f.write(',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows))
        f.write('\n]}\n')


def summarize(rows):
    s = collections.Counter()
    b = collections.Counter()
    for r in rows:
        s['mode_' + r.get('mode', '?')] += 1
        if r.get('hires'):
            s['hires'] += 1
            if r.get('big'):
                s['hires_big'] += 1
        elif r.get('no_hires'):
            s['no_hires_' + r['no_hires'].split(':')[0]] += 1
        for k in ('bytes2', 'bytes3'):
            b[k] += r.get(k) or 0
        b['src_bytes'] += r.get('src_bytes') or 0
        if r.get('lossless2') or r.get('lossless3'):
            s['lossless'] += 1
    return {**dict(s), **{k: v for k, v in b.items()}}


# Thresholds that only pick between the SWF render and the PNG (see expect_swf) stay out of the key.
DECISION = ('same_colour', 'same_alpha', 'svg_colour', 'svg_alpha', 'seam_max')


def same_art(diff):
    return diff[0] <= SETTINGS['same_colour'] and diff[1] <= SETTINGS['same_alpha']


def expect_swf(row):
    """Would the current thresholds ship this built row's SWF render? (None: not measured.)"""
    if row.get('diff') is None:
        return None
    return same_art(row['diff']) or bool(row.get('svg_ok')) or row.get('name') in SWF_WINS


def inputs_key(name, mode, swf_sha, src_sha, svg_ok=None, hidden=None, script_mask=None, blur=None):
    keep = {k: SETTINGS[k] for k in SETTINGS if k not in DECISION}
    parts = [name, mode, swf_sha, src_sha, svg_ok, keep] + ([hidden] if hidden else [])
    parts += [['script_mask', script_mask]] if script_mask else []
    parts += [['overlay', OVERLAY_AS_NORMAL[name]]] if name in OVERLAY_AS_NORMAL else []
    parts += [['bleed', BLEEDS[name]]] if name in BLEEDS else []
    parts += [['blur', blur]] if blur else []
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:20]


def base_decisions():
    """name -> dict(mode, reason, swf label, stage, size2, size3, density, blurred_only, no_hires)."""
    report = {r['name']: r for r in json.load(open(audit.REPORT))['decos']}
    verdicts = json.load(open(VERDICTS))
    names = json.load(open(MANIFEST))
    place = placement_stats()
    out = {}
    for n in names:
        src = src_png(n)
        if not os.path.exists(src):
            raise SystemExit(f'{n}: no source PNG at {src}')
        size2 = png_size(src)
        size3 = [max(1, round(size2[0] * 1.5)), max(1, round(size2[1] * 1.5))]
        r = report.get(n) or {}
        p = place.get(n)
        d = {'name': n, 'size2': size2, 'placed': p['count'] if p else 0}
        dens = density(size2, p['sizes']) if p else None
        d['density'] = round(dens, 2) if dens else None
        if n in verdicts['kept']:
            d.update(mode='png', reason='kept: ' + verdicts['kept'][n]['verdict'])
        elif r.get('status') != 'scored':
            d.update(mode='png', reason='no SWF' if r.get('status') == 'no-swf' else 'not scored')
        else:
            d.update(mode='swf', swf=r['swf'], stage=r['stage'])
        if d['mode'] == 'png':
            d['no_hires'] = 'png'
        elif p and p['sharp'] == 0:
            d['no_hires'] = 'blurred: only placed on blurred layers (baked at half resolution)'
        elif dens and dens >= SETTINGS['dense']:
            d['no_hires'] = f'dense: every placement already gets {dens:.2f} texels per world pixel'
        elif max(size3) > SETTINGS['max_3x']:
            d['no_hires'] = f'size: 3x would be {size3[0]}x{size3[1]}'
        d['size3'] = None if d.get('no_hires') else size3
        out[n] = d
    return out


def render_zoom(d):
    """FFDec zoom that gives at least the largest output's density over the stage."""
    sw, sh = d['stage']
    target = d['size3'] or d['size2']
    need = max(target[0] / max(sw, 1e-3), target[1] / max(sh, 1e-3))
    return max(SETTINGS['zoom'], math.ceil(need - 0.02))


def process(work, d, render_png, soft=None):
    """Make both WebPs for one SWF deco from its render; fall back to the PNG when they differ.
    `soft`: the page with its own blur drawn here (blurred_page), used instead of the render."""
    n = d['name']
    src = load(src_png(n))
    ren = load(render_png)
    z = d['zoom']
    wide = ren if n in BLEEDS else None
    if wide:
        ren = page_render(n, wide, d['stage'], d['size2'], z)
        d['bleed'] = BLEEDS[n]
    if soft:
        ren = soft
    img2 = stage_resample(ren, d['stage'], z, d['size2'])
    # I1608: the PNG's blur is too narrow as well, so a blurred deco is compared with both softened.
    wide_blur = max(d['blur'], key=lambda b: max(b[:2])) if soft else None
    c, a = compare(*(softened(i, wide_blur, d['stage']) for i in (img2, src))) if soft else compare(img2, src)
    d['diff'] = [c, a]
    d['shift'] = best_shift(src, img2)
    same = same_art(d['diff'])
    if not same and not d.get('svg_ok') and n not in SWF_WINS:
        # Differs from the PNG: keep the PNG until --svgcheck shows FFDec's renders agree.
        d['mode'] = 'png'
        d['reason'] = 'differs: SWF render differs from the PNG (run --svgcheck)'
        d['no_hires'] = 'png'
        d['size3'] = None
        d.pop('bleed', None)
        d.pop('blur', None)
        return emit_png(work, d, src)
    if not same and n in SWF_WINS and not d.get('svg_ok'):
        d['reason'] = 'corrected: ' + SWF_WINS[n]
    elif not same:
        d['reason'] = 'corrected: the bundle SWF differs from the old PNG; FFDec raster and SVG agree'
    else:
        d['reason'] = 'swf'
    # Both sizes come from the render with FFDec's seams sealed (G1162).
    if not soft:
        ren = render_sealed(n, d, ren, d['stage'], z)
    img2 = stage_resample(ren, d['stage'], z, d['size2'])
    d['seam'] = seam_gaps(img2, src, d['shift'])
    at = lambda size, img: whole_resample(n, wide, ren, d['stage'], d['size2'], z, size) if wide else img
    img2 = at(d['size2'], img2)
    tmp = os.path.join(work, 'enc')
    out2 = os.path.join(OUT, n + '.webp')
    d['bytes2'], d['lossless2'], d['err2'] = encode(img2, out2, tmp)
    d['sha2'] = sha(out2)[:16]
    out3 = os.path.join(OUT, n + '@1.5x.webp')
    if d['size3']:
        img3 = at(d['size3'], stage_resample(ren, d['stage'], z, d['size3']))
        d['gain'] = gain_3x(img3, img2)
        # A deco that shipped a 3x file keeps it (issue #3, lane smooth2: the MSAA re-render has no
        # seams, so some 3x renders "add" less over the 2x file than the seamed ones did).
        if d['gain'] < SETTINGS['min_gain'] and not d.get('_had3'):
            d['no_hires'] = f"flat: 3x adds {d['gain']} over the 2x file upscaled"
            d['size3'] = None
        else:
            d['bytes3'], d['lossless3'], d['err3'] = encode(img3, out3, tmp)
            d['sha3'] = sha(out3)[:16]
            d['big'] = max(d['size3']) > SETTINGS['big_3x']
    if not d['size3']:
        for k in ('bytes3', 'lossless3', 'err3', 'sha3', 'big'):
            d.pop(k, None)
        if os.path.exists(out3):
            os.remove(out3)
    d['hires'] = bool(d['size3'])
    return d


def emit_png(work, d, src=None):
    n = d['name']
    src = src or load(src_png(n))
    out2 = os.path.join(OUT, n + '.webp')
    d['bytes2'], d['lossless2'], d['err2'] = encode(src, out2, os.path.join(work, 'enc'))
    d['sha2'] = sha(out2)[:16]
    d['hires'] = False
    out3 = os.path.join(OUT, n + '@1.5x.webp')
    if os.path.exists(out3):
        os.remove(out3)
    for k in ('bytes3', 'lossless3', 'err3', 'sha3', 'big', 'gain', 'seam'):
        d.pop(k, None)
    return d


def cmd_build(args):
    work = args.work
    os.makedirs(work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    plan = read_plan()
    plan['settings'] = SETTINGS
    plan['tools'] = tool_versions()
    plan['generated'] = time.strftime('%Y-%m-%d')
    base = base_decisions()
    only = set(args.only.split(',')) if args.only else None
    index = audit.bundle_index()
    todo_png, todo_swf = [], []
    for n, d in base.items():
        if only and n not in only:
            continue
        src_sha = sha(src_png(n))
        swf_sha = None
        if d['mode'] == 'swf':
            swf = audit.swf_path(d['swf'], work, index)
            swf_sha = sha(swf)[:16]
            d['_swf_path'], hidden = default_state(swf, work)
            if hidden:
                d['hidden'] = hidden
            if n in SCRIPT_MASKS:
                d['_swf_path'], d['_mask_path'] = script_mask_state(n, d['_swf_path'], work)
                d['script_mask'] = list(SCRIPT_MASKS[n])
            if n in OVERLAY_AS_NORMAL:
                d['overlay'] = OVERLAY_AS_NORMAL[n]
            layers = blur_layers(n, d['_swf_path'])
            if layers:
                d['_layers'] = layers
                d['blur'] = [[round(v, 2) for v in b] for _, b in layers if b]
            d['_swf_path'] = wide_page(n, d['_swf_path'], d['stage'], d['size2'], work)
        old = plan['decos'].get(n) or {}
        if old.get('hires'):
            d['_had3'] = True  # keeps its 3x file (process): a re-render never drops a file a street loads
        d['src_sha'] = src_sha[:16]
        d['src_bytes'] = os.path.getsize(src_png(n))
        d['swf_sha'] = swf_sha
        d['svg_ok'] = old.get('svg_ok') if old.get('swf_sha') == swf_sha else None
        if d['svg_ok'] is None:
            d.pop('svg_ok')
        d['key'] = inputs_key(n, d['mode'], swf_sha, src_sha, d.get('svg_ok'), d.get('hidden'), d.get('script_mask'), d.get('blur'))
        keys = {d['key']}
        if d.get('blur') and not old.get('blur'):
            # I1608: a file made before this tool drew blurs itself stays until it is asked for (--force --only).
            keys.add(inputs_key(n, d['mode'], swf_sha, src_sha, d.get('svg_ok'), d.get('hidden'), d.get('script_mask')))
        done = (old.get('key') in keys and os.path.exists(os.path.join(OUT, n + '.webp'))
                and (not old.get('hires') or os.path.exists(os.path.join(OUT, n + '@1.5x.webp'))))
        if done and old.get('mode') == 'swf' and expect_swf(old) is False:
            done = False  # thresholds moved: now kept as its PNG
        if done and old.get('reason', '').startswith('differs') and expect_swf(old):
            done = False  # thresholds moved (or --svgcheck agreed): now the SWF render
        if done and not args.force:
            continue
        (todo_swf if d['mode'] == 'swf' else todo_png).append(d)
    print(f'{len(base)} decos; to do: {len(todo_swf)} from SWF, {len(todo_png)} from PNG', flush=True)
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        for d in pool.map(lambda d: emit_png(work, d), todo_png):
            d.pop('_swf_path', None)
            d.pop('_had3', None)
            d.pop('_mask_path', None)
            d.pop('_layers', None)
            plan['decos'][d['name']] = d
    if todo_png:
        write_plan(plan)
        print(f'  {len(todo_png)} PNG decos encoded, {time.time() - t0:.0f}s', flush=True)
    for d in todo_swf:
        d['zoom'] = render_zoom(d)
    groups = collections.defaultdict(list)
    for d in todo_swf:
        groups[d['zoom']].append(d)
    done = 0
    for zoom, ds in sorted(groups.items()):
        # Big renders in small batches: a JVM per batch, and render PNGs are deleted as we go.
        ds.sort(key=lambda d: d['size2'][0] * d['size2'][1])
        i = 0
        while i < len(ds):
            batch, px = [], 0
            while i < len(ds) and len(batch) < args.batch and (not batch or px < 60e6):
                batch.append(ds[i]); px += ds[i]['size2'][0] * ds[i]['size2'][1] * 2.25; i += 1
            t = time.time()
            items = [(d['name'], d['_swf_path']) for d in batch]
            items += [(d['name'] + '__mask', d['_mask_path']) for d in batch if d.get('_mask_path')]
            for d in batch:
                if d.get('_layers'):
                    items += [(f'{d["name"]}__blur{k}', p) for k, p in enumerate(layer_swfs(d['name'], d['_swf_path'], d['_layers'], work))]
            found, tmp = render_batch(work, zoom, items)
            def one(d):
                if d.get('_mask_path') and d['name'] in found and d['name'] + '__mask' in found:
                    found[d['name']] = script_mask_composite(found[d['name']], found[d['name'] + '__mask'],
                                                             os.path.join(work, d['name'] + '-masked.png'))
                if d['name'] not in found:
                    d['mode'] = 'png'
                    d['reason'] = 'no render: FFDec produced no frame'
                    d['no_hires'] = 'png'
                    d['size3'] = None
                    return emit_png(work, d)
                soft = None
                if d.get('_layers'):
                    drawn = [found.get(f'{d["name"]}__blur{k}') for k in range(len(d['_layers']))]
                    if all(drawn):
                        soft = blurred_page(drawn, d['_layers'], d['stage'], d['zoom'])
                    else:
                        d.pop('blur', None)
                return process(work, d, found[d['name']], soft)
            with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
                for d in pool.map(one, batch):
                    d.pop('_swf_path', None)
                    d.pop('_had3', None)
                    d.pop('_mask_path', None)
                    d.pop('_layers', None)
                    plan['decos'][d['name']] = d
            for p in tmp:
                shutil.rmtree(p, ignore_errors=True)
            done += len(batch)
            write_plan(plan)
            print(f'  z{zoom} {done}/{len(todo_swf)}  batch {len(batch)} in {time.time() - t:.0f}s', flush=True)
            if args.max_load and os.getloadavg()[0] > args.max_load:
                while os.getloadavg()[0] > args.max_load * 0.8:
                    print(f'  load {os.getloadavg()[0]:.0f}, pausing', flush=True)
                    time.sleep(60)
    # Drop rows for decos no longer in the manifest.
    for n in list(plan['decos']):
        if n not in base:
            del plan['decos'][n]
    write_plan(plan)
    write_js(plan)
    print('summary', summarize(list(plan['decos'].values())))


def cmd_svgcheck(args):
    """For decos whose SWF render differs from the old PNG: render FFDec's SVG in Chromium and
    compare it with the raster render. Agreement means the PNG was older or different art and the
    SWF (what the client drew) wins; disagreement keeps the PNG."""
    work = args.work
    plan = read_plan()
    index = audit.bundle_index()
    rows = [r for r in plan['decos'].values() if r.get('reason', '').startswith('differs')]
    if args.only:
        rows = [r for r in rows if r['name'] in set(args.only.split(','))]
    print(len(rows), 'decos to cross-check', flush=True)
    for i in range(0, len(rows), args.batch):
        chunk = rows[i:i + args.batch]
        items = [(r['name'], default_state(audit.swf_path(r['swf'], work, index), work)[0]) for r in chunk]
        found, tmp = render_batch(work, 2, items)
        svgs, tmp2 = audit.export_svgs(work, 'svgcheck', items, 2)
        for r in chunk:
            n = r['name']
            if n not in found or n not in svgs:
                r['svg_ok'] = False
                r['svg_diff'] = None
                continue
            a = stage_resample(load(found[n]), r['stage'], 2, r['size2'])
            b = stage_resample(load(svgs[n]), r['stage'], 2, r['size2'])
            c, al = compare(a, b)
            r['svg_diff'] = [c, al]
            r['svg_ok'] = c <= SETTINGS['svg_colour'] and al <= SETTINGS['svg_alpha']
        for p in tmp + tmp2:
            shutil.rmtree(p, ignore_errors=True)
        write_plan(plan)
        print(f'  {min(i + args.batch, len(rows))}/{len(rows)}', flush=True)
    ok = [r['name'] for r in rows if r.get('svg_ok')]
    print(f'{len(ok)} of {len(rows)} agree; rebuild them with --only to use the SWF render')
    if ok:
        print(','.join(ok))


# ---------- runtime list ----------

def js_text(plan):
    rows = sorted(plan['decos'].values(), key=lambda r: r['name'])
    hires = [r['name'] for r in rows if r.get('hires') and not r.get('big')]
    big = [r['name'] for r in rows if r.get('hires') and r.get('big')]
    return (
        '/**\n'
        ' * Street decos with a 3x WebP (assets/decos/groddle/<name>@1.5x.webp): Tiny Speck\'s SWF\n'
        ' * (CC0) rendered at 3x. Every deco also has <name>.webp at 2x, the old PNG\'s pixel size, which\n'
        ' * stays its logical size, so the 3x file has resolution 1.5. Generated by\n'
        ' * tools/deco-pipeline/build.py; do not edit by hand.\n'
        ' */\n'
        f'export const HIRES_DECOS = new Set({json.dumps(hires, separators=(", ", ": "))});\n\n'
        '/** 3x decos longer than 4096 px on a side: only where the GPU takes textures that big. */\n'
        f'export const HIRES_DECOS_BIG = new Set({json.dumps(big, separators=(", ", ": "))});\n'
    )


def bleed_js_text(plan):
    rows = [(n, [*plan['decos'][n]['size2'], *BLEEDS[n]]) for n in sorted(BLEEDS) if plan['decos'].get(n, {}).get('bleed')]
    body = '\n'.join(f'  {n}: [{", ".join(map(str, v))}],' for n, v in rows)
    return (
        '// Generated by tools/deco-pipeline/build.py from bleeds.json: never edit by hand.\n'
        '/**\n'
        " * I1607: street decos whose art runs past their own page: name -> [page w, page h, left, top, right,\n"
        " * bottom], px of the 2x file: the page's size and how far the file's art goes past each of its edges.\n"
        " * A street's w x h is the page's. js/deco-bleed.js reads it.\n"
        ' */\n'
        f'export const DECO_BLEEDS = Object.freeze({{\n{body}\n}});\n'
    )


def write_js(plan):
    open(HIRES_JS, 'w').write(js_text(plan))
    open(BLEED_JS, 'w').write(bleed_js_text(plan))


# ---------- check ----------

def _seam_of(row):
    out2 = os.path.join(OUT, row['name'] + '.webp')
    if not os.path.exists(out2):
        return row['name'], None
    return row['name'], seam_gaps(page_part(row['name'], decode_webp(out2), row['size2']), load(src_png(row['name'])), row.get('shift'))


def seam_problems(rows):
    """The SWF decos whose shipped 2x file is see-through inside where the PNG is solid (seam_gaps
    over `seam_max` %, measured on the files): FFDec's seams left unsealed (G1162)."""
    rows = [r for r in rows if r.get('mode') == 'swf']
    out = []
    with concurrent.futures.ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
        for n, g in pool.map(_seam_of, rows, chunksize=16):
            if g is not None and g > SETTINGS['seam_max']:
                out.append(f'{n}: {g}% of the inside is see-through where the PNG is solid (seams; rebuild)')
    return out


def cmd_check(args):
    problems = []
    plan = read_plan()
    names = json.load(open(MANIFEST))
    if {k: v for k, v in (plan.get('settings') or {}).items() if k not in DECISION} != {k: v for k, v in SETTINGS.items() if k not in DECISION}:
        problems.append('plan.json was built with other settings; rebuild')
    base = base_decisions()
    index = audit.bundle_index()
    import tempfile
    work = args.work or tempfile.mkdtemp(prefix='deco-pipeline-check-')
    for n in names:
        r = plan['decos'].get(n)
        if not r:
            problems.append(f'{n}: not in plan.json')
            continue
        src = src_png(n)
        if sha(src)[:16] != r.get('src_sha'):
            problems.append(f'{n}: source PNG changed since the build')
        if r.get('swf_sha'):
            swf = audit.swf_path(r['swf'], work, index)
            if sha(swf)[:16] != r['swf_sha']:
                problems.append(f'{n}: SWF changed since the build')
            hide = sorted({x for x in swfinfo.root_names(swf) if x in HIDDEN_BY_DEFAULT})
            if hide != (r.get('hidden') or []):
                problems.append(f'{n}: built with hidden {r.get("hidden") or []}, the SWF has {hide} (rebuild)')
            if hide and src == os.path.join(SRC, n + '.png'):
                problems.append(f'{n}: hides {hide} but has no sign-free source (door-signs.py)')
        b = base[n]
        if b['mode'] == 'png' and r['mode'] != 'png':
            problems.append(f'{n}: should be kept as its PNG ({b["reason"]})')
        out2 = os.path.join(OUT, n + '.webp')
        out3 = os.path.join(OUT, n + '@1.5x.webp')
        if not os.path.exists(out2):
            problems.append(f'{n}: missing {n}.webp')
        elif sha(out2)[:16] != r.get('sha2'):
            problems.append(f'{n}: {n}.webp is not the built file')
        else:
            w, h = Image.open(out2).size
            if (r.get('bleed') or [0] * 4) != (BLEEDS.get(n) or [0] * 4):
                problems.append(f'{n}: built with bleed {r.get("bleed")}, bleeds.json has {BLEEDS.get(n)} (rebuild)')
            elif [w, h] != file_size(n, r['size2'], r['size2']) or r['size2'] != png_size(src):
                problems.append(f'{n}: {n}.webp is {w}x{h}, the PNG is {r["size2"]}')
        if r.get('hires'):
            if not os.path.exists(out3):
                problems.append(f'{n}: missing {n}@1.5x.webp')
            elif sha(out3)[:16] != r.get('sha3'):
                problems.append(f'{n}: {n}@1.5x.webp is not the built file')
        elif os.path.exists(out3):
            problems.append(f'{n}: stray {n}@1.5x.webp')
    problems += seam_problems([plan['decos'][n] for n in names if n in plan['decos']])
    known = set(names)
    for f in os.listdir(OUT):
        stem = f[:-len('@1.5x.webp')] if f.endswith('@1.5x.webp') else f.rsplit('.', 1)[0]
        if f.endswith('.webp') and not f.endswith('@1.5x.webp') and '@' in f:
            continue  # sized copies made by sharp.py (its --check covers them)
        if f.endswith('.png'):
            problems.append(f'{f}: PNG in the shipped deco folder (sources live in assets-src/decos)')
        elif f.endswith('.webp') and stem not in known and not stem.startswith('gz_'):
            # gz_ files are a published zone's new art (tools/provenance/new-art.json), not the library.
            problems.append(f'{f}: not in manifest.json')
    for n in plan['decos']:
        if n not in known:
            problems.append(f'{n}: in plan.json but not in manifest.json')
    if not os.path.exists(HIRES_JS) or open(HIRES_JS).read() != js_text(plan):
        problems.append('js/deco-hires-list.js is stale (build.py --write-js)')
    if not os.path.exists(BLEED_JS) or open(BLEED_JS).read() != bleed_js_text(plan):
        problems.append('js/deco-bleed-data.js is stale (build.py --write-js)')
    if not args.work:
        shutil.rmtree(work, ignore_errors=True)
    for p in problems[:60]:
        print('  ' + p)
    s = summarize([plan['decos'][n] for n in names if n in plan['decos']])
    print(f'{len(names)} decos, {s.get("hires", 0)} with 3x; {len(problems)} problems')
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work', help='scratch dir for renders (deleted as it goes)')
    ap.add_argument('--only')
    ap.add_argument('--batch', type=int, default=60)
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--max-load', type=float, default=40)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--svgcheck', action='store_true')
    ap.add_argument('--write-js', action='store_true')
    args = ap.parse_args()
    if args.check:
        sys.exit(cmd_check(args))
    if args.write_js:
        write_js(read_plan())
        return
    if not args.work:
        ap.error('--work is required to build')
    if args.svgcheck:
        cmd_svgcheck(args)
    else:
        cmd_build(args)


if __name__ == '__main__':
    main()
