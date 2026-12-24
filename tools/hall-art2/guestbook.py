#!/usr/bin/env python3
"""
I414: the guestbook on its stand (assets/sprites/made/group-hall/hall_guestbook.webp and @3x), made from two
pictures the game has: the Hall Lectern (hall_furniture_lectern@3x, without its gavel) and the open book of
the Library's sign (library_sign@3x), laid on the lectern's sloping top. Both CC0 1.0 (tools/hall-art2).

  python3 tools/hall-art2/guestbook.py [out dir]
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parents[2] / 'public/assets/sprites/made/group-hall'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
SS = 4  # drawn this many times over, then scaled down

# The open book in the sign's picture: its cover board, clear of the chains it hangs from.
BOOK = [(47, 168), (58, 160), (100, 154), (140, 154), (168, 162), (186, 178), (204, 162), (236, 153), (272, 153), (310, 160), (321, 172), (329, 304), (322, 322), (240, 320), (204, 326), (192, 330), (178, 330), (164, 326), (60, 328), (42, 322), (38, 308)]
BOOK_BOX = (38, 153, 330, 330)
# Where it lies on the top: back left, back right, front right, front left.
LIES = [(66, 8), (221, 10), (178, 86), (14, 68)]


def coeffs(dst, src):
    """The eight numbers of PIL's PERSPECTIVE taking dst points back to src points."""
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y, v])
    n = 8
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(m[r][i]))
        m[i], m[p] = m[p], m[i]
        m[i] = [a / m[i][i] for a in m[i]]
        for r in range(n):
            if r != i:
                m[r] = [a - m[r][i] * b for a, b in zip(m[r], m[i])]
    return [row[n] for row in m]


stand = Image.open(HERE / 'hall_furniture_lectern@3x.webp').convert('RGBA')
sign = Image.open(HERE / 'library_sign@3x.webp').convert('RGBA')

# Off with the gavel: plain wood over the sloping top (a strip of it, stretched), nothing over its back edge.
def poly(points):
    m = Image.new('L', (stand.width * SS, stand.height * SS), 0)
    ImageDraw.Draw(m).polygon([(x * SS, y * SS) for x, y in points], fill=255)
    return m.resize(stand.size, Image.LANCZOS)


gavel = Image.new('L', stand.size, 0)
ImageDraw.Draw(gavel).rectangle((78, 0, 196, 74), fill=255)
wood = stand.crop((28, 62, 74, 70)).resize(stand.size, Image.LANCZOS)
stand.paste(wood, (0, 0), ImageChops.multiply(poly([(59, 8), (240, 10), (184, 95), (4, 76)]), gavel.filter(ImageFilter.GaussianBlur(3))))
stand.putalpha(ImageChops.multiply(stand.getchannel('A'), ImageChops.invert(poly([(0, -9), (240, -9), (240, 9), (59, 7), (0, 7)]))))

mask = Image.new('L', sign.size, 0)
ImageDraw.Draw(mask).polygon(BOOK, fill=255)
book = sign.copy()
book.putalpha(ImageChops.multiply(sign.getchannel('A'), mask))
x0, y0, x1, y1 = BOOK_BOX
big = (stand.width * SS, stand.height * SS)
lies = [(x * SS, y * SS) for x, y in LIES]
laid = book.transform(big, Image.PERSPECTIVE, coeffs(lies, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]), Image.BICUBIC).resize(stand.size, Image.LANCZOS)

shade = Image.new('RGBA', stand.size, (52, 32, 14, 0))
shade.putalpha(ImageChops.offset(laid.getchannel('A'), 2, 5).filter(ImageFilter.GaussianBlur(3)).point(lambda a: a * 2 // 5))
shade.putalpha(ImageChops.multiply(shade.getchannel('A'), stand.getchannel('A')))
out = Image.alpha_composite(Image.alpha_composite(stand, shade), laid)
out.save(OUT / 'hall_guestbook@3x.webp', quality=92, method=6)
out.resize((out.width // 3, out.height // 3), Image.LANCZOS).save(OUT / 'hall_guestbook.webp', quality=94, method=6)
