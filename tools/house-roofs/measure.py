#!/usr/bin/env python3
"""The roofs of the houses Glitch gave no floors (js/house-roofs.js HOUSE_ROOFS): the Groddle Cottage, the Tiny
Hominid House and the House of Orient. Austin 2026-12-30: "Can we allow folks to walk on these roofs?"

The same reading as the Quarter's painted houses (tools/lot-house-roofs/measure.py): each choice of the Roof part,
where js/home-house.js composeHouse draws it with the house facing right (as its art is); the outline's top in every column; the
highest line at or under it that is no wall, over nothing narrower than BUMP (a mushroom, a flower); FOOT px into the roof; simplified. World px from the house's foot.

  python3 -I tools/house-roofs/measure.py             writes public/js/house-roofs.js
  python3 -I tools/house-roofs/measure.py --check     exit 1 when it differs from the art
  python3 -I tools/house-roofs/measure.py --overlay F  one picture of every roof with its line, for a look
"""
import importlib.util, json, os, subprocess, sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.dirname(os.path.dirname(HERE))
JS = os.path.join(SPIKE, 'public', 'js', 'house-roofs.js')
spec = importlib.util.spec_from_file_location('lot', os.path.join(SPIKE, 'tools', 'lot-house-roofs', 'measure.py'))
lot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lot)

STYLES = ['cottage', 'hominid', 'orient']
FOOT = 4        # world px the feet stand into the roof
TOLERANCE = 5   # world px
BUMP = 44       # world px: a peak narrower than this is dressing
SCALE = 2       # the art is read at this many px to a world px
OPS = """
import { HOUSE_ART, composeHouse, defaultHouseConfig } from './public/js/home-house.js';
const out = [];
for (const style of %s) for (const roof of HOUSE_ART[style].parts.find((p) => p.key === 'roof').choices.entries()) {
  const ops = composeHouse(style, { ...defaultHouseConfig(style), roof: roof[0] + 1 }, true);
  out.push({ style, roof: roof[1], ops });
}
console.log(JSON.stringify(out));
"""


def draw(canvas, op, origin):
    im = Image.open(os.path.join(SPIKE, 'public', 'assets', 'sprites', 'home-house', op['file'])).convert('RGBA')
    w, h = round(op['w'] * abs(op['scaleX']) * SCALE), round(op['h'] * abs(op['scaleY']) * SCALE)
    im = im.resize((w, h), Image.LANCZOS)
    x = op['x'] - op['anchorX'] * op['w'] * op['scaleX']
    y = op['y'] - op['anchorY'] * op['h'] * op['scaleY']
    if op['scaleX'] < 0:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
        x -= op['w'] * abs(op['scaleX'])
    canvas.alpha_composite(im, (round(origin[0] + x * SCALE), round(origin[1] + y * SCALE)))


def smooth(t):
    """Peaks narrower than BUMP taken off (a grey opening; y grows down)."""
    k = BUMP * SCALE // 2
    pad = np.pad(t, k, mode='edge')
    low = np.array([pad[i:i + 2 * k + 1].max() for i in range(len(t))])
    pad = np.pad(low, k, mode='edge')
    return np.array([pad[i:i + 2 * k + 1].min() for i in range(len(t))])


def measure(ops):
    size, origin = (900 * SCALE, 760 * SCALE), (450 * SCALE, 700 * SCALE)
    im = Image.new('RGBA', size)
    for op in ops:
        if op['part'] == 'roof':
            draw(im, op, origin)
    alpha = np.array(im)[:, :, 3]
    cols = np.where((alpha >= 128).any(axis=0))[0]
    x0, x1 = int(cols[0]), int(cols[-1])
    t = lot.walkable(smooth(lot.tops(alpha, x0, x1)), lot.MAX_RISE) + FOOT * SCALE
    pts = lot.rdp([(x0 + i, float(y)) for i, y in enumerate(t)], TOLERANCE * SCALE)
    return [[round((x - origin[0]) / SCALE), round((y - origin[1]) / SCALE)] for x, y in pts]


def main(argv):
    code = OPS % json.dumps(STYLES)
    rows = json.loads(subprocess.run(['node', '--input-type=module', '-e', code], cwd=SPIKE, capture_output=True, text=True, check=True).stdout)
    table = {}
    for r in rows:
        table.setdefault(r['style'], {})[r['roof']] = measure(r['ops'])
    if '--overlay' in argv:
        cell = (560, 640)
        n = 7
        sheet = Image.new('RGBA', (cell[0] * n, cell[1] * -(-len(rows) // n)), (170, 200, 220, 255))
        for i, r in enumerate(rows):
            im = Image.new('RGBA', (900 * SCALE, 760 * SCALE))
            o = (450 * SCALE, 700 * SCALE)
            for op in sorted(r['ops'], key=lambda p: p['depth']):
                draw(im, op, o)
            pts = [(o[0] + x * SCALE, o[1] + y * SCALE) for x, y in table[r['style']][r['roof']]]
            d = ImageDraw.Draw(im)
            d.line(pts, fill=(255, 0, 60, 255), width=6)
            d.text((o[0] - 100, o[1] + 10), r['roof'], fill=(0, 0, 0, 255))
            im = im.crop((o[0] - 280 * SCALE, o[1] - 620 * SCALE, o[0] + 280 * SCALE, o[1] + 20 * SCALE)).resize(cell, Image.LANCZOS)
            sheet.alpha_composite(im, (i % n * cell[0], i // n * cell[1]))
        sheet.convert('RGB').resize((sheet.width // 2, sheet.height // 2)).save(argv[argv.index('--overlay') + 1])
        return 0
    lines = []
    for style, roofs in table.items():
        lines.append(f'  {style}: [')
        lines += [f'    {json.dumps(pts)}, // {roof}' for roof, pts in roofs.items()]
        lines.append('  ],')
    text = '\n'.join([
        '/**',
        ' * GENERATED by tools/house-roofs/measure.py off the houses\' own art. Do not edit by hand.',
        ' *',
        ' * Ours (Austin 2026-12-30, "Can we allow folks to walk on these roofs?"): in Glitch these three houses added no',
        ' * floors to the street. Each Roof choice (its name in the comment),',
        ' * as a polyline, [x, y] in world px from the house\'s foot, facing right.',
        ' */',
        'export const HOUSE_ROOFS = Object.freeze({',
        *lines, '});', ''])
    if '--check' in argv:
        if not os.path.exists(JS) or open(JS, encoding='utf8').read() != text:
            print('public/js/house-roofs.js differs from the art')
            return 1
        print('house roofs match the art')
        return 0
    open(JS, 'w', encoding='utf8').write(text)
    print(len(rows), 'roofs', {s: len(v) for s, v in table.items()})
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
