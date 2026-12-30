"""
The greenhouse ceiling over a side wall (report #2087; ours, js/home-wallpaper.js GREENHOUSE_CEILING_SIDE).

Tiny Speck's Test Greenhouse Ceiling (assets/homes/wallpaper/test_greenhouse_ceiling, CC0) has a wooden beam
along its bottom edge, where it meets the back wall. Tiled on past a room's corner over a side wall, that beam ran
on straight while the side wall's top rail climbed away from it, and a wedge of beam stuck out past the corner.
This piece is the same ceiling tile with the beam's band (the bottom 18 of its 63 px) left open, so over a side
wall the glass goes down to the side wall's own top rail and the beam stops at the corner.

  uv run --with pillow --with numpy python tools/greenhouse-ceiling-side/build.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

PUB = Path(__file__).resolve().parents[2] / 'public' / 'assets' / 'homes'
SRC = PUB / 'wallpaper' / 'test_greenhouse_ceiling@{}x.webp'
DST = PUB / 'greenhouse' / 'test_greenhouse_ceiling_side@{}x.webp'
BEAM_TOP = 45  # game px down the 63 px tile where the beam begins (its top edge is at 45.5 to 45.7)


def main():
    for zoom in (2, 3):
        img = np.array(Image.open(str(SRC).format(zoom)).convert('RGBA'))
        img[BEAM_TOP * zoom:, :, 3] = 0
        out = Image.fromarray(img, 'RGBA')
        dst = Path(str(DST).format(zoom))
        out.save(dst, 'WEBP', quality=90, method=6, exact=False)
        print(f'wrote {dst.relative_to(PUB.parents[1])} {out.size[0]}x{out.size[1]}')


if __name__ == '__main__':
    main()
