#!/usr/bin/env python3.11
"""Vector timelines for the playing decos a street draws far larger than any frame strip can hold.

A playing deco (js/deco-anim.js) draws its frame strip, every frame a picture. A strip has to hold
every frame of the loop, so its resolution is what the byte budget leaves (animate.py MAX_BYTES):
Hell One's yelling head (40 frames, drawn at 443 x 524) got 0.79 texels per world px and the
hanging grass on Mahatam Audarika (87 frames, drawn up to 633 x 537) 0.28, soft and speckled on a
Retina screen (Austin 2026-12-06). Flash drew them as vectors. Those decos also ship their timeline
as vectors, Tiny Speck's own shapes from the same bundle SWF (CC0), and js/deco-vector.js draws the
frame the clock is on into one texture at the screen's need.

Per deco in VECTOR:
- FFDec exports every frame of the loop as SVG (`-format frame:svg`, the same work copy animate.py
  renders: wrap() when nested clips run past the root).
- Each frame is a display list of shapes (<use> of a <g> in <defs>, morph shapes already at the
  frame's ratio), each under its matrix. Shapes are kept once (identical SVG), so the head's 40 frame
  pictures are its 11 drawings moved about.
- Flash gradients (a 1638.4 px ramp under a gradientTransform) become plain user-space gradients
  (x1 y1 x2 y2), which PixiJS's SVG reader takes; FFDec's invisible morph outlines (stroke-opacity 0)
  are dropped; the white stage rectangle is not part of the deco.
- Anything this does not carry (colour transforms, filters, masks, radial or translucent gradient
  stops, bitmaps) stops the build for that deco: it keeps its strip.
- Output: public/assets/decos/vector/<name>.json ({fps, frames, loopFrom, stage, size, shapes: [svg],
  looks: [[[shape, a, b, c, d, tx, ty], ...]], seq}), vector.json here, public/js/deco-vector-list.js.

Usage (python3.11; FFDec needs Java 21):
  python3.11 -I tools/deco-pipeline/vector.py --work <scratch> [--only a,b]
  python3.11 -I tools/deco-pipeline/vector.py --check     (no rendering; exit 1 on any problem)
Glitch-locations is data only: SWFs are read by FFDec, never executed.
"""
import argparse, json, math, os, re, sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import animate  # noqa: E402
import build  # noqa: E402

audit = build.audit
OUT = os.path.join(build.PUBLIC, 'assets', 'decos', 'vector')
PLAN = os.path.join(HERE, 'vector.json')
LIST_JS = os.path.join(build.PUBLIC, 'js', 'deco-vector-list.js')

# Decos drawn as vectors, and why (each is a playing deco whose strip is far under its placements' need).
VECTOR = {
    'hell_yelling_head_v2': "Hell One's yelling stone face: 348 x 414 drawn 443 x 524 behind the middleground; "
                            '40 frame pictures, so its strip held 0.79 texels per world px (Austin 2026-12-06)',
    'grass_solid_5_1': 'the swaying grass that hangs over Mahatam Audarika and Dhuma Maya: 250 x 212 drawn up to '
                       '633 x 537; 87 frame pictures, so its strip held 0.28 texels per world px (Austin 2026-12-06)',
}

SVG = '{http://www.w3.org/2000/svg}'
XLINK = '{http://www.w3.org/1999/xlink}href'
FFDEC = '{https://www.free-decompiler.com/flash}'
FLASH_RAMP = 819.2  # a Flash gradient's ramp runs -819.2..819.2 before its matrix
KEEP_PATH = ('d', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit')


class Unsupported(Exception):
    pass


def num(v):
    """Short, stable number text."""
    r = round(float(v), 4)
    return ('%.4f' % r).rstrip('0').rstrip('.') if r != int(r) else str(int(r))


def parse_matrix(t):
    if not t:
        return (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    m = re.fullmatch(r'\s*matrix\(([^)]*)\)\s*', t)
    if not m:
        raise Unsupported(f'transform {t!r}')
    v = [float(x) for x in re.split(r'[\s,]+', m.group(1).strip())]
    if len(v) != 6:
        raise Unsupported(f'transform {t!r}')
    return tuple(v)


def mul(m, n):
    """m then n applied after: the matrix of n(m(p))."""
    a, b, c, d, e, f = m
    A, B, C, D, E, F = n
    return (A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F)


def flat_gradient(g):
    """A Flash linear gradient (x1 -819.2, x2 819.2 under gradientTransform) as user-space x1 y1 x2 y2.
    The ramp value at p is t = (u.x + 819.2) / 1638.4 with u = M^-1 p, affine in p (t = a.p + b); the same
    ramp without a matrix starts where t = 0 on the steepest line and ends one ramp length on."""
    if g.tag != SVG + 'linearGradient':
        raise Unsupported(g.tag.split('}')[1])
    if (g.get('spreadMethod') or 'pad') != 'pad' or g.get('gradientUnits') != 'userSpaceOnUse':
        raise Unsupported('gradient spread or units')
    if any(k not in ('id', 'gradientTransform', 'gradientUnits', 'spreadMethod', 'x1', 'x2') for k in g.attrib):
        raise Unsupported(f'gradient attributes {sorted(g.attrib)}')
    x1, x2 = float(g.get('x1')), float(g.get('x2'))
    a, b, c, d, e, f = parse_matrix(g.get('gradientTransform'))
    det = a * d - b * c
    if abs(det) < 1e-12:
        raise Unsupported('flat gradient matrix')
    # u.x = (d (x - e) - c (y - f)) / det; t = (u.x - x1) / (x2 - x1)
    span = x2 - x1
    ga = (d / det / span, -c / det / span)
    gb = ((-d * e + c * f) / det - x1) / span
    n2 = ga[0] ** 2 + ga[1] ** 2
    s = (-gb * ga[0] / n2, -gb * ga[1] / n2)
    end = (s[0] + ga[0] / n2, s[1] + ga[1] / n2)
    stops = []
    for st in g:
        if st.tag != SVG + 'stop' or any(k not in ('offset', 'stop-color') for k in st.attrib):
            raise Unsupported(f'gradient stop {st.attrib}')
        stops.append(f'<stop offset="{num(st.get("offset"))}" stop-color="{st.get("stop-color")}"/>')
    return s, end, ''.join(stops)


def shape_svg(group, byid):
    """One shape (a <g> in <defs>) as a self-contained SVG body: its gradients, then its paths."""
    grads, paths = [], []
    for p in group:
        if p.tag != SVG + 'path':
            raise Unsupported(f'shape holds <{p.tag.split("}")[1]}>')
        extra = [k for k in p.attrib if k not in KEEP_PATH and not k.startswith(FFDEC) and k != 'stroke-opacity']
        if extra:
            raise Unsupported(f'path attributes {extra}')
        so = p.get('stroke-opacity')
        stroked = p.get('stroke') not in (None, 'none') and not (so is not None and float(so) == 0)
        if so is not None and 0 < float(so) < 1:
            raise Unsupported('translucent stroke')
        fill = p.get('fill') or 'none'
        if fill == 'none' and not stroked:
            continue  # FFDec's invisible morph outline
        attrs = {'d': p.get('d'), 'fill': fill, 'fill-rule': p.get('fill-rule') or 'nonzero'}
        m = re.fullmatch(r'url\(#([^)]+)\)', fill)
        if m:
            gid = f'g{len(grads)}'
            (x1, y1), (x2, y2), stops = flat_gradient(byid[m.group(1)])
            grads.append(f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{num(x1)}" y1="{num(y1)}" '
                         f'x2="{num(x2)}" y2="{num(y2)}">{stops}</linearGradient>')
            attrs['fill'] = f'url(#{gid})'
        if stroked:
            for k in KEEP_PATH[3:]:
                if p.get(k) is not None:
                    attrs[k] = p.get(k)
        else:
            attrs['stroke'] = 'none'
        paths.append('<path ' + ' '.join(f'{k}="{v}"' for k, v in attrs.items()) + '/>')
    return (f'<defs>{"".join(grads)}</defs>' if grads else '') + ''.join(paths)


def frame_looks(path):
    """[(shape svg, matrix)] in drawing order for one exported frame."""
    root = ET.parse(path).getroot()
    defs = root.find(SVG + 'defs')
    byid = {e.get('id'): e for e in (defs.iter() if defs is not None else []) if e.get('id')}
    out = []

    def walk(node, m):
        for ch in node:
            tag = ch.tag.split('}')[1]
            if tag == 'defs':
                continue
            if tag == 'rect' and node is not root and ch.get('fill') == '#ffffff' and not out:
                continue  # the stage's background colour, not the deco
            if tag not in ('g', 'use'):
                raise Unsupported(f'<{tag}> in the display list')
            extra = [k for k in ch.attrib if k not in ('transform', XLINK, 'width', 'height', 'id') and not k.startswith(FFDEC)]
            if extra:
                raise Unsupported(f'<{tag}> attributes {extra}')
            mm = mul(parse_matrix(ch.get('transform')), m)
            if tag == 'g':
                walk(ch, mm)
                continue
            ref = byid.get((ch.get(XLINK) or '')[1:])
            if ref is None or ref.tag != SVG + 'g':
                raise Unsupported(f'<use> of {ch.get(XLINK)}')
            if any(c.tag == SVG + 'use' for c in ref):
                walk(ref, mm)  # a sprite's own display list
            else:
                out.append((shape_svg(ref, byid), mm))
    walk(root, (1.0, 0.0, 0.0, 1.0, 0.0, 0.0))
    return out


def build_deco(n, row, svg_dir):
    shapes, shape_ix, looks, look_ix, seq = [], {}, [], {}, []
    for i in range(1, row['frames'] + 1):
        p = os.path.join(svg_dir, f'{i}.svg')
        items = frame_looks(p) if os.path.exists(p) else []
        look = []
        for svg, m in items:
            if svg not in shape_ix:
                shape_ix[svg] = len(shapes)
                shapes.append(svg)
            look.append([shape_ix[svg]] + [round(v, 4) for v in m])
        key = json.dumps(look)
        if key not in look_ix:
            look_ix[key] = len(looks)
            looks.append(look)
        seq.append(look_ix[key])
    return {
        'about': 'Tiny Speck CC0 deco timeline as vectors (glitch-locations), tools/deco-pipeline/vector.py',
        'name': n, 'fps': animate.FPS, 'frames': row['frames'], 'loopFrom': row['loop_from'],
        'stage': row['stage'], 'size': row['size'], 'shapes': shapes, 'looks': looks, 'seq': seq,
    }


def strip_res(row):
    """[2x strip res, 3x strip res or 0] from animated.json (js/deco-vector.js wantsVector compares them)."""
    st = row.get('strips') or []
    two = next((x['res'] for x in st if x['density'] == 1), 0)
    three = next((x['res'] for x in st if x['density'] > 1), 0)
    return [two, three]


def read_plan():
    if not os.path.exists(PLAN):
        return {'decos': {}}
    p = json.load(open(PLAN))
    p['decos'] = {r['name']: r for r in p['decos']}
    return p


def write_plan(plan):
    rows = [plan['decos'][n] for n in sorted(plan['decos'])]
    with open(PLAN, 'w') as f:
        f.write('{"decos":[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]}\n')


def js_text(plan):
    rows = [plan['decos'][n] for n in sorted(plan['decos'])]
    return ('/**\n'
            ' * Playing decos that also ship their timeline as vectors (assets/decos/vector/<name>.json),\n'
            ' * drawn by js/deco-vector.js where a street draws them past their strip. name -> [shapes, looks,\n'
            ' * texels per still px of the 2x strip, of the 3x strip (0: none), the still\'s logical w, h].\n'
            ' * Generated by tools/deco-pipeline/vector.py; do not edit by hand.\n'
            ' */\n'
            'export const VECTOR_DECOS = new Map([\n'
            + ''.join(f'  ["{r["name"]}", [{r["shapes"]}, {r["looks"]}, {num(r["strip_res"][0])}, {num(r["strip_res"][1])}, {r["size"][0]}, {r["size"][1]}]],\n' for r in rows)
            + ']);\n')


def cmd_build(args):
    work = args.work
    os.makedirs(work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    rows = animate.read_plan()['decos']
    plan = read_plan()
    index = audit.bundle_index()
    names = [n for n in VECTOR if not args.only or n in args.only.split(',')]
    src = os.path.join(work, 'vector-src')
    out = os.path.join(work, 'vector-svg')
    for d in (src, out):
        if os.path.isdir(d):
            for f in os.listdir(d):
                p = os.path.join(d, f)
                if os.path.isdir(p):
                    for g in os.listdir(p):
                        os.remove(os.path.join(p, g))
                    os.rmdir(p)
                else:
                    os.remove(p)
        os.makedirs(d, exist_ok=True)
    for n in names:
        row = rows[n]
        swf = audit.swf_path(row['swf'], work, index)
        if build.sha(swf)[:16] != row['swf_sha']:
            sys.exit(f'{n}: the SWF differs from animated.json (run animate.py first)')
        dst = os.path.join(src, n + '.swf')
        if row['frames'] > row['root']:
            animate.wrap(swf, dst, row['frames'])
        else:
            os.symlink(swf, dst)
    rc = build.ffdec('-format', 'frame:svg', '-export', 'frame', out, src, heap='4g')
    if rc:
        sys.exit(f'FFDec exit {rc}')
    for n in names:
        row = rows[n]
        d = os.path.join(out, n + '.swf')
        try:
            data = build_deco(n, row, d)
        except Unsupported as e:
            print(f'  {n}: not drawn as vectors ({e})')
            plan['decos'].pop(n, None)
            jp = os.path.join(OUT, n + '.json')
            if os.path.exists(jp):
                os.remove(jp)
            continue
        jp = os.path.join(OUT, n + '.json')
        with open(jp, 'w') as f:
            f.write(json.dumps(data, separators=(',', ':')) + '\n')
        plan['decos'][n] = {'name': n, 'why': VECTOR[n], 'swf': row['swf'], 'swf_sha': row['swf_sha'],
                            'frames': row['frames'], 'loop_from': row['loop_from'], 'shapes': len(data['shapes']),
                            'looks': len(data['looks']), 'bytes': os.path.getsize(jp), 'json_sha': build.sha(jp)[:16],
                            'strip_res': strip_res(row), 'size': row['size']}
        print(f"  {n}: {row['frames']} frames, {len(data['looks'])} looks of {len(data['shapes'])} shapes, "
              f"{os.path.getsize(jp) // 1024} KB", flush=True)
    write_plan(plan)
    open(LIST_JS, 'w').write(js_text(plan))


def cmd_check(_args):
    problems = []
    plan = read_plan()
    rows = animate.read_plan()['decos']
    for n in VECTOR:
        if n not in plan['decos']:
            problems.append(f'{n}: listed in VECTOR but not built (run --only {n})')
    for n, r in plan['decos'].items():
        a = rows.get(n) or {}
        if n not in VECTOR:
            problems.append(f'{n}: in vector.json but not in VECTOR')
        if not a.get('strips'):
            problems.append(f'{n}: drawn as vectors but has no strip to fall back on')
        if a.get('strips') and strip_res(a) != r.get('strip_res'):
            problems.append(f'{n}: its strips changed since the vector build (run --only {n})')
        if a.get('swf_sha') != r['swf_sha'] or a.get('frames') != r['frames'] or a.get('loop_from') != r['loop_from']:
            problems.append(f'{n}: SWF, loop or loop start differ from animated.json (run --only {n})')
        jp = os.path.join(OUT, n + '.json')
        if not os.path.exists(jp):
            problems.append(f'{n}: no {n}.json')
            continue
        if build.sha(jp)[:16] != r['json_sha']:
            problems.append(f'{n}: {n}.json differs from vector.json')
        d = json.load(open(jp))
        if len(d['seq']) != d['frames'] or max(d['seq']) >= len(d['looks']):
            problems.append(f'{n}: sequence does not cover the loop')
        if any(u[0] >= len(d['shapes']) for look in d['looks'] for u in look):
            problems.append(f'{n}: a look draws a shape that is not there')
    on_disk = {f[:-5] for f in os.listdir(OUT) if f.endswith('.json')} if os.path.isdir(OUT) else set()
    for n in sorted(on_disk - set(plan['decos'])):
        problems.append(f'{n}: assets/decos/vector/{n}.json is not in vector.json')
    if not os.path.exists(LIST_JS) or open(LIST_JS).read() != js_text(plan):
        problems.append('js/deco-vector-list.js is stale')
    for p in problems:
        print(p)
    print(f'{len(plan["decos"])} vector decos; {len(problems)} problems')
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--work')
    ap.add_argument('--only')
    args = ap.parse_args()
    if args.check:
        sys.exit(cmd_check(args))
    if not args.work:
        ap.error('--work is required')
    cmd_build(args)


if __name__ == '__main__':
    main()
