"""A room's layout out of a whole-street picture (readme.md): search, solve, colour and order in one go.

  PY="uv run --with opencv-python-headless --with numpy --with scipy python3"
  $PY measure.py find <work> <picture.png> [--gamma 1] [--region x0,y0,x1,y1] [--zoom 2] [--only name,name] [--more folder,folder]
      hits.json: every piece found, its box solved to the pixel, and its layer's colour (brightness, contrast, saturation).
      Run it again with --region and --zoom for small pieces, --only for a likely list: new hits are added to the old.
  $PY measure.py names <work> --region x0,y0,x1,y1    pieces by colour alone, for what SIFT cannot see (plain, stretched, small)
  $PY measure.py colours <work>                       solve the layer colours of every hit again
  $PY measure.py order <work> [--gain 400]            layout.json: the hits that make the picture, back to front, by layer
  $PY measure.py show <work> [--region ..] [--zoom 1] show.png: ours, the picture, the difference (black is right)
  $PY measure.py add <work> <pieces.json>             settle hand-placed pieces from a rough box [{n,g,x,b,w,h,r,flip,fixed}] into layout.json

<work>/fit.json is written by `find` and is tools/model-home/fit.py's own: change its sky, layers or ignore boxes (players, HUD) by hand.
Pieces: x the centre, b the foot, w h as drawn, r degrees about the foot, flip mirrored. Pictures are reference only and stay out of the repo.
"""
import glob, json, math, os, subprocess, sys
for v in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(v, '1')  # each worker is one thread; numpy's own would swamp the machine
import cv2
import numpy as np
from multiprocessing import Pool

cv2.setNumThreads(1)
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'assets-src', 'decos', 'groddle')
MORE = os.path.expanduser(os.environ.get('GRODDLE_MORE_DECOS', os.path.join(HERE, '..', '..', '..', 'research', 'hunts', '2026-11-08-coral-caves', 'raw', 'coU-decos', '_png-2x')))
FIT = os.path.join(HERE, '..', 'model-home', 'fit.py')
CMD, WORK = sys.argv[1], sys.argv[2]
P = lambda f: os.path.join(WORK, f)


def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def library(more=''):
    out = {os.path.basename(f)[:-4]: f for f in glob.glob(os.path.join(MORE, '**', '*.png'), recursive=True)}
    for d in filter(None, more.split(',')):
        out.update({os.path.basename(f)[:-4]: f for f in glob.glob(os.path.join(d, '*.png'))})
    out.update({os.path.basename(f)[:-4]: f for f in glob.glob(os.path.join(SRC, '*.png'))})
    return out


REGION = [int(v) for v in opt('--region').split(',')] if opt('--region') else None
ZOOM = float(opt('--zoom', '1'))
GAMMA = float(opt('--gamma', '1'))
lift = lambda a: (255 * (a.astype(np.float32) / 255) ** (1 / GAMMA)).astype(np.uint8) if GAMMA != 1 else a
rootsift = lambda d: np.sqrt(d / (d.sum(1, keepdims=True) + 1e-7)).astype(np.float32)
S = cv2.SIFT_create(contrastThreshold=0.005, edgeThreshold=25)
PIC = None


def picture():
    global PIC, KT, DT, FL, TREE
    from scipy.spatial import cKDTree
    PIC = cv2.imread(P('picture.png'))[:, :, :3]
    x0, y0, x1, y1 = REGION or (0, 0, PIC.shape[1], PIC.shape[0])
    g = lift(cv2.cvtColor(PIC[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY))
    if ZOOM != 1:
        g = cv2.resize(g, None, fx=ZOOM, fy=ZOOM, interpolation=cv2.INTER_CUBIC if ZOOM > 1 else cv2.INTER_AREA)
    k, d = S.detectAndCompute(g, None)
    KT = np.float32([q.pt for q in k]) / ZOOM + [x0, y0]
    KT = KT.astype(np.float32)
    DT = rootsift(d)
    FL = cv2.FlannBasedMatcher(dict(algorithm=1, trees=4), dict(checks=40))
    FL.add([DT])
    FL.train()
    TREE = cKDTree(KT)


def art(f, scale, flip):
    im = cv2.imread(f, -1)
    if im is None or im.ndim < 3 or im.shape[2] < 4:
        return None
    a = cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else im
    if min(a.shape[:2]) < 8:
        return None
    return a[:, ::-1].copy() if flip else a


def keys(a, most):
    al = a[..., 3:] / 255.
    k, d = S.detectAndCompute(cv2.cvtColor((a[..., :3] * al + 90 * (1 - al)).astype(np.uint8), cv2.COLOR_BGR2GRAY), (a[..., 3] > 60).astype(np.uint8))
    if d is None or not len(k):
        return np.zeros((0, 2), np.float32), None
    if len(k) > most:
        o = np.argsort([-q.response for q in k])[:most]
        k, d = [k[i] for i in o], d[o]
    return np.float32([q.pt for q in k]), rootsift(d)


def tight(f, name, flip, M0, s0):
    """Every match near where the first find says, solved again and again as a full affine."""
    im = cv2.imread(f, -1)
    h, w = im.shape[:2]
    sc = min(1, max(.25, s0 * max(1, ZOOM)))
    a = art(f, sc, flip)
    kp, d = keys(a, 1600)
    if d is None:
        return None
    pts = kp / sc / 2 - np.array([w / 4, h / 4])
    M, m = M0, None
    for tl in (12, 5, 2.5, 2):
        G = pts @ M[:, :2].T + M[:, 2]
        near = TREE.query_ball_point(G, tl)
        own = np.repeat(np.arange(len(near)), [len(v) for v in near])
        if len(own) < 7:
            return None
        there = np.concatenate([v for v in near if v]).astype(int)
        e = np.einsum('ij,ij->i', DT[there], d[own])
        o = np.lexsort((e, own))
        last = o[np.r_[own[o][1:] != own[o][:-1], True]]
        last = last[e[last] > .86]
        A, B = list(pts[own[last]]), list(KT[there[last]])
        if len({(round(float(q[0])), round(float(q[1]))) for q in A}) < (12 if tl == 12 else 7):
            return None
        M2, m = cv2.estimateAffine2D(np.float32(A), np.float32(B), ransacReprojThreshold=max(.8, tl / 5), maxIters=3000)
        if M2 is None:
            return None
        M = M2
    sx, sy = math.hypot(M[0, 0], M[1, 0]), math.hypot(M[0, 1], M[1, 1])
    r, r2 = math.degrees(math.atan2(M[1, 0], M[0, 0])), math.degrees(math.atan2(-M[0, 1], M[1, 1]))
    if abs((r - r2 + 180) % 360 - 180) > 2.2 or not (.05 < sx < 6 and .05 < sy < 6) or max(sx, sy) / min(sx, sy) > 6:
        return None
    hh = h / 2 * sy
    t = math.radians(r)
    inl = len({(round(float(q[0]), 1), round(float(q[1]), 1)) for q, ok in zip(A, m.ravel()) if ok})
    return dict(n=name, x=round(float(M[0, 2]) - math.sin(t) * hh / 2, 1), b=round(float(M[1, 2]) + math.cos(t) * hh / 2, 1), w=round(w / 2 * sx, 1), h=round(hh, 1), r=round(r, 1) if abs(r) > .35 else 0, flip=int(flip), inl=inl)


def one(job):
    name, f = job
    out = []
    for flip in (0, 1):
        im = cv2.imread(f, -1)
        if im is None or im.ndim < 3 or im.shape[2] < 4:
            return []
        h, w = im.shape[:2]
        s = min(.5, 1500 / max(h, w))
        a = art(f, s, flip)
        if a is None:
            return []
        kp, d = keys(a, 900)
        if d is None or len(kp) < 6:
            continue
        A, B = [], []
        for r in FL.knnMatch(d, k=6):
            for q in r:
                if q.distance < .43:
                    A.append(kp[q.queryIdx])
                    B.append(KT[q.trainIdx])
        A, B = np.float32(A), np.float32(B)
        for _ in range(10):
            if len(A) < 8:
                break
            M, mask = cv2.estimateAffinePartial2D(A, B, method=cv2.RANSAC, ransacReprojThreshold=4, maxIters=900, confidence=.99)
            if M is None:
                break
            inl = mask.ravel() > 0
            u = len({tuple(q) for q in A[inl]})
            if u < 8:
                break
            sc = float(np.hypot(M[0, 0], M[1, 0])) * s * 2
            if .08 < sc < 5:
                c = M @ np.array([a.shape[1] / 2, a.shape[0] / 2, 1])
                M0 = np.hstack([M[:, :2] * s * 2, c[:, None]])
                t = tight(f, name, flip, M0, sc)
                if t:
                    out.append(t)
            A, B = A[~inl], B[~inl]
    return out


def cm(v):
    """A layer's colours: brightness, contrast, saturation, then a tint's r g b (0-1) and amount (0-1), which goes on first."""
    b, c, s, tr, tg, tb, ta = [*v, 1, 1, 1, 0][:7]
    lum = np.array([.212671, .71516, .072169])
    k = 1 + c / 100
    m, o = k * ((1 - ta) * np.eye(3) + ta * np.outer([tr, tg, tb], lum)), np.full(3, 128 * (1 - k))
    sat = 1 + s / 100
    sm = sat * np.eye(3) + (1 - sat) * np.outer(np.ones(3), lum)
    return sm @ m, sm @ o + b


def patch(d, f):
    """The piece as drawn (rgb, solid mask) and the picture under it."""
    im = cv2.imread(f, -1)
    if d['flip']:
        im = im[:, ::-1].copy()
    h, w = im.shape[:2]
    k = max(1, int(min(w / max(1, d['w']), h / max(1, d['h']))))
    if k > 1:
        im = cv2.resize(im, (max(2, w // k), max(2, h // k)), interpolation=cv2.INTER_AREA)
        h, w = im.shape[:2]
    t = math.radians(d['r'])
    R = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
    A = R @ np.diag([d['w'] / w, d['h'] / h])
    o = R @ np.array([-d['w'] / 2, -d['h']]) + [d['x'], d['b']]
    q = np.array([[0, 0], [w, 0], [0, h], [w, h]]) @ A.T + o
    x0, y0 = np.maximum(np.floor(q.min(0)).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int), [PIC.shape[1], PIC.shape[0]])
    if x1 - x0 < 3 or y1 - y0 < 3:
        return None
    M = np.hstack([A, (o - [x0, y0] + A @ np.array([.5, .5]) - .5)[:, None]])
    out = cv2.warpAffine(im, M, (int(x1 - x0), int(y1 - y0)), flags=cv2.INTER_LINEAR)
    return out[..., 2::-1].astype(np.float32), out[..., 3] > 250, PIC[y0:y1, x0:x1, ::-1].astype(np.float32)


def colour(job):
    """The layer colour that turns the art into the picture, and how much of the piece shows."""
    from scipy.optimize import least_squares
    d, f = job
    q = patch(d, f)
    if q is None or q[1].sum() < 40:
        return dict(d, c=None, right=0)
    a, m, p = q
    m = cv2.erode(m.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    A, B = a[m], p[m]
    if len(A) < 40:
        return dict(d, c=None, right=0)
    if len(A) > 6000:
        i = np.random.default_rng(1).choice(len(A), 6000, replace=False)
        A, B = A[i], B[i]
    f2 = lambda v: (np.clip(A @ cm(v)[0].T + cm(v)[1], 0, 255) - B).ravel()
    share = lambda v: float((np.abs(f2(v)).reshape(-1, 3).max(1) < 9).mean())
    lo, hi = [-255, -65, -100, 0, 0, 0, 0], [255, 100, 100, 1, 1, 1, 1]
    if d.get('try'):  # a layer already known: is this piece in it?
        k = max(d['try'], key=share)
        if share(k) > .3:
            return dict({q: v for q, v in d.items() if q != 'try'}, c=k, right=round(share(k), 2), px=int(m.sum()))
    # Simplest first: as painted, then brightness, contrast and saturation, then a tint too, each only if it explains much more.
    c, right = [0, 0, 0], share([0, 0, 0])
    for n, starts in ((3, ([0, 0, 0], [-40, -20, -20], [20, -20, -20])), (7, ([-20, -20, -20, .5, .4, .5, .3], [-60, -40, -30, .3, .3, .5, .5], [10, -10, -20, .8, .8, 1, .4]))):
        for start in starts:
            r = least_squares(f2, start, loss='cauchy', f_scale=2, bounds=(lo[:n], hi[:n]))
            q = share(r.x)
            if q > right + (.03 if n == 3 else .06):
                c, right = [round(float(v), 1 if i < 3 else 3) for i, v in enumerate(r.x)], q
    return dict({q: v for q, v in d.items() if q != 'try'}, c=c, right=round(right, 2), px=int(m.sum()))


def same(a, b):
    return a['n'] == b['n'] and a['flip'] == b['flip'] and abs(a['x'] - b['x']) < 5 and abs(a['b'] - b['b']) < 5 and abs(a['w'] - b['w']) < 8


def merge(old, new):
    out = list(old)
    for d in sorted(new, key=lambda q: -q['inl']):
        k = next((i for i, q in enumerate(out) if same(q, d)), None)
        if k is None:
            out.append(d)
        elif d['inl'] > out[k]['inl']:
            out[k] = d
    return out


def say(d):
    return '%-40s x%-7.1f b%-7.1f %6.1f x %-6.1f r%-6s %s inl %-4d right %.2f %s' % (d['n'], d['x'], d['b'], d['w'], d['h'], d['r'], 'F' if d['flip'] else ' ', d['inl'], d['right'], d['c'])


def like(a, b, tol=7):
    """Do two layer colours come to the same thing on real art colours?"""
    g = np.array([[r, q, u] for r in (30, 110, 190) for q in (30, 110, 190) for u in (30, 110, 190)], float)
    A, B = [np.clip(g @ cm(v)[0].T + cm(v)[1], 0, 255) for v in (a, b)]
    return float(np.abs(A - B).mean()) < tol


def layers(hits):
    """Hits whose colours come to the same are one layer: greedily, the best shown first."""
    L = []
    for d in sorted(hits, key=lambda q: -q['right'] * min(q.get('px', 0), 20000)):
        g = next((l for l in L if like(l['c'], d['c'])), None)
        if g is None:
            g = dict(c=d['c'], n=0)
            L.append(g)
        g['n'] += 1
        d['l'] = L.index(g)
    return L


def turn():
    """At most two searches at a time on this machine: each holds gigabytes of points."""
    import fcntl, time
    files = [open(os.path.join(os.path.expanduser('~/.cache'), f'room-pieces-{i}.lock'), 'w') for i in (0, 1)]
    while True:
        for f in files:
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return f
            except OSError:
                pass
        time.sleep(2)


def main():
    os.environ.setdefault('WORKERS', '3')
    if CMD in ('find', 'colours'):
        held = turn()  # noqa: F841 (kept open until the end)
    if CMD == 'find':
        os.makedirs(WORK, exist_ok=True)
        if len(sys.argv) > 3 and sys.argv[3].endswith('.png'):
            cv2.imwrite(P('picture.png'), cv2.imread(sys.argv[3])[:, :, :3])
        lib = library(opt('--more', ''))
        names = opt('--only').split(',') if opt('--only') else sorted(lib)
        picture()
        with Pool(int(os.environ.get('WORKERS', '3')), initializer=picture) as p:
            found = [d for r in p.imap_unordered(one, [(n, lib[n]) for n in names if n in lib], chunksize=6) for d in r]
            found = merge([], found)
            found = p.map(colour, [(d, lib[d['n']]) for d in found], chunksize=2)
            sure = [l['c'] for l in layers([d for d in found if d['c'] and d['right'] > .45 and d.get('px', 0) > 400])]
            if sure:
                found = [d if d['c'] and d['right'] > .6 else q for d, q in zip(found, p.map(colour, [(dict(d, **{'try': sure}), lib[d['n']]) for d in found], chunksize=2))]
        good = [d for d in found if d['c'] and (d['right'] > .12 and d['inl'] >= 9 or d['inl'] >= 25)]
        old = json.load(open(P('hits.json'))) if os.path.exists(P('hits.json')) else []
        hits = merge(old, good)
        json.dump(hits, open(P('hits.json'), 'w'), indent=0)
        for d in sorted(good, key=lambda q: -q['inl']):
            print(say(d), '' if os.path.exists(os.path.join(SRC, d['n'] + '.png')) else 'NOT SHIPPED YET')
        print(len(good), 'found,', len(hits), 'in all')
        if not os.path.exists(P('fit.json')):
            H = PIC.shape[0]
            edge = np.concatenate([PIC[:, :6], PIC[:, -6:]], 1)
            col = lambda y: '%02X%02X%02X' % tuple(int(v) for v in np.median(edge[y], 0)[::-1])
            json.dump(dict(target='picture.png', sky=[col(0), col(H - 1)], art=[], layers=[], filters={}, ignore=[]), open(P('fit.json'), 'w'))
    elif CMD == 'colours':
        lib, hits = library(opt('--more', '')), json.load(open(P('hits.json')))
        picture()
        with Pool(int(os.environ.get('WORKERS', '3')), initializer=picture) as p:
            hits = p.map(colour, [(d, lib[d['n']]) for d in hits], chunksize=2)
            sure = [l['c'] for l in layers([d for d in hits if d['c'] and d['right'] > .45 and d.get('px', 0) > 400])]
            hits = [d if d['c'] and d['right'] > .6 else q for d, q in zip(hits, p.map(colour, [(dict(d, **{'try': sure}), lib[d['n']]) for d in hits], chunksize=2))] if sure else hits
        json.dump([d for d in hits if d['c']], open(P('hits.json'), 'w'), indent=0)
        for d in sorted(hits, key=lambda q: -q['inl']):
            print(say(d))
    elif CMD == 'names':
        lib = library(opt('--more', ''))
        x0, y0, x1, y1 = REGION
        px = cv2.imread(P('picture.png'))[y0:y1, x0:x1, :3].reshape(-1, 1, 3)

        def hist(v):
            lab = cv2.cvtColor(v.reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(float)
            h, _ = np.histogramdd(lab, bins=(16, 40, 40), range=((0, 256), (88, 168), (88, 200)))
            return (h / max(1, h.sum())).ravel()
        q, R = hist(px), []
        for n, f in lib.items():
            im = cv2.imread(f, -1)
            if im is None or im.ndim < 3 or im.shape[2] < 4:
                continue
            im = im[::4, ::4]
            m = im[..., 3] > 200
            if m.sum() > 30:
                R.append((float(np.minimum(q, hist(im[m][:, :3])).sum()), n, im.shape[1] * 2, im.shape[0] * 2))
        for s, n, w, h in sorted(R, reverse=True)[:int(opt('--top', '24'))]:
            print('%.2f %s (%d x %d)' % (s, n, w, h))
    elif CMD == 'order':
        hits, lib = json.load(open(P('hits.json'))), library(opt('--more', ''))
        cfg = json.load(open(P('fit.json')))
        L = layers(hits)
        cfg['layers'] = [f'c{i}' for i in range(len(L))]
        cfg['filters'] = {f'c{i}': l['c'] for i, l in enumerate(L)}
        cfg['art'] = sorted({os.path.relpath(os.path.dirname(lib[d['n']]), WORK) for d in hits if not os.path.exists(os.path.join(SRC, d['n'] + '.png'))} | set(cfg.get('art', [])))
        # Order of the layers: a layer whose pieces hide another's is in front of it. Everything goes in one list, back to front.
        for d in hits:
            d['g'] = f"c{d['l']}"
        cfg['flat'] = True
        json.dump(cfg, open(P('fit.json'), 'w'), indent=0)
        json.dump(hits, open(P('ready.json'), 'w'), indent=0)
        for i, l in enumerate(L):
            print(f'c{i}', l['c'], l['n'], 'pieces')
        run('solve', os.path.basename(P('layout.json')) if '--keep' in sys.argv else '-', 'layout.json', 'ready.json', '--gain', opt('--gain', '400'))
    elif CMD == 'show':
        extra = ['--region', opt('--region')] if opt('--region') else []
        run('show', 'layout.json', P('show.png'), '--diff', '--zoom', opt('--zoom', '1'), *extra)
    elif CMD == 'add':
        import shutil
        shutil.copy(sys.argv[3], P('_add.json'))
        run('place', 'layout.json', 'layout.json', '_add.json')


def run(*a):
    subprocess.run([sys.executable, FIT, WORK, *a], check=True)


if __name__ == '__main__':
    main()
