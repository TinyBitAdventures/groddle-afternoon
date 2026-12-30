"""
Furniture cut from Tiny Speck's old Large 4 house (I825; ours to sell, js/gallery-furniture.js). The house's inside
(glitch-locations source/corey_misc/house_large_04.swf, CC0: an art gallery and a studio) was one picture with its
furniture drawn in, and none of these pieces was ever an item. In the SWF each piece is its own run of placements,
its soft shadow first, so a piece is the house with every other placement left out: nothing is redrawn.

- PIECES: the root placements (by depth) each piece is made of.
- The two lamps' glow is drawn apart from the lamp (white radial fills over the three shades; a sprite over the
  dome): without it the picture is the lamp switched off, with it the lit frame a room lays over it (js/lamp-lit.js).
- Drawn at zoom 3 as tools/furniture-upgrades/render.py draws the item SWFs, the pictures inside (the comic, the
  portrait, the marble) resampled once (tools/swf-bitmaps). The comic and the portrait are small bitmaps in the
  house, so they are a little soft.
- Left out: the wall lamp by the window. It has no arm or wall plate and stray red lines on its shade.

  python3 -I tools/gallery-furniture/build.py [--work DIR]   writes the webps and built.json (sizes, lit offsets)
  python3 -I tools/gallery-furniture/build.py --check        exit 1 when a picture or the house SWF has changed

Needs FFDec (tools/ffdec.py), ImageMagick and cwebp.
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/swf-bitmaps'))
import ffdec  # noqa: E402

SWF = os.path.expanduser('~/Documents/glitch-audit/research/audio-hunt/raw/glitch-locations/source/corey_misc/house_large_04.swf')
OUT = os.path.join(SPIKE, 'public/assets/sprites/furniture/upgrades')
BUILT = os.path.join(HERE, 'built.json')
ZOOM = 3

# key: the depths (first, last) of its placements, and for a lamp `glow`: the shape whose see-through white radial
# fills are its light, or the depth of the placement that is.
PIECES = {
    'furniture_floorlamp/9801': {'depths': [(906, 943)], 'glow_shape': '282'},
    'furniture_ceilinglamp/9802': {'depths': [(1031, 1036)], 'glow_depth': 1036},
    'furniture_walldeco/9803': {'depths': [(865, 870)]},
    'furniture_bench/9804': {'depths': [(872, 905)]},
    'furniture_roomdeco/9805': {'depths': [(944, 980)]},
    'furniture_roomdeco/9806': {'depths': [(981, 1030)]},
    'furniture_sidetable/9807': {'depths': [(1073, 1089), (1101, 1143)]},
    'furniture_stool/9808': {'depths': [(1051, 1072)]},
}

PLACED = re.compile(r'\n    <item type="PlaceObject[23]Tag"([^>]*)>.*?\n    </item>', re.S)
GLOW = re.compile(r'alpha="240"(?= blue="255" green="255" red="255")')


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:16]


def cut(xml, piece, lit):
    """The house's XML with only `piece`'s placements; a lamp unlit has its glow fills clear or its glow placement out."""
    glow = piece.get('glow_depth')

    def keep(m):
        d = int(re.search(r'\bdepth="(\d+)"', m[1])[1])
        if not lit and d == glow:
            return ''
        return m[0] if any(a <= d <= b for a, b in piece['depths']) else ''
    out = PLACED.sub(keep, xml)
    if piece.get('glow_shape') and not lit:
        i = out.index(f'shapeId="{piece["glow_shape"]}"')
        j = out.index('\n    <item ', i)
        shape, n = GLOW.subn('alpha="0"', out[i:j])
        if n != 3:
            raise SystemExit(f'the lamp has {n} glow fills, not 3')
        out = out[:i] + shape + out[j:]
    return out


def trim(png):
    out = subprocess.run(['magick', png, '-format', '%@', 'info:'], capture_output=True, text=True, check=True).stdout.strip()
    w, h, x, y = map(int, re.split(r'[x+]', out))
    return w, h, x, y


def webp(png, box, dst):
    """`box` (l, t, r, b, px at ZOOM) of the render as a webp."""
    l, t, r, b = box
    tmp = png + '.crop.png'
    subprocess.run(['magick', png, '-crop', f'{r - l}x{b - t}+{l}+{t}', '+repage', '-strip', tmp], check=True)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['cwebp', '-quiet', '-metadata', 'none', '-q', '88', '-m', '4', '-sharp_yuv',
                    '-alpha_q', '100', '-alpha_filter', 'best', tmp, '-o', dst], check=True)


def even(w, h, x, y):
    """The trim, padded to whole 1x px: as much either side, all of it at the top, so the foot stays."""
    pw, ph = -w % ZOOM, -h % ZOOM
    l = x - pw // 2
    return l, y - ph, l + w + pw, y + h


def build(work):
    import bitmaps
    src = os.path.join(work, 'house.xml')
    ffdec.run(['-swf2xml', SWF, src], capture_output=True, text=True)
    xml = open(src).read()
    swfs = os.path.join(work, 'swf')
    os.makedirs(swfs)
    names = {}
    for key, piece in PIECES.items():
        for lit in ([False, True] if 'glow_shape' in piece or 'glow_depth' in piece else [False]):
            name = key.replace('/', '__') + ('-lit' if lit else '')
            names[name] = (key, lit)
            path = os.path.join(work, name + '.xml')
            open(path, 'w').write(cut(xml, piece, lit))
            raw = os.path.join(work, name + '.swf')
            ffdec.run(['-xml2swf', path, raw], capture_output=True, text=True)
            bitmaps.prepare(raw, os.path.join(swfs, name + '.swf'), ZOOM, origin=SWF)
    png = os.path.join(work, 'png')
    ffdec.run(['-zoom', str(ZOOM), '-ignorebackground', '-format', 'frame:png', '-export', 'frame', png, swfs], capture_output=True, text=True)
    built, boxes = {}, {}
    for name, (key, lit) in names.items():
        pic = os.path.join(png, name + '.swf', '1.png')
        dst = os.path.join(OUT, key + ('-lit' if lit else '') + '@3x.webp')
        if not lit:
            box = boxes[key] = even(*trim(pic))
            built[key] = {'w': (box[2] - box[0]) // ZOOM, 'h': (box[3] - box[1]) // ZOOM}
        else:
            # On the unlit art's own 1x grid (js/lamp-lit.js), so the lamp stays put and the light grows round it.
            w, h, x, y = trim(pic)
            l0, t0 = boxes[key][:2]
            box = (l0 + ZOOM * ((x - l0) // ZOOM), t0 + ZOOM * ((y - t0) // ZOOM), l0 - ZOOM * ((l0 - x - w) // ZOOM), t0 - ZOOM * ((t0 - y - h) // ZOOM))
            built[key]['lit'] = {'w': (box[2] - box[0]) // ZOOM, 'h': (box[3] - box[1]) // ZOOM, 'x': (box[0] - l0) // ZOOM, 'y': (box[1] - t0) // ZOOM}
        webp(pic, box, dst)
        built[key]['litSha' if lit else 'sha'] = sha(dst)
        print(key, 'lit' if lit else '', built[key])
    json.dump({'house': sha(SWF), 'pieces': built}, open(BUILT, 'w'), indent=1)
    open(BUILT, 'a').write('\n')


def check():
    built = json.load(open(BUILT))
    bad = []
    if os.path.exists(SWF) and sha(SWF) != built['house']:
        bad.append('the house SWF')
    if set(built['pieces']) != set(PIECES):
        bad.append('the list of pieces')
    for key, row in built['pieces'].items():
        for field, end in (('sha', ''), ('litSha', '-lit')):
            path = os.path.join(OUT, f'{key}{end}@3x.webp')
            if field in row and (not os.path.exists(path) or sha(path) != row[field]):
                bad.append(f'{key}{end}')
    if bad:
        sys.exit('gallery-furniture: changed: ' + ', '.join(bad))
    print(f'gallery-furniture: {len(built["pieces"])} pieces, up to date')


if __name__ == '__main__':
    if '--check' in sys.argv:
        check()
    else:
        at = sys.argv.index('--work') + 1 if '--work' in sys.argv else 0
        folder = tempfile.mkdtemp(dir=sys.argv[at] if at else None)
        try:
            build(folder)
        finally:
            shutil.rmtree(folder, ignore_errors=True)
