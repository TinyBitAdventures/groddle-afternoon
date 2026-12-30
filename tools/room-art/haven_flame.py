"""Winter Haven's flames (I1055): the flame of Tiny Speck's own campfire (juju_grandma_campfire_01a_al1, CC0), its logs and glow
taken away, as one row of frames. The recording's fire (WlAMZpSGPgQ, 1:51 to 1:52, reference only) is several of these side by side.

    uv run --python 3.11 --with numpy --with pillow --with scipy python tools/room-art/haven_flame.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2] / 'public/assets'
SRC = 'juju_grandma_campfire_01a_al1'
meta = json.loads((ROOT / f'decos/animated/{SRC}.json').read_text())
strip = meta['strips'][0]
sheet = Image.open(ROOT / 'decos/animated' / strip['file']).convert('RGBA')
frames = []
for x, y, w, h, ox, oy in strip['rects']:
    full = Image.new('RGBA', tuple(round(v * strip['res']) for v in meta['size']))
    full.paste(sheet.crop((x, y, x + w, y + h)), (ox, oy))
    a = np.asarray(full).astype(float)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    # The flame is bright yellow and orange and solid; the logs are dull and dark, the glow is thin.
    flame = np.clip((r - 185) / 30, 0, 1) * np.clip((r - b - 40) / 40, 0, 1) * np.clip((al - 150) / 80, 0, 1)
    lab, n = ndimage.label(flame > 0.4)
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 12])
    solid = ndimage.binary_fill_holes(keep)
    soft = np.maximum(flame * ndimage.binary_dilation(keep), solid.astype(float))
    a[..., 3] = al * soft
    frames.append(a.astype(np.uint8))
stack = np.stack(frames)
ys, xs = np.where(stack[..., 3].max(0) > 30)
x0, x1, y0, y1 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3
cut = stack[:, max(0, y0):y1, max(0, x0):x1]
SIZE = (108, 178)  # drawn at about 63 wide, so sharp on any screen
row = np.concatenate([np.asarray(Image.fromarray(f).resize(SIZE, Image.LANCZOS)) for f in cut], 1)
out = ROOT / 'sprites/quest-rooms/winter_haven/flame.webp'
Image.fromarray(row).save(out, quality=90, method=6)
print(len(frames), 'frames', *SIZE, out.stat().st_size, 'bytes')
