#!/usr/bin/env python3
"""
The group halls' buildings and identity art (ours), cut from Grok Bot's 2026-12-08 drops: job 13
(research/art-briefs/hall-buildings-2026-12-08/drop/: A the Forest shack, B the Forest clubhouse, C the
Forest mansion, D the three build stages; its E, the thought icon, is not used: job 22 redrew it, see icons()) and job 14
(research/art-briefs/hall-identity-2026-12-08/drop/: A the shrine dais, B the vault closed and open, C the
ID card frame, D three crest shields, E twelve crest symbols, F the mascot in three poses), job 19
(research/art-briefs/hall-shrine-arch-2026-12-08/drop/: A the dais again, with a taller, narrower arch, in place of
job 14's A), job 15
(research/art-briefs/hall-forest-frame-stage-2026-12-08/drop/: A the Forest build's stage 3 as a timber
frame, in place of job 13's D3) and job 17 (research/art-briefs/hall-meadow-buildings-2026-12-08/drop/: A the
Meadow shack, B the Meadow clubhouse, C the Meadow mansion, D the Meadow's three build stages). Each drop's
model.txt says how it was made; tools/provenance/made-sprites.json lists every file this writes.

As tools/hall-art/build.py (job 12): alpha under 40 is the drop's haze and goes to 0 before anything is
cut; alpha from 249 up is made opaque (GPT Image stops at 254). A picture's pieces are split by the empty
columns (and rows) between them, trimmed to their alpha box and fitted inside their 1x box from the
brief's README, their shape kept. Pieces that swap in place (the build stages, the vault's two states,
the mascot's poses, the shields) share one scale and one canvas, standing on its bottom.

The anchors the game needs (each building's floor line and door, the dais's standing spot and arch, the
card's photo window, crest circle and plates) were measured once on the drop pictures, in their own
pixels (the SRC_* constants below), and are written into built.json in 1x px from each piece's
top-left.

Job 15's frame and job 17's stages keep job 13's stage canvas (416 x 360, standing on its bottom): the frame
is scaled so its dug-earth patch is as wide as stage 2's (so the build never grows or shrinks between
stages), the Meadow's three share one scale, the largest that fits all three in the canvas. Job 17's
buildings are cut as job 13's (fitted in the placeholder's box), their anchors measured the same way, on the
same features (the door's arch or frame, the porch step, the floor line), so a Meadow building stands, opens
and carries its signs where the Forest one does.

Two pieces do not fit their brief's box as drawn (built.json notes): the dais (job 19's, the taller arch
redrawn from job 14 A) is the brief's 460 tall but 318 wide, not 340, as the drop is narrower than asked; the
vault's open door swings out past the closed safe's side, so both states share the wider canvas.

  python3.11 -I tools/hall-art2/build.py            write the files and built.json
  python3.11 -I tools/hall-art2/build.py --check    exit 1 when a file or an input changed

GRODDLE_ART_BRIEFS overrides the briefs folder (default ~/Documents/glitch-audit/research/art-briefs).
Needs numpy and Pillow (python3.11 has them where python3 does not).
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PUB = os.path.join(ROOT, 'public')
BRIEFS = os.environ.get('GRODDLE_ART_BRIEFS') or os.path.expanduser('~/Documents/glitch-audit/research/art-briefs')
J13 = os.path.join(BRIEFS, 'hall-buildings-2026-12-08', 'drop')
J14 = os.path.join(BRIEFS, 'hall-identity-2026-12-08', 'drop')
J15 = os.path.join(BRIEFS, 'hall-forest-frame-stage-2026-12-08', 'drop')
J17 = os.path.join(BRIEFS, 'hall-meadow-buildings-2026-12-08', 'drop')
J18 = os.path.join(BRIEFS, 'hall-id-card-2026-12-08', 'drop')
J19 = os.path.join(BRIEFS, 'hall-shrine-arch-2026-12-08', 'drop')
J22 = os.path.join(BRIEFS, 'hall-icons-redraw-2026-12-08', 'drop')
OUT = 'assets/sprites/made/group-hall'
BUILT = os.path.join(HERE, 'built.json')
DROPS = {
    'j13/A-shack.png': (J13, 'A-shack.png'), 'j13/B-clubhouse.png': (J13, 'B-clubhouse.png'),
    'j13/C-mansion.png': (J13, 'C-mansion.png'), 'j13/D-stages.png': (J13, 'D-stages.png'),
    'j19/A-shrine-dais.png': (J19, 'A-shrine-dais.png'), 'j14/B-vault.png': (J14, 'B-vault.png'),
    'j18/A-id-card.png': (J18, 'A-id-card.png'), 'j14/D-shields.png': (J14, 'D-shields.png'),
    'j14/E-symbols.png': (J14, 'E-symbols.png'), 'j14/F-mascot.png': (J14, 'F-mascot.png'),
    'j15/A-stage3-frame.png': (J15, 'A-stage3-frame.png'),
    'j17/A-shack.png': (J17, 'A-shack.png'), 'j17/B-clubhouse.png': (J17, 'B-clubhouse.png'),
    'j17/C-mansion.png': (J17, 'C-mansion.png'), 'j17/D-stages.png': (J17, 'D-stages.png'),
    'j22/A-orb.png': (J22, 'A-orb.png'), 'j22/B-dome.png': (J22, 'B-dome.png'),
}

HAZE = 40
OPAQUE = 249
GAP = 20  # empty columns (or rows) at least this wide part two pieces

# Job 13 A, B, C: the 1x box (the Tiny Speck placeholder's placed size) and, in the drop's own px, the
# floor line (where the building meets the walk: the stone base's front for the shack and the
# clubhouse, whose porch step hangs below it; the foot of the steps and the fern bed for the mansion)
# and the door (its middle, the top of its frame, its foot), from luminance and alpha scans.
BUILDINGS = {
    'shack': dict(drop='j13/A-shack.png', box=(667, 351), floor=2165, door=(1360, 1319, 2165), board=1150, plaque=(1700, 1700)),
    'clubhouse': dict(drop='j13/B-clubhouse.png', box=(655, 498), floor=2240, door=(1400, 1500, 2142), board=1150, plaque=(1770, 1780)),
    'mansion': dict(drop='j13/C-mansion.png', box=(734, 700), floor=2770, door=(1188, 1958, 2511), board=1966, plaque=(1500, 2150)),
}
# Job 17 A, B, C: the Meadow set, in the same boxes, measured on the same features as the Forest set's:
# the door's middle and the top of its arch or frame (the arch's outer top on the shack, the frame's top
# on the clubhouse and the mansion), the door's foot (the shack's sill, the top of the porch step and of
# the mansion's steps), the floor line the same height under the door's foot as the Forest's, the board's
# top on the same beam, the plaque at the same place beside the door. `plank`: the shack's blank board
# over its door, where the lot writes the group's name (x0, y0, x1, y1 in the drop's px).
MEADOW = {
    'shack': dict(drop='j17/A-shack.png', box=(667, 351), floor=2151, door=(1365, 1281, 2151), board=1128, plaque=(1705, 1686),
                  plank=(855, 964, 1831, 1278)),
    'clubhouse': dict(drop='j17/B-clubhouse.png', box=(655, 498), floor=2235, door=(1363, 1467, 2125), board=1150, plaque=(1737, 1755)),
    'mansion': dict(drop='j17/C-mansion.png', box=(734, 700), floor=2690, door=(1279, 1864, 2400), board=1872, plaque=(1600, 2050)),
}
STAGE_BOX = (440, 360)
STAGE_CANVAS = (416, 360)  # job 13's three at their one scale: every set of stages is drawn on this canvas
PATCH_ROWS = 0.12          # the bottom of a stage's piece, where its dug-earth patch is widest
ICON_BOX = (40, 40)

# Job 14, and job 19's dais (hall-shrine-arch-2026-12-08: job 14 A redrawn with a taller, narrower arch).
SHRINE = (151, 188)   # a Tiny Speck shrine frame at 1x (js/shrine-variants.js plain)
# Measured on job 19's drop by alpha and colour scans: stand_y, where a shrine's feet go (the platform's top
# face, 0.73 of the way from its back edge, 2504, to its front, 2795, as on job 14's); arch_y, the arch's
# underside over the middle; post_inner, the posts' inner edges (the first and last clear columns between
# them); medallion, the gold ring's box.
SRC_DAIS = dict(stand_y=2716, arch_y=650, post_inner=(738, 1740), medallion=(999, 87, 1480, 575))
# The brief's height at the shrine's scale (about 340 x 460). The drop came out 0.69 wide to tall where the
# brief asked about 0.74, so the height is kept and the width follows the drawing (318): no stretch. At that
# scale the posts' inner edges stand 15 px off the urn's rim (117 wide) and the arch clears the shrine's top
# by 114 px.
DAIS_H = 460
VAULT_BOX = (150, 150)
# Job 18 (hall-id-card-2026-12-08, replacing job 14 C's 1.4 : 1 card): the card's own bounds are 3103 x 1909
# (1.625 : 1), so a 220 px tall card is 358 wide. Measured on the drop by luminance scans (the frames' dark
# rings against the cream): the photo window's face under the clip, the crest circle's inside (centre, r),
# the two plates' faces between their studded end caps, the blank strip under the plates left of the stamp
# (member since), and the leaf stamp's ring.
CARD_BOX = (360, 220)
SRC_CARD = dict(photo=(680, 518, 1522, 1562), crest=(2392, 648, 278), plates=[(1720, 1008, 3172, 1194), (1720, 1284, 3172, 1470)],
                since=(1700, 1520, 2780, 1760), stamp=(2832, 1470, 3204, 1878))
SHIELD_BOX = (64, 72)
SHIELDS = ('heater', 'round', 'banner')       # D1 shield, D2 scalloped badge, D3 pennant: js/hall-extras.js CREST_SHAPES
SYMBOL_BOX = (40, 40)
SYMBOLS = ('leaf', 'pickaxe', 'book', 'teapot', 'star', 'mushroom', 'fish', 'hammer', 'note', 'butterfly', 'cog', 'heart')
MASCOT_BOX = (60, 70)
POSES = ('idle', 'wave', 'asleep')


def sha(b):
    return hashlib.sha256(b).hexdigest()


def load(key):
    d, f = DROPS[key]
    im = np.array(Image.open(os.path.join(d, f)).convert('RGBA'))
    a = im[:, :, 3]
    im[a < HAZE] = 0
    a[a >= OPAQUE] = 255
    return im


def runs(mask, gap=GAP, min_len=40):
    """Stretches of True in a 1-d mask, joined over gaps shorter than `gap`: [(start, end)] inclusive."""
    idx = np.nonzero(mask)[0]
    if not len(idx):
        return []
    out, s, p = [], idx[0], idx[0]
    for i in idx[1:]:
        if i - p > gap:
            out.append((s, p))
            s = i
        p = i
    out.append((s, p))
    return [r for r in out if r[1] - r[0] + 1 >= min_len]


def split_cols(im, n):
    a = im[:, :, 3] > 0
    r = runs(a.any(0))
    assert len(r) == n, (n, r)
    return [(x0, x1) for x0, x1 in r]


def crop(im, x0, y0, x1, y1):
    """The piece in [x0..x1] x [y0..y1] trimmed to its alpha box: (Image, origin)."""
    sub = im[y0:y1 + 1, x0:x1 + 1].copy()
    img = Image.fromarray(sub)
    b = img.getbbox()
    return img.crop(b), (x0 + b[0], y0 + b[1])


def col_pieces(im, n):
    h = im.shape[0]
    return [crop(im, x0, 0, x1, h - 1) for x0, x1 in split_cols(im, n)]


def fit_scale(box, w, h):
    return min(box[0] / w, box[1] / h)


def resize(img, size):
    return img.resize((max(1, int(round(size[0]))), max(1, int(round(size[1])))), Image.LANCZOS)


def scaled(img, k, n=1):
    return resize(img, (img.width * k * n, img.height * k * n))


def to1x(rect, origin, k):
    x0, y0, x1, y1 = rect
    ox, oy = origin
    return [int(round((x0 - ox) * k)), int(round((y0 - oy) * k)), int(round((x1 + 1 - x0) * k)), int(round((y1 + 1 - y0) * k))]


def canvas_set(pieces, k, scales, align='bottom-centre'):
    """Pieces at one scale k on one canvas (the largest), each standing on its bottom, centred (or
    left-aligned): {scale: [Image]}, the canvas's 1x size and each piece's 1x offset."""
    w1 = max(int(round(p.width * k)) for p in pieces)
    h1 = max(int(round(p.height * k)) for p in pieces)
    out = {n: [] for n in scales}
    offs = []
    for p in pieces:
        pw, ph = int(round(p.width * k)), int(round(p.height * k))
        ox = 0 if align == 'bottom-left' else (w1 - pw) // 2
        offs.append([ox, h1 - ph])
        for n in scales:
            c = Image.new('RGBA', (w1 * n, h1 * n), (0, 0, 0, 0))
            c.paste(resize(p, (pw * n, ph * n)), (ox * n, (h1 - ph) * n))
            out[n].append(c)
    return out, (w1, h1), offs


# ---------------------------------------------------------------- job 13

def buildings(table=None, art='forest'):
    out = {}
    for name, b in (table or BUILDINGS).items():
        im = load(b['drop'])
        img, origin = crop(im, 0, 0, im.shape[1] - 1, im.shape[0] - 1)
        k = fit_scale(b['box'], img.width, img.height)
        w1, h1 = int(round(img.width * k)), int(round(img.height * k))
        ox, oy = origin
        dx, dtop, dfoot = b['door']
        anchors = {
            'foot': int(round((oy + img.height - 1 - b['floor']) * k)),
            'door': {'dx': int(round((dx - ox) * k - w1 / 2)), 'top': int(round((oy + img.height - dtop) * k)), 'foot': int(round((oy + img.height - dfoot) * k))},
            'boardTop': int(round((oy + img.height - b['board']) * k)),
            'plaque': {'dx': int(round((b['plaque'][0] - dx) * k)), 'h': int(round((oy + img.height - b['plaque'][1]) * k))},
            'note': 'foot: how far above the art\'s bottom its floor line is; door: its middle from the art\'s middle (dx), '
                    'the top of its frame and its foot above the art\'s bottom; boardTop: where the name board\'s top hangs, '
                    'above the art\'s bottom; plaque: the members-only plaque\'s nail, from the door\'s middle (dx) and above the bottom (h)'
                    + ('; plank: the blank board over the door the lot letters the group\'s name on, [x, y, w, h] from the art\'s top-left' if b.get('plank') else ''),
        }
        if b.get('plank'):
            anchors['plank'] = to1x(b['plank'], origin, k)
        out[f'hall_{art}_{name}'] = ({2: resize(img, (w1 * 2, h1 * 2))}, (w1, h1), anchors)
    return out


def meadow_buildings():
    return buildings(MEADOW, 'meadow')


def patch_span(img):
    """A stage piece's dug-earth patch: the columns its bottom rows reach, (x0, x1) inclusive."""
    a = np.asarray(img)[:, :, 3] > 0
    band = a[int(a.shape[0] * (1 - PATCH_ROWS)):]
    cols = np.nonzero(band.any(0))[0]
    return int(cols.min()), int(cols.max())


def on_canvas(img, k, size=STAGE_CANVAS):
    """One piece at scale k on the stage canvas, standing on its bottom, centred: ({1, 3: Image}, [ox, oy, w, h])."""
    pw, ph = int(round(img.width * k)), int(round(img.height * k))
    assert pw <= size[0] and ph <= size[1], (pw, ph, size)
    ox, oy = (size[0] - pw) // 2, size[1] - ph
    out = {}
    for n in (1, 3):
        c = Image.new('RGBA', (size[0] * n, size[1] * n), (0, 0, 0, 0))
        c.paste(resize(img, (pw * n, ph * n)), (ox * n, oy * n))
        out[n] = c
    return out, [ox, oy, pw, ph]


def stages():
    """The Forest stages: job 13's D1 and D2 as cut before, and job 15's timber frame as stage 3, its
    patch as wide as D2's at their scale."""
    im = load('j13/D-stages.png')
    parts = col_pieces(im, 3)
    imgs = [p for p, _ in parts]
    k = min(fit_scale(STAGE_BOX, p.width, p.height) for p in imgs)
    sets, size, offs = canvas_set(imgs, k, (1, 3))
    assert list(size) == list(STAGE_CANVAS), size
    out = {f'hall_build_stage_{i + 1}': ({1: sets[1][i], 3: sets[3][i]}, size, {'piece': offs[i] + [int(round(imgs[i].width * k)), int(round(imgs[i].height * k))]})
           for i in range(2)}
    f = load('j15/A-stage3-frame.png')
    frame, _ = crop(f, 0, 0, f.shape[1] - 1, f.shape[0] - 1)
    d2 = patch_span(imgs[1])
    fp = patch_span(frame)
    k15 = k * (d2[1] - d2[0] + 1) / (fp[1] - fp[0] + 1)
    files, piece = on_canvas(frame, k15)
    out['hall_build_stage_3'] = (files, size, {'piece': piece, 'note': 'job 15 A (the timber frame), its dug-earth patch as wide as stage 2\'s'})
    return out


def meadow_stages():
    """The Meadow stages (job 17 D): three at one scale, the largest that fits all three on the stage canvas."""
    im = load('j17/D-stages.png')
    imgs = [p for p, _ in col_pieces(im, 3)]
    k = min(fit_scale(STAGE_CANVAS, p.width, p.height) for p in imgs)
    out = {}
    for i, img in enumerate(imgs):
        files, piece = on_canvas(img, k)
        out[f'hall_meadow_stage_{i + 1}'] = (files, STAGE_CANVAS, {'piece': piece})
    return out


# The thought icon's two choices, job 22 (research/art-briefs/hall-icons-redraw-2026-12-08/drop/: A the orb,
# B the domed hall), redrawn from CC0 references only (Austin 2026-12-08: job 13's E took a 2011 video frame
# as a reference, so it never shipped; Tiny Speck's blue_bubble icon and Community Machine Room hut stood in
# until this redraw). Each is trimmed to its alpha box and fitted, its shape kept, centred in the box.
ICONS = {'orb': 'j22/A-orb.png', 'dome': 'j22/B-dome.png'}


def icons():
    out = {}
    for name, key in ICONS.items():
        im = load(key)
        img, _ = crop(im, 0, 0, im.shape[1] - 1, im.shape[0] - 1)
        k = fit_scale(ICON_BOX, img.width, img.height)
        pw, ph = int(round(img.width * k)), int(round(img.height * k))
        c = {}
        for n in (1, 3):
            cv = Image.new('RGBA', (ICON_BOX[0] * n, ICON_BOX[1] * n), (0, 0, 0, 0))
            cv.paste(resize(img, (pw * n, ph * n)), ((ICON_BOX[0] - pw) // 2 * n, (ICON_BOX[1] - ph) // 2 * n))
            c[n] = cv
        out[f'hall_icon_{name}'] = (c, ICON_BOX, {'piece': [(ICON_BOX[0] - pw) // 2, (ICON_BOX[1] - ph) // 2, pw, ph]})
    return out


# ---------------------------------------------------------------- job 14

def dais():
    im = load('j19/A-shrine-dais.png')
    img, origin = crop(im, 0, 0, im.shape[1] - 1, im.shape[0] - 1)
    d = SRC_DAIS
    k = DAIS_H / img.height
    w1, h1 = int(round(img.width * k)), int(round(img.height * k))
    ox, oy = origin
    anchors = {
        'stand': [int(round(((d['post_inner'][0] + d['post_inner'][1]) / 2 - ox) * k)), int(round((d['stand_y'] - oy) * k))],
        'opening': to1x((d['post_inner'][0], d['arch_y'], d['post_inner'][1], d['stand_y']), origin, k),
        'medallion': to1x(d['medallion'], origin, k),
        'shrine': list(SHRINE),
        'note': 'job 19: stand: where a shrine\'s feet go (x, y from the top-left); opening: the arch\'s clear space over it; medallion: the '
                'empty round plate at the top (the crest goes there). 460 tall at the shrine\'s scale as the brief asked; the drop is 0.69 '
                'wide to tall (the brief about 0.74), so it is 318 wide, not 340, unstretched',
    }
    return {'hall_shrine_dais': ({1: resize(img, (w1, h1)), 3: resize(img, (w1 * 3, h1 * 3))}, (w1, h1), anchors)}


def vault():
    im = load('j14/B-vault.png')
    parts = col_pieces(im, 2)
    imgs = [p for p, _ in parts]
    k = min(fit_scale(VAULT_BOX, p.width, p.height) for p in imgs)
    sets, size, offs = canvas_set(imgs, k, (1, 3), align='bottom-left')
    return {f'hall_vault_{s}': ({1: sets[1][i], 3: sets[3][i]}, size, {'note': 'the closed and the open vault share one canvas, the safe on its left'})
            for i, s in enumerate(('closed', 'open'))}


def card():
    im = load('j18/A-id-card.png')
    img, origin = crop(im, 0, 0, im.shape[1] - 1, im.shape[0] - 1)
    k = fit_scale(CARD_BOX, img.width, img.height)
    w1, h1 = int(round(img.width * k)), int(round(img.height * k))
    c = SRC_CARD
    cx, cy, r = c['crest']
    anchors = {
        'photo': to1x(c['photo'], origin, k),
        'crest': to1x((cx - r, cy - r, cx + r, cy + r), origin, k),
        'plates': [to1x(p, origin, k) for p in c['plates']],
        'since': to1x(c['since'], origin, k),
        'stamp': to1x(c['stamp'], origin, k),
        'note': 'job 18: photo: the empty window under the clip; crest: the empty circle\'s inside; plates: the two blank plates\' faces; '
                'since: the blank strip under the plates, left of the stamp; stamp: the leaf stamp (all [x, y, w, h] from the card\'s top-left)',
    }
    return {'hall_id_card': ({1: resize(img, (w1, h1)), 3: resize(img, (w1 * 3, h1 * 3))}, (w1, h1), anchors)}


def split_tone(img):
    """A shield's face (the pale middle) and rim (the darker edge) as two white-ish layers whose
    alpha splits each pixel between them by its lightness, so the game tints each in its own colour."""
    a = np.asarray(img).astype(np.float32)
    rgb, al = a[:, :, :3], a[:, :, 3]
    lum = rgb.mean(2)
    solid = al > 200
    face_l = np.percentile(lum[solid], 75)
    rim_l = np.percentile(lum[solid], 8)
    w = np.clip((face_l - 12 - lum) / max(1.0, face_l - 12 - rim_l), 0, 1)  # 1 rim, 0 face
    layers = {}
    for name, part in (('face', 1 - w), ('rim', w)):
        ref = face_l if name == 'face' else rim_l
        light = np.clip(rgb / max(ref, 1.0) * 235.0, 0, 255)
        out = np.dstack([light, (al * part)]).astype(np.uint8)
        layers[name] = Image.fromarray(out, 'RGBA')
    return layers


def shields():
    im = load('j14/D-shields.png')
    imgs = [p for p, _ in col_pieces(im, 3)]
    k = min(fit_scale(SHIELD_BOX, p.width, p.height) for p in imgs)
    out = {}
    for name, img in zip(SHIELDS, imgs):
        pw, ph = int(round(img.width * k)), int(round(img.height * k))
        ox, oy = (SHIELD_BOX[0] - pw) // 2, (SHIELD_BOX[1] - ph) // 2
        for part, layer in split_tone(img).items():
            imgs_n = {}
            for n in (1, 3):
                c = Image.new('RGBA', (SHIELD_BOX[0] * n, SHIELD_BOX[1] * n), (0, 0, 0, 0))
                c.paste(resize(layer, (pw * n, ph * n)), (ox * n, oy * n))
                imgs_n[n] = c
            out[f'crest_{name}_{part}'] = (imgs_n, SHIELD_BOX, {'piece': [ox, oy, pw, ph]})
    return out


def symbols():
    im = load('j14/E-symbols.png')
    a = im[:, :, 3] > 0
    rows = runs(a.any(1))
    assert len(rows) == 3, rows
    cells = []
    for y0, y1 in rows:
        band = a[y0:y1 + 1]
        cols = runs(band.any(0))
        assert len(cols) == 4, (y0, cols)
        for x0, x1 in cols:
            cells.append(crop(im, x0, y0, x1, y1)[0])
    out = {}
    for name, img in zip(SYMBOLS, cells):
        k = fit_scale(SYMBOL_BOX, img.width, img.height)
        pw, ph = int(round(img.width * k)), int(round(img.height * k))
        c = {}
        for n in (1, 3):
            cv = Image.new('RGBA', (SYMBOL_BOX[0] * n, SYMBOL_BOX[1] * n), (0, 0, 0, 0))
            cv.paste(resize(img, (pw * n, ph * n)), ((SYMBOL_BOX[0] - pw) // 2 * n, (SYMBOL_BOX[1] - ph) // 2 * n))
            c[n] = cv
        out[f'crest_symbol_{name}'] = (c, SYMBOL_BOX, {})
    return out


def mascot():
    im = load('j14/F-mascot.png')
    imgs = [p for p, _ in col_pieces(im, 3)]
    # The standing pose fills the box; the curled-up sleeper is wider than it, at the same scale.
    k = fit_scale(MASCOT_BOX, imgs[0].width, imgs[0].height)
    sets, size, offs = canvas_set(imgs, k, (1, 3))
    return {f'hall_mascot_{p}': ({1: sets[1][i], 3: sets[3][i]}, size, {}) for i, p in enumerate(POSES)}


def webp(img):
    buf = io.BytesIO()
    img.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=False)
    return buf.getvalue()


def build():
    pieces = {}
    for f in (buildings, meadow_buildings, stages, meadow_stages, icons, dais, vault, card, shields, symbols, mascot):
        pieces.update(f())
    files, meta = {}, {}
    for name, (imgs, size1, anchors) in sorted(pieces.items()):
        rels = []
        for scale, img in sorted(imgs.items()):
            rel = f'{OUT}/{name}.webp' if scale == 1 else f'{OUT}/{name}@{scale}x.webp'
            files[rel] = (webp(img), img.size)
            rels.append(rel)
        meta[name] = {'size': list(size1), 'files': rels, 'anchors': anchors}
    return files, meta


def inputs():
    out = {}
    for key, (d, f) in sorted(DROPS.items()):
        with open(os.path.join(d, f), 'rb') as fh:
            out[key] = sha(fh.read())
    with open(__file__, 'rb') as fh:
        out['tool'] = sha(fh.read())
    return out


def main():
    if '--check' in sys.argv:
        try:
            built = json.load(open(BUILT))
        except FileNotFoundError:
            print('hall-art2: built.json missing')
            return 1
        bad = [rel for rel, row in built['files'].items()
               if not os.path.exists(os.path.join(PUB, rel)) or sha(open(os.path.join(PUB, rel), 'rb').read()) != row['sha256']]
        if all(os.path.isdir(d) for d in (J13, J14, J15, J17, J18, J19, J22)):
            bad += [f'input {k}' for k, v in inputs().items() if built['inputs'].get(k) != v]
        else:
            print('hall-art2: drop folders not here; checked the files only')
        if bad:
            print('hall-art2: out of date:', ', '.join(bad))
            return 1
        print(f'hall-art2: {len(built["files"])} files up to date')
        return 0
    files, meta = build()
    os.makedirs(os.path.join(PUB, OUT), exist_ok=True)
    for rel, (b, _) in files.items():
        with open(os.path.join(PUB, rel), 'wb') as fh:
            fh.write(b)
    with open(BUILT, 'w') as fh:
        json.dump({
            'about': 'Written by tools/hall-art2/build.py. Do not edit: rerun it. inputs: the drop pictures and the tool; files: each '
                     'output, its size in px and sha256; pieces: each piece\'s 1x size, its files and the anchors the game needs, in '
                     '1x px ([x, y, w, h] for rects).',
            'inputs': inputs(),
            'files': {rel: {'size': list(size), 'sha256': sha(b)} for rel, (b, size) in sorted(files.items())},
            'pieces': meta,
        }, fh, indent=1)
        fh.write('\n')
    print(f'hall-art2: wrote {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
