#!/usr/bin/env python3
"""The treehouse roof's log ends (js/treehouse.js TREEHOUSE.roof; lane treetop1206, G1376).

treehouse_interior_01 (homes_forest/treehouse_interior_01.swf, tinyspeck/glitch-locations, CC0) is cut flat
at its top: the one shape in the SWF is the stage's size (1352.5 x 736.95) and the FLA has no hidden or guide
layer, so Glitch's room had no ceiling or roof to recover (the 2011 render of GF_POL ends at the same line).
The remake closes the round wall over the top with the room's own pieces: these are five of its log ends
(the ones whose outline is a contour of its own, not shared with a neighbour), cut from the SWF's vector
shape as they are, one SVG each, drawn along the round wall's curve by features/homes-feature.js.

  python3 -I tools/treehouse-roof/build.py           write public/assets/homes/treehouse/treehouse_log_end_<n>.svg
  python3 -I tools/treehouse-roof/build.py --check   exit 1 when a file differs from what the SWF gives

Each log end is every sub-path of the shape lying inside its outline's box (art px, TREEHOUSE.roof.ends
`box`), the box (plus a 1 px margin) the SVG's viewBox. FFDec exports the shape (Java 21); the SWF is read,
never run.
"""
import glob, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, '..'))
import ffdec  # noqa: E402

SWF = os.path.expanduser('~/Documents/glitch-audit/research/audio-hunt/raw/glitch-locations/source/homes_forest/treehouse_interior_01.swf')
OUT = os.path.join(SPIKE, 'public', 'assets', 'homes', 'treehouse')
MARGIN = 1
# The log ends are the shape's last nine fills (paths 142-150 of FFDec's export: the outline #695d31, the
# faces and rings); the wall and the deck before them are left out, so no wall edge rides along in a box.
LOG_END_PATHS = 142
# Kept in step with js/treehouse.js TREEHOUSE.roof.ends (tests/treehouse-roof.test.js checks both).
ENDS = [
    (1, (254, 5, 341, 64)),     # the top of the left wall
    (2, (1254, 70, 1337, 126)),  # the right wall
    (3, (222, 530, 315, 595)),  # under the deck, left
    (4, (284, 579, 384, 640)),
    (5, (341, 623, 429, 684)),
]


def shape_svg(work):
    src = os.path.join(work, 'in')
    os.makedirs(src)
    shutil.copy(SWF, src)
    out = os.path.join(work, 'out')
    r = ffdec.run(['-format', 'shape:svg', '-export', 'shape', out, os.path.join(src, os.path.basename(SWF))], capture_output=True, text=True)
    # One shape (chid 1); FFDec names its file 1.svg or after the tag, by version.
    found = sorted(glob.glob(os.path.join(out, '**', '*.svg'), recursive=True))
    if len(found) != 1:
        sys.exit('FFDec exported no single shape: ' + (r.stdout or '')[-400:] + (r.stderr or '')[-400:])
    return open(found[0], encoding='utf8').read()


def log_end(svg, box):
    x0, y0, x1, y1 = box
    defs = re.search(r'<defs>.*?</defs>', svg, re.S)
    parts = []
    paths = re.findall(r'<path ([^>]*)/>', svg)
    if len(paths) != 151 or 'fill="#695d31"' not in paths[LOG_END_PATHS]:
        sys.exit('the SWF shape is not the one these log ends were cut from (151 paths, #695d31 at 142)')
    for p in paths[LOG_END_PATHS:]:
        attrs = dict(re.findall(r'([\w:-]+)="([^"]*)"', p))
        keep = []
        for s in re.split(r'(?=M)', attrs.get('d', '')):
            nums = [float(n) for n in re.findall(r'-?\d+\.?\d*', s)]
            if len(nums) < 2:
                continue
            xs, ys = nums[0::2], nums[1::2]
            if min(xs) >= x0 - MARGIN and max(xs) <= x1 + MARGIN and min(ys) >= y0 - MARGIN and max(ys) <= y1 + MARGIN:
                keep.append(s.strip())
        if keep:
            rest = ' '.join(f'{k}="{v}"' for k, v in attrs.items() if k != 'd')
            parts.append(f'<path {rest} d="{" ".join(keep)}"/>')
    w, h = x1 - x0 + 2 * MARGIN, y1 - y0 + 2 * MARGIN
    # The shape's own offset (FFDec's matrix(1,0,0,1,-0.1,0)) is the viewBox's.
    head = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{x0 - MARGIN - 0.1:g} {y0 - MARGIN} {w} {h}">'
    body = ''.join(parts)
    # Only the gradients these paths use (the shape's defs hold the whole room's).
    used = set(re.findall(r'url\(#([^)]+)\)', body))
    grads = [g for g in re.findall(r'<(?:linear|radial)Gradient\b.*?</(?:linear|radial)Gradient>', defs.group(0) if defs else '', re.S) if re.search(r'id="([^"]+)"', g).group(1) in used]
    return head + (f'<defs>{"".join(grads)}</defs>' if grads else '') + body + '</svg>\n'


def main():
    check = '--check' in sys.argv
    work = tempfile.mkdtemp(prefix='treehouse-roof-', dir=os.environ.get('TMPDIR'))
    try:
        svg = shape_svg(work)
        bad = []
        os.makedirs(OUT, exist_ok=True)
        for n, box in ENDS:
            path = os.path.join(OUT, f'treehouse_log_end_{n}.svg')
            body = log_end(svg, box)
            if check:
                if not os.path.exists(path) or open(path, encoding='utf8').read() != body:
                    bad.append(os.path.basename(path))
            else:
                open(path, 'w', encoding='utf8').write(body)
        if bad:
            print('stale: ' + ', '.join(bad))
            sys.exit(1)
        print(f'ok: {len(ENDS)} log ends' if check else f'wrote {len(ENDS)} log ends to {OUT}')
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
