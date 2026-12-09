"""Embedded bitmaps in Tiny Speck's SWFs, and a render copy that draws them sharp.

Most of the art the tools render from glitch-items (CC0) is vector, which FFDec draws sharp at any
zoom. Some pieces carry a raster too (DefineBits*: a painting's picture, a wood or stone texture, a
spirit's portrait). The tools render at zoom 3 (or more), so FFDec magnifies such a bitmap about
3x on its own, and for a fill Flash marked "no smoothing" (fill types 0x42/0x43, the Painting's
51 x 70 portrait) it does so nearest-neighbour: every source pixel becomes a 3 x 3 block, which the
game then resamples again for the screen (#sharpart 2026-12-08: "the artwork in this picture is a
bit blurry"). The blocks are that needless second resample.

`prepare(src, out, zoom, sprite)` writes a copy of the SWF in which every bitmap the render would
magnify (drawn larger than its pixels at `zoom`, or at least SMOOTH_MAG_MIN times for a fill Flash
smoothed, through every placement down from the root
timeline or `sprite`) is replaced by the same picture resampled once, carefully (Lanczos, in
premultiplied alpha, tiled for a repeating fill), to the size it is drawn at, and every fill that
uses it is scaled to match, so FFDec draws it 1:1. Where the SWF's copy is a JPEG and the SWF's own
FLA beside it holds the bitmap lossless (the FLA's library keeps the imported pixels; publishing
compressed them, often at quality 50), the lossless pixels are used: same picture, same size,
without the JPEG blocks. No art is invented: the picture is Tiny Speck's own pixels, scaled.

The one exception is REPLACE: a redraw of ours that Austin accepted in place of a bitmap too small to
draw sharp (the Painting's 51 x 70 portrait, Grok Bot's art job 21, CC0 1.0, made for Groddle,
tools/provenance/made-sprites.json furniture_painting). It is drawn in that bitmap's place, resampled
once to the drawn size like any other, every time the SWF is rendered, whatever the zoom; its file's
sha256 is checked, so a changed file changes this text and every render cache keyed by it.

    python3 -I tools/swf-bitmaps/bitmaps.py scan <swf> [--zoom 3] [--sprite id]
    python3 -I tools/swf-bitmaps/bitmaps.py prepare <swf> <out.swf> [--zoom 3] [--sprite id] [--origin <glitch-items swf>]

The sweep over every SWF the renderers use is tools/swf-bitmaps/sweep.py.
"""
import hashlib, io, json, math, os, re, struct, sys, zlib, lzma

# Bump when the prepared pixels change (resampler, source choice): the renderers record it, and
# sweep.py --check asks every render with a magnified bitmap to carry the current one.
VERSION = 1
MAG_MIN = 1.05      # drawn at most this much over its pixels: left to FFDec (no visible gain)
# A smoothed fill (0x40/0x41) FFDec already magnifies once, bilinear, as Flash did; below this it is
# left alone (Lanczos and the FLA's grain bought little there and grew lossless sheets by up to 40%).
SMOOTH_MAG_MIN = 2.0
SIDE_MAX = 4096     # a prepared bitmap's longest side
FLA_MATCH = 0.04    # mean absolute difference (0..1, RGB) for the FLA's lossless copy to count as the same picture

# Our redraws drawn in place of a Tiny Speck bitmap (see the module doc): {the SWF's path in glitch-items:
# {bitmap id: (file in tools/swf-bitmaps/replace/, its sha256, the bitmap's own w, h)}}.
REPLACE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'replace')
REPLACE = {
    'furniture/furniture_base/furniture_painting/furniture_painting.swf': {
        1: ('furniture_painting-1.webp', '5d715e3406d1d9003fa5b45c99c420cb78bd16ec93acf4b4f6d5973921f48622', 51, 70),
    },
}


# ---------------------------------------------------------------------------
# SWF reading
# ---------------------------------------------------------------------------

def swf_body(path):
    with open(path, 'rb') as f:
        d = f.read()
    sig, ver = d[:3], d[3]
    if sig == b'FWS':
        return d[8:], ver
    if sig == b'CWS':
        return zlib.decompress(d[8:]), ver
    if sig == b'ZWS':
        props = d[12:17]
        return lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[lzma._decode_filter_properties(lzma.FILTER_LZMA1, props)]).decompress(d[17:]), ver
    raise ValueError(f'{path}: not a SWF')


def header_len(body):
    nbits = body[0] >> 3
    return (5 + 4 * nbits + 7) // 8 + 4


def tags(body, p, end):
    """(code, header offset, data offset, data length) for one timeline (sprites not entered)."""
    while p < end:
        at = p
        h = struct.unpack_from('<H', body, p)[0]
        p += 2
        code, ln = h >> 6, h & 0x3f
        if ln == 0x3f:
            ln = struct.unpack_from('<I', body, p)[0]
            p += 4
        yield code, at, p, ln
        if code == 0:
            return
        p += ln


class Bits:
    def __init__(self, b, p):
        self.b, self.p, self.bit = b, p, 0

    def u(self, n):
        v = 0
        for _ in range(n):
            v = (v << 1) | ((self.b[self.p] >> (7 - self.bit)) & 1)
            self.bit += 1
            if self.bit == 8:
                self.bit = 0
                self.p += 1
        return v

    def sb(self, n):
        v = self.u(n)
        if n and v >> (n - 1):
            v -= 1 << n
        return v

    def align(self):
        if self.bit:
            self.bit = 0
            self.p += 1

    def u8(self):
        self.align()
        v = self.b[self.p]
        self.p += 1
        return v

    def u16(self):
        self.align()
        v = struct.unpack_from('<H', self.b, self.p)[0]
        self.p += 2
        return v


def read_matrix(bt):
    """(a, b, c, d, tx, ty): x' = a x + c y + tx, y' = b x + d y + ty (a, d scale; b, c RotateSkew0/1)."""
    a = d = 1.0
    b = c = 0.0
    if bt.u(1):
        n = bt.u(5)
        a, d = bt.sb(n) / 65536, bt.sb(n) / 65536
    if bt.u(1):
        n = bt.u(5)
        b, c = bt.sb(n) / 65536, bt.sb(n) / 65536
    n = bt.u(5)
    tx, ty = bt.sb(n), bt.sb(n)
    bt.align()
    return a, b, c, d, tx, ty


def write_matrix(a, b, c, d, tx, ty):
    """A MATRIX record, byte-aligned."""
    bits = []

    def put(v, n):
        bits.extend((v >> (n - 1 - i)) & 1 for i in range(n))

    def nbits(*vals):
        return max(1, *(int(v).bit_length() + 1 for v in vals))
    if (a, d) != (1.0, 1.0):
        fa, fd = round(a * 65536), round(d * 65536)
        n = nbits(fa, fd)
        put(1, 1); put(n, 5); put(fa & ((1 << n) - 1), n); put(fd & ((1 << n) - 1), n)
    else:
        put(0, 1)
    if (b, c) != (0.0, 0.0):
        fb, fc = round(b * 65536), round(c * 65536)
        n = nbits(fb, fc)
        put(1, 1); put(n, 5); put(fb & ((1 << n) - 1), n); put(fc & ((1 << n) - 1), n)
    else:
        put(0, 1)
    n = nbits(tx, ty) if (tx or ty) else 0
    put(n, 5)
    if n:
        put(tx & ((1 << n) - 1), n); put(ty & ((1 << n) - 1), n)
    bits.extend([0] * (-len(bits) % 8))
    return bytes(int(''.join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8))


def mul(m, n):
    """2x2 product m . n of (a, b, c, d) linear parts (columns (a, b) and (c, d))."""
    a1, b1, c1, d1 = m[:4]
    a2, b2, c2, d2 = n[:4]
    return (a1 * a2 + c1 * b2, b1 * a2 + d1 * b2, a1 * c2 + c1 * d2, b1 * c2 + d1 * d2)


def _skip_gradient(bt, ver, focal):
    bt.align()
    bt.u(2); bt.u(2)
    n = bt.u(4)
    bt.p += n * (1 + (4 if ver >= 3 else 3))
    if focal:
        bt.p += 2


def _fill_array(bt, ver, out):
    n = bt.u8()
    if n == 0xff and ver >= 2:
        n = bt.u16()
    for _ in range(n):
        _fill_style(bt, ver, out)


def _fill_style(bt, ver, out):
    at = bt.p
    t = bt.u8()
    if t == 0:
        bt.p += 4 if ver >= 3 else 3
    elif t in (0x10, 0x12, 0x13):
        read_matrix(bt)
        _skip_gradient(bt, ver, t == 0x13)
    elif t in (0x40, 0x41, 0x42, 0x43):
        bid = bt.u16()
        m0 = bt.p
        m = read_matrix(bt)
        if out is not None:
            out.append({'type_at': at, 'type': t, 'bitmap': bid, 'm_at': m0, 'm_end': bt.p, 'm': m})
    else:
        raise ValueError(f'fill style {t:#x}')


def _line_array(bt, ver, out):
    n = bt.u8()
    if n == 0xff and ver >= 2:
        n = bt.u16()
    for _ in range(n):
        if ver == 4:
            bt.p += 2
            f = bt.u8()
            g = bt.u8()
            join = (f >> 4) & 3
            has_fill = (f >> 3) & 1
            if join == 2:
                bt.p += 2
            if has_fill:
                _fill_style(bt, ver, out)
            else:
                bt.p += 4
        else:
            bt.p += 2 + (4 if ver >= 3 else 3)


SHAPE_VER = {2: 1, 22: 2, 32: 3, 83: 4}


def shape_fills(body, code, q, ln):
    """Every bitmap fill of a DefineShape 1-4 tag: [{type, bitmap, m, type_at, m_at, m_end}] (byte offsets in body)."""
    ver = SHAPE_VER[code]
    bt = Bits(body, q + 2)
    n = bt.u(5); [bt.sb(n) for _ in range(4)]; bt.align()
    if ver == 4:
        n = bt.u(5); [bt.sb(n) for _ in range(4)]; bt.align()
        bt.p += 1
    out = []
    _fill_array(bt, ver, out)
    _line_array(bt, ver, out)
    bt.align()
    nf, nl = bt.u(4), bt.u(4)
    end = q + ln
    while bt.p < end:
        if bt.u(1):
            straight = bt.u(1)
            nb = bt.u(4) + 2
            if straight:
                if bt.u(1):
                    bt.u(nb); bt.u(nb)
                else:
                    bt.u(1); bt.u(nb)
            else:
                bt.u(nb); bt.u(nb); bt.u(nb); bt.u(nb)
        else:
            flags = bt.u(5)
            if flags == 0:
                break
            if flags & 1:
                n = bt.u(5); bt.sb(n); bt.sb(n)
            if flags & 2:
                bt.u(nf)
            if flags & 4:
                bt.u(nf)
            if flags & 8:
                bt.u(nl)
            if flags & 16:
                _fill_array(bt, ver, out)
                _line_array(bt, ver, None)
                bt.align()
                nf, nl = bt.u(4), bt.u(4)
    return out


def placements(body, p, end):
    """[(frame, character id, matrix)] on one timeline; a move keeps the depth's character."""
    out, at, frame = [], {}, 1
    for code, _, q, ln in tags(body, p, end):
        if code == 1:
            frame += 1
        elif code in (26, 70):
            f1 = body[q]
            f2 = body[q + 1] if code == 70 else 0
            bt = Bits(body, q + (2 if code == 70 else 1))
            depth = bt.u16()
            if code == 70 and (f2 & 8 or (f2 & 16 and f1 & 2)):
                bt.p = body.index(0, bt.p) + 1
            cid = bt.u16() if f1 & 2 else at.get(depth)
            if f1 & 2:
                at[depth] = cid
            m = read_matrix(bt) if f1 & 4 else (1.0, 0.0, 0.0, 1.0, 0, 0)
            if cid is not None:
                out.append((frame, cid, m))
        elif code == 4:
            cid, depth = struct.unpack_from('<HH', body, q)
            at[depth] = cid
            out.append((frame, cid, read_matrix(Bits(body, q + 4))))
    return out


def _image_size(d):
    if d[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', d[16:24])
    if d[:3] == b'GIF':
        return struct.unpack('<HH', d[6:10])
    p = 0
    while p < len(d) - 9:
        if d[p] != 0xff:
            p += 1
            continue
        m = d[p + 1]
        if m in (0xd8, 0xd9, 0x01, 0xff) or 0xd0 <= m <= 0xd7:
            p += 2 if m != 0xff else 1
            continue
        if m in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
            h, w = struct.unpack('>HH', d[p + 5:p + 9])
            return w, h
        p += 2 + struct.unpack('>H', d[p + 2:p + 4])[0]
    return None


BITMAP_CODES = {6: 'DefineBits', 21: 'DefineBitsJPEG2', 35: 'DefineBitsJPEG3', 90: 'DefineBitsJPEG4',
                20: 'DefineBitsLossless', 36: 'DefineBitsLossless2'}


def parse(path):
    body, ver = swf_body(path)
    start = header_len(body)
    bitmaps, fills, sprites, morph = {}, {}, {}, set()
    for code, at, q, ln in tags(body, start, len(body)):
        if code in (20, 36):
            bid, fmt, w, h = struct.unpack_from('<HBHH', body, q)
            bitmaps[bid] = {'code': code, 'at': at, 'q': q, 'ln': ln, 'w': w, 'h': h, 'lossy': False}
        elif code in (6, 21, 35, 90):
            bid = struct.unpack_from('<H', body, q)[0]
            d0 = q + 2 + (4 if code in (35, 90) else 0) + (2 if code == 90 else 0)
            img = body[d0:q + ln]
            if img[:4] == b'\xff\xd9\xff\xd8':
                img = img[4:]
            size = _image_size(img)
            if size:
                lossy = img[:2] == b'\xff\xd8' or code == 6
                bitmaps[bid] = {'code': code, 'at': at, 'q': q, 'ln': ln, 'w': size[0], 'h': size[1], 'lossy': lossy}
        elif code in SHAPE_VER:
            sid = struct.unpack_from('<H', body, q)[0]
            f = shape_fills(body, code, q, ln)
            if f:
                fills[sid] = (code, at, q, ln, f)
        elif code in (46, 84):
            morph.add(struct.unpack_from('<H', body, q)[0])   # morph shapes are not walked or prepared
        elif code == 39:
            sid = struct.unpack_from('<H', body, q)[0]
            sprites[sid] = placements(body, q + 4, q + ln)
    root = placements(body, start, len(body))
    return {'body': body, 'ver': ver, 'start': start, 'bitmaps': bitmaps, 'fills': fills, 'sprites': sprites, 'root': root}


def drawn(swf, sprite=None):
    """{bitmap id: {'x': px, 'y': px}}: the most stage px one bitmap pixel covers along each of its
    axes, over every placement of every frame (from the root timeline, or from `sprite`)."""
    res = {}

    def walk(cid, M, depth):
        if depth > 40:
            return
        if cid in swf['fills']:
            for f in swf['fills'][cid][4]:
                a, b, c, d = mul(M, tuple(v / 20 for v in f['m'][:4]))
                r = res.setdefault(f['bitmap'], {'x': 0.0, 'y': 0.0})
                r['x'] = max(r['x'], math.hypot(a, b))
                r['y'] = max(r['y'], math.hypot(c, d))
        for _, c, m in swf['sprites'].get(cid, ()):
            walk(c, mul(M, m), depth + 1)
    top = swf['root'] if not sprite else swf['sprites'].get(sprite, [])
    for _, c, m in top:
        walk(c, m, 0)
    return res


def scan(path, zoom=3, sprite=None, swf=None):
    """[{id, w, h, kind, drawn_w, drawn_h (stage px at 1x), mag (at zoom), smooth}] for every bitmap."""
    swf = swf or parse(path)
    d = drawn(swf, sprite)
    smooth = {}
    for code, at, q, ln, fl in swf['fills'].values():
        for f in fl:
            smooth.setdefault(f['bitmap'], set()).add(f['type'] in (0x40, 0x41))
    out = []
    for bid, b in sorted(swf['bitmaps'].items()):
        r = d.get(bid)
        row = {'id': bid, 'w': b['w'], 'h': b['h'], 'kind': 'jpeg' if b['lossy'] else 'lossless'}
        if r:
            row.update(drawn_w=round(b['w'] * r['x'], 1), drawn_h=round(b['h'] * r['y'], 1),
                       mag=round(max(r['x'], r['y']) * zoom, 3), smooth=sorted(smooth.get(bid, ())) == [True])
        else:
            row.update(drawn_w=0, drawn_h=0, mag=0, smooth=None)
        out.append(row)
    return out


# ---------------------------------------------------------------------------
# Pixels
# ---------------------------------------------------------------------------

def _pil():
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    return Image


def decode(swf, bid):
    """The bitmap as a PIL RGBA image (straight alpha)."""
    Image = _pil()
    body = swf['body']
    b = swf['bitmaps'][bid]
    code, q, ln = b['code'], b['q'], b['ln']
    if code in (20, 36):
        _, fmt, w, h = struct.unpack_from('<HBHH', body, q)
        p = q + 7
        if fmt == 3:
            ncol = body[p] + 1
            raw = zlib.decompress(body[p + 1:q + ln])
            cs = 4 if code == 36 else 3
            pal = raw[:ncol * cs]
            stride = (w + 3) & ~3
            px = bytearray()
            for y in range(h):
                for x in range(w):
                    i = raw[ncol * cs + y * stride + x]
                    c = pal[i * cs:(i + 1) * cs]
                    px += bytes(c) if cs == 4 else bytes(c) + b'\xff'
            im = Image.frombytes('RGBA', (w, h), bytes(px))
            return im if code == 36 else im
        raw = zlib.decompress(body[p:q + ln])
        if fmt == 4:
            stride = (w * 2 + 3) & ~3
            px = bytearray()
            for y in range(h):
                for x in range(w):
                    v = struct.unpack_from('>H', raw, y * stride + x * 2)[0]
                    px += bytes((((v >> 10) & 31) * 255 // 31, ((v >> 5) & 31) * 255 // 31, (v & 31) * 255 // 31, 255))
            return Image.frombytes('RGBA', (w, h), bytes(px))
        # fmt 5: ARGB (Lossless2: premultiplied; Lossless: the A byte is padding)
        im = Image.frombytes('RGBA', (w, h), raw, 'raw', 'ARGB')
        if code == 20:
            im.putalpha(255)
            return im
        return Image.frombytes('RGBa', (w, h), raw, 'raw', 'aRGB').convert('RGBA')
    d0 = q + 2
    alpha_off = None
    if code in (35, 90):
        alpha_off = struct.unpack_from('<I', body, q + 2)[0]
        d0 = q + 6 + (2 if code == 90 else 0)
        img = body[d0:d0 + alpha_off]
    else:
        img = body[d0:q + ln]
    if code == 6:
        tables = next((body[tq:tq + tl] for c, _, tq, tl in tags(body, swf['start'], len(body)) if c == 8), b'')
        img = _merge_tables(tables, img)
    if img[:4] == b'\xff\xd9\xff\xd8':
        img = img[4:]
    img = _strip_inner_eoi_soi(img)
    im = Image.open(io.BytesIO(img))
    im.load()
    im = im.convert('RGBA')
    if alpha_off is not None and img[:2] == b'\xff\xd8':
        a = body[d0 + alpha_off:q + ln]
        if a:
            alpha = zlib.decompress(a)
            if len(alpha) >= im.width * im.height:
                # The JPEG colour is premultiplied by this alpha (Flash's DefineBitsJPEG3).
                am = Image.frombytes('L', im.size, alpha[:im.width * im.height])
                prem = Image.merge('RGBa', (*im.split()[:3], am))
                im = prem.convert('RGBA')
    return im


def _merge_tables(tables, img):
    """A DefineBits image joined to the SWF's JPEGTables: one stream, SOI + tables + image."""
    def body(x):
        if x[:4] == b'\xff\xd9\xff\xd8':
            x = x[4:]
        if x[:2] == b'\xff\xd8':
            x = x[2:]
        if x.endswith(b'\xff\xd9') and x.find(b'\xff\xda') < 0:
            x = x[:-2]
        return x
    t = body(tables)
    if not t:
        return img
    return b'\xff\xd8' + t + body(img)


def _strip_inner_eoi_soi(img):
    """Some SWF JPEGs carry an EOI+SOI pair inside (tables and image joined); a decoder wants one stream."""
    i = img.find(b'\xff\xd9\xff\xd8', 2)
    if 0 < i < len(img) - 4 and img.find(b'\xff\xda', 0, i) < 0:
        return img[:i] + img[i + 4:]
    return img


# ---------------------------------------------------------------------------
# The FLA's lossless copy
# ---------------------------------------------------------------------------

def _fla_entries(path):
    """{name: bytes} from an XFL-in-zip FLA, read from the local headers (many glitch-items FLAs have no central directory)."""
    with open(path, 'rb') as f:
        d = f.read()
    if d[:4] != b'PK\x03\x04':
        return {}
    out, p = {}, 0
    while True:
        p = d.find(b'PK\x03\x04', p)
        if p < 0:
            break
        try:
            _, flag, meth, _, _, _, cs, us, nl, el = struct.unpack_from('<HHHHHIIIHH', d, p + 4)
        except struct.error:
            break
        name = d[p + 30:p + 30 + nl].decode('latin1')
        s = p + 30 + nl + el
        if not name.endswith('/'):
            try:
                if meth == 8:
                    z = zlib.decompressobj(-15)
                    data = z.decompress(d[s:s + cs] if cs else d[s:])
                else:
                    data = d[s:s + cs]
                if data:
                    out[name] = data
            except zlib.error:
                pass
        p += 4
    return out


def _dat_lossless(dat):
    """A lossless FLA bitmap (.dat, 0x0503: ARGB premultiplied, zlib in chunks) as PIL RGBA, else None."""
    if len(dat) < 28 or dat[:2] != b'\x03\x05':
        return None
    rb, w, h = struct.unpack_from('<HHH', dat, 2)
    p = 2 + 6 + 16
    has_alpha, compressed = dat[p], dat[p + 1]
    p += 2
    if compressed:
        buf = bytearray()
        while p + 2 <= len(dat):
            n = struct.unpack_from('<H', dat, p)[0]
            p += 2
            if n == 0:
                break
            buf += dat[p:p + n]
            p += n
        try:
            raw = zlib.decompress(bytes(buf))
        except zlib.error:
            return None
    else:
        raw = dat[p:]
    if len(raw) < rb * h or rb < w * 4:
        return None
    rows = b''.join(raw[y * rb:y * rb + w * 4] for y in range(h))
    Image = _pil()
    im = Image.frombytes('RGBa', (w, h), rows, 'raw', 'aRGB').convert('RGBA')
    if not has_alpha:
        im.putalpha(255)
    return im


def fla_copies(swf_path):
    """Lossless bitmaps in the FLA beside the SWF (same name; or the .fla itself): [PIL RGBA]."""
    fla = swf_path if swf_path.endswith('.fla') else os.path.splitext(swf_path)[0] + '.fla'
    if not os.path.exists(fla):
        return []
    out = []
    for name, data in _fla_entries(fla).items():
        if name.startswith('bin/') and name.endswith('.dat'):
            im = _dat_lossless(data)
            if im is not None:
                out.append(im)
    return out


def _mad(a, b):
    """Mean absolute RGB difference (0..1) over pixels opaque in both, premultiplied on black."""
    import numpy as np
    x = np.asarray(a.convert('RGBA'), dtype=np.float32)
    y = np.asarray(b.convert('RGBA'), dtype=np.float32)
    xa, ya = x[..., 3:] / 255, y[..., 3:] / 255
    return float(np.abs(x[..., :3] * xa - y[..., :3] * ya).mean() / 255)


def replacement(origin, swf, bid):
    """Our redraw for bitmap `bid` of the SWF copied from `origin` (REPLACE), as PIL RGBA, else None."""
    o = (origin or '').replace(os.sep, '/')
    for suffix, rows in REPLACE.items():
        if not (o == suffix or o.endswith('/' + suffix)) or bid not in rows:
            continue
        name, want, w, h = rows[bid]
        b = swf['bitmaps'].get(bid)
        if not b or (b['w'], b['h']) != (w, h):
            raise ValueError(f'{suffix}: bitmap {bid} is not the {w} x {h} picture REPLACE names')
        path = os.path.join(REPLACE_DIR, name)
        with open(path, 'rb') as f:
            data = f.read()
        if hashlib.sha256(data).hexdigest() != want:
            raise ValueError(f'{path}: sha256 differs from REPLACE')
        return _pil().open(io.BytesIO(data)).convert('RGBA')
    return None


def replaced_ids(origin, swf):
    """The bitmap ids REPLACE draws for the SWF copied from `origin`."""
    o = (origin or '').replace(os.sep, '/')
    return {bid for suffix, rows in REPLACE.items() if o == suffix or o.endswith('/' + suffix) for bid in rows if bid in swf['bitmaps']}


def source_pixels(swf, bid, path, flas=None):
    """(PIL RGBA, 'fla' | 'swf'): the SWF's bitmap, or the FLA's lossless copy of it when the SWF's is a JPEG."""
    im = decode(swf, bid)
    if swf['bitmaps'][bid]['lossy']:
        flas = fla_copies(path) if flas is None else flas
        best = None
        for f in flas:
            if f.size != im.size:
                continue
            d = _mad(f, im)
            if d <= FLA_MATCH and (best is None or d < best[0]):
                best = (d, f)
        if best:
            return best[1], 'fla'
    return im, 'swf'


def resample(im, W, H, repeat=False):
    """Lanczos to W x H in premultiplied alpha; a repeating fill wraps at its edges."""
    Image = _pil()
    w, h = im.size
    pm = im.convert('RGBa')
    if repeat and (w > 1 or h > 1):
        pad_x, pad_y = min(w, 4), min(h, 4)
        big = Image.new('RGBa', (w + 2 * pad_x, h + 2 * pad_y))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                big.paste(pm, (pad_x + dx * w, pad_y + dy * h))
        sx, sy = W / w, H / h
        box = (pad_x, pad_y, pad_x + w, pad_y + h)
        out = big.resize((W, H), Image.LANCZOS, box=box)
    else:
        out = pm.resize((W, H), Image.LANCZOS)
    return out.convert('RGBA')


def lossless2(bid, im):
    """A DefineBitsLossless2 tag (format 5, premultiplied ARGB) for `im`."""
    import numpy as np
    w, h = im.size
    rgba = np.asarray(im.convert('RGBa'), dtype=np.uint8)
    data = np.ascontiguousarray(rgba[..., [3, 0, 1, 2]]).tobytes()
    payload = struct.pack('<HBHH', bid, 5, w, h) + zlib.compress(data, 9)
    return struct.pack('<HI', (36 << 6) | 0x3f, len(payload)) + payload


# ---------------------------------------------------------------------------
# The render copy
# ---------------------------------------------------------------------------

def smoothed(swf):
    """{bitmap id: True when every fill that draws it is smoothed}."""
    out = {}
    for code, at, q, ln, fl in swf['fills'].values():
        for f in fl:
            out[f['bitmap']] = out.get(f['bitmap'], True) and f['type'] in (0x40, 0x41)
    return out


def uniform(swf, bid):
    """True for a small bitmap of one colour (a 1 x 1 swatch Flash fills with): magnifying it changes nothing."""
    b = swf['bitmaps'][bid]
    if b['w'] * b['h'] > 64:
        return False
    try:
        return decode(swf, bid).getcolors(1) is not None
    except Exception:
        return False


def plan(path, zoom=3, sprite=None, swf=None, origin=None):
    """{bitmap id: (W, H)} for each bitmap the render at `zoom` would magnify, and each REPLACE draws
    (for the SWF copied from `origin`, else `path`), at any zoom: the size it is drawn at."""
    swf = swf or parse(path)
    smooth = smoothed(swf)
    ours = replaced_ids(origin or path, swf)
    out = {}
    for bid, r in drawn(swf, sprite).items():
        b = swf['bitmaps'].get(bid)
        if not b:
            continue
        mx, my = r['x'] * zoom, r['y'] * zoom
        if bid not in ours and (max(mx, my) <= (SMOOTH_MAG_MIN if smooth.get(bid) else MAG_MIN) or uniform(swf, bid)):
            continue
        W, H = max(b['w'], round(b['w'] * mx)), max(b['h'], round(b['h'] * my))
        k = min(1.0, SIDE_MAX / max(W, H))
        out[bid] = (max(b['w'], round(W * k)), max(b['h'], round(H * k)))
    return out


def prepare(path, out, zoom=3, sprite=None, origin=None):
    """Write `out`: `path` (any SWF, compressed or not) with every magnified bitmap drawn 1:1 at
    `zoom` (see the module doc). `origin` is the glitch-items SWF `path` was copied from (a tool's
    work copy), whose FLA is looked up. Returns [{id, w, h, W, H, source}] ([] and a plain copy when none)."""
    swf = parse(path)
    sizes = plan(path, zoom, sprite, swf, origin)
    body = swf['body']
    if not sizes:
        _write(out, body, swf['ver'])
        return []
    flas = None
    if any(swf['bitmaps'][bid]['lossy'] for bid in sizes):
        flas = fla_copies(origin or path)
    edits = {}   # header offset -> (end offset, replacement bytes)
    done = []
    repeat = {}
    for code, at, q, ln, fl in swf['fills'].values():
        for f in fl:
            if f['bitmap'] in sizes and f['type'] in (0x40, 0x42):
                repeat[f['bitmap']] = True
    for bid, (W, H) in sorted(sizes.items()):
        b = swf['bitmaps'][bid]
        ours = replacement(origin or path, swf, bid)
        if ours is not None:
            big = resample(ours, W, H, repeat.get(bid, False))
            edits[b['at']] = (b['q'] + b['ln'], lossless2(bid, big))
            done.append({'id': bid, 'w': b['w'], 'h': b['h'], 'W': W, 'H': H, 'source': 'made'})
            continue
        try:
            im, src = source_pixels(swf, bid, path, flas)
        except Exception as e:  # left to FFDec (sweep.py --check still lists the output)
            print(f'swf-bitmaps: {os.path.basename(origin or path)} bitmap {bid} not decoded: {e}', file=sys.stderr)
            continue
        big = resample(im, W, H, repeat.get(bid, False))
        edits[b['at']] = (b['q'] + b['ln'], lossless2(bid, big))
        done.append({'id': bid, 'w': b['w'], 'h': b['h'], 'W': W, 'H': H, 'source': src})
    sizes = {r['id']: sizes[r['id']] for r in done}
    if not sizes:
        _write(out, body, swf['ver'])
        return []
    for sid, (code, at, q, ln, fl) in swf['fills'].items():
        mine = [f for f in fl if f['bitmap'] in sizes]
        if not mine:
            continue
        data = bytearray()
        p = q
        for f in mine:
            W, H = sizes[f['bitmap']]
            b = swf['bitmaps'][f['bitmap']]
            kx, ky = W / b['w'], H / b['h']
            a, bb, c, d, tx, ty = f['m']
            data += body[p:f['type_at']]
            # Drawn 1:1 now: smoothing stays as authored (a smoothed fill stays smoothed).
            data += bytes([f['type']])
            data += body[f['type_at'] + 1:f['m_at']]
            data += write_matrix(a / kx, bb / kx, c / ky, d / ky, tx, ty)
            p = f['m_end']
        data += body[p:q + ln]
        edits[at] = (q + ln, struct.pack('<HI', (code << 6) | 0x3f, len(data)) + bytes(data))
    parts, p = [], 0
    for at in sorted(edits):
        end, rep = edits[at]
        parts.append(body[p:at])
        parts.append(rep)
        p = end
    parts.append(body[p:])
    new = b''.join(parts)
    _write(out, new, swf['ver'])
    return done


def _write(out, body, ver):
    with open(out, 'wb') as f:
        f.write(b'FWS' + bytes([ver]) + struct.pack('<I', len(body) + 8) + body)


def fingerprint(rows):
    """A short tag for what prepare() did (cache keys, the renderers' records)."""
    return hashlib.sha1(json.dumps([VERSION, rows], sort_keys=True).encode()).hexdigest()[:10]


def main(argv):
    zoom = float(argv[argv.index('--zoom') + 1]) if '--zoom' in argv else 3
    sprite = int(argv[argv.index('--sprite') + 1]) if '--sprite' in argv else None
    origin = argv[argv.index('--origin') + 1] if '--origin' in argv else None
    args = [a for i, a in enumerate(argv) if not a.startswith('--') and not (i and argv[i - 1] in ('--zoom', '--sprite', '--origin'))]
    if args[:1] == ['scan']:
        for p in args[1:]:
            print(json.dumps({'swf': p, 'bitmaps': scan(p, zoom, sprite)}))
    elif args[:1] == ['prepare']:
        rows = prepare(args[1], args[2], zoom, sprite, origin)
        print(json.dumps({'version': VERSION, 'bitmaps': rows, 'tag': fingerprint(rows) if rows else None}))
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
