#!/usr/bin/env python3
"""
I1366: what may cover the soil of the two beds on a large Alakol estate's roof (js/roof-beds.js).

  python3 tools/roof-beds/build.py

One picture a cover and bed, cut to the shape of the soil in Tiny Speck's own drawing of the roof
(alakol_house_garden_bed, CC0), with a soft edge, so the grass edge and the paving round it stay theirs. The
shading of the soil shows through each. The covers are Tiny Speck's CC0 art too:
  meadow   the green of the bed's own grass edge, with their wildflowers (wildflowers_bunch_1-3)
  boards   their Whitewood floor, darker
  cobbles  their Greystone floor
Writes public/assets/homes/roof-beds/<cover>_<bed>@3x.webp and the tray's small pictures (swatch_<cover>.webp), and
built.json: where each bed's picture stands in the drawing, in the drawing's own px at 1x (js/roof-beds.js BEDS has the same).
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DECOS = os.path.join(ROOT, 'public/assets/decos/groddle/')
PAPER = os.path.join(ROOT, 'public/assets/homes/wallpaper/')
OUT = os.path.join(ROOT, 'public/assets/homes/roof-beds/')
SCALE = 3  # the drawing's @1.5x file is 3x of the size it stands at on the roof (1337 px wide)

bed = np.array(Image.open(DECOS + 'alakol_house_garden_bed@1.5x.webp').convert('RGBA')).astype(float)
h, w = bed.shape[:2]
K = w / 1800
r, g, b = bed[..., 0], bed[..., 1], bed[..., 2]
# The soil: its brown, inside a loose outline of each bed (the paving's gaps are brown too).
brown = (bed[..., 3] > 200) & (r > g * 1.2) & (g > b * 1.12) & (r < 130)
BEDS = {
    'roof_1': [(455, 8), (910, 8), (900, 30), (700, 140), (230, 138), (225, 112)],
    'roof_2': [(1220, 8), (1575, 8), (1400, 142), (1010, 136), (1000, 112)],
}


def soil(poly):
    area = Image.new('L', (w, h), 0)
    ImageDraw.Draw(area).polygon([(x * K, y * K) for x, y in poly], fill=255)
    m = Image.fromarray(((brown & (np.array(area) > 0)) * 255).astype('uint8'))
    for f in (ImageFilter.MaxFilter(9), ImageFilter.MinFilter(9), ImageFilter.MinFilter(3), ImageFilter.MaxFilter(5)):
        m = m.filter(f)
    return m


masks = {k: soil(p) for k, p in BEDS.items()}
both = np.maximum(*[np.array(m) for m in masks.values()])
lum = r * .3 + g * .59 + b * .11
shade = np.clip(lum / np.median(lum[both > 0]), .72, 1.35)
shade = np.array(Image.fromarray((shade * 100).astype('uint8')).filter(ImageFilter.GaussianBlur(1))).astype(float) / 100


def floor(names, rows, shear=1.72):
    """A home's floor laid flat on the roof: its strip side by side, `rows` px deep, leaning as the beds do."""
    strips = [Image.open(PAPER + n + '@3x.webp').convert('RGB') for n in names]
    row = np.concatenate([np.array(s.resize((int(s.width * rows / s.height), rows), Image.LANCZOS)).astype(float) for s in strips], 1)
    yy, xx = np.mgrid[0:h, 0:w]
    return row[np.clip(yy, 0, rows - 1) if h <= rows else yy % rows, ((xx + yy * shear) % row.shape[1]).astype(int)]


def flowers(seed=11, n=26, gap=250):
    """Where the wildflowers grow: apart from each other and clear of the soil's edge."""
    rng = np.random.default_rng(seed)
    ys, xs = np.nonzero(np.array(Image.fromarray(both).filter(ImageFilter.MinFilter(25))))
    got = []
    for _ in range(9000):
        i = rng.integers(len(ys))
        x, y = xs[i], ys[i]
        if all(((x - c) / gap) ** 2 + ((y - d) / (gap * .36)) ** 2 > 1 for c, d in got):
            got.append((x, y))
        if len(got) >= n:
            break
    return sorted(got, key=lambda q: q[1])


def meadow():
    img = Image.fromarray((np.array([104, 136, 69.]) * (1 + (shade - 1) * .75)[..., None]).clip(0, 255).astype('uint8')).convert('RGBA')
    bunch = [Image.open(DECOS + f'wildflowers_bunch_{k}@1.5x.webp').convert('RGBA') for k in (1, 2, 3)]
    for i, (x, y) in enumerate(flowers()):
        wide = 330 * (.72 + .4 * y / h)
        f = bunch[i % 3]
        f = f.resize((int(wide), max(1, int(f.height * wide / f.width))), Image.LANCZOS)
        img.alpha_composite(f, (max(0, int(x - f.width / 2)), max(0, int(y - f.height / 2))))
    return np.array(img.convert('RGB')).astype(float)


covers = {
    'meadow': meadow(),
    'boards': floor([f'whitewood_floor{s}' for s in ('', '_2', '_3', '_4')], 330) * np.array([.80, .66, .50]),
    'cobbles': floor(['greystone_floor'], 330) * np.array([1.0, .98, .93]),
}
os.makedirs(OUT, exist_ok=True)
built = {'about': 'tools/roof-beds/build.py: x and y are the top left of each picture in alakol_house_garden_bed, px at 1x.', 'size': [round(w / SCALE, 2), round(h / SCALE, 2)], 'beds': {}}
for key, m in masks.items():
    x0, y0, x1, y1 = m.getbbox()
    # Whole px at 1x, with a little room for the soft edge.
    x0, y0 = (max(0, (v - 6) // SCALE * SCALE) for v in (x0, y0))
    x1, y1 = (-(-(v + 6) // SCALE) * SCALE for v in (x1, y1))
    alpha = m.filter(ImageFilter.GaussianBlur(1.1))
    for name, tex in covers.items():
        img = Image.fromarray(tex.clip(0, 255).astype('uint8')).convert('RGBA')
        img.putalpha(alpha)
        img.crop((x0, y0, x1, y1)).save(f'{OUT}{name}_{key}@3x.webp', quality=90, method=6)
    built['beds'][key] = {'x': x0 // SCALE, 'y': y0 // SCALE, 'w': (x1 - x0) // SCALE, 'h': (y1 - y0) // SCALE}

# The tray's pictures: the same corner of the left bed in each.
base = Image.fromarray(bed.astype('uint8'))
for name in ('soil', *covers):
    img = base.copy()
    if name != 'soil':
        at = built['beds']['roof_1']
        img.alpha_composite(Image.open(f'{OUT}{name}_roof_1@3x.webp').convert('RGBA'), (at['x'] * SCALE, at['y'] * SCALE))
    sky = Image.new('RGBA', img.size, (157, 188, 204, 255))
    sky.alpha_composite(img)
    sky.crop((1010, 0, 1572, 340)).convert('RGB').resize((248, 150), Image.LANCZOS).save(f'{OUT}swatch_{name}.webp', quality=86, method=6)
with open(os.path.join(ROOT, 'tools/roof-beds/built.json'), 'w') as f:
    json.dump(built, f, indent=1)
    f.write('\n')
print(json.dumps(built['beds']))
