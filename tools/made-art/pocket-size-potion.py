#!/usr/bin/env python3
"""The Pocket-Size Potion's icon (ours, I1292), from Tiny Speck's De-Embiggenifying Potion bottle (CC0).

  python3 tools/made-art/pocket-size-potion.py <folder of potion_avatar_small.swf's frames as SVG, 1.svg up (FFDec -format frame:svg)>

Their bottle, cork, glass and small green figure, as drawn; ours: the liquid turned from orange to blue, and on the
label the large red figure and the arrow give way to a pocket the green figure looks out of. Writes the 38 and 114 px
icons at the sizes of the bottle it comes from, and the bottle's pour (SWF frames 4 to 75, their colours turned the same
way) in the boxes of their potion_avatar_small-tool sheet: js/potion-bottles.js.
"""
import colorsys, re, subprocess, sys, tempfile, os

OUT = 'public/assets/sprites/icons/potion_pocket_size'
svg = open(os.path.join(sys.argv[1], '1.svg')).read()
svg = re.sub(r'<rect fill="#ffffff"[^>]*/>', '', svg, count=1)
LIQUID = {'#cb9458', '#cd8c46', '#d9b48c', '#de913f', '#deaf87', '#d49f60', '#d99a4f', '#e3c4a1', '#d4b081', '#d3ad7c', '#c7975f'}

def blue(m):
    c = m.group(0).lower()
    if c not in LIQUID:
        return m.group(0)
    r, g, b = (int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    r, g, b = colorsys.hls_to_rgb(0.575, l, s * 0.95)
    return '#%02x%02x%02x' % tuple(round(v * 255) for v in (r, g, b))

svg = re.sub(r'#[0-9a-fA-F]{6}', blue, svg)
paths = re.findall(r'<path d="[^"]*" fill="[^"]*"[^>]*/>', svg)
red, green, arrow = paths[68:71]
svg = svg.replace(red, '').replace(arrow, '')
figure = f'<g transform="translate(10.2 24.1) scale(1.45) translate(-10.0 -30.2)">{green}</g>'
pocket = '''<g transform="translate(8.3 26.2) rotate(42)">
<path d="M-3.7 -0.9 L3.7 -0.9 L3.5 3 Q3.3 4.7 0 5.6 Q-3.3 4.7 -3.5 3 Z" fill="#6f5aa6"/>
<path d="M3.7 -0.9 L3.5 3 Q3.3 4.7 0 5.6 Q2.4 4 2.5 0.4 Z" fill="#5a4790"/>
<path d="M-3.9 -1.1 L3.9 -1.1 L3.8 0.5 L-3.8 0.5 Z" fill="#8f7bc4"/>
<path d="M-2.8 1.5 L-2.7 2.9 Q-2.4 3.9 0 4.6 Q2.4 3.9 2.7 2.9 L2.8 1.5" fill="none" stroke="#c9bde8" stroke-width="0.38" stroke-dasharray="0.8 0.55"/>
</g>'''
svg = svg.replace(green, figure + pocket)
# The old bottle's cell: 38.1 x 37.6, drawn from -0.8, 0.
svg = re.sub(r'height="[^"]*" width="[^"]*"( xmlns="http://www.w3.org/2000/svg")', r'height="114" width="114" viewBox="-0.6 0.2 38.9 38.9"\1', svg, count=1)
with tempfile.TemporaryDirectory() as d:
    f = os.path.join(d, 'i.svg')
    open(f, 'w').write(svg)
    for px, name in ((114, OUT + '@3x.webp'), (38, OUT + '.webp')):
        png = os.path.join(d, 'i.png')
        subprocess.run(['rsvg-convert', '-w', str(px * 4), '-h', str(px * 4), f, '-o', png], check=True)
        subprocess.run(['magick', png, '-filter', 'Lanczos', '-resize', f'{px}x{px}', '-define', 'webp:lossless=true', '-quality', '100', name], check=True)
        print(name)

# The pour: 72 frames, 11 a row, each 63 x 105 from 23 px left of and 32 px above the stage's corner (tools/packed-sheets).
SHEET = 'public/assets/sprites/potions/potion_pocket_size-tool'
FIGURE = {'#de6729': '#8f7bc4', '#a2390c': '#6f5aa6'}
with tempfile.TemporaryDirectory() as d:
    cells = []
    for n in range(4, 76):
        s = open(os.path.join(sys.argv[1], f'{n}.svg')).read()
        s = re.sub(r'<rect fill="#ffffff"[^>]*/>', '', s, count=1)
        s = re.sub(r'#[0-9a-fA-F]{6}', lambda m: FIGURE.get(m.group(0).lower()) or blue(m), s)
        s = re.sub(r'height="[^"]*" width="[^"]*"( xmlns="http://www.w3.org/2000/svg")', r'height="630" width="378" viewBox="-23 -32 63 105"\1', s, count=1)
        f, png = os.path.join(d, f'{n}.svg'), os.path.join(d, f'{n:03}.png')
        open(f, 'w').write(s)
        subprocess.run(['rsvg-convert', f, '-o', png], check=True)
        cells.append(png)
    for k, name in ((3, SHEET + '@3x.webp'),):
        subprocess.run(['magick', 'montage', *cells, '-background', 'none', '-filter', 'Lanczos', '-resize', f'{63 * k}x{105 * k}!', '-geometry', '+0+0', '-tile', '11x', '-define', 'webp:alpha-quality=100', '-quality', '88', name], check=True)
        print(name)
