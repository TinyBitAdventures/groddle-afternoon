#!/usr/bin/env python3.11
"""Quoin spots measured from players' pictures of streets the Eleven snaps never covered (#885, root R2).

tools/snap-placements/quoins.py measured the quoins on the Eleven Giants project's full-street snaps
(487 streets). Every other street's quoins stood on planner spots. Austin (2026-12-01): "Place quoins
where players' pictures show Glitch had them." This tool does that for the rest: it finds every
picture of such a street in the reference library, places it on the street, finds the quoins in it
with the same matcher quoins.py uses (our CC0 quoin sheet, masked NCC; tools/snap-placements/quoins.py
Art), and records each spot with the picture it came from and a confidence.

Reference only: no picture pixel is copied into the repo. What this writes are positions and kinds
measured from them, which are facts, and where each came from.

Pictures (the reference library's index, groddle-refs.localhost private/refs.db, read only): every
photo or frame the index links to the street (its L or G tsid) at confidence MIN_LINK or over,
except collections that show no game objects (STARTLING_FECUNDITY renders, the FullStreetTemplates,
Tiny Speck's street snapshot images, the wiki's copies of them), plus the street's Eleven snaps by
name (quoins.py found no quoin on them at its 0.75; the collector whose snaps never show a quoin is
left out), plus any picture reviews.json names by hand.

Placing a picture on its street:
- full: the picture's aspect is the street's (within 0.5 %): it is the whole street at
  scale = picture width / street width (johnexploresur's tumblr posts the whole street at 0.64).
  When the street has a full-street template (goodnight-groddle-archive FullStreetTemplates:
  players' item-free whole-street pictures at 1:1), the picture must look like it (grey NCC at 1/8
  of street size, FULL_MATCH or over), else it is some other street or a crop and is placed as a
  partial one.
- partial: a screenshot of part of the street. It is placed on the template by grey NCC (numpy
  FFT) over a ladder of scales at 1/4 street size, then refined at 1/2 size; the best place must
  score REG_MATCH or over. A street with no template uses the largest whole-street picture its file
  name gives (a johnexploresur post) in its place; with neither a partial picture cannot be placed
  (recorded).

Finding quoins: the picture resized to street scale, quoins.py's stage 1 (coin bodies, grey NCC)
at CANDIDATE and its stage 2 (all 192 frames, colour NCC) for the kind and the cell centre; a
quoin partly behind art (Kelba Vallu's time quoin in front of the trunk) scores 0.7. Stage 2
scores:
- applied when its place is sure (a whole-street picture or two pictures show it, or its one
  screenshot was placed at PARTIAL_SURE or over at a scale of PARTIAL_SCALE or over) and it scores
  HIGH or over, or AUTO or over with a kind that wins by KIND_MARGIN. Checked by eye on the crop
  sheets (2026-12-01): from AUTO a sighting with a clear kind was a quoin every time (Balzare's dark
  streets and blurry whole-street posts score 0.7-0.85), and every false one (honeycomb holes, eyes,
  greyscale avatars on Hell One, Piano Party's moon spots) had no clear kind.
- otherwise (REVIEW to HIGH, or one loosely placed screenshot): applied only when reviews.json
  accepts it (checked by eye on a crop sheet, --crops), recorded otherwise.
A spot outside the street or on a picture's top or bottom HUD_BAND rows (a screenshot's HUD) is
dropped. Kinds that win by less than quoins.py's KIND_MARGIN are left '' (the game hashes them).

Merging: the hits of all of a street's pictures within MERGE_PX of each other are one quoin (the
best-scoring sighting places it). A street never gets more than its 2012 file's quoins (Quoin and
Coin objrefs, street-ecology.json archivedQuoins); the ones seen in the most pictures, then the best
scores, are kept. A street whose file names no quoin gets none (what its pictures show is recorded).

Output: tools/quoin-spots/pictures.json (every street measured or not, its pictures, their
placement and hits, the applied spots with their confidence and source), and
public/js/quoin-picture-spots-data.js (the applied spots and those streets' quoin counts), which
js/quoins.js reads after the Eleven snaps' quoin-spots-data.js.

Usage (python3.11 has numpy + Pillow):
  python3.11 -I tools/quoin-spots/measure.py                  measure every street and write both files
  python3.11 -I tools/quoin-spots/measure.py --check          exit 1 when the .js does not match the JSON
  python3.11 -I tools/quoin-spots/measure.py --only GA9M05J386A296V [--dry]   one street (the others kept)
  python3.11 -I tools/quoin-spots/measure.py --crops <dir>    also save a crop sheet per street (for review)
  --cache <file>  keep each picture's raw placement and hits there and reuse them
  --jobs N        worker processes (default 4; a 6000 x 3000 street takes about 1.5 GB a worker)
With no reference library beside the repo (a public clone) it says so and writes nothing.
"""
import argparse, importlib.util, json, os, re, sqlite3, sys, unicodedata
from multiprocessing import Pool

for _var in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(_var, '1')

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
AUDIT = os.path.abspath(os.path.join(ROOT, '..'))
REFS_DB = os.environ.get('GRODDLE_REFS_DB', os.path.expanduser('~/Cove/Sites/groddle-refs.localhost/private/refs.db'))
TEMPLATES = os.path.join(AUDIT, 'research', 'goodnight-groddle-archive', 'glitch-art', 'FullStreetTemplates')
ELEVEN_SNAPS = os.path.join(AUDIT, 'research', 'eleven-snaps')
INDEX = os.path.join(ROOT, 'public', 'assets', 'streets', 'index.json')
ECOLOGY = os.path.join(ROOT, 'public', 'assets', 'content', 'street-ecology.json')
ELEVEN = os.path.join(ROOT, 'public', 'assets', 'content', 'quoin-spots.json')
REVIEWS = os.path.join(HERE, 'reviews.json')
OUT = os.path.join(HERE, 'pictures.json')
JS_OUT = os.path.join(ROOT, 'public', 'js', 'quoin-picture-spots-data.js')

MIN_LINK = 0.5
SKIP_COLLECTIONS = (
    'research/community/startling-fecundity',  # renders without game objects (their README)
    'research/goodnight-groddle-archive/glitch-art/FullStreetTemplates',  # item-free whole streets
    'research/wayback/raw/street-images',  # Tiny Speck's street snapshot images (720 px, no quoins readable)
    'research/community-2026-11-22/glitchen/images',  # the wiki's copies of those
    'research/eleven-snaps/',  # found by name below (ELEVEN_SNAPS), as quoins.py finds them
)
PICTURE_KINDS = ('photo', 'frame')
MIN_SCALE = 0.3  # a quoin under 12 px across is not readable
FULL_MATCH = 0.5
REG_SCALES = (1.25, 1.0, 0.9, 0.8, 0.75, 0.7, 0.667, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35)
REG_MATCH = 0.75
PARTIAL_SURE = 0.85
PARTIAL_SCALE = 0.45
CANDIDATE = 0.6
REVIEW = 0.65
HIGH = 0.85
AUTO = 0.7
HUD_BAND = 0.06
MERGE_PX = 24
REVIEW_PX = 14
CACHE_VERSION = 2
# Gameplay videos: a frame every VIDEO_STEP s of each stretch the HUD names the street in (the index's
# video_segments, unambiguous, VIDEO_LINK or over), at most VIDEO_FRAMES a stretch, cut with ffmpeg into FRAMES.
VIDEO_LINK = 0.8
VIDEO_AGREE = 3
VIDEO_STEP = 2.0
VIDEO_FRAMES = 24
FRAMES = os.environ.get('QUOIN_FRAMES', os.path.expanduser('~/.cache/groddle/quoin-frames'))


def load_quoins_py():
    spec = importlib.util.spec_from_file_location('snap_quoins', os.path.join(ROOT, 'tools', 'snap-placements', 'quoins.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def norm(s):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', s or '').lower()).strip()


def rel(path):
    return os.path.relpath(path, AUDIT)


# --- placing a picture -------------------------------------------------------------------------

def grey(np, im):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def ncc_map(np, T, P):
    """NCC of picture P at every place inside template T (both grey, P smaller)."""
    H, W = T.shape
    h, w = P.shape
    shape = (H + h, W + w)
    Pz = P - P.mean()
    n = h * w
    FT = np.fft.rfft2(T, shape)
    FT2 = np.fft.rfft2(T * T, shape)
    F1 = np.conj(np.fft.rfft2(np.ones_like(P), shape))
    num = np.fft.irfft2(FT * np.conj(np.fft.rfft2(Pz, shape)), shape)[:H - h + 1, :W - w + 1]
    s1 = np.fft.irfft2(FT * F1, shape)[:H - h + 1, :W - w + 1]
    s2 = np.fft.irfft2(FT2 * F1, shape)[:H - h + 1, :W - w + 1]
    var = np.maximum(s2 - s1 * s1 / n, 1e-9)
    den = np.sqrt(var * float((Pz * Pz).sum()))
    return num / np.maximum(den, 1e-9)


def full_match(np, Image, pic, tpl):
    """How much a whole-street picture looks like the street's template (grey NCC at 1/8 size)."""
    w, h = max(8, tpl.width // 8), max(8, tpl.height // 8)
    a = grey(np, pic.resize((w, h), Image.BILINEAR))
    b = grey(np, tpl.resize((w, h), Image.BILINEAR))
    a, b = a - a.mean(), b - b.mean()
    return float((a * b).sum() / max(1e-9, (((a * a).sum() * (b * b).sum()) ** 0.5)))


def register(np, Image, pic, tpl):
    """(score, scale, dx, dy): where picture px (px, py) is street px (dx + px / scale, dy + py / scale)."""
    R = 0.25
    T = grey(np, tpl.resize((max(1, int(tpl.width * R)), max(1, int(tpl.height * R))), Image.BILINEAR))
    best = None
    for s in REG_SCALES:
        w, h = int(pic.width / s * R), int(pic.height / s * R)
        if w < 16 or h < 16 or w > T.shape[1] or h > T.shape[0]:
            continue
        m = ncc_map(np, T, grey(np, pic.resize((w, h), Image.BILINEAR)))
        i = np.unravel_index(int(np.argmax(m)), m.shape)
        cand = (float(m[i]), s, i[1] / R, i[0] / R)
        if best is None or cand[0] > best[0]:
            best = cand
    if best is None:
        return None
    # Refine at 1/2 size around the coarse place, over scales within 4 % of the coarse one.
    R2 = 0.5
    T2full = tpl.resize((max(1, int(tpl.width * R2)), max(1, int(tpl.height * R2))), Image.BILINEAR)
    _, s0, x0, y0 = best
    for s in [s0 * f for f in (0.96, 0.98, 1.0, 1.02, 1.04)]:
        w, h = int(pic.width / s * R2), int(pic.height / s * R2)
        pad = 12
        bx0, by0 = max(0, int(x0 * R2) - pad), max(0, int(y0 * R2) - pad)
        bx1, by1 = min(T2full.width, int(x0 * R2) + w + pad), min(T2full.height, int(y0 * R2) + h + pad)
        if w < 16 or h < 16 or bx1 - bx0 < w or by1 - by0 < h:
            continue
        T2 = grey(np, T2full.crop((bx0, by0, bx1, by1)))
        m = ncc_map(np, T2, grey(np, pic.resize((w, h), Image.BILINEAR)))
        i = np.unravel_index(int(np.argmax(m)), m.shape)
        cand = (float(m[i]), s, (bx0 + i[1]) / R2, (by0 + i[0]) / R2)
        if cand[0] > best[0]:
            best = cand
    return best


def video_frame(spec):
    """The frame at `video#t=seconds`, cut once into FRAMES (a png named for the video and time)."""
    import subprocess
    video, t = spec.split('#t=')
    os.makedirs(FRAMES, exist_ok=True)
    out = os.path.join(FRAMES, f"{os.path.splitext(os.path.basename(video))[0]}-{float(t):08.1f}.png")
    if not os.path.exists(out):
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', t, '-i', video, '-frames:v', '1', out], check=False,
                       stdin=subprocess.DEVNULL, timeout=120)
    return out


# --- one picture -------------------------------------------------------------------------------

QS = None
ART = None


def picture_job(job):
    """Place one picture on its street and find its quoins: the cache row."""
    global QS, ART
    import numpy as np
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    if QS is None:
        QS = load_quoins_py()
        os.environ['QUOINS_NO_GPU'] = '1'
        ART = QS.Art(np, Image)
    W, H = job['w'], job['h']
    if '#t=' in job['path']:
        job = {**job, 'path': video_frame(job['path'])}
    try:
        pic = Image.open(job['path']).convert('RGB')
    except Exception as err:  # an unreadable file
        return {**job, 'fit': None, 'note': f'unreadable: {err.__class__.__name__}'}
    tpl = None
    if job.get('template'):
        tpl = Image.open(job['template']).convert('RGB')
        if tpl.size != (W, H):
            tpl = tpl.resize((W, H), Image.LANCZOS) if abs(tpl.width / tpl.height - W / H) < 0.01 * W / H else None
    fit, match, scale, dx, dy = None, None, None, 0.0, 0.0
    if job.get('manual'):
        fit, scale, dx, dy = 'manual', job['manual']['scale'], job['manual']['offset'][0], job['manual']['offset'][1]
    elif abs(pic.width / pic.height - W / H) <= 0.005 * (W / H):
        scale = pic.width / W
        match = round(full_match(np, Image, pic, tpl), 3) if tpl is not None else None
        if match is None or match >= FULL_MATCH:
            fit = 'full'
    if fit is None and tpl is not None:
        reg = register(np, Image, pic, tpl)
        if reg:
            match, scale, dx, dy = round(reg[0], 3), reg[1], reg[2], reg[3]
            fit = 'partial' if reg[0] >= REG_MATCH else None
    out = {**job, 'fit': fit, 'match': match, 'scale': round(scale, 4) if scale else None,
           'offset': [round(dx, 1), round(dy, 1)], 'pic': [pic.width, pic.height], 'hits': [], 'note': ''}
    if fit is None:
        out['note'] = 'not placed on the street' if tpl is not None else 'partial picture, no template to place it on'
        return out
    if scale < MIN_SCALE:
        out['note'] = f'scale {scale:.2f}: quoins too small to read'
        return out
    sw, sh = int(round(pic.width / scale)), int(round(pic.height / scale))
    img = np.asarray(pic.resize((sw, sh), Image.LANCZOS)).astype(np.float64) / 255
    band = HUD_BAND * sh if fit != 'full' else 0
    for cand in ART.candidates(img, CANDIDATE):
        best = ART.classify(img, cand)
        if not best or best[0] < REVIEW:
            continue
        score, k, frame, x, y, margin = best
        if y < band or y > sh - band:
            continue
        sx, sy = round(dx + x, 1), round(dy + y, 1)
        if not (0 <= sx <= W and 0 <= sy <= H):
            continue
        out['hits'].append([sx, sy, QS.KINDS[k], round(score, 4), round(margin, 4)])
    return out


# --- streets and pictures ----------------------------------------------------------------------

def load_streets(only):
    index = json.load(open(INDEX))['streets']
    ecology = json.load(open(ECOLOGY))['streets']
    eleven = set(json.load(open(ELEVEN))['streets'])
    templates = {}
    if os.path.isdir(TEMPLATES):
        for dirpath, _, files in os.walk(TEMPLATES):
            for f in files:
                if f.lower().endswith('.png'):
                    templates.setdefault((norm(os.path.basename(dirpath)), norm(f[:-4])), os.path.join(dirpath, f))
                    templates.setdefault((None, norm(f[:-4])), os.path.join(dirpath, f))
    streets = []
    for tsid, meta in sorted(index.items()):
        if not tsid.startswith('G') or tsid.startswith('GZ') or tsid in eleven or (only and tsid not in only):
            continue
        row = ecology.get(tsid)
        if not row:
            continue
        archived = row.get('archivedQuoins', row.get('quoins'))
        street = json.load(open(os.path.join(ROOT, 'public', meta['file'])))
        b = street['bounds']
        tpl = templates.get((norm(meta.get('hubName')), norm(meta['label']))) or templates.get((None, norm(meta['label'])))
        streets.append({'tsid': tsid, 'label': meta['label'], 'hub': meta.get('hubName') or '', 'archived': archived,
                        'w': b['r'] - b['l'], 'h': b['b'] - b['t'], 'template': tpl})
    return streets


ELEVEN_BY_LABEL = {}


def index_eleven_snaps():
    """The Eleven snaps by street name (quoins.py find_snaps' rule: <Street Name>[N]_<collector>.png)."""
    if not os.path.isdir(ELEVEN_SNAPS):
        return
    for dirpath, _, files in os.walk(ELEVEN_SNAPS):
        for f in files:
            m = re.match(r'^(.*?)(\d*)_([^_]+)\.(png|jpe?g)$', unicodedata.normalize('NFC', f).lower().strip())
            if m:
                ELEVEN_BY_LABEL.setdefault(norm(m.group(1)), []).append(os.path.join(dirpath, f))


def pictures_for(db, street, reviews):
    L = 'L' + street['tsid'][1:]
    rows = db.execute(
        "select f.path, f.kind, max(x.confidence), f.width, f.height, group_concat(x.basis) from features x join files f on f.id = x.file_id "
        "where x.entity_kind = 'location' and x.entity_id in (?, ?) and f.kind in (%s) group by f.path"
        % ','.join('?' * len(PICTURE_KINDS)), (L, street['tsid'], *PICTURE_KINDS)).fetchall()
    out = {}
    W, H = street['w'], street['h']
    for path, kind, conf, pw, ph, bases in rows:
        if conf is not None and conf < MIN_LINK:
            continue
        if any(path.startswith(p) for p in SKIP_COLLECTIONS):
            continue
        if '/mackenzie/' in path:
            continue
        out[path] = None
        # A whole-street picture its file name gives the street (the index's `path` basis) stands in for the
        # template on a street that has none, so its screenshots can be placed on it.
        if not street['template'] and pw and ph and 'path' in (bases or '') and abs(pw / ph - W / H) <= 0.005 * W / H and pw / W >= MIN_SCALE:
            if not street.get('stand_in') or pw > street['stand_in'][1]:
                street['stand_in'] = (os.path.join(AUDIT, path), pw)
    if street['template'] or street.get('stand_in'):
        segs = db.execute(
            "select f.path, s.t_start, s.t_end from video_segments s join files f on f.id = s.file_id "
            "where s.entity_id in (?, ?) and coalesce(s.ambiguous, 0) = 0 and s.confidence >= ?", (L, street['tsid'], VIDEO_LINK)).fetchall()
        for path, t0, t1 in segs:
            t, n = t0 + VIDEO_STEP, 0
            while t < t1 - 0.5 and n < VIDEO_FRAMES:
                out[f'{path}#t={t:.1f}'] = None
                t, n = t + VIDEO_STEP, n + 1
    # The Eleven snaps of a street quoins.py found no quoin on (it matched from 0.75; this from CANDIDATE).
    for path in ELEVEN_BY_LABEL.get(norm(street['label']), []):
        if '/mackenzie/' not in path:
            out[rel(path)] = None
    for extra in reviews.get('pictures', []):
        if extra.get('street') == street['tsid']:
            out[extra['file']] = extra if extra.get('scale') else None
    return out


# --- merging -----------------------------------------------------------------------------------

def reviewed(reviews, kind, tsid, x, y):
    return any(abs(x - a) <= REVIEW_PX and abs(y - b) <= REVIEW_PX for a, b in reviews.get(kind, {}).get(tsid, []))


def placed_surely(rows, seen):
    """A sighting's place is sure when a whole-street picture shows it, or two pictures (frames of one video
    count as one, unless VIDEO_AGREE of them agree), or its one screenshot was placed well (PARTIAL_SURE or over)
    at a readable scale (PARTIAL_SCALE or over)."""
    if any(rows[p]['fit'] in ('full', 'manual') for p in seen):
        return True
    sources = {}
    for p in seen:
        sources.setdefault(rows[p]['file'].split('#t=')[0], []).append(p)
    if len(sources) >= 2 or any(len(v) >= VIDEO_AGREE for v in sources.values()):
        return True
    return any((rows[p]['match'] or 0) >= PARTIAL_SURE and (rows[p]['scale'] or 0) >= PARTIAL_SCALE for p in seen)


def merge_street(street, rows, reviews, kind_margin):
    """Clusters of hits over a street's placed pictures, each with its confidence and whether it applies."""
    clusters = []
    for pid, row in enumerate(rows):
        for x, y, kind, score, margin in row['hits']:
            for c in clusters:
                if abs(c['x'] - x) <= MERGE_PX and abs(c['y'] - y) <= MERGE_PX:
                    c['seen'].add(pid)
                    if score > c['score']:
                        c.update(x=x, y=y, score=score, src=pid)
                    if margin > c['margin']:
                        c.update(margin=margin, kind=kind)
                    break
            else:
                clusters.append({'x': x, 'y': y, 'score': score, 'margin': margin, 'kind': kind, 'src': pid, 'seen': {pid}})
    out = []
    for c in clusters:
        if c['kind'] == 'qurazy':
            c['status'] = 'qurazy'
        elif reviewed(reviews, 'reject', street['tsid'], c['x'], c['y']):
            c['status'] = 'rejected'
        elif reviewed(reviews, 'accept', street['tsid'], c['x'], c['y']) or (placed_surely(rows, c['seen']) and (
                c['score'] >= HIGH or (c['score'] >= AUTO and c['margin'] >= kind_margin))):
            c['status'] = 'applied'
        else:
            c['status'] = 'review'
        c['conf'] = round(min(1.0, c['score']) * (1.0 if rows[c['src']]['fit'] == 'full' else min(1.0, rows[c['src']]['match'] or 1.0)), 3)
        if c['margin'] < kind_margin:
            c['kind'] = ''
        out.append(c)
    applied = sorted([c for c in out if c['status'] == 'applied'], key=lambda c: (-len(c['seen']), -c['score']))
    cap = street['archived'] or 0
    for c in applied[cap:]:
        c['status'] = 'over-count'
    out.sort(key=lambda c: (c['x'], c['y']))
    return out


def street_status(street, rows, clusters):
    if not rows:
        return 'no-picture'
    if not any(r['fit'] and not r['note'] for r in rows):
        return 'no-usable-picture'
    if any(c['status'] == 'applied' for c in clusters):
        return 'applied'
    if any(c['status'] in ('review', 'over-count') for c in clusters):
        return 'unconfirmed' if street['archived'] else 'seen-not-in-file'
    return 'none-seen'


def save_crops(street, rows, clusters, crops):
    from PIL import Image, ImageDraw
    Image.MAX_IMAGE_PIXELS = None
    if not clusters:
        return
    tiles = []
    cache = {}
    for c in clusters:
        row = rows[c['src']]
        if row['path'] not in cache:
            cache[row['path']] = Image.open(video_frame(row['path']) if '#t=' in row['path'] else row['path']).convert('RGB')
        pic = cache[row['path']]
        s, (dx, dy) = row['scale'], row['offset']
        px, py = (c['x'] - dx) * s, (c['y'] - dy) * s
        r = 60 * s
        tile = pic.crop((int(px - r), int(py - r), int(px + r), int(py + r))).resize((200, 200), Image.NEAREST)
        d = ImageDraw.Draw(tile)
        d.rectangle((100 - 20 * 100 / 60, 100 - 22 * 100 / 60, 100 + 20 * 100 / 60, 100 + 22 * 100 / 60), outline=(255, 0, 255))
        d.text((3, 3), f"{c['x']:.0f},{c['y']:.0f} {c['kind'] or '?'} {c['score']:.2f}", fill=(255, 0, 255))
        d.text((3, 186), f"{c['status']} p{c['src']} {row['fit']}", fill=(255, 0, 255))
        tiles.append(tile)
    cols = min(6, len(tiles))
    sheet = Image.new('RGB', (cols * 204, ((len(tiles) + cols - 1) // cols) * 204), (30, 30, 30))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * 204, (i // cols) * 204))
    os.makedirs(crops, exist_ok=True)
    sheet.save(os.path.join(crops, f"{street['tsid']}-{re.sub(r'[^a-z0-9]+', '-', norm(street['label']))}.png"))


# --- output ------------------------------------------------------------------------------------

def js_module(streets):
    spots = {t: s['spots'] for t, s in sorted(streets.items()) if s['spots']}
    coins = {t: streets[t]['archived'] for t in spots}
    rows = ',\n'.join(f'  {json.dumps(t)}: {json.dumps([[x, y, k] for x, y, k, *_ in v], separators=(",", ":"))}' for t, v in spots.items())
    counts = ',\n'.join(f'  {json.dumps(t)}: {n}' for t, n in coins.items())
    return ('// Generated by tools/quoin-spots/measure.py from tools/quoin-spots/pictures.json: never edit by hand.\n'
            '/**\n'
            ' * #885, root R2: where quoins hung on streets the Eleven snaps never covered, measured on players\'\n'
            ' * pictures (tumblr, Flickr, screenshots) placed on the street. { [G tsid]: [[x, y, kind], ...] }: the\n'
            ' * centre of the quoin\'s 40 x 45 cell in street px and its js/quoins.js QUOIN_TYPES id (\'\' when the\n'
            ' * picture shows its shape and not its colour). js/quoins.js measuredStreetQuoins reads it after\n'
            ' * quoin-spots-data.js; pictures.json says which picture each spot came from and how sure it is.\n'
            ' */\n'
            f'export const PICTURE_QUOIN_SPOTS = Object.freeze({{\n{rows}{"," if rows else ""}\n}});\n'
            '\n'
            '/** Those streets\' Quoin and Coin objrefs in their 2012 location files (js/quoins.js streetQuoinPoints tops up to it). */\n'
            f'export const PICTURE_QUOIN_COINS = Object.freeze({{\n{counts}{"," if counts else ""}\n}});\n')


def dump(out):
    head = {k: v for k, v in out.items() if k != 'streets'}
    lines = [f'{json.dumps(t)}:{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for t, v in sorted(out['streets'].items())]
    text = json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n"streets":{\n' + ',\n'.join(lines) + '\n}\n}\n'
    json.loads(text)
    return text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', action='append', default=[])
    ap.add_argument('--crops', default='')
    ap.add_argument('--cache', default='')
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--jobs', type=int, default=4)
    args = ap.parse_args()
    if args.check:
        data = json.load(open(OUT))
        want = js_module(data['streets'])
        have = open(JS_OUT).read() if os.path.exists(JS_OUT) else ''
        if want != have:
            print(f'{os.path.relpath(JS_OUT, ROOT)} is stale: run python3.11 -I tools/quoin-spots/measure.py')
            return 1
        print(f'{os.path.relpath(JS_OUT, ROOT)} matches {os.path.relpath(OUT, ROOT)}')
        return 0
    if not os.path.exists(REFS_DB):
        print(f'no reference library at {REFS_DB} (it is not public): nothing to measure, {os.path.relpath(OUT, ROOT)} left as it is')
        return 0
    qs = load_quoins_py()
    reviews = json.load(open(REVIEWS)) if os.path.exists(REVIEWS) else {}
    db = sqlite3.connect(f'file:{REFS_DB}?mode=ro', uri=True)
    index_eleven_snaps()
    streets = load_streets(set(args.only))
    jobs, per_street = [], {}
    for s in streets:
        pics = pictures_for(db, s, reviews)
        per_street[s['tsid']] = []
        for path, manual in sorted(pics.items()):
            full = os.path.join(AUDIT, path)
            if not os.path.exists(full.split('#t=')[0]):
                continue
            tpl = s['template'] or (s.get('stand_in') or (None,))[0]
            key = f"{path}@{s['tsid']}{'@manual' if manual else ''}{'@' + rel(tpl) if tpl and not s['template'] else ''}"
            per_street[s['tsid']].append(key)
            jobs.append({'key': key, 'path': full, 'file': path, 'w': s['w'], 'h': s['h'], 'template': tpl,
                         **({'manual': manual} if manual else {})})
    print(f"{len(streets)} streets without Eleven snap spots; {sum(1 for s in streets if per_street[s['tsid']])} have pictures ({len(jobs)})")
    cache = {}
    if args.cache and os.path.exists(args.cache):
        cache = json.load(open(args.cache))
        if cache.get('version') != CACHE_VERSION:
            cache = {}
    cache.setdefault('version', CACHE_VERSION)
    cache.setdefault('pictures', {})
    todo = [j for j in jobs if j['key'] not in cache['pictures']]
    print(f'{len(todo)} pictures to measure')
    with Pool(max(1, args.jobs)) as pool:
        for i, done in enumerate(pool.imap_unordered(picture_job, todo, chunksize=1)):
            cache['pictures'][done['key']] = {k: done.get(k) for k in ('fit', 'match', 'scale', 'offset', 'pic', 'hits', 'note')}
            if (i + 1) % 25 == 0:
                print(f'  {i + 1}/{len(todo)}', flush=True)
                if args.cache:
                    json.dump(cache, open(args.cache, 'w'))
    if args.cache:
        json.dump(cache, open(args.cache, 'w'))
    out_streets = {}
    tally = {}
    for s in streets:
        rows = []
        for key in per_street[s['tsid']]:
            row = cache['pictures'][key]
            rows.append({**row, 'file': key.split('@')[0], 'path': os.path.join(AUDIT, key.split('@')[0])})
        placed = [r for r in rows if r['fit'] and not r['note']]
        clusters = merge_street(s, placed, reviews, qs.KIND_MARGIN)
        status = street_status(s, rows, clusters)
        tally[status] = tally.get(status, 0) + 1
        spots = [[c['x'], c['y'], c['kind'], c['conf'], c['src']] for c in clusters if c['status'] == 'applied']
        entry = {
            'label': s['label'], 'hub': s['hub'], 'archived': s['archived'], 'template': bool(s['template']), 'status': status,
            'spots': spots,
            'seen': [[c['x'], c['y'], c['kind'], round(c['score'], 3), c['src'], c['status']] for c in clusters if c['status'] != 'applied'],
            'pictures': [{'file': r['file'], 'fit': r['fit'], 'scale': r['scale'], 'offset': r['offset'], 'match': r['match'],
                          'hits': len(r['hits'] or []), **({'note': r['note']} if r['note'] else {})} for r in placed]
        }
        unused = {}
        for r in rows:
            if not (r['fit'] and not r['note']):
                why = re.sub(r'scale [0-9.]+', 'scale under 0.3', r['note'] or 'not placed')
                unused[why] = unused.get(why, 0) + 1
        if unused:
            entry['unused'] = unused
        out_streets[s['tsid']] = entry
        line = f"{s['tsid']} {s['label']}: {status} {len(spots)}/{s['archived']} from {len(placed)} of {len(rows)} pictures"
        if entry['seen']:
            line += f" ({len(entry['seen'])} more seen)"
        if args.only or status != 'no-picture':
            print(line)
        if args.crops and clusters:
            save_crops(s, placed, clusters, args.crops)
    applied = sum(len(v['spots']) for v in out_streets.values())
    print(f"{applied} spots applied on {sum(1 for v in out_streets.values() if v['spots'])} streets; statuses {dict(sorted(tally.items()))}")
    if args.dry:
        return 0
    if args.only and os.path.exists(OUT):
        # --only re-measures those streets and keeps every other street's entry as it was.
        out_streets = {**json.load(open(OUT))['streets'], **out_streets}
    out = {
        'source': 'Quoin spots measured by tools/quoin-spots/measure.py (#885, root R2) on players\' pictures of streets '
                  'the Eleven snaps never covered (the reference library\'s photos and frames linked to each street; '
                  'reference only, no pixels kept). Each picture is placed on its street (whole-street pictures by '
                  'their aspect, checked against the street\'s template; screenshots by NCC against the template) and '
                  'its quoins found with tools/snap-placements/quoins.py\'s matcher. Per street: archived = Quoin and '
                  'Coin objrefs in its 2012 file (the cap), status, spots [x, y, kind, confidence, picture] applied '
                  '(js/quoin-picture-spots-data.js), seen [x, y, kind, score, picture, why not applied], and the '
                  'pictures (file under the audit folder, fit, scale, offset: street = offset + picture px / scale, '
                  'match, hits) and how many pictures could not be used, by why (unused). Do not edit by hand: reviews.json holds the hand verdicts.',
        'thresholds': {'candidate': CANDIDATE, 'review': REVIEW, 'auto': AUTO, 'high': HIGH, 'fullMatch': FULL_MATCH, 'regMatch': REG_MATCH,
                       'minScale': MIN_SCALE, 'mergePx': MERGE_PX},
        'streets': out_streets,
    }
    with open(OUT, 'w') as f:
        f.write(dump(out))
    with open(JS_OUT, 'w') as f:
        f.write(js_module(out_streets))
    print(f'wrote {os.path.relpath(OUT, ROOT)} and {os.path.relpath(JS_OUT, ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
