"""Page thumbnails: small renders of big pictures for the pages that draw them small.

Encyclopedia review (2026-12-10): the achievements list drew every 180 px badge in a 48 px tile, so
a cold load fetched about 2.5 MB. The pages get smaller files of their own, made from the sharpest
file there is (the badge's page art @2x, else its 1x), at 48 and 96 px wide (one and two device px
for a 48 css px tile):

    public/assets/page-art/<path under assets/ without .webp>@<w>w.webp

tools/page-art/index.mjs reads them (loadThumbs) and the page builders put them in each picture's
width-described srcset, so a browser takes the smallest file that covers the drawn size. The game
never loads them. Lossy WebP at quality 80 with alpha, resized with Lanczos, height to the aspect.

    python3 -I tools/page-art/thumbs.py            write the missing or stale thumbnails
    python3 -I tools/page-art/thumbs.py --check    exit 1 if one is missing or the wrong size
"""
import os, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PUB = os.path.join(ROOT, 'public')
# Folder under assets/ -> the widths its pictures get.
SETS = {'badges': (48, 96)}
QUALITY = 80


def jobs():
    for folder, widths in SETS.items():
        base = os.path.join(PUB, 'assets', folder)
        for f in sorted(os.listdir(base)):
            if not f.endswith('.webp') or '@' in f:
                continue
            name = f[:-5]
            hi = os.path.join(PUB, 'assets', 'page-art', folder, f'{name}@2x.webp')
            src = hi if os.path.exists(hi) else os.path.join(base, f)
            w1, h1 = Image.open(os.path.join(base, f)).size
            for w in widths:
                if w >= w1:
                    continue
                out = os.path.join(PUB, 'assets', 'page-art', folder, f'{name}@{w}w.webp')
                yield src, out, (w, max(1, round(h1 * w / w1)))


def main():
    check = '--check' in sys.argv
    bad, wrote = [], 0
    for src, out, size in jobs():
        ok = os.path.exists(out) and Image.open(out).size == size
        if ok:
            continue
        if check:
            bad.append(os.path.relpath(out, ROOT))
            continue
        os.makedirs(os.path.dirname(out), exist_ok=True)
        Image.open(src).convert('RGBA').resize(size, Image.LANCZOS).save(out, 'WEBP', quality=QUALITY, method=6)
        wrote += 1
    if check:
        if bad:
            print(f'{len(bad)} page thumbnails missing or stale (python3 -I tools/page-art/thumbs.py), e.g. {bad[0]}')
            sys.exit(1)
        print('page thumbnails are current')
    else:
        print(f'{wrote} page thumbnails written')


if __name__ == '__main__':
    main()
