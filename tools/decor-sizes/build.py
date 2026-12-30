"""
Decor sizes (reports #2082 and #2086; ours, js/decor-sizes.js): two more sizes of Tiny Speck's own furniture art,
made the way Glitch made its own pairs, from the 3x renders already in the game (CC0).

- 9701 Small Powder Blue Shelf: the Powder Blue Shelf (furniture_shelf 489) two thirds as long, as Glitch's Small
  shelves are beside their shelves (Small Basic Wooden 151 px against Basic Wooden 225). The plank's plain middle
  is taken out and its two ends joined with a short blend, so the ends, the plank's depth and the plat things
  stand on stay exactly the Powder Blue Shelf's.
- 9702 Potpourri Pillar (Back): the Potpourri Pillar (furniture_roomdeco 435) at 0.8 of its size, as Majestic
  Pillar (Back) (619, 367 px tall) is to Majestic Pillar (Front) (311, 460 px): the same pillar further back.

  uv run --with pillow --with numpy python tools/decor-sizes/build.py          writes both webps (needs cwebp)
  uv run --with pillow --with numpy python tools/decor-sizes/build.py --check  only checks they match
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

PUB = Path(__file__).resolve().parents[2] / 'public' / 'assets' / 'sprites' / 'furniture' / 'upgrades'
SMALL_SHELF_W = 151 * 3  # Glitch's Small shelves are 151 px wide (98, 99, 102).
SHELF_KEEP_LEFT = 200    # 3x px kept from the left end; the rest comes from the right end.
BLEND = 24               # 3x px the two ends are blended over.
BACK_SCALE = 0.8         # Majestic Pillar (Back) 367 / (Front) 460.


def small_shelf():
    src = np.asarray(Image.open(PUB / 'furniture_shelf' / '489@3x.webp').convert('RGBA')).astype(np.float64)
    h, w, _ = src.shape
    cut = w - SMALL_SHELF_W
    left = src[:, :SHELF_KEEP_LEFT + BLEND]
    right = src[:, SHELF_KEEP_LEFT + cut:]
    out = np.zeros((h, SMALL_SHELF_W, 4))
    out[:, :SHELF_KEEP_LEFT] = left[:, :SHELF_KEEP_LEFT]
    out[:, SHELF_KEEP_LEFT + BLEND:] = right[:, BLEND:]
    t = np.linspace(0, 1, BLEND)[None, :, None]
    out[:, SHELF_KEEP_LEFT:SHELF_KEEP_LEFT + BLEND] = left[:, SHELF_KEEP_LEFT:] * (1 - t) + right[:, :BLEND] * t
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'RGBA')


def back_pillar():
    src = Image.open(PUB / 'furniture_roomdeco' / '435@3x.webp').convert('RGBA')
    w, h = src.size
    # Pillow resizes RGBA premultiplied, so the soft edges keep their colour.
    return src.resize((round(w * BACK_SCALE / 3) * 3, round(h * BACK_SCALE / 3) * 3), Image.LANCZOS, reducing_gap=None)


def encode(img, dst):
    """cwebp with the settings tools/furniture-upgrades/render.py gives every style's art."""
    with tempfile.NamedTemporaryFile(suffix='.png') as tmp:
        img.save(tmp.name)
        subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                        '-alpha_q', '100', '-alpha_filter', 'best', tmp.name, '-o', str(dst)], check=True)


def main():
    check = '--check' in sys.argv
    jobs = [(PUB / 'furniture_shelf' / '9701@3x.webp', small_shelf()), (PUB / 'furniture_roomdeco' / '9702@3x.webp', back_pillar())]
    bad = 0
    for path, img in jobs:
        if check:
            have = Image.open(path)
            if have.size != img.size:
                print(f'differs: {path.name} {have.size} != {img.size}')
                bad += 1
            continue
        encode(img, path)
        print(f'wrote {path.relative_to(PUB.parents[3])} {img.size[0]}x{img.size[1]} ({img.size[0] // 3}x{img.size[1] // 3} game px)')
    if check:
        print('ok' if not bad else f'{bad} differ')
        sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
