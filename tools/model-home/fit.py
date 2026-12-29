#!/usr/bin/env python3
"""Measure a model home's layout.json from a saved whole-street picture (tools/model-home/readme.md).

The picture is reference only: it is read here and never shipped. What comes out is where Tiny Speck's own CC0
pieces stand: { n sprite, g layer, x centre, b foot, w, h, r degrees, flip }, all in picture px.

  W=<scratch folder with fit.json>    PY="uv run --with opencv-python-headless --with numpy --with scipy python3"
  $PY fit.py $W colour <sprite> <x> <foot> <w> <h> [flip]     the layer's brightness, contrast, saturation off one piece
  $PY fit.py $W find <layer> <out.json> <name,name,..> [--region x0,y0,x1,y1] [--rot | --rots " -42,75"] [--max 4]    where each piece stands (SIFT)
  $PY fit.py $W solve <in.json|-> <out.json> <hits.json,..> [--gain 600]   add the hits that make the picture, best first, then prune
  $PY fit.py $W place <in.json|-> <out.json> <pieces.json>    settle hand-placed pieces (a rough box each) to the pixel
  $PY fit.py $W fill <in.json> <out.json> <pieces.json> <seconds>    try loose ground pieces where the picture is still wrong
  $PY fit.py $W show <in.json> <out.png> [--region ..] [--zoom 1]     ours above, the picture below, the difference last

fit.json: { "target": "picture.png", "sky": ["9DBCCC", "4D4D4D"], "art": ["png"], "filters": { "mg": [24, -24, -20], .. },
"ignore": [[x0, y0, x1, y1], ..] } (filters as the street file's: brightness, contrast, saturation; ignore: players, animals,
plots). Art comes from assets-src/decos/groddle (2x), then the `art` folders for pieces not shipped yet.
"""
import functools, heapq, json, os, sys, time
from multiprocessing import Pool
import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'assets-src', 'decos', 'groddle')
WORK = sys.argv[1]
CFG = json.load(open(os.path.join(WORK, 'fit.json')))
LAYERS = CFG.get('layers', ['L2', 'L1', 'mg', 'mp'])  # back to front
# `flat` (tools/room-pieces): a layer is only a colour, and any piece may stand before or behind any other.
rank = lambda g: 0 if CFG.get('flat') else LAYERS.index(g)
SC = float(os.environ.get('SC', '1'))  # work at a share of the size: quicker, coarser
CAP = float(os.environ.get('CAP', '36'))  # one px can be this wrong and no more
cv2.setNumThreads(1)


def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def path(p):
    return os.path.join(WORK, p)


FULL = cv2.cvtColor(cv2.imread(path(CFG['target'])), cv2.COLOR_BGR2RGB).astype(np.float32)
T = FULL if SC == 1 else cv2.resize(FULL, None, fx=SC, fy=SC, interpolation=cv2.INTER_AREA)
H, W = T.shape[:2]
WT = np.ones((H, W), np.float32)
for q in CFG.get('ignore', []):
    a = [int(v * SC) for v in q]
    WT[a[1]:a[3], a[0]:a[2]] = 0


def cm(f):
    """A layer's colour matrix, as the client's ColorMatrixFilter makes it."""
    b, c, s = f[:3]
    lum = np.array([.212671, .71516, .072169])
    k = 1 + c / 100
    m, o = k * np.eye(3), np.full(3, 128 * (1 - k))
    sat = 1 + s / 100
    sm = sat * np.eye(3) + (1 - sat) * np.outer(np.ones(3), lum)
    if len(f) > 3:  # a tint (r, g, b, amount 0-1), laid on first (street-render.js glitchLayerMatrix)
        t, a = np.array(f[3:6]), f[6]
        m = m @ ((1 - a) * np.eye(3) + a * np.outer(t, lum))
    return sm @ m, sm @ o + b


@functools.lru_cache(None)
def art(n):
    for d in [SRC] + [path(p) for p in CFG.get('art', [])]:
        f = os.path.join(d, n + '.png')
        if os.path.exists(f):
            im = cv2.imread(f, -1)
            if im.ndim == 2:
                im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGRA)
            return cv2.cvtColor(im, cv2.COLOR_BGR2BGRA) if im.shape[2] == 3 else im
    raise SystemExit(f'no art for {n}')


@functools.lru_cache(600)
def pre(n, f, flip):
    a = art(n).astype(np.float32)[..., [2, 1, 0, 3]].copy()
    a[..., 3] /= 255
    a[..., :3] *= a[..., 3:]
    if flip:
        a = a[:, ::-1].copy()
    return cv2.resize(a, (max(2, a.shape[1] // f), max(2, a.shape[0] // f)), interpolation=cv2.INTER_AREA) if f > 1 else a


@functools.lru_cache(1500)
def _rast(n, cx, b, w, h, r, flip, g):
    cx, b, w, h = cx * SC, b * SC, w * SC, h * SC
    im = art(n)
    a = pre(n, max(1, int(min(im.shape[1] / w, im.shape[0] / h))), bool(flip))
    if a.shape[1] / w > 1.3 or a.shape[0] / h > 1.3:
        a = cv2.resize(a, (max(2, round(w)), max(2, round(h))), interpolation=cv2.INTER_AREA)
    h1, w1 = a.shape[:2]
    t = np.deg2rad(r)
    R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
    q = np.array([[-w / 2, -h], [w / 2, -h], [-w / 2, 0], [w / 2, 0]]) @ R.T + [cx, b]
    x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
    x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, [W, H])
    if x1 <= x0 or y1 <= y0:
        return None
    A = R @ np.diag([w / w1, h / h1])
    off = R @ np.array([-w / 2, -h]) + [cx - x0, b - y0]
    M = np.hstack([A, (off + A @ np.array([.5, .5]) - .5)[:, None]])
    out = cv2.warpAffine(a, M, (int(x1 - x0), int(y1 - y0)), flags=cv2.INTER_LINEAR)
    al = out[..., 3:]
    m, o = cm(CFG['filters'][g])
    rgb = np.clip(np.where(al > 1e-3, out[..., :3] / np.maximum(al, 1e-3), 0) @ m.T.astype(np.float32) + o.astype(np.float32), 0, 255) * al
    return int(x0), int(y0), np.dstack([rgb, al]).astype(np.float32)


def rast(d):
    return _rast(d['n'], d['x'], d['b'], d['w'], d['h'], d.get('r', 0), int(bool(d.get('flip'))), d['g'])


def sky():
    top, low = [np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) for c in CFG['sky']]
    y = (np.arange(H) + .5) / H
    return np.repeat((top + (low - top) * y[:, None])[:, None], W, 1).astype(np.float32)


SKY = sky()


def crop(d, x0, y0, x1, y1):
    r = rast(d)
    if r is None:
        return None
    x, y, a = r
    X0, Y0, X1, Y1 = max(x, x0), max(y, y0), min(x + a.shape[1], x1), min(y + a.shape[0], y1)
    return None if X1 <= X0 or Y1 <= Y0 else (X0 - x0, Y0 - y0, a[Y0 - y:Y1 - y, X0 - x:X1 - x])


def over(C, c):
    x, y, a = c
    s = C[y:y + a.shape[0], x:x + a.shape[1]]
    s *= 1 - a[..., 3:]
    s += a[..., :3]


def render(ds, box=None):
    box = box or (0, 0, W, H)
    C = SKY[box[1]:box[3], box[0]:box[2]].copy()
    for d in ds:
        c = crop(d, *box)
        if c:
            over(C, c)
    return C


def loss(C, box=None):
    x0, y0, x1, y1 = box or (0, 0, W, H)
    return np.minimum(np.abs(C - T[y0:y1, x0:x1]).mean(2), CAP) * WT[y0:y1, x0:x1]


def bbox(d):
    r = rast(d)
    return None if r is None else (r[0], r[1], r[0] + r[2].shape[1], r[1] + r[2].shape[0])


def tryadd(ds, d):
    """(how much better the picture gets with d in, the best index for it): below or above any piece of its layer."""
    bb = bbox(d)
    if bb is None:
        return 0, None
    gi = rank(d['g'])
    loc = [(i, c) for i, c in ((i, crop(q, *bb)) for i, q in enumerate(ds)) if c]
    of = lambda i: rank(ds[i]['g'])
    lo = max([k + 1 for k, (i, _) in enumerate(loc) if of(i) < gi], default=0)
    hi = min([k for k, (i, _) in enumerate(loc) if of(i) > gi], default=len(loc))
    under = SKY[bb[1]:bb[3], bb[0]:bb[2]].copy()
    base = under.copy()
    for _, c in loc:
        over(base, c)
    L0 = loss(base, bb).sum()
    S, Tn = np.zeros_like(base), np.ones(base.shape[:2] + (1,), np.float32)
    suf = [None] * len(loc) + [(S.copy(), Tn.copy())]
    for k in range(len(loc) - 1, lo - 1, -1):
        x, y, a = loc[k][1]
        sl = (slice(y, y + a.shape[0]), slice(x, x + a.shape[1]))
        S[sl] += a[..., :3] * Tn[sl]
        Tn[sl] *= 1 - a[..., 3:]
        suf[k] = (S.copy(), Tn.copy())
    for k in range(lo):
        over(under, loc[k][1])
    best = (0, None)
    for k in range(lo, hi + 1):
        P = under.copy()
        over(P, (0, 0, rast(d)[2]))
        s, t = suf[k]
        g = L0 - loss(s + P * t, bb).sum()
        if g > best[0]:
            best = (g, loc[k][0] if k < len(loc) else len(ds))
        if k < hi:
            over(under, loc[k][1])
    if best[1] is None:
        return best
    first = max([i + 1 for i, q in enumerate(ds) if rank(q['g']) < gi], default=0)
    last = min([i for i, q in enumerate(ds) if rank(q['g']) > gi], default=len(ds))
    return best[0], min(max(best[1], first), last)


STEPS = ((32, 24, 3), (16, 12, 2), (8, 8, 1), (4, 4, .5), (2, 2, .5), (1, 1, 0), (.5, .5, 0))


def refine(ds, d, steps=STEPS, size=True):
    best, i = tryadd(ds, d)
    for t, s, ro in steps:
        moved, n = True, 0
        while moved and n < 14:
            moved, n = False, n + 1
            mv = [('x', t), ('x', -t), ('b', t), ('b', -t)]
            if size:
                mv += [('w', s), ('w', -s), ('h', s), ('h', -s)] + ([('r', ro), ('r', -ro)] if ro else [])
            for k, v in mv:
                e = dict(d)
                e[k] = e.get(k, 0) + v
                if e['w'] < 6 or e['h'] < 4:
                    continue
                g, j = tryadd(ds, e)
                if g > best + 1:
                    best, i, d, moved = g, j, e, True
    return best, i, d


def prune(ds, thr):
    k = 0
    while k < len(ds):
        d, bb = ds[k], bbox(ds[k])
        rest = ds[:k] + ds[k + 1:]
        worth = 0 if bb is None else loss(render(rest, bb), bb).sum() - loss(render(ds, bb), bb).sum()
        if worth < thr and not d.get('keep'):
            ds = rest
        else:
            k += 1
    return ds


def line(d):
    return '%-34s %s x%.1f b%.1f %.1fx%.1f r%s%s' % (d['n'], d['g'], d['x'], d['b'], d['w'], d['h'], d.get('r', 0), ' F' if d.get('flip') else '')


def save(ds, f):
    json.dump(ds, open(path(f), 'w'), indent=0)
    D = np.abs(render(ds) - T).mean(2) * WT
    print('%d pieces, mean difference %.2f, px over 12: %.2f%%' % (len(ds), D.mean(), (D > 12).mean() * 100), flush=True)


# ---- find: SIFT on the picture against each piece at any size, the finds checked in the layer's own colours

def tilt(im, w, h, r, flip):
    a = im.astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    if flip:
        a = a[:, ::-1].copy()
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < im.shape[1] else cv2.INTER_LINEAR)
    if r:
        t = np.deg2rad(r)
        c, s = abs(np.cos(t)), abs(np.sin(t))
        W2, H2 = int(w * c + h * s) + 2, int(w * s + h * c) + 2
        M = cv2.getRotationMatrix2D((w / 2, h / 2), -r, 1)
        M[0, 2] += W2 / 2 - w / 2
        M[1, 2] += H2 / 2 - h / 2
        a = cv2.warpAffine(a, M, (W2, H2), flags=cv2.INTER_LINEAR)
    return a


SIFT = cv2.SIFT_create(nfeatures=0, contrastThreshold=0.004, edgeThreshold=30)
root = lambda d: np.sqrt(d / (d.sum(1, keepdims=True) + 1e-7))
KP = {}


def picture_points(region):
    if region not in KP:
        mk = None
        if region:
            mk = np.zeros((H, W), np.uint8)
            mk[region[1]:region[3], region[0]:region[2]] = 1
        k, d = SIFT.detectAndCompute(cv2.cvtColor(T.astype(np.uint8), cv2.COLOR_RGB2GRAY), mk)
        KP[region] = np.float32([q.pt for q in k]), root(d)
    return KP[region]


def right_px(d):
    """(share of its solid px right, right px on its lines, share of those)."""
    r = rast(d)
    if r is None:
        return 0, 0, 0
    x, y, a = r
    op = a[..., 3] > .98
    if op.sum() < 60:
        return 0, 0, 0
    g = cv2.cvtColor(a[..., :3].clip(0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    ed = op & (np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0)) + np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1)) > 30)
    ok = np.abs(a[..., :3] - T[y:y + a.shape[0], x:x + a.shape[1]]).max(2) < 14
    return float(ok[op].mean()), int((ok & ed).sum()), float((ok & ed).sum() / max(1, ed.sum()))


def find_one(job):
    n, g, region, rots, most = job
    pT, dT = picture_points(region)
    im = art(n)
    h0, w0 = im.shape[:2]
    found = []
    for flip in (0, 1):
        for r in rots:
            base = min(.5, 1800 / max(h0, w0))
            a = tilt(im, max(2, round(w0 * base)), max(2, round(h0 * base)), r, flip)
            al = a[..., 3:] / 255
            k, d = SIFT.detectAndCompute(cv2.cvtColor((a[..., :3] + 110 * (1 - al)).clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY), (a[..., 3] > 30).astype(np.uint8))
            if d is None or len(k) < 4:
                continue
            if len(k) > 900:
                o = np.argsort([-q.response for q in k])[:900]
                k, d = [k[i] for i in o], d[o]
            f = 2 * base
            p = np.float32([q.pt for q in k]) / f - np.array([a.shape[1] / 2, a.shape[0] / 2]) / f
            sim = root(d) @ dT.T
            K = min(12, sim.shape[1] - 1)
            idx = np.argpartition(-sim, K, axis=1)[:, :K]
            A, B = np.repeat(np.arange(len(k)), K), idx.ravel()
            good = sim[A, B] > .87
            A, B = A[good], B[good]
            for inst in range(25):
                if len(A) < 4:
                    break
                P, Q = p[A], pT[B]
                I, J = np.random.default_rng(inst).integers(0, len(A), (2, 1500))
                D = P[I] - P[J]
                ok = (np.abs(D) > 6).all(1)
                I, J, D = I[ok], J[ok], D[ok]
                S = (Q[I] - Q[J]) / D
                ok = ((S > .2) & (S < most)).all(1) & (np.abs(np.log(np.abs(S[:, 0] / S[:, 1]) + 1e-9)) < (.35 if r else .9))
                I, S = I[ok], S[ok]
                if not len(I):
                    break
                O = Q[I] - S * P[I]
                e = np.abs(P[None] * S[:, None] + O[:, None] - Q[None]).max(2) < 2.5
                b = int(e.sum(1).argmax())
                if len(set(A[e[b]])) < 4:
                    break
                s, o, w = S[b], O[b], e[b]
                for _ in range(3):
                    try:
                        fit = np.array([np.polyfit(P[w, i], Q[w, i], 1) for i in (0, 1)])
                    except Exception:
                        break
                    s, o = fit[:, 0], fit[:, 1]
                    w = np.abs(P * s + o - Q).max(1) < 2
                    if w.sum() < 4:
                        break
                far = np.abs(P * s + o - Q).max(1) > 4
                inl = len(set(A[w]))
                if far.all():
                    break
                A, B = A[far], B[far]
                ww, hh = float(w0 / 2 * s[0]), float(h0 / 2 * s[1])
                if not (5 < ww < 6000 and 5 < hh < 3000):
                    continue
                t = np.deg2rad(r)
                hit = dict(n=n, g=g, x=round(float(o[0] - np.sin(t) * hh / 2), 1), b=round(float(o[1] + np.cos(t) * hh / 2), 1), w=round(ww, 1), h=round(hh, 1), r=r, flip=flip)
                cov, edge, share = right_px(hit)
                if edge > 25 and (share > .12 or inl > 14):
                    found.append(dict(hit, inl=inl, cov=round(cov, 2), edge=edge, share=round(share, 2)))
    found.sort(key=lambda q: -q['edge'])
    out = []
    for q in found:
        if all(abs(q['x'] - v['x']) > 6 or abs(q['b'] - v['b']) > 6 for v in out):
            out.append(q)
    return out


def _gain(a):
    return tryadd(*a)[0]


def _settle(a):
    ds, d, steps, size = a
    return refine(ds, d, steps, size)


def pieces(f):
    ds = [] if f == '-' else json.load(open(path(f)))
    ds = ds['decos'] if isinstance(ds, dict) else ds
    return [dict(d, r=d.get('r', 0), flip=int(bool(d.get('flip')))) for d in ds]


def main():
    cmd, a = sys.argv[2], [v for v in sys.argv[3:]]
    region = tuple(int(v) for v in opt('--region').split(',')) if opt('--region') else None
    if cmd == 'colour':
        from scipy.optimize import least_squares
        n, x, b, w, h = a[0], *[float(v) for v in a[1:5]]
        CFG['filters']['raw'] = [0, 0, 0]
        X, Y, q = _rast(n, x, b, w, h, 0, int('flip' in a), 'raw')
        m = q[..., 3] > .99
        A, B = q[..., :3][m], T[Y:Y + q.shape[0], X:X + q.shape[1]][m]
        f = lambda v: (np.clip(A @ cm(v)[0].T + cm(v)[1], 0, 255) - B).ravel()
        r = least_squares(f, [10, -10, -20], loss='soft_l1', f_scale=2)
        print(n, len(A), 'px', np.round(r.x, 1).tolist(), 'median error %.2f' % np.median(np.abs(f(r.x))))
    elif cmd == 'find':
        rots = [int(v) for v in opt('--rots').split(',')] if opt('--rots') else [0, -4, 4, -8, 8, -12, 12, -18, 18, -25, 25] if '--rot' in a else [0]
        out = []
        with Pool(int(os.environ.get('WORKERS', '6'))) as p:
            for v in p.imap_unordered(find_one, [(n, a[0], region, rots, float(opt('--max', '4'))) for n in a[2].split(',')]):
                out += v
        out.sort(key=lambda q: -q['edge'])
        json.dump(out, open(path(a[1]), 'w'), indent=0)
        for q in out[:int(opt('--top', '60'))]:
            print(line(q), 'inl%d right %.2f lines %d %.2f' % (q['inl'], q['cov'], q['edge'], q['share']))
    elif cmd == 'solve':
        ds, thr = pieces(a[0]), float(opt('--gain', '600')) * SC * SC
        hy = [h for f in a[2].split(',') for h in pieces(f)]
        with Pool(int(os.environ.get('WORKERS', '6'))) as p:
            gs = p.map(_gain, [(ds, h) for h in hy], chunksize=4)
        heap = [(-g, k) for k, g in enumerate(gs) if g > thr]
        heapq.heapify(heap)
        while heap:
            _, k = heapq.heappop(heap)
            g, i = tryadd(ds, hy[k])
            if g <= thr:
                continue
            if heap and g < -heap[0][0]:
                heapq.heappush(heap, (-g, k))
                continue
            ds.insert(i, {q: hy[k][q] for q in ('n', 'g', 'x', 'b', 'w', 'h', 'r', 'flip')})
            print('+%d' % g, line(hy[k]), flush=True)
        save(prune(ds, thr * .7), a[1])
    elif cmd == 'place':
        ds = pieces(a[0])
        with Pool(int(os.environ.get('WORKERS', '6'))) as p:
            for d in pieces(a[2]):
                ways = [dict(d, flip=f) for f in ((0, 1) if d.get('either') else (d['flip'],))]
                g, i, e = max(p.map(_settle, [(ds, w, STEPS[int(d.get('from', 1)):], not d.get('fixed')) for w in ways]), key=lambda r: r[0])
                print('%+d' % g, line(e), '' if i is not None else 'LEFT OUT', flush=True)
                if i is not None:
                    ds.insert(i, {q: e[q] for q in ('n', 'g', 'x', 'b', 'w', 'h', 'r', 'flip', 'keep') if q in e})
        save(ds, a[1])
    elif cmd == 'fill':
        # pieces.json: { "<layer>": { "area": [x0, y0, x1, y1], "pieces": { "<sprite>": [w, h] } } }
        ds, kit, end = pieces(a[0]), json.load(open(path(a[2]))), time.time() + float(a[3])
        thr = float(opt('--gain', '600')) * SC * SC
        rng = np.random.default_rng(int(opt('--seed', '3')))
        with Pool(int(os.environ.get('WORKERS', '6'))) as p:
            while time.time() < end:
                D = cv2.GaussianBlur(loss(render(ds)), (0, 0), 5)
                D[D < 3] = 0
                if not D.any():
                    break
                P = (D ** 1.3).ravel()
                P /= P.sum()
                tries = []
                for _ in range(96):
                    y, x = divmod(rng.choice(len(P), p=P), W)
                    x, y = x / SC, y / SC
                    gs = [g for g, k in kit.items() if k['area'][0] <= x < k['area'][2] and k['area'][1] <= y < k['area'][3]]
                    if not gs:
                        continue
                    g = gs[rng.integers(len(gs))]
                    n = list(kit[g]['pieces'])[rng.integers(len(kit[g]['pieces']))]
                    (w, h), k = kit[g]['pieces'][n], rng.uniform(.75, 1.3)
                    tries.append(dict(n=n, g=g, x=x + rng.uniform(-.3, .3) * w, b=y + h * rng.uniform(.3, .9), w=w * k, h=h * k, r=float(rng.choice([0, 0, 0, -6, 6]) if g == 'mg' else 0), flip=int(rng.integers(2))))
                hits = [r for r in p.map(_settle, [(ds, s, ((24, 16, 3), (8, 8, 1), (4, 4, 0)), True) for s in tries], chunksize=2) if r[0] > thr]
                used, k = [], 0
                for _, _, d in sorted(hits, key=lambda r: -r[0]):
                    b = bbox(d)
                    if b is None or any(b[0] < u[2] and u[0] < b[2] and b[1] < u[3] and u[1] < b[3] for u in used):
                        continue
                    g, i = tryadd(ds, d)
                    if g > thr:
                        ds.insert(i, d)
                        used.append(b)
                        k += 1
                    if k >= 8:
                        break
                print(k, 'more,', len(ds), 'pieces, loss %.0f' % loss(render(ds)).sum(), flush=True)
        save(prune(ds, thr * .7), a[1])
    elif cmd == 'show':
        x0, y0, x1, y1 = [int(v * SC) for v in (region or (0, 0, FULL.shape[1], FULL.shape[0]))]
        C = render(pieces(a[0]), (x0, y0, x1, y1))
        t = T[y0:y1, x0:x1]
        D = np.repeat((np.abs(C - t).mean(2) * 5)[..., None], 3, 2)
        im = np.vstack([C, t] + ([D] if '--diff' in a else [])).clip(0, 255).astype(np.uint8)
        z = float(opt('--zoom', '1'))
        cv2.imwrite(a[1], cv2.resize(im[..., ::-1], None, fx=z, fy=z, interpolation=cv2.INTER_AREA))
        print('mean difference %.2f, px over 12: %.2f%%' % (np.abs(C - t).mean(), (np.abs(C - t).mean(2) > 12).mean() * 100))


if __name__ == '__main__':
    main()
