#!/usr/bin/env python3.11
"""House door decos without the For Sale sign, and the For Sale art for houses that are for sale
(Austin 2026-11-01: "I can't imagine the for sale being shown on them").

Tiny Speck's POL house decos (pol_ext_meadow.swf door_asset_house_{large,medium,small}_0N, CC0)
carry a `sign` MovieClip on their root timeline, a wooden "For Sale" board on a post at the left of
the house. The client showed it only for a house that was for sale: DoorView.as 50-56 and 228-232
(`if (_door.for_sale) showSign(); else hideSign();`, `_decoAsset.sign.visible = false`), the
server's door `for_sale` flag (location.js 2313/2436, inc_pols.js pols_is_for_sale). A static
render, and the Children of Ur PNG exports the game shipped before, show it on every house, so the
player's own house on their home street, the neighbours' houses and every owned house on a public
street all looked for sale.

This tool:
1. renders each such deco's SWF twice (as it is, and with the sign dropped: build.py
   default_state / swfinfo.drop_root_places), and takes the sign's pixels from the difference;
2. writes a sign-free copy of the deco's source PNG to assets-src/decos/door-signs/<deco>.png:
   the old PNG, with the sign's pixels (grown 3 px, feathered 1 px) taken from the sign-free
   render, aligned onto the PNG (several kept PNGs sit a few px off the SWF stage, so the offset
   is measured: alpha bounding boxes, then the best colour match within 4 px). Nothing else in
   the PNG changes, so the art keeps its size, registration and anchor;
3. runs build.py on those decos: build.py renders the SWFs without the sign (HIDDEN_BY_DEFAULT)
   and compares/keeps against the sign-free sources, so the shipped <deco>.webp and
   <deco>@1.5x.webp are the not-for-sale houses at the same tiers as before;
4. writes the For Sale art, the deco as it was (the SWF render with its sign, or the old PNG for
   decos kept as their PNG), to public/assets/decos/door-signs/<deco>__forsale.webp, or
   <deco>__forsale@1.5x.webp for decos with a 3x file: one file per deco, its best tier (a door is
   drawn at its own rect, about 9 texels per world pixel). js/door-sign-art.js lists them and
   features/doors-feature.js draws a door with `for_sale` (public POL streets) from it.
The house `plate` stays blank (showNumber writes digits on it only for a numbered door; the
remake labels numbered doors with its own plate). These decos have no keyholes (no showLock).

door-signs.json records, per deco, its inputs, the measured offset, the sign's box in the 2x
art, and the check: the shipped house and its For Sale art must differ inside the sign's box
(`sign_diff`) and agree outside it (`rest_diff`).

Usage (python3.11 has numpy + Pillow; FFDec needs Java 21; cwebp 1.6):
  python3.11 -I tools/deco-pipeline/door-signs.py --work <scratch dir> [--force]
  python3.11 -I tools/deco-pipeline/door-signs.py --work <scratch dir> --borrowed   (only the snow houses' For Sale art)
  python3.11 -I tools/deco-pipeline/door-signs.py --check     (no rendering; exit 1 on any problem)
"""
import argparse, json, os, shutil, subprocess, sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import build  # noqa: E402  (paths, FFDec, default_state, stage_resample, encode)
audit = build.audit
swfinfo = build.swfinfo

OUT = os.path.join(build.PUBLIC, 'assets', 'decos', 'door-signs')
STATE_SRC = build.STATE_SRC
PLAN = os.path.join(HERE, 'door-signs.json')
JS = os.path.join(build.PUBLIC, 'js', 'door-sign-art.js')
VERSION = 1
GROW = 3            # px the sign's pixels are grown by before the sign-free render replaces them
SIGN_MIN = 20.0     # check: mean premultiplied difference inside the sign's box, at least
REST_MAX = 1.5      # check: mean premultiplied difference outside it, at most
# Per deco, where the 2x house and the 3x For Sale art resampled to 2x differ more by lossy grain alone:
# the apartment door is fine wood grain all over (its two 3x files agree to 0.74 outside the sign).
REST_MAX_FOR = {'door_asset_apartment_pol': 2.0}
# Per deco, a board hung on a long rope: its box is mostly the thin rope, so the box's mean difference is lower
# (treehouses gf02 and gf04, 2026-12-05: board and rope gone in the shipped door, 15.87 and 19.18).
SIGN_MIN_FOR = {'door_asset_treehouse_02': 15.0, 'door_asset_treehouse_04': 15.0}
# Homes for sale whose art has no `sign` of its own (the snow houses of js/lot-houses.js SNOW_HOUSES, drawn as scenery): the
# For Sale art is the deco with another house's `sign`, at the size it stands beside that house, on the ground in front.
# `w`: how wide the house stands in the game; `foot`: where the middle of the sign's foot is, shares of the art. The deco
# itself is untouched. door-signs.json `borrowed` records them; --borrowed makes only these.
BORROWED = {
    'k03_igloo_01': {'from': 'door_asset_alakol_1', 'w': 401, 'foot': [0.70, 0.995]},
    'k03_snowcastle_01': {'from': 'door_asset_alakol_1', 'w': 560, 'foot': [0.70, 0.955]},
    'k03_logcabin_01': {'from': 'door_asset_alakol_1', 'w': 461, 'foot': [0.72, 0.995]},
    'k03_gingerbreadhouse_01': {'from': 'door_asset_alakol_1', 'w': 415, 'foot': [0.76, 0.985]},
}


def sign_decos(work, index=None):
    """{deco: original SWF path} for manifest decos whose SWF places a `sign` on its root timeline."""
    plan = build.read_plan()['decos']
    index = index or audit.bundle_index()
    out = {}
    for n in json.load(open(build.MANIFEST)):
        label = (plan.get(n) or {}).get('swf')
        if not label:
            continue
        b = label[len('bundle:'):].split('#')[0] if label.startswith('bundle:') else None
        if b and n not in index.get(b, {}):
            continue
        swf = audit.swf_path(label, work, index)
        if 'sign' in swfinfo.root_names(swf):
            out[n] = swf
    return out


def file_name(deco, hires):
    return f'{deco}__forsale{"@1.5x" if hires else ""}.webp'


# ---------- images ----------

def arr(img):
    return np.asarray(img, dtype=np.float32)


def shift(x, dx, dy):
    """x moved right dx and down dy, zero fill."""
    out = np.zeros_like(x)
    h, w = x.shape[:2]
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = x[ys, xs]
    return out


def bbox(alpha, cut=8):
    ys, xs = np.nonzero(alpha > cut)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def align(src, img, r=4):
    """(dx, dy) that moves img onto src: alpha boxes first, then the best premultiplied match."""
    a, b = bbox(arr(src)[..., 3]), bbox(arr(img)[..., 3])
    gx, gy = round((a[0] - b[0] + a[2] - b[2]) / 2), round((a[1] - b[1] + a[3] - b[3]) / 2)
    ps, pi = build.premult(src), build.premult(img)
    best, at = None, (gx, gy)
    for dy in range(gy - r, gy + r + 1):
        for dx in range(gx - r, gx + r + 1):
            e = float(np.abs(ps - shift(pi, dx, dy)).mean())
            if best is None or e < best - 1e-6:
                best, at = e, (dx, dy)
    return list(at)


def grow(m, n):
    out = m.copy()
    for _ in range(n):
        g = out.copy()
        g[1:] |= out[:-1]; g[:-1] |= out[1:]; g[:, 1:] |= out[:, :-1]; g[:, :-1] |= out[:, 1:]
        out = g
    return out


def feather(m):
    f = m.astype(np.float32)
    p = np.pad(f, 1, mode='edge')
    return sum(p[y:y + f.shape[0], x:x + f.shape[1]] for y in range(3) for x in range(3)) / 9


def unpremult(p):
    a = p[..., 3:4]
    rgb = np.where(a > 0, p[..., :3] * 255 / np.maximum(a, 1e-6), 0)
    return Image.fromarray(np.clip(np.concatenate([rgb, a], axis=2) + 0.5, 0, 255).astype(np.uint8), 'RGBA')


def region_diffs(plain, sale, box):
    """Mean premultiplied difference inside box (x0, y0, x1, y1) and outside it."""
    d = np.abs(build.premult(plain) - build.premult(sale)).mean(axis=2)
    inside = np.zeros(d.shape, bool)
    x0, y0, x1, y1 = box
    inside[y0:y1 + 1, x0:x1 + 1] = True
    return round(float(d[inside].mean()), 2), round(float(d[~inside].mean()), 3)


def sale_at_2x(path, size2):
    im = build.decode_webp(path)
    return im if list(im.size) == list(size2) else im.resize(tuple(size2), Image.LANCZOS)


# ---------- plan + runtime list ----------

def read_plan():
    if os.path.exists(PLAN):
        return json.load(open(PLAN))
    return {'version': VERSION, 'decos': {}}


def js_text(plan):
    art = {d: r['forsale'] for d, r in sorted({**plan['decos'], **plan.get('borrowed', {})}.items())}
    lines = [
        '/**',
        ' * Generated by tools/deco-pipeline/door-signs.py: the POL house decos as they look when the',
        " * house is for sale, with the deco's `sign` showing (DoorView.as 228-232 shows it only for",
        ' * `_door.for_sale`). The plain decos in assets/decos/groddle have no sign. Do not edit.',
        ' */',
        f'export const DOOR_SALE_ART = Object.freeze({json.dumps(art, separators=(",", ":"))});',
        '',
        '/** The For Sale file for a door of `deco`, or null (draw the plain deco). */',
        'export function doorSaleArt(deco) {',
        '  const f = DOOR_SALE_ART[deco];',
        '  return f ? `assets/decos/door-signs/${f}` : null;',
        '}',
        '',
    ]
    return '\n'.join(lines)


def write_plan(plan):
    with open(PLAN, 'w') as f:
        json.dump(plan, f, indent=1, sort_keys=True)
        f.write('\n')
    with open(JS, 'w') as f:
        f.write(js_text(plan))


# ---------- borrowed signs ----------

def borrowed_key(n, r, index, work):
    b = BORROWED[n]
    plan = build.read_plan()['decos']
    return {'from': b['from'], 'w': b['w'], 'foot': b['foot'], 'plain_sha': r['sha2'],
            # A house kept as a picture (plan.json `mode` png) has no SWF: its shipped file is what the sign goes on.
            'swf_sha': build.sha(audit.swf_path(r['swf'], work, index))[:16] if r.get('swf') else None,
            'sign_swf_sha': build.sha(audit.swf_path(plan[b['from']]['swf'], work, index))[:16]}


def build_borrowed(work, index):
    """The For Sale art of BORROWED's decos: {deco: record}."""
    deco_plan = build.read_plan()['decos']
    zoom = build.SETTINGS['zoom']
    items, rows = [], {}
    for n, b in BORROWED.items():
        only = os.path.join(work, n + '__sign.swf')
        kept = swfinfo.only_root_places(audit.swf_path(deco_plan[b['from']]['swf'], work, index), only, {'sign'})
        assert kept == ['sign'], (n, kept)
        if deco_plan[n].get('swf'):
            items.append((n, audit.swf_path(deco_plan[n]['swf'], work, index)))
        items.append((n + '__sign', only))
    found, tmp = build.render_batch(work, zoom, items)
    for n, b in BORROWED.items():
        r = deco_plan[n]
        hires = bool(r.get('hires'))
        size = r['size3'] if hires else r['size2']
        img = (build.stage_resample(build.load(found[n]), r['stage'], zoom, size) if n in found else build.decode_webp(os.path.join(build.OUT, n + '.webp'))).convert('RGBA')
        sign = build.load(found[n + '__sign']).convert('RGBA')
        sign = sign.crop(sign.getbbox())
        k = size[0] / b['w'] / zoom
        sign = sign.resize((round(sign.width * k), round(sign.height * k)), Image.LANCZOS)
        x, y = round(b['foot'][0] * size[0] - sign.width / 2), round(b['foot'][1] * size[1] - sign.height)
        assert x >= 0 and y >= 0 and x + sign.width <= size[0] and y + sign.height <= size[1], (n, x, y, sign.size, size)
        img.alpha_composite(sign, (x, y))
        f = file_name(n, hires)
        dst = os.path.join(OUT, f)
        nbytes, lossless, _ = build.encode(img, dst, os.path.join(work, 'enc'))
        s2 = r['size2'][0] / size[0]
        box = [int(x * s2), int(y * s2), min(r['size2'][0] - 1, int((x + sign.width) * s2) + 1), min(r['size2'][1] - 1, int((y + sign.height) * s2) + 1)]
        sd, rd = region_diffs(build.decode_webp(os.path.join(build.OUT, n + '.webp')), sale_at_2x(dst, r['size2']), box)
        rows[n] = {**borrowed_key(n, r, index, work), 'sign_box': box, 'size2': r['size2'], 'forsale': f, 'forsale_sha': build.sha(dst)[:16],
                   'forsale_bytes': nbytes, 'forsale_lossless': lossless, 'sign_diff': sd, 'rest_diff': rd}
        print(f'{n}: for sale {f} {nbytes} bytes, {b["from"]}\'s sign; sign diff {sd}, rest {rd}', flush=True)
    for p in tmp:
        shutil.rmtree(p, ignore_errors=True)
    return rows


def cmd_borrowed(args):
    work = os.path.abspath(args.work)
    os.makedirs(work, exist_ok=True)
    plan = read_plan()
    plan['borrowed'] = build_borrowed(work, audit.bundle_index())
    write_plan(plan)
    return 0


def check_borrowed(plan, work):
    bad = []
    deco_plan = build.read_plan()['decos']
    index = audit.bundle_index()
    have = plan.get('borrowed', {})
    if set(have) != set(BORROWED):
        return [f'borrowed signs {sorted(have)} != {sorted(BORROWED)} (run --borrowed)']
    for n, r in have.items():
        if any(r.get(k) != v for k, v in borrowed_key(n, deco_plan[n], index, work).items()):
            bad.append(f'{n}: its art, its sign or where it stands changed (run --borrowed)')
        f = os.path.join(OUT, r['forsale'])
        plain = os.path.join(build.OUT, n + '.webp')
        if not os.path.exists(f) or build.sha(f)[:16] != r['forsale_sha'] or build.sha(plain)[:16] != r['plain_sha']:
            bad.append(f'{n}: {r["forsale"]} or {n}.webp missing or changed')
            continue
        sd, rd = region_diffs(build.decode_webp(plain), sale_at_2x(f, r['size2']), r['sign_box'])
        if sd < SIGN_MIN or rd > REST_MAX or [sd, rd] != [r['sign_diff'], r['rest_diff']]:
            bad.append(f'{n}: measured {sd}/{rd}, door-signs.json has {r["sign_diff"]}/{r["rest_diff"]}')
    return bad


# ---------- build ----------

def cmd_build(args):
    work = os.path.abspath(args.work)
    os.makedirs(work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(STATE_SRC, exist_ok=True)
    index = audit.bundle_index()
    decos = sign_decos(work, index)
    deco_plan = build.read_plan()['decos']
    plan = read_plan()
    plan['version'] = VERSION
    rows = {}
    todo = []
    for n, swf in decos.items():
        prev = plan['decos'].get(n) or {}
        src = os.path.join(build.SRC, n + '.png')
        key = {'swf_sha': build.sha(swf)[:16], 'src_sha': build.sha(src)[:16]}
        if (not args.force and all(prev.get(k) == v for k, v in key.items())
                and os.path.exists(os.path.join(STATE_SRC, n + '.png'))
                and build.sha(os.path.join(STATE_SRC, n + '.png'))[:16] == prev.get('nosign_sha')):
            rows[n] = prev
            continue
        todo.append((n, swf, key))
    # 1-2: sign-free sources.
    if todo:
        items = []
        for n, swf, _ in todo:
            free, hidden = build.default_state(swf, work)
            assert hidden == ['sign'], (n, hidden)
            items += [(n + '__sign', swf), (n + '__free', free)]
        zoom = build.SETTINGS['zoom']
        found, tmp = build.render_batch(work, zoom, items)
        for n, swf, key in todo:
            r = deco_plan[n]
            if n + '__sign' not in found or n + '__free' not in found:
                raise SystemExit(f'{n}: FFDec produced no frame')
            src = build.load(os.path.join(build.SRC, n + '.png'))
            size2 = list(src.size)
            with2 = build.stage_resample(build.load(found[n + '__sign']), r['stage'], zoom, size2)
            free2 = build.stage_resample(build.load(found[n + '__free']), r['stage'], zoom, size2)
            sign = np.abs(build.premult(with2) - build.premult(free2)).max(axis=2) > 4
            dx, dy = align(src, with2)
            core = shift(sign, dx, dy)
            m = feather(grow(core, GROW))[..., None]
            out = build.premult(src) * (1 - m) + shift(build.premult(free2), dx, dy) * m
            dst = os.path.join(STATE_SRC, n + '.png')
            unpremult(out).save(dst, optimize=True)
            x0, y0, x1, y1 = bbox(core.astype(np.float32) * 255, 0)
            rows[n] = {**key, 'offset': [dx, dy], 'sign_box': [x0, y0, x1, y1], 'size2': size2,
                       'nosign_sha': build.sha(dst)[:16]}
            print(f'{n}: offset {dx},{dy}, sign {x1 - x0 + 1}x{y1 - y0 + 1} at {x0},{y0}', flush=True)
        for p in tmp:
            shutil.rmtree(p, ignore_errors=True)
    # 3: the shipped plain decos, without the sign.
    names = sorted(decos)
    subprocess.run([sys.executable, '-I', os.path.join(HERE, 'build.py'), '--work', work, '--only', ','.join(names)], check=True)
    deco_plan = build.read_plan()['decos']
    # 4: the For Sale art, at each deco's best tier.
    renders, tmps, zooms = {}, [], {}
    for n in names:
        if deco_plan[n]['mode'] == 'swf':
            zooms.setdefault(deco_plan[n].get('zoom') or build.SETTINGS['zoom'], []).append(n)
    for zoom, ns in zooms.items():
        found, tmp = build.render_batch(work, zoom, [(n, decos[n]) for n in ns])
        for n in ns:
            r = deco_plan[n]
            # Seams sealed as in build.py (G1162), capped by the old PNG, which has the sign.
            stage_px = (max(1, round(r['stage'][0] * zoom)), max(1, round(r['stage'][1] * zoom)))
            ref = (build.ref_alpha(build.load(os.path.join(build.SRC, n + '.png')), r.get('shift'), stage_px)
                   if str(r.get('reason', 'swf')).startswith('swf') else None)
            ren = build.seal_seams(build.load(found[n]), ref)[0]
            renders[n] = build.stage_resample(ren, r['stage'], zoom, r['size3'] if r.get('hires') else r['size2'])
        tmps += tmp
    keep = set()
    for n in names:
        r = deco_plan[n]
        img = renders[n] if n in renders else build.load(os.path.join(build.SRC, n + '.png'))
        f = file_name(n, bool(r.get('hires')) and n in renders)
        dst = os.path.join(OUT, f)
        nbytes, lossless, err = build.encode(img, dst, os.path.join(work, 'enc'))
        keep.add(f)
        plain = build.decode_webp(os.path.join(build.OUT, n + '.webp'))
        sd, rd = region_diffs(plain, sale_at_2x(dst, rows[n]['size2']), rows[n]['sign_box'])
        rows[n].update(forsale=f, forsale_sha=build.sha(dst)[:16], forsale_bytes=nbytes,
                       forsale_lossless=lossless, plain_sha=r['sha2'], sign_diff=sd, rest_diff=rd)
        print(f'{n}: for sale {f} {nbytes} bytes; sign diff {sd}, rest {rd}', flush=True)
    for p in tmps:
        shutil.rmtree(p, ignore_errors=True)
    plan['borrowed'] = build_borrowed(work, index)
    keep |= {r['forsale'] for r in plan['borrowed'].values()}
    for f in os.listdir(OUT):
        if f not in keep:
            os.remove(os.path.join(OUT, f))
    plan['decos'] = rows
    write_plan(plan)
    print(f'{len(rows)} house decos without their sign; {len(keep)} For Sale files')
    return 0


# ---------- check ----------

def cmd_check(args):
    import tempfile
    work = args.work or tempfile.mkdtemp(prefix='door-signs-check-')
    bad = []
    plan = read_plan()
    deco_plan = build.read_plan()['decos']
    decos = sign_decos(work)
    if set(decos) != set(plan['decos']):
        bad.append(f'decos with a sign {sorted(decos)} != door-signs.json {sorted(plan["decos"])}')
    for n, r in plan['decos'].items():
        if n not in decos:
            continue
        if build.sha(decos[n])[:16] != r['swf_sha']:
            bad.append(f'{n}: SWF changed (run --work)')
        if build.sha(os.path.join(build.SRC, n + '.png'))[:16] != r['src_sha']:
            bad.append(f'{n}: source PNG changed (run --work)')
        ns = os.path.join(STATE_SRC, n + '.png')
        if not os.path.exists(ns) or build.sha(ns)[:16] != r['nosign_sha']:
            bad.append(f'{n}: sign-free source missing or changed')
        row = deco_plan.get(n) or {}
        if row.get('hidden') != ['sign']:
            bad.append(f'{n}: plan.json row does not hide the sign (build.py)')
        if row.get('src_sha') != r['nosign_sha']:
            bad.append(f'{n}: plan.json row was not built from the sign-free source')
        plain_p = os.path.join(build.OUT, n + '.webp')
        if not os.path.exists(plain_p) or build.sha(plain_p)[:16] != r['plain_sha']:
            bad.append(f'{n}: shipped {n}.webp is not the one measured here (run --work)')
            continue
        f = os.path.join(OUT, r['forsale'])
        if r['forsale'] != file_name(n, r['forsale'].endswith('@1.5x.webp')) or \
                (r['forsale'].endswith('@1.5x.webp') and not row.get('hires')):
            bad.append(f'{n}: For Sale file {r["forsale"]} does not match the deco tier')
        if not os.path.exists(f) or build.sha(f)[:16] != r['forsale_sha']:
            bad.append(f'{n}: {r["forsale"]} missing or changed')
            continue
        # The pixel check: no sale sign on the house, and nothing else moved.
        sd, rd = region_diffs(build.decode_webp(plain_p), sale_at_2x(f, r['size2']), r['sign_box'])
        if sd < SIGN_MIN_FOR.get(n, SIGN_MIN):
            bad.append(f'{n}: the shipped house still looks like its For Sale art inside the sign box ({sd})')
        if rd > REST_MAX_FOR.get(n, REST_MAX):
            bad.append(f'{n}: the shipped house differs from its For Sale art outside the sign ({rd})')
        if [sd, rd] != [r['sign_diff'], r['rest_diff']]:
            bad.append(f'{n}: measured {sd}/{rd}, door-signs.json has {r["sign_diff"]}/{r["rest_diff"]}')
    shipped = set(os.listdir(OUT)) if os.path.isdir(OUT) else set()
    bad += check_borrowed(plan, work)
    want = {r['forsale'] for t in ('decos', 'borrowed') for r in plan.get(t, {}).values()}
    for f in sorted(shipped - want):
        bad.append(f'{f}: stray file in assets/decos/door-signs')
    if not os.path.exists(JS) or open(JS).read() != js_text(plan):
        bad.append(f'{JS}: stale (run --work)')
    if not args.work:
        shutil.rmtree(work, ignore_errors=True)
    for b in bad:
        print('  ' + b)
    print(f'door-signs check: {len(plan["decos"])} decos, {len(bad)} problems')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--borrowed', action='store_true', help="only the For Sale art of the homes with another house's sign")
    a = ap.parse_args()
    if a.check:
        return cmd_check(a)
    if not a.work:
        ap.error('--work <scratch dir> or --check')
    return cmd_borrowed(a) if a.borrowed else cmd_build(a)


if __name__ == '__main__':
    sys.exit(main())
